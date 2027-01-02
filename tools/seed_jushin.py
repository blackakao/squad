"""python -m tools.seed_jushin <handoff JSON or ZIP>. Append missing IDs only."""
import json
import re
import textwrap
import sys
import zipfile
from pathlib import Path
from dungeon_store import validate, validate_rewards

ROOT = Path(__file__).resolve().parents[1] / 'data'
# Normal HP per wave, boss HP, normal attack, boss attack, per-member clear XP
TUNING = {
    'hanseong': (175, 380, 5, 10, 10),
    'bamboo': (155, 390, 6, 11, 10),
    'bandit': (1300, 3600, 23, 50, 100),
    'taebaek': (17600, 55500, 65, 150, 240),
    'royal_tomb': (15700, 47000, 68, 155, 200),
    'cheonghaejin': (55500, 222000, 92, 245, 400),
    'sky_altar': (None, 84000, None, 350, 15),
}


# Circle, normal HP, boss HP and attack adjustments after growth scaling.
CIRCLE_TUNING = {
    'hanseong': (1, 3, 6, 1.5),
    'bamboo': (1, 3, 3, 1.5),
    'bandit': (1, 1, 1, 1),
    'taebaek': (3, 1, 1, .48),
    'royal_tomb': (2, 1, 1, .55),
    'cheonghaejin': (5, .88, .88, .8),
    'sky_altar': (5, .9, .9, .85),
}


def assign_circles(additions, root=ROOT):
    import growth
    from region_store import RegionStore
    stages = growth.settings(RegionStore(root))['circles']
    monsters = {m['id']: m for m in additions['monsters']}
    goods = {r['id']: r for r in additions['regions']}
    for d in additions['dungeons']:
        key = d['id'].removeprefix('dungeon_jushin_')
        if key not in CIRCLE_TUNING or d.get('circle'):
            continue
        circle, normal, boss, power = CIRCLE_TUNING[key]
        d['circle'] = circle
        stage = stages[circle-1]
        ratio = stage['percent']/100
        for reward in d['rewards']['goods']:
            goods[reward['id']]['circle'] = circle
        for mid in {p['id'] for w in d['waves'] for p in w['packs']}:
            m = monsters[mid]
            m.update(circle=circle, level=stage['level'])
            m['hp'] = max(1, round(m['hp']*ratio*(normal if m['rank']=='normal' else boss)))
            for stat in ('atk','magic'):
                m[stat] = max(1, round(m[stat]*ratio*power))
            for stat in ('defense','resistance'):
                m[stat] = round(m[stat]*ratio)


def coef(field, value):
    return [dict(type='calculated', field=field, calc='percent', value=value)]


def hit(value, magic=False, area=0, wide=False):
    return dict(type='deal_damage', target='enemy', damageType='magic' if magic else 'physical',
                coefficients=coef('magic' if magic else 'atk', value), area=area,
                battlefieldArea=wide, rangeMode='custom', rangeValue=100 if wide else 7 if magic else 3)


def buff(mode, value, stat='atk', target='ally', duration=5, area=5, **extra):
    return dict(type='add_buff', target=target, duration=duration, area=area, rangeMode='custom',
                rangeValue=12, allowSelfTarget=False, effect=dict(mode=mode, stat=stat, value=value,
                polarity='harmful' if target=='enemy' else 'beneficial', **extra))


