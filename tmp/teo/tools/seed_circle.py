"""python -m tools.seed_circle <handoff.zip|data.json> [--preview]"""
import json
import sys
import zipfile
from pathlib import Path

import growth
from region_store import RegionStore
from dungeon_store import validate, validate_rewards
from tools.seed_jushin import ROOT, TUNING, hit, buff, coef, append_missing


def build(data, root=ROOT):
    game = RegionStore(root)
    regions = game.read('regions', {})
    region, = [r['id'] for r in regions['rows'] if r['type']=='region' and r['name']=='쥬신']
    config = growth.settings(game)
    resources = {r['id']: r for r in data['resources']}
    goods = [dict(type='goods', id=r['id'], name=r['name'], circle=r['circle'],
                  category='jushin_'+r['resource_tier_id'], description=str(r['circle'])+'서클 · '+r['category'])
             for r in resources.values()]
    skills, monsters, dungeons = [], [], []

    def ability(owner, name, actions, cd=6, cast=.25):
        sid = 'skill_'+owner
        for i, action in enumerate(actions):
            if 'effect' in action:
                action['effect'].update(id=sid+'_'+str(i), name=name)
        skills.append(dict(id=sid, name=name, className='쥬신 몬스터', description=name,
                           slot='active', cooldown=cd, castTime=cast, actions=actions,
                           resourceCosts=[dict(resource='MP',mode='fixed',value=4)]))
        return [sid]

    for source in data['dungeons']:
        key, limit, circle = source['id'], source['party_capacity'], source['circle']
        policy = config['circles'][circle-1]
        scale = policy['percent']/100
        budget, boss_hp, attack, heavy, xp = TUNING[{1:'bamboo',3:'bandit',5:'taebaek'}[limit]]
        waves = [dict(id=w['id'], order=w['number'], dungeonId=key, description=w['stage_name'],
                      stage=w['stage_id'], kind=w['kind'], goal=w['duration_goal_seconds'],
                      packs=[dict(id=e['monster_id'], count=e['count'], formation=e['formation_hint'])
                             for e in w['enemies']]) for w in source['waves']]
        assert [w['order'] for w in waves]==list(range(1,source['wave_count']+1))
        assert [w['order'] for w in waves if w['kind']!='normal']==source['boss_wave_numbers']
        pool = [dict(id=r['resource_id'], name=resources[r['resource_id']]['name'],
                     kinds=r['eligible_wave_kinds'], chance=100,
                     quantity=2 if limit>1 and 'normal' in r['eligible_wave_kinds'] else 1)
                for r in source['reward_design']['resource_pool']]
        d = dict(id=key, name=source['name'], region=region, circle=circle, limit=limit,
                 days=source['reset_days'], waves=waves, difficulty='medium' if limit==5 else 'easy',
                 description=source['description'], completion=source['story']['completion'],
                 active=True, test=False, created=1798848000000, updated=1798848000000,
                 rewards=dict(xp=xp, goods=pool))
        dungeons.append(d)
        if source['ally_npc_ids']:
            npc, = data['ally_npcs']
            assert source['ally_npc_ids']==[npc['id']]
            d.update(story=source['story'], questItem=data['quest_items'][0],
                     ally=dict(id=npc['id'], label=npc['name'], circle=circle, role='ranged',
                               hp=round(1000*scale), mp=150, st=150, atk=round(25*scale), magic=5,
                               speed=1, attackSpeed=1.3, castSpeed=.45, defense=4, resistance=5,
                               attackRange=6, attackType='physical', portrait='',
                               skillIds=ability(npc['id'],'탈출 독려',[buff('attack_rate_percent',8,'attackSpeed',duration=3)],10)))
        counts=[sum(p['count'] for p in w['packs']) for w in waves if w['kind']=='normal']
        for m in data['monsters']:
            if m['dungeon_id']!=key:
                continue
            name, mid = m['name'], m['id']
            boss=m['rank']=='boss'
            magic=m['primary_damage_type']=='magic'
            fixed=m['movement']['position_locked']
            contact=key.endswith('melee_lab')
            role=m['combat_role'].removeprefix('boss_')
            interval={'rapid':.55,'heavy':2.3}.get(m['cadence_profile'],
                     .75 if name in ('떠도는 단검','날쌘 반달곰','톱니주먹 목인') else
                     1.65 if role=='tank' or name in ('잠에서 깬 반달곰','대형 방망이목인') else 1.1)
            hp=(boss_hp if boss else budget*len(counts)/sum(counts))*scale
            power=(heavy if boss else attack)*scale*interval/1.1
            if limit==1:
                hp*=4
                power*=.85
            if limit==5:
                power*=.6
                if boss:
                    hp*=1.06
            atk=max(1,round(power))
            actions=[hit(155 if boss else 125,magic,3 if role=='aoe' else 0)]
            if name in ('회전 쌍검','대숲의 백절검','해태 알파버전'):
                actions=[hit(70),hit(70)]+([hit(120)] if boss else [])
            if name in ('울리는 방울귀','무당원혼'):
                actions.append(buff('attack_rate_percent',-8,'attackSpeed','enemy',2,0))
            if name=='찢긴 오방기령':
                actions=[buff('percent',10,'magic')]
            if name=='식탐 반달곰':
                actions.append(dict(type='heal',target='self',healResource='HP',coefficients=coef('atk',80)))
            if name=='진주 궁녀':
                actions=[buff('barrier',round(380*scale),area=0,barrierMode='fixed')]
            if name in ('대형 수문목인','먹보대장 반달곰'):
                actions.append(dict(type='move',target='enemy',moveType='Knockback',moveDistance=1,
                                    contactRange=contact,rangeMode='custom',rangeValue=1))
            if name in ('별주부','궁문 집게대장','간지기 문어내관'):
                actions.append(buff('flat',10,'defense','self',3,0))
                if name!='궁문 집게대장':
                    actions.append(hit(70,True,3))
            for action in actions:
                if action['type']=='deal_damage':
                    action.update(rangeValue=16 if fixed else 7 if magic else 1,contactRange=contact)
            ids=ability(mid,{'해태 알파버전':'뿔받기 · 앞발 · 몸통 충돌','별주부':'등껍질 돌진과 물결'}.get(name,name+' 특기'),
                        actions, 8 if interval>2 else 5, 1 if interval>2 else 0 if contact else .2)
            monsters.append(dict(id=mid,label=name,circle=circle,level=policy['level'],test=False,
                rank='final' if mid in source['final_boss_ids'] else m['rank'], combatRole=m['combat_role'],
                role='ranged' if magic else 'tank' if role=='tank' else 'melee',
                hp=max(1,round(hp*(1.16 if role=='tank' else 1))),mp=500 if boss else 150,
                st=500 if boss else 150,bp=0,atk=atk,magic=atk,speed=1.25,attackSpeed=interval,
                castSpeed=.45,defense=round((25 if role=='tank' else 10 if boss else 4)*scale),
                resistance=round((12 if magic else 5)*scale),attackRange=16 if fixed else 6 if magic else 1,
                attackType='magic' if magic else 'physical',skillIds=ids,portrait='',
                appearanceHint=('나무 프레임 · 나무 톱니 · 부적 회로 · ' if fixed else '')+m['body_form'],pattern=m['combat_pattern'],
                combatRules=dict(locked=fixed,contact=contact,charge=name in ('목제 멧돼지','해태 알파버전'),
                                 damage=None if m['primary_damage_type']=='mixed' else m['primary_damage_type'])))
    assert (len(dungeons),len(monsters),len(goods),sum(len(d['waves']) for d in dungeons))==(6,38,18,72)
    assert sum(m['rank']=='normal' for m in monsters)==28
    assert len({s['id'] for s in skills})==39
    by_id={m['id']:m for m in monsters}
    assert {p['id'] for d in dungeons for w in d['waves'] for p in w['packs']}==set(by_id)
    for d in dungeons:
        assert d['days']=={1:1,3:3,5:7}[d['limit']]
        assert all(resources[r['id']]['circle']==d['circle'] for r in d['rewards']['goods'])
        assert any(by_id[p['id']]['rank']=='final' for p in d['waves'][-1]['packs'])
        for w in d['waves']:
            for p in w['packs']:
                m=by_id[p['id']]
                assert m['circle']==d['circle']
                if d['id'].endswith('magic_lab'):
                    assert m['combatRules']['locked'] and (m['attackSpeed']<1)==(w['order']<=5)
                if d['id'].endswith('melee_lab'):
                    assert m['appearanceHint']==['small_wooden_humanoid','large_wooden_humanoid','wooden_beast'][(w['order']-1)//5]
    validate(dungeons,monsters)
    for d in dungeons:
        validate_rewards(d,goods)
    return dict(dungeons=dungeons,monsters=monsters,skills=skills,regions=goods),regions


if __name__=='__main__':
    path=Path(sys.argv[1])
    if path.suffix=='.zip':
        with zipfile.ZipFile(path) as archive:
            data=json.loads(archive.read('jushin_circle_dungeons_data.json'))
    else:
        data=json.loads(path.read_bytes())
    additions,regions=build(data)
    if '--preview' in sys.argv:
        print(json.dumps(dict(**additions,config=growth.settings(RegionStore(ROOT))),ensure_ascii=False))
    else:
        append_missing(additions,ROOT,regions)
