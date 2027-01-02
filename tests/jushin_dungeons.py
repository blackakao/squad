"""python -B tests/jushin_dungeons.py: isolated HTTP transitions, not a combat simulator."""
import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from http.cookiejar import CookieJar
from pathlib import Path

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root))
import dungeon_store
import region_store


def read(name):
    return json.loads((root / 'data' / (name + '.json')).read_bytes())


def check(url, data):
    browser = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(CookieJar()))

    def call(path, body=None):
        request = urllib.request.Request(url+'/api/'+path, None if body is None else json.dumps(body).encode(),
                                         {'Content-Type': 'application/json'})
        with browser.open(request, timeout=10) as response:
            return json.load(response)

    for _ in range(60):
        try:
            assert not call('mode')['player']
            break
        except urllib.error.URLError:
            time.sleep(.1)
    rows = read('regions')['rows']
    catalogs = {k: read(k+'s') for k in ('character','monster','dungeon')}
    region_store.validate(rows, read('region-progress'), catalogs)
    definitions = [d for d in call('dungeon', dict(op='list')) if d['id'].startswith('dungeon_jushin_')]
    monsters = [m for m in catalogs['monster'] if m['id'].startswith('monster_jushin_')]
    skills = {s['id'] for s in read('skills') if s['id'].startswith('skill_jushin_')}
    assert len(monsters)==86 and len(skills)==33 and skills=={s for m in monsters if not m['id'].startswith('monster_jushin_circle_') for s in m['skillIds']}
    all_skills={s['id'] for s in read('skills')}
    assert all(s in all_skills for m in monsters for s in m['skillIds'])
    assigned = dict(hanseong=1, bamboo=1, bandit=1, royal_tomb=2, taebaek=3, cheonghaejin=5, sky_altar=5)
    monster_circles = {m['id']:m['circle'] for m in monsters}
    goods_circles = {r['id']:r.get('circle') for r in rows if r['type']=='goods'}
    for d in definitions:
        key = d['id'].removeprefix('dungeon_jushin_')
        if key in assigned:
            assert d['circle']==assigned[key]
        assert all(monster_circles[p['id']]==d['circle'] for w in d['waves'] for p in w['packs'])
        assert all(goods_circles[g['id']]==d['circle'] for g in d['rewards']['goods'])
    assert len(definitions)==13 and sum(len(d['waves']) for d in definitions)==197
    assert len({r['id'] for r in rows if r['id'].startswith('resource_jushin_')})==39
    dungeon_store.validate(definitions, monsters)
    ranks = {m['id']:m['rank'] for m in monsters}
    positions = dict(hanseong=[6,12], bamboo=[10], bandit=[9,18], taebaek=[6,12,18,24],
                     royal_tomb=[5,10,15,20], cheonghaejin=[10,20,30,40], sky_altar=[1])
    positions.update(circle_old_shrine=[10],circle_silent_blade_grove=[10],circle_jiri_bear_cave=[12],
                     circle_puppet_magic_lab=[5,10],circle_puppet_melee_lab=[10,15],circle_byeoljubu_palace=[5,10,15])
    hub = next(r['id'] for r in rows if r['type']=='hub' and r['name']=='한성')
    account = call('users', dict(op='create', name='쥬신검증', status='active', hub=hub))
    uid = account['id']
    names = [c['name'] for c in catalogs['character'][:10]]
    for i, name in enumerate(names):
        account['state']['members'][name] = dict(hp=8700, mp=4300, st=6200, fatigue=0, xp=0)
        account['owned'][name] = dict(instanceId=str(i), equipmentSets=[], activeEquipmentSet=0, attributes={})
    (data/'users'/(uid+'.json')).write_text(json.dumps(account),encoding='utf8')
    call('users',dict(op='test',id=uid))
    expected = {}
    xp = [0]*10
    for d in definitions:
        key = d['id'].removeprefix('dungeon_jushin_')
        assert [i for i,w in enumerate(d['waves'],1) if any(ranks[p['id']]!='normal' for p in w['packs'])]==positions[key]
        assert len(d['waves'])==positions[key][-1]
        assert d['days']=={1:1,3:3,5:7,10:7}[d['limit']]
        if key=='sky_altar':
            packs = d['waves'][0]['packs']
            assert len(packs)==3 and all(p['count']==1 and ranks[p['id']]!='normal' for p in packs)
        # Model resting between attempts, without modifying the project saves.
        path=data/'users'/(uid+'.json')
        saved=json.loads(path.read_bytes())
        for member in saved['state']['members'].values():
            member['fatigue']=0
        path.write_text(json.dumps(saved),encoding='utf8')
        rev = call('play',dict(op='sync',userId=uid))['revision']

        def step(action, **args):
            response = call('play',dict(op='dungeon',action=action,id=d['id'],userId=uid,revision=rev,**args))
            rev[1] = response['version']
            return next(a for a in response['runs'] if a['dungeonId']==d['id'])

        party = [str(i) for i in range(d['limit'])]
        run = step('enter',party=party)
        assert run['entryVitals']['0']==dict(hp=8700,mp=4300,st=6200)
        for i,w in enumerate(d['waves'],1):
            assert w['order']==i==run['current']
            args = dict(attempt=run['id'],wave=i)
            allies = [dict(instanceId=p,name=names[int(p)],hp=123 if p=='0' else 0,mp=2,st=4) for p in party]
            if d.get('ally'):
                allies.append(dict(instanceId=run['allyId'],name=d['ally']['label'],hp=0,mp=2,alive=False))
            enemies = [dict(name=p['id']) for p in w['packs'] for _ in range(p['count'])]
            run = step('result',result='승리',allies=allies,enemies=enemies,**args)
            if d.get('ally'):
                assert run['flags']==dict(liver_recovered=i>=10,escaped_to_land=i==15)
                assert len(run['storyEvents'])==int(i>=10)+int(i==15)
                if i in (10,15):
                    assert step('list')['storyEvents']==run['storyEvents']
                    try:
                        step('result',result='승리',allies=allies,enemies=enemies,**args)
                    except urllib.error.HTTPError as error:
                        assert error.code==400
                    else:
                        raise AssertionError('duplicate result')
            if i<len(d['waves']):
                assert run['status']=='won' and 'reward' not in run
                run = step('next',**args)
                assert run['results'][-1]['allies']==allies
        assert run['status']=='clear' and run['nextAt']-run['clearedAt']==d['days']*86400000
        assert step('list')['reward']==run['reward']
        for item in d['rewards']['goods']:
            expected[item['id']]=item['quantity']
        assert len(run['growth'])==len(party)
        for event in run['growth']:
            xp[names.index(event['name'])]+=event['xp']
        state=call('play',dict(op='sync',userId=uid))['state']
        assert state['bag']==expected and [state['members'][name]['xp'] for name in names]==xp
    print('13 dungeons, 197 transitions, 86 monsters, 39 goods, party XP and cooldowns OK')


if __name__=='__main__':
    with tempfile.TemporaryDirectory() as tmp:
        data=Path(tmp)/'data'
        data.mkdir()
        for src in root.glob('*.py'):
            shutil.copy(src,tmp)
        for name in ('regions','monsters','dungeons','characters','items','skills','categories','user-start'):
            shutil.copy(root/'data'/(name+'.json'),data)
        with socket.socket() as sock:
            sock.bind(('127.0.0.1',0))
            port=sock.getsockname()[1]
        server=subprocess.Popen([sys.executable,'server.py'],cwd=tmp,env=dict(os.environ,PORT=str(port)),
                                stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        try:
            check(f'http://127.0.0.1:{port}',data)
        finally:
            server.terminate()
            server.wait()