def patterns():
    guard = buff('flat', 12, 'defense')
    rally = buff('percent', 18)
    haste = buff('attack_rate_percent', 18, 'attackSpeed')
    return {
        'hanseong_boaster': ('허세 가득한 고함', 9, [buff('percent', 10)]),
        'hanseong_enforcer': ('내려치기와 연타', 7, [hit(140), hit(55), hit(55)]),
        'hanseong_chief': ('주먹과 돌려차기', 6, [hit(85), hit(175)]),
        'bamboo_leaf': ('잎새 연타', 5, [hit(70), hit(70)]),
        'bamboo_broom': ('빗자루 장난', 7, [buff('attack_rate_percent', -12, 'attackSpeed', 'enemy', 2, 0)]),
        'bamboo_little_boss': ('그림자 방망이와 도깨비불', 6, [hit(120), hit(95, True)]),
        'bandit_shield': ('산채 엄호', 8, [guard]),
        'bandit_horn': ('진격 나팔', 9, [haste]),
        'bandit_deputy': ('선봉의 외침', 8, [hit(155), rally]),
        'bandit_chief': ('대도끼 강타', 6, [hit(240)]),
        'taebaek_cold_lantern': ('한기 파동', 7, [hit(85, True, 4)]),
        'taebaek_keeper': ('혼불 치유', 8, [dict(type='heal', target='ally', healResource='HP',
            rangeMode='custom', rangeValue=10, area=4, coefficients=coef('magic', 240))]),
        'taebaek_seal_guard': ('봉인석 강타', 7, [hit(230)]),
        'taebaek_crying_wraith': ('통곡', 10, [buff('received_healing_percent', 65, target='enemy', duration=4, area=7)]),
        'taebaek_soul_devourer': ('흡혼', 6, [hit(210, True), dict(type='heal', target='self',
            healResource='HP', coefficients=coef('previousActualDamage', 80))]),
        'taebaek_ancient_wraith': ('천년 한기', 9, [hit(105, True, wide=True),
            buff('attack_rate_percent', -4, 'attackSpeed', 'enemy', 25, 12, maxStacks=5, stackMode='stack')]),
        'royal_tomb_shield': ('왕릉 방패진', 8, [guard]),
        'royal_tomb_priest': ('수호 결계', 9, [buff('barrier', 380, area=0, barrierMode='fixed')]),
        'royal_tomb_gatekeeper': ('방패 반격', 4, [hit(180)]),
        'royal_tomb_archer_chief': ('집중 화살비', 7, [hit(150), hit(95, area=5)]),
        'royal_tomb_armored_warrior': ('전열 휩쓸기', 7, [hit(170, area=3)]),
        'royal_tomb_guardian': ('수호 검진', 8, [hit(220), guard]),
        'cheonghaejin_lancer': ('연속 찌르기', 6, [hit(100), hit(100)]),
        'cheonghaejin_anchor_armor': ('닻 내려찍기', 8, [hit(185)]),
        'cheonghaejin_drummer': ('군고', 9, [rally, haste]),
        'cheonghaejin_wave_spirit': ('망령 파도', 10, [hit(75, True, wide=True)]),
        'cheonghaejin_watch_chief': ('집중 사격 명령', 8, [dict(hit(125, area=5), rangeValue=7), rally]),
        'cheonghaejin_anchor_guard': ('거대 닻 충격', 8, [hit(185), hit(105, area=3)]),
        'cheonghaejin_deputy': ('군고 연격', 9, [hit(140, True, area=5), haste]),
        'cheonghaejin_sea_king': ('해상왕의 함대 일제사격', 10, [hit(190), hit(115, True, wide=True), rally]),
        'sky_altar_cheonrin': ('천린의 천벌', 9, [hit(190), hit(115, True, wide=True)]),
        'sky_altar_thunder_avatar': ('뇌광 폭풍', 7, [hit(140, True, wide=True)]),
        'sky_altar_mist_avatar': ('운무의 가호', 9, [buff('barrier', 2800, area=0, barrierMode='fixed')]),
    }


