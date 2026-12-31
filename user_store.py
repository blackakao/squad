"""Local alpha: each recruit retains its class profile and its own loadout."""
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

    def load(self, key):
        require(re.fullmatch("[a-f0-9]{32}", key))
        user = self.files.read(key, None)
        require(user and user["id"] == key)
        # Legacy accounts may have a separate guild name or no guild yet.
        user["guild"] = user["name"]
        user["guildId"] = user.get("guildId") or key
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
                elif own["attributes"] == base.get("attributes") and own["attributes"] != zero:
                    # Old saves copied the developer allocation and had no investment flag.
                    own["legacyAttributes"] = own["attributes"]
                    own["attributes"] = zero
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
                state["members"][name] = dict(hp=10000, mp=10000, fatigue=100, xp=0)
        self.attach(user)

    def manage(self, cmd):
        content = self.game.read("regions", {})
        rows = content["rows"]
        op = cmd["op"]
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
                    members[name] = dict(hp=10000, mp=10000, fatigue=100, xp=0)
                gold = random.randint(100, 10000)
                cmd = dict(name=self.random_guild_name(), status="active", hub=random.choice(hubs))
            require(cmd["hub"] in hubs, "초기 거점을 확인하세요.")
            user = dict(id=key, created=stamp(), last=None, guildId=key,
                        owned={}, items={}, state=dict(version=0, hub=cmd["hub"],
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
        self.guild(user, cmd["name"])
        self.save(user)
        return user

    def customize(self, user, changes):
        require(len(changes) == len(user["owned"]))
        remaining = Counter(user["items"])
        items = {i["id"]: i for i in self.game.read("items", [])}
        weapons = {r["key"]: r for r in self.game.read("categories", []) if r["type"] == "weapon"}
        definitions = self.attach(user)
        single_slot = {s["id"] for s in self.game.read("skills", [])
                       if s.get("slot") == "passive" and (s.get("battleTraits") or {}).get("twoHandSingleSlot")}

        def quantities(gear, single):
            counts = Counter(i for i in gear.values() if i)
            main = gear.get("mainWeapon")
            if not single and main and main == gear.get("subWeapon"):
                category = weapons.get(items[main].get("weaponCategory"), {})
                if category.get("handType") == "twoHand":
                    counts[main] -= 1
            return counts

        seen = set()
        for c in changes:
            name = c["name"]
            own = user["owned"][name]
            definition = definitions[name]
            rules = definition.get("equipmentRules") or {}
            single = rules.get("twoHandSingleSlot") or single_slot.intersection(definition.get("skillIds", []))
            require(name not in seen and own["instanceId"] == c["instanceId"])
            seen.add(name)
            stats = c["attributes"]
            require(set(stats) == set("str vit agi focus int wis".split())
                    and all(type(v) is int and v in range(0, 51, 10) for v in stats.values())
                    and sum(stats.values()) <= 150)
            sets = []
            for group in c["equipmentSets"]:
                gear = group["equipment"]
                require(isinstance(gear, dict) and len(gear) <= 64)
                for slot, item in gear.items():
                    require(re.fullmatch(r"mainWeapon|subWeapon|top|bottom|accessory|special|backShield|extraWeapon\d+|modeWeapon_\w+", slot))
                    require(item == "" or item in user["items"], "소유하지 않은 장비입니다.")
                    if item:
                        if slot.startswith("extraWeapon"):
                            require(1 <= int(slot[11:]) <= rules.get("extraWeaponSlots", 0))
                        target = items[item]["slot"]
                        weapon = target in ("mainWeapon", "subWeapon")
                        category = items[item].get("weaponCategory")
                        if slot == "backShield":
                            require(category in ("shield", "방패"))
                        elif weapon and rules.get("allowedWeaponCategories") and not slot.startswith("modeWeapon_"):
                            require(category in rules["allowedWeaponCategories"])
                        require((weapon and slot not in ("top","bottom","accessory","special"))
                                or slot == target, "장비 부위가 다릅니다.")
                counts = quantities(gear, single)
                require(not (counts - Counter(user["items"])), "보유 수량이 부족합니다.")
                sets.append(dict(name=label(group["name"]), equipment=gear))
            active = c["activeEquipmentSet"]
            require(type(active) is int and 0 <= active < len(sets) <= 3)
            remaining.subtract(quantities(sets[active]["equipment"], single))
            own.update(attributes=stats, equipmentSets=sets, activeEquipmentSet=active)
        require(all(n >= 0 for n in remaining.values()), "다른 캐릭터가 착용 중입니다.")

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
        if op == "dungeon":
            import dungeon_store
            return dungeon_store.play(self, user, cmd, now)
        if op == "arena":
            import arena_store
            return arena_store.play(self, user, rows, cmd, now)
        if op == "skills":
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
            workers = (dict(name=name, attributes=own["attributes"]) for name, own in user["owned"].items())
            apply_action(s, rows, cmd, now, characters=workers, owned_items=user["items"], basic_rest=content.get("basicRest"))
            if network is not None and (op != "sync" or (before and not s["travel"])):
                rows = player_rows(content, network, s)
        definitions = self.attach(user)
        characters = []
        for name, own in user["owned"].items():
            sets = own["equipmentSets"]
            gear = sets[own["activeEquipmentSet"]]["equipment"] if sets else {}
            characters.append(dict(definitions[name], instanceId=own["instanceId"], attributes=own["attributes"],
                                   equipmentSets=sets, activeEquipmentSet=own["activeEquipmentSet"], equipment=gear))
        if legacy or op != "sync" or before != s["travel"]:
            user["last"] = stamp()
            self.save(user)
        catalog = self.game.read("items", [])
        stored = {i for v in s.get("vaults", {}).values() for i in v["items"]}
        vault_names = {i["id"]: i["name"] for i in catalog if i["id"] in stored}
        items = [i for i in catalog if i["id"] in user["items"]]
        return dict(rows=rows, basicRest=content.get("basicRest", {}), quests=available_quests(rows,s), routes=route_directory(content,network,s["hub"]) if network else [],
                    state=s, revision=[content["version"], s["version"]],
                    now=now, schema=SCHEMA, characters=characters, items=items, vaultNames=vault_names, counts=user["items"],
                    name=user["name"], guild=user["guild"], id=key)
