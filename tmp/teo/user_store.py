"""Local alpha: each recruit retains its class profile and its own loadout."""
import growth
import fatigue
import random
import re
import time
import uuid
from collections import Counter
from datetime import datetime, timezone

from region_store import RegionStore, apply_action, require, SCHEMA, check_storage, available_quests, cancellation_quote


def stamp():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def label(value):
    require(isinstance(value, str) and 0 < len(value.strip()) <= 60, "이름을 확인하세요.")
    return value.strip()


class UserStore:
    def __init__(self, game):
        self.game = game
        self.files = RegionStore(game.root / "users")
        self.sessions = {}

    def finish_trade(self):
        # Both snapshots are committed under the server's user lock. Replay on interruption.
        journal = self.files.root / "trade.pending"
        if journal.exists():
            import json
            for account in json.loads(journal.read_text(encoding="utf-8")):
                self.files.save(account["id"], account)
            journal.unlink()

    def load(self, key):
        self.finish_trade()
        require(re.fullmatch("[a-f0-9]{32}", key))
        user = self.files.read(key, None)
        require(user and user["id"] == key)
        # Legacy accounts may have a separate guild name or no guild yet.
        user["guild"] = user["name"]
        user["guildId"] = user.get("guildId") or key
        fatigue.migrate(user["state"])
        return user

    def users(self):
        return [self.load(p.stem) for p in self.files.root.glob("*.json")]

    def check_regions(self, rows):
        ids = {r["id"] for r in rows}
        for user in self.users():
            s = user["state"]
            check_storage(rows, s)
            refs = {*s.get("civic", {}), s["hub"], *s["bag"], *s["rep"]}
            if s["travel"]:
                refs.add(s["travel"]["destination"])
            for attempt in user.get("dungeonRuns", []):
                if attempt["status"] in ("ready", "won"):
                    refs.update(item["id"] for item in attempt["definition"].get("rewards", {}).get("goods", []))
            for job in s["jobs"]:
                if not job["claimed"] and job["row"]["type"] == "quest":
                    refs.add(job["row"]["id"])
                if not job["claimed"] and job["row"].get("goods"):
                    refs.add(job["row"]["goods"])
            require(refs <= ids, "유저 진행 데이터에서 참조 중입니다.")

    def save(self, user):
        self.files.root.mkdir(parents=True, exist_ok=True)
        user["state"]["version"] += 1
        self.files.save(user["id"], user)

    def random_guild_name(self):
        used = {u["name"] for u in self.users()}
        prefixes = "푸른 붉은 하얀 검은 깊은 밝은 맑은 높은 고운 짙은 작은 여린".split()
        symbols = "달빛 별빛 노을 새벽 황혼 안개 은하 번개 바람 여명 서리 불꽃 파도 햇살".split()
        # Two syllables per part, for a six-syllable guild name.
        endings = "방패 날개 등불 칼날 창끝 맹세 전설 요새 성채 무리 기병 군단 호위 연맹".split()
        available = [a+b+c for a in prefixes for b in symbols for c in endings if a+b+c not in used]
        require(available, "사용 가능한 무작위 길드명이 없습니다.")
        return random.choice(available)

    def guild(self, user, name):
        name = label(name)
        config = self.game.read("user-start", {})
        if name != user.get("name") and not config.get("allowDuplicateGuildNames", False):
            require(not any(u["id"] != user["id"] and u["guild"].casefold() == name.casefold()
                            for u in self.users()), "이미 사용 중인 길드명입니다.")
        user["name"] = user["guild"] = name

    def attach(self, user):
        definitions = {}
        catalog = skills = None
        for n in user["state"]["members"]:
            own = user["owned"].get(n)
            if not own or "profile" not in own:
                if catalog is None:
                    catalog = {c["name"]: c for c in self.game.read("characters", [])}
                    skills = {s["id"]: s for s in self.game.read("skills", [])}
                require(n in catalog, "캐릭터 정의를 확인하세요: " + n)
                base = catalog[n]
                zero = dict.fromkeys(("str", "vit", "agi", "focus", "int", "wis"), 0)
                if own is None:
                    own = user["owned"][n] = dict(instanceId=uuid.uuid4().hex, equipmentSets=[],
                                                  activeEquipmentSet=0, attributes=zero)
                fields = ("name","role","faction","portrait","appearance","entityGrade","equipmentRules","battleRules")
                own["profile"] = {k: base[k] for k in fields if k in base}
                own["profile"]["skillIds"] = [k for k in base.get("skillIds", [])
                                               if k in skills and skills[k].get("slot") != "optional"]
                own["optionalSkillIds"] = []
                own["skillSelections"] = {}
            profile = own["profile"]
            definitions[n] = dict(profile, skillIds=profile["skillIds"] + own["optionalSkillIds"],
                                  skillSelections=own["skillSelections"])
        return definitions

    def select_skills(self, user, cmd):
        own = user["owned"][cmd["name"]]
        require(own["instanceId"] == cmd["instanceId"])
        skills = {s["id"]: s for s in self.game.read("skills", [])}
        ids = cmd["optionalSkillIds"]
        require(isinstance(ids, list) and len(set(ids)) == len(ids) <= 3, "선택 스킬은 최대 3개입니다.")
        selected = set(own["profile"]["skillIds"]).union(ids)
        for key in ids:
            skill = skills[key]
            require(skill.get("slot") == "optional" and not skill.get("internal")
                    and skill.get("className") == cmd["name"], "해당 클래스의 선택 스킬이 아닙니다.")
            require(not selected.intersection(skill.get("exclusiveSkillIds", [])), "함께 선택할 수 없는 스킬입니다.")
        choices = cmd["skillSelections"]
        require(isinstance(choices, dict))
        for key, value in choices.items():
            skill = skills[key]
            require(key in selected or any((skills.get(k, {}).get("companion") or {}).get("choiceSkillId") == key
                                           for k in selected))
            if (skill.get("passiveTrigger") or {}).get("runeCount"):
                valid = {r["id"] for r in self.game.read("runes", [])}
                require(isinstance(value, list) and len(value) <= 10 and set(value) <= valid)
            elif skill.get("robotCycle"):
                require(value in [m["id"] for m in skill["robotCycle"]["modes"]])
            elif skill.get("copyChoice"):
                require(isinstance(value, str) and (not value or value in skills))
            else:
                require(any(o["id"] == value and (not o.get("requiredSkillId") or o["requiredSkillId"] in selected)
                            for o in (skill.get("choice") or {}).get("options", [])), "선택 유형을 확인하세요.")
        own.update(optionalSkillIds=ids, skillSelections=choices)

    def edit_members(self, user, names):
        require(isinstance(names, list) and all(isinstance(n, str) for n in names)
                and len(names) == len(set(names)), "구성원 목록을 확인하세요.")
        state, owned = user["state"], user["owned"]
        removed = owned.keys() - set(names)
        busy = {n for job in state["jobs"] if not job["claimed"] for n in job["party"]}
        in_dungeon = {pid for run in user.get("dungeonRuns", []) if run["status"] in ("ready", "won")
                      for pid in run["party"]}
        for name in removed:
            require(name not in busy and owned[name]["instanceId"] not in in_dungeon,
                    name + ": 활동 정산 또는 던전 종료 후 제외하세요.")
            del owned[name]
            del state["members"][name]
        for name in names:
            if name not in owned:
                state["members"][name] = dict(hp=10000, mp=10000, fatigue=0, xp=0)
        self.attach(user)

    def manage(self, cmd, *, start_hub=None):
        content = self.game.read("regions", {})
        rows = content["rows"]
        op = cmd["op"]
        if op == "growth":
            if "settings" in cmd:
                settings = growth.validate(cmd["settings"])
                names = {r["name"] for r in self.game.read("characters", [])}
                require(all(r["name"] in names for r in settings["questMembers"].values()))
                self.game.save("growth", settings)
            return growth.settings(self.game)
        if op == "arenaBoard":
            import arena_store
            return arena_store.board(self)
        if op == "list":
            users = self.users()
            now = time.time_ns() // 1000000
            for user in users:
                apply_action(user["state"], rows, {"op":"sync"}, now)
            return dict(users=users, rows=rows,
                        items={i["id"]: i["name"] for i in self.game.read("items", [])})
        if op in ("create", "random"):
            key = uuid.uuid4().hex
            hubs = [r["id"] for r in rows if r["type"] == "hub"]
            require(hubs, "먼저 거점을 등록하세요.")
            members = {}
            gold = 0
            if op == "random":
                names = list(dict.fromkeys(c["name"] for c in self.game.read("characters", [])))
                require(names, "먼저 캐릭터를 등록하세요.")
                for name in random.sample(names, random.randint(1, min(5, len(names)))):
                    members[name] = dict(hp=10000, mp=10000, fatigue=0, xp=0)
                gold = random.randint(100, 10000)
                cmd = dict(name=self.random_guild_name(), status="active", hub=start_hub or random.choice(hubs))
            require(cmd["hub"] in hubs, "초기 거점을 확인하세요.")
            user = dict(id=key, created=stamp(), last=None, guildId=key,
                        owned={}, items={}, state=dict(fatigueVersion=1, version=0, hub=cmd["hub"],
                        gold=gold, bag={}, members=members, rep={}, jobs=[],
                        travel=None))
            self.attach(user)
            require(not (self.files.root / (user["id"]+".json")).exists())
        else:
            user = self.load(cmd["id"])
            if op == "test":
                require(user["status"] == "active")
                return user
            require(op in ("edit", "delete") and cmd["version"] == user["state"]["version"], "목록을 새로고침하세요.")
            if op == "delete":
                import arena_store
                key = user["id"]
                files, league = arena_store.storage(self)
                pending = league["pending"]
                for challenger, match in list(pending.items()):
                    if key in (challenger, match["rival"]):
                        del pending[challenger]
                league["scores"].pop(key, None)
                if files.root.exists():
                    files.save("league", league)
                (self.files.root / (key + ".json")).unlink()
                for token, session in list(self.sessions.items()):
                    if session[0] == key:
                        del self.sessions[token]
                return dict(id=key)
        require(cmd["status"] in ("active", "disabled"))
        user["status"] = cmd["status"]
        if op == "edit" and "members" in cmd:
            self.edit_members(user, cmd["members"])
            for n, value in cmd.get("fatigue", {}).items():
                require(type(value) is int and n in user["state"]["members"])
                user["state"]["members"][n]["fatigue"] = fatigue.clamp(value)
        self.guild(user, cmd["name"])
        growth.initialize(user, growth.settings(self.game), time.time_ns()//1000000)
        self.save(user)
        return user

    def release_locked(self, user, items):
        changed = False
        for own in user["owned"].values():
            for group in own["equipmentSets"]:
                for slot, key in group["equipment"].items():
                    if key and items[key]["requiredCircle"] > own["growth"]["circle"]:
                        group["equipment"][slot] = ""
                        changed = True
        return changed

    def customize(self, user, changes):
        require(len(changes) == len(user["owned"]))
        remaining = Counter(user["items"])
        items = {i["id"]: i for i in self.game.read("items", [])}
        policy = EquipmentPolicy(self.game, items)
        definitions = self.attach(user)
        seen = set()
        for c in changes:
            name = c["name"]
            own = user["owned"][name]
            definition = definitions[name]
            single = policy.single(definition)
            require(name not in seen and own["instanceId"] == c["instanceId"])
            seen.add(name)
            stats = c["attributes"]
            require(set(stats) == set("str vit agi focus int wis".split())
                    and all(type(v) is int and 0 <= v <= 50 for v in stats.values()))
            growth.invest(own, stats, time.time_ns()//1000000, growth.settings(self.game))
            sets = []
            for group in c["equipmentSets"]:
                gear = group["equipment"]
                require(isinstance(gear, dict) and len(gear) <= 64)
                for slot, item in gear.items():
                    require(re.fullmatch(r"mainWeapon|subWeapon|top|bottom|accessory|special|backShield|extraWeapon\d+|modeWeapon_\w+", slot))
                    require(item == "" or item in user["items"], "소유하지 않은 장비입니다.")
                    if item:
                        require(items[item]["requiredCircle"] <= own["growth"]["circle"], "장비 요구 서클이 부족합니다.")
                        require(policy.allowed(definition, slot, items[item]), "직업 또는 착용 부위 제한입니다.")
                        if not single and slot in ("mainWeapon","subWeapon") and items[item].get("handType")=="twoHand":
                            require(gear.get("mainWeapon")==gear.get("subWeapon"), "양손 무기는 두 슬롯을 점유합니다.")
                counts = policy.quantities(gear, single)
                require(not (counts - Counter(user["items"])), "보유 수량이 부족합니다.")
                sets.append(dict(name=label(group["name"]), equipment=gear))
            active = c["activeEquipmentSet"]
            require(type(active) is int and 0 <= active < len(sets) <= 3)
            remaining.subtract(policy.quantities(sets[active]["equipment"], single))
            own.update(attributes=stats, equipmentSets=sets, activeEquipmentSet=active)
        require(all(n >= 0 for n in remaining.values()), "다른 캐릭터가 착용 중입니다.")

    def offers(self, hub):
        for seller in self.users():
            state = seller["state"]
            if seller["status"] != "active" or state["travel"] or state["hub"] != hub:
                continue
            for name, own in seller["owned"].items():
                sale = own.get("sale")
                if sale and sale["version"] == state["version"]:
                    yield seller, name, own

    def trade(self, buyer, cmd):
        state = buyer["state"]
        if cmd["op"] == "listMember":
            name, price = cmd["name"], cmd["price"]
            own = buyer["owned"][name]
            require(type(price) is int and 0 <= price <= 1000000000)
            if not price:
                own.pop("sale", None)
                return
            require(not any(any(s["equipment"].values()) for s in own["equipmentSets"]), "모든 장비를 해제하세요.")
            require(not any(not j["claimed"] and name in j["party"] for j in state["jobs"]))
            require(not any(a["status"] in ("ready","won") and own["instanceId"] in a["party"]
                            for a in buyer.get("dungeonRuns", [])))
            own["sale"] = dict(token=uuid.uuid4().hex, price=price, version=state["version"]+1)
            return
        import json
        for seller, name, own in self.offers(state["hub"]):
            if own["sale"]["token"] != cmd["token"]:
                continue
            price = own.pop("sale")["price"]
            require(name not in buyer["owned"] and state["gold"] >= price, "이미 보유 중이거나 잔액이 부족합니다.")
            state["gold"] -= price
            seller["state"]["gold"] += price
            buyer["owned"][name] = seller["owned"].pop(name)
            state["members"][name] = seller["state"]["members"].pop(name)
            seller["state"]["version"] += 1
            state["version"] += 1
            temp = self.files.root / "trade.tmp"
            temp.write_text(json.dumps([seller,buyer]),encoding="utf-8")
            temp.replace(self.files.root / "trade.pending")
            self.finish_trade()
            return
        require(False, "판매가 종료되었습니다.")

    def gear_offers(self, user, rows, equipment):
        state = user["state"]
        if state["travel"] or not any(r["type"] == "gearShop" and r["hub"] == state["hub"] for r in rows):
            return {}
        policy = EquipmentPolicy(self.game, equipment)
        reserved = Counter()
        definitions = self.attach(user)
        for name, own in user["owned"].items():
            single = policy.single(definitions[name])
            # Keep enough copies for each member's largest loadout, including inactive sets.
            needed = Counter()
            for group in own["equipmentSets"]:
                needed |= policy.quantities(group["equipment"], single)
            reserved.update(needed)
        offers = {}
        for key, item in equipment.items():
            circle = item["requiredCircle"]
            price = 20 * circle
            offers[key] = dict(name=item["name"], circle=circle, buy=price, sell=price//2,
                               available=max(0, user["items"].get(key, 0)-reserved[key]))
        return offers

    def play(self, key, cmd):
        user = self.load(key)
        require(user["status"] == "active" and cmd.get("userId") == key, "테스트 세션을 확인하세요.")
        content = self.game.read("regions", {})
        network = self.game.read("world-navigation", None)
        s = user["state"]
        rows = content["rows"]
        if network is not None:
            from navigation import player_rows, route_directory
            rows = player_rows(content, network, s)
        basic = dict(content.get("basicRest", {}))
        if not any(r["id"]==basic.get("street") and r["type"]=="lodging" for r in rows):
            basic["street"] = "fallback:street"
            rows = [*rows, dict(id=basic["street"], name="노숙", type="lodging", grade="1",
                                cost=0, seconds=480, fatigue=20, notes="")]
        now = time.time_ns() // 1000000
        op = cmd["op"]
        before = s["travel"]
        if op != "sync":
            require(cmd["revision"] == [content["version"], s["version"]], "변경 사항이 있습니다. 새로고침하세요.")
        if op == "previewStop":
            return cancellation_quote(s, cmd["id"], now)
        legacy = any("profile" not in c for c in user["owned"].values())
        if legacy:
            self.attach(user)
        config = growth.settings(self.game)
        legacy |= any("circle" not in o.get("growth",{}) for o in user["owned"].values())
        growth.initialize(user, config, now)
        equipment = {i["id"]:i for i in self.game.read("items", [])}
        legacy |= self.release_locked(user, equipment)
        if op == "dungeon":
            import dungeon_store
            return dungeon_store.play(self, user, cmd, now)
        if op == "arena":
            import arena_store
            return arena_store.play(self, user, rows, cmd, now)
        auction = any(r["type"] == "auction" and r["hub"] == s["hub"] for r in rows)
        if op in ("listMember","buyMember"):
            require(auction and not s["travel"])
            self.trade(user, cmd)
        elif op in ("buyGear", "sellGear"):
            item = cmd["item"]
            offer = self.gear_offers(user, rows, equipment).get(item)
            require(offer and any(r["type"] == "gearShop" and r["hub"] == s["hub"]
                                  and r["id"] == cmd["id"] for r in rows), "현재 거점의 장비상점을 확인하세요.")
            inventory = user["items"]
            if op == "buyGear":
                require(s["gold"] >= offer["buy"], "재화 부족")
                s["gold"] -= offer["buy"]
                inventory[item] = inventory.get(item, 0) + 1
            else:
                require(offer["available"], "장비 세트에 사용하지 않는 여분이 없습니다.")
                s["gold"] += offer["sell"]
                inventory[item] -= 1
                if not inventory[item]:
                    del inventory[item]
        elif op == "skills":
            self.select_skills(user, cmd)
        elif op == "customize":
            self.customize(user, cmd["changes"])
        else:
            require(op in ("sync","travel","buy","sell","start","hire","claim","resolve","cancel","stopJob","civic","deliver","purchaseEstate","deposit","withdrawVault"))
            if op == "travel":
                require(any(r["type"]=="route" and r["id"]==cmd["id"] for r in rows), "통행할 수 없는 경로입니다.")
            if op == "deposit" and cmd.get("asset") == "items":
                item = cmd["item"]
                require(not any(item in group["equipment"].values() for own in user["owned"].values()
                                for group in own["equipmentSets"]), "장비 세트에서 먼저 해제하세요.")
            workers = []
            if op == "start" and any(r["id"] == cmd["id"] and r["type"] in ("physical","mental") for r in rows):
                items = equipment
                for name, own in user["owned"].items():
                    sets = own["equipmentSets"]
                    gear = sets[own["activeEquipmentSet"]]["equipment"] if sets else {}
                    attrs = own["attributes"].copy()
                    for key, count in Counter(i for i in gear.values() if i).items():
                        item = items.get(key, {})
                        for stat, bonus in (item.get("statModifiers") or {}).items():
                            attrs[stat] = attrs.get(stat, 0) + bonus*(1 if item.get("handType")=="twoHand" else count)
                    workers.append(dict(name=name, attributes={k:max(0,v) for k,v in attrs.items()}))
            if op == "hire":
                previous_members = set(s["members"])
            apply_action(s, rows, cmd, now, characters=workers, owned_items=user["items"], legacy_xp=False, basic_rest=basic)
            if op in ("resolve", "claim", "stopJob"):
                job = next(j for j in s["jobs"] if j["id"] == cmd["id"])
                job["growth"] = growth.settle(user, job, cmd, now, config, growth.recommendation(rows,job["row"]["hub"]))
                reward = config["questMembers"].get(job["row"]["id"])
                if reward and job["row"]["type"] == "quest" and job["result"] in ("승리", "완료"):
                    name = reward["name"]
                    if name not in s["members"]:
                        s["members"][name] = dict(level=reward["level"], xp=0, hp=10000, mp=10000, fatigue=0)
                        self.attach(user)
                        growth.initialize(user, config, now)
                        recruit = user["owned"][name]
                        growth.invest(recruit, {**recruit["attributes"], **reward.get("attributes", {})}, now, config)
            if network is not None and (op != "sync" or (before and not s["travel"])):
                rows = player_rows(content, network, s) + [r for r in rows if r["id"]=="fallback:street"]
        definitions = self.attach(user)
        growth.initialize(user, config, now)
        starters = {}
        club = {r["character"] for r in rows if r["type"] == "club"}
        if club:
            policy = EquipmentPolicy(self.game, equipment)
            for base in self.game.read("characters", []):
                name = base["name"]
                if name not in club:
                    continue
                gear = policy.starter(base)
                counts = policy.quantities(gear, policy.single(base))
                starters[name] = [equipment[key]["name"] + (f" ×{count}" if count>1 else "")
                                  for key,count in counts.items()]
                if op == "hire" and name in s["members"] and name not in previous_members:
                    own = user["owned"][name]
                    own["equipmentSets"] = [dict(name="세트 1", equipment=gear)]
                    for key,count in counts.items():
                        user["items"][key] = user["items"].get(key, 0) + count
        recommended = growth.recommendation(rows,s["hub"])
        characters = []
        for name, own in user["owned"].items():
            sets = own["equipmentSets"]
            gear = sets[own["activeEquipmentSet"]]["equipment"] if sets else {}
            characters.append(dict(definitions[name], regionPercent=growth.region_rate(config,own["growth"]["circle"],recommended),
                                   fatigueRate=fatigue.band(s["members"][name])[1], growth=own["growth"], instanceId=own["instanceId"], attributes=own["attributes"],
                                   equipmentSets=sets, activeEquipmentSet=own["activeEquipmentSet"], equipment=gear))
        if op != "buyMember" and (legacy or op != "sync" or before != s["travel"]):
            user["last"] = stamp()
            self.save(user)
        catalog = equipment.values()
        stored = {i for v in s.get("vaults", {}).values() for i in v["items"]}
        vault_names = {i["id"]: i["name"] for i in catalog if i["id"] in stored}
        items = [i for i in catalog if i["id"] in user["items"]]
        market = [dict(name=n, mine=seller["id"]==key, level=o["growth"]["level"], **o["sale"])
                  for seller,n,o in self.offers(s["hub"])] if auction else []
        pools = {r["id"]:growth.combat_pool(r,config)+(config["questBonus"] if r["type"]=="quest" else 0)
                 for r in rows if r["type"] in ("quest","hunt")}
        return dict(gearOffers=self.gear_offers(user, rows, equipment), starters=starters, fatigueRules={r["id"]: fatigue.rule(r) for r in rows},
                    estateCost=fatigue.ESTATE_COST, fatigueBands=fatigue.BANDS, fatigueMax=fatigue.MAX, fatigueBlock=fatigue.BLOCK,
                    rows=rows, pools=pools, market=market, growthRates=config["hourly"], basicRest=basic, quests=available_quests(rows,s), routes=route_directory(content,network,s["hub"]) if network else [],
                    state=s, revision=[content["version"], s["version"]],
                    now=now, schema=SCHEMA, characters=characters, items=items, vaultNames=vault_names, counts=user["items"],
                    name=user["name"], guild=user["guild"], id=key)


class EquipmentPolicy:
    def __init__(self, game, items):
        self.items = items
        self.weapons = {r["key"]:r for r in game.read("categories", []) if r["type"] == "weapon"}
        self.skills = {s["id"]:s for s in game.read("skills", []) if s.get("slot") == "passive"}

    def trait(self, c, key):
        return any((self.skills.get(k, {}).get("battleTraits") or {}).get(key) for k in c.get("skillIds", []))

    def single(self, c):
        return (c.get("equipmentRules") or {}).get("twoHandSingleSlot") or self.trait(c,"twoHandSingleSlot")

    def quantities(self, gear, single):
        counts = Counter(i for i in gear.values() if i)
        main = gear.get("mainWeapon")
        if main and not single and main == gear.get("subWeapon") and self.items[main].get("handType") == "twoHand":
            counts[main] -= 1
        return counts

    def allowed(self, c, slot, item):
        if item["slot"] not in ("mainWeapon","subWeapon"):
            return item["slot"] == slot
        rules = c.get("equipmentRules") or {}
        key = item.get("weaponCategory")
        cat = self.weapons.get(key)
        if not cat:
            return False
        shield = key in ("shield","방패")
        if slot == "backShield":
            return shield and self.trait(c,"backShieldSlot")
        robot = rules.get("robotModeWeapons") or any(self.skills.get(k,{}).get("robotCycle") for k in c.get("skillIds",[]))
        if slot.startswith("modeWeapon_"):
            return robot and not shield and slot in ("modeWeapon_knight","modeWeapon_assassin","modeWeapon_destroyer","modeWeapon_support")
        if rules.get("allowedWeaponCategories") and key not in rules["allowedWeaponCategories"]:
            return False
        single = self.single(c)
        if re.fullmatch(r"extraWeapon\d+", slot):
            return 1 <= int(slot[11:]) <= rules.get("extraWeaponSlots",0) and (single or cat["handType"]=="oneHand")
        if robot or slot not in ("mainWeapon","subWeapon"):
            return False
        if cat["handType"] == "twoHand":
            return True
        return cat.get("slotType") != ("mainOnly" if slot=="subWeapon" else "subOnly")

    def starter(self, base):
        sets = base.get("equipmentSets") or []
        active = base.get("activeEquipmentSet",0)
        source = sets[active]["equipment"] if sets else base.get("equipment") or {}
        gear = {}
        for slot,key in source.items():
            item = self.items.get(key)
            if not item:
                continue
            if key.startswith("item_basic_"):
                item = self.items.get(item.get("baseItemId",key)+":c1")
            if item and item["requiredCircle"] == 1 and self.allowed(base,slot,item):
                gear[slot] = item["id"]
        return gear