def build(data, region):
    monsters, skills, goods, dungeons = [], [], [], []
    for tier, label in dict(basic='기초', intermediate='중급', advanced='고급', supreme='최상급').items():
        goods.append(dict(type='goodsCategory', id='jushin_'+tier, name='쥬신 던전 · '+label, description='던전 획득 소재'))
    for r in data['resources']:
        source = next(a['name'] for a in data['dungeons'] if a['id']==r['source_dungeon_id'])
        goods.append(dict(type='goods', id=r['id'], category='jushin_'+r['resource_tier_id'], name=r['name'],
                          description=source+' 공략 소재'))
    names = {r['id']:r['name'] for r in data['resources']}
    for a in data['dungeons']:
        budget, boss_hp, attack, heavy, xp = TUNING[a['id'].removeprefix('dungeon_jushin_')]
        waves = []
        for w in a['waves']:
            packs = [dict(id=e['monster_id'], count=e['count'], formation=e['formation_hint']) for e in w['enemies']]
            waves.append(dict(id=w['id'], order=w['number'], dungeonId=a['id'], description=w['stage_name'],
                              packs=packs, kind=w['kind'], goal=w['duration_goal_seconds']))
        assert [w['order'] for w in waves] == list(range(1, a['wave_count']+1))
        assert [w['order'] for w in waves if w['kind']!='normal'] == a['boss_wave_numbers']
        normals = [sum(p['count'] for p in w['packs']) for w in waves if w['kind']=='normal']
        pool = [dict(id=r['resource_id'], name=names[r['resource_id']], kinds=r['eligible_wave_kinds'], chance=100,
                     quantity=2 if a['party_capacity']>1 and 'normal' in r['eligible_wave_kinds'] else 1)
                for r in a['reward_design']['resource_pool']]
        dungeons.append(dict(id=a['id'], name=a['name'], region=region, difficulty=a['difficulty'],
            intro=a['source_description'], description=a['description'],
            completion=a['completion_narrative'], limit=a['party_capacity'], days=a['reset_days'],
            test=False, active=True, waves=waves, rewards=dict(xp=xp, goods=pool), created=1798671600000, updated=1798671600000))
        for m in data['monsters']:
            if m['dungeon_id'] != a['id']:
                continue
            name = m['id'].removeprefix('monster_jushin_')
            boss = m['rank']=='boss'
            final = boss and any(p['id']==m['id'] for p in waves[-1]['packs'])
            role = m['combat_role'].removeprefix('boss_')
            ranged = role in ('magic','ranged','support','aoe')
            tank = role=='tank' or name.endswith(('statue','armor','stone_beast','armored_warrior'))
            magic = m['damage_type_hint']=='magic'
            hp = boss_hp if boss else budget * len(normals)/sum(normals)
            power = heavy if boss else attack
            slow = tank or name in ('hanseong_club','bamboo_stone')
            ids = []
            spec = patterns().get(name)
            if spec:
                label, cd, actions = spec
                sid = 'skill_jushin_'+name
                ids.append(sid)
                for i, action in enumerate(actions):
                    if 'effect' in action:
                        action['effect'].update(id=sid+'_'+str(i), name=label)
                passive = name=='royal_tomb_gatekeeper'
                skills.append(dict(id=sid, name=label, className='쥬신 몬스터', description=m['combat_pattern'],
                    slot='passive' if passive else 'active', cooldown=cd, castTime=0 if passive else .35,
                    resourceCosts=[dict(resource='MP',mode='fixed',value=4)], actions=actions,
                    **(dict(passiveTrigger=dict(event='damaged',chance=100)) if passive else {})))
            atk = round(power*(.55 if role=='support' or name.endswith('_shield') else 1.35 if slow else 1))
            monsters.append(dict(id=m['id'], label=m['name'], combatRole=m['combat_role'], rank='final' if final else m['rank'], test=False,
                hp=round(hp*(1.16 if tank else .83 if ranged else .7 if role=='swarm' else 1)),
                mp=500 if boss else 150, st=500 if boss else 150, bp=0, atk=atk, magic=atk if magic or boss else max(1,atk//2),
                speed=.85 if slow else 1.25, attackSpeed=1.65 if slow else .8 if name.endswith(('brawler','leaf')) else 1.1,
                castSpeed=.45, defense=25 if tank else 10 if boss else 4, resistance=12 if magic else 5,
                attackRange=6 if ranged else 2 if name.endswith(('lancer','spearman','deputy')) else 1,
                attackType='magic' if magic else 'physical', role='tank' if tank else 'ranged' if ranged else 'melee',
                skillIds=ids, skillSelections={}, portrait='', appearanceHint=m['appearance_hint'], pattern=m['combat_pattern']))
    assert (len(dungeons),len(monsters),len(goods),sum(len(a['waves']) for a in dungeons))==(7,48,25,125)
    assert len(skills)==33 and {s['id'] for s in skills}=={sid for m in monsters for sid in m['skillIds']}
    for dungeon in dungeons:
        validate_rewards(dungeon, goods)
        assert all(p['formation'] in ('front','middle','back') for w in dungeon['waves'] for p in w['packs'])
    validate(dungeons, monsters)
    return dict(monsters=monsters,skills=skills,regions=goods,dungeons=dungeons)


def seed(data, root=ROOT):
    regions = json.loads((root/'regions.json').read_text(encoding='utf8'))
    region, = [r['id'] for r in regions['rows'] if r['type']=='region' and r['name']=='쥬신']
    additions = build(data, region)
    assign_circles(additions, root)
    append_missing(additions, root, regions)


def append_missing(additions, root, regions):
    writes = {}
    for table, rows in additions.items():
        path = root/(table+'.json')
        text = path.read_text(encoding='utf8')
        existing = regions['rows'] if table=='regions' else json.loads(text)
        index = {r['id']:r for r in existing}
        if len({r['id'] for r in rows}) != len(rows):
            raise ValueError('인계 데이터 ID 중복: '+table)
        for r in rows:
            old = index.get(r['id'])
            if old and old.get('label',old.get('name')) != r.get('label',r.get('name')):
                raise ValueError('ID 충돌: '+r['id'])
        new = [r for r in rows if r['id'] not in index]
        if not new:
            continue
        # Insert just before the array terminator, without reformatting old rows.
        start = text.index('[')
        indent = ''
        if table=='regions':
            start = re.search(r'"rows"\s*:\s*(?=\[)', text).end()
            indent = '  '
        original, end = json.JSONDecoder().raw_decode(text, start)
        assert original == existing
        body = json.dumps(new, ensure_ascii=False, indent=2)[2:-2]
        output = (text[:end-1].rstrip() + (',' if existing else '') + '\n' +
                  textwrap.indent(body, indent) + '\n' + indent + text[end-1:])
        if table=='regions':
            output = re.sub(r'("version"\s*:\s*)\d+', lambda m: m[1]+str(regions['version']+1), output, count=1)
            regions.update(rows=existing+new, version=regions['version']+1)
        assert json.loads(output) == (regions if table=='regions' else existing+new)
        writes[path] = output
    for path, text in writes.items():
        path.write_text(text,encoding='utf8')
    print('updated:', [p.name for p in writes])


if __name__=='__main__':
    source = Path(sys.argv[1])
    if source.suffix=='.zip':
        with zipfile.ZipFile(source) as archive:
            package=json.loads(archive.read('jushin_dungeon_data.json'))
    else:
        package=json.loads(source.read_bytes())
    seed(package)
