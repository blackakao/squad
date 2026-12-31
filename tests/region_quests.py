"""Exercise quest chains against an isolated local server, never the active save."""
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import sys
import tempfile
import time
from urllib.error import HTTPError
from urllib.request import urlopen

root = Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as directory:
    dest = Path(directory)
    for file in root.glob('*.py'):
        shutil.copy(file, dest)
    data = dest/'data'
    data.mkdir()
    for name in ('characters','monsters'):
        shutil.copy(root/'data'/(name+'.json'), data)
    hero = json.loads((data/'characters.json').read_text(encoding='utf8'))[0]['name']
    monster = json.loads((data/'monsters.json').read_text(encoding='utf8'))[0]['label']
    state = dict(version=0, hub='h', gold=0, bag={'g':2}, rep={}, jobs=[], travel=None,
                 members={hero:dict(hp=10000,mp=10000,xp=0,fatigue=100)})
    rows = [dict(type='region',id='r',name='R',description=''),
            dict(type='hub',id='h',name='H',description='',region='r'),
            dict(type='goods',id='g',name='G',description='')]
    for key, payload in [('regions',dict(version=1,rows=rows)),('region-progress',state)]:
        (data/(key+'.json')).write_text(json.dumps(payload),encoding='utf8')
    with socket.socket() as sock:
        sock.bind(('127.0.0.1',0))
        port = sock.getsockname()[1]
    server = subprocess.Popen([sys.executable,'-u','server.py'],cwd=dest,
                              env=dict(os.environ,PORT=str(port)),stdout=subprocess.PIPE,stderr=subprocess.PIPE)
    try:
        assert b'Serving' in server.stdout.readline(), server.stderr.read()
        revision = None

        def call(op, reject=False, **args):
            global revision
            body = json.dumps(dict(op=op,revision=revision,**args)).encode()
            try:
                result = json.load(urlopen(f'http://127.0.0.1:{port}/api/region',body,timeout=5))
            except HTTPError as exc:
                if reject and exc.code == 400:
                    return
                raise RuntimeError(exc.read().decode()) from exc
            assert not reject
            revision = result.get('revision', revision)
            return result

        def quest(kind, previous='', target=''):
            row = dict(type='quest',name=kind,hub='h',objective=kind,goal='목표',previous=previous,
                       target=target,amount=2 if kind=='배달' else 0,seconds=0 if kind=='토벌' else 1,
                       gold=5,xp=2,rep=1)
            return call('save',row=row)['rows'][-1]

        call('sync')
        first = quest('연구')
        second = quest('배달',first['id'],'g')
        last = quest('토벌',second['id'],monster)
        call('save',True,id=first['id'],row=dict(first,previous=last['id']))
        call('delete',True,id=first['id'])
        call('start',True,id=second['id'],party=[hero])
        call('save',id=first['id'],row=dict(first,seconds=60))
        job = call('start',id=first['id'],party=[hero])['state']['jobs'][0]
        quote = call('previewStop',id=job['id'])
        assert quote['percent']==0 and not any(quote['rewards'].values())
        call('stopJob',True,id=job['id'],quote=dict(quote,percent=80))
        call('stopJob',id=job['id'],quote=quote)
        assert call('sync')['quests']==[first['id']]
        call('stopJob',True,id=job['id'],quote=quote)
        call('save',id=first['id'],row=first)
        for q, following in [(first,second),(second,last)]:
            assert call('sync')['quests']==[q['id']]
            result = call('start',id=q['id'],party=[hero])
            assert not result['quests']
            job = result['state']['jobs'][0]['id']
            call('claim',True,id=job)
            time.sleep(1.05)
            assert call('claim',id=job)['quests']==[following['id']]
            call('claim',True,id=job)
        for outcome in ('패배','승리'):
            job = call('start',id=last['id'],party=[hero])['state']['jobs'][0]
            assert job['row']['monsters']==[monster]
            result = call('resolve',id=job['id'],result=outcome,vitals={hero:dict(hp=5000,mp=5000)})
        call('start',True,id=last['id'],party=[hero])
        saved = call('sync')['state']
        assert not saved['bag'] and saved['gold']==15 and saved['rep']['r']==3
        assert saved['members'][hero]['xp']==6 and len(saved['completedQuests'])==3
        print('Quest chain OK')
    finally:
        server.terminate()
        server.wait()
