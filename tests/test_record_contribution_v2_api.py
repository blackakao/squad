"""Record v2 persistence through python server.py, never the user's data directory."""
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import unittest
import urllib.request

ROOT = Path(__file__).resolve().parents[1]


class ContributionV2Storage(unittest.TestCase):
    def test_record_roundtrip_preserves_action_and_bp_details(self):
        part = dict(damageDealt=30, healingDone=20, barrierAbsorbed=15,
                    skillUsage={'basic': 3, 'ward': 1},
                    skillNames={'basic': '기본공격', 'ward': '보호막'},
                    damageBySkill={'basic': 30}, healingBySkill={'ward': 20},
                    barrierBySkill={'ward': 15})
        records = [dict(contributionVersion=2, battleAt='2026-12-17', result='검증',
                        playerMembers=[dict(name='검증 유닛', contribution=dict(total=part))])]
        with tempfile.TemporaryDirectory(prefix='battle-record-v2-') as temp:
            root = Path(temp)
            for name in ('server.py', 'simulation_jobs.py', 'entity_store.py', 'rune_store.py'):
                shutil.copyfile(ROOT / name, root / name)
            (root / 'data').mkdir()
            with socket.socket() as sock:
                sock.bind(('127.0.0.1', 0))
                port = sock.getsockname()[1]
            url = f'http://127.0.0.1:{port}/api/records'
            process = subprocess.Popen([sys.executable, 'server.py'], cwd=root,
                                       env={**os.environ, 'PORT': str(port)},
                                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            try:
                for _ in range(100):
                    try:
                        with urllib.request.urlopen(url, timeout=1):
                            break
                    except OSError:
                        time.sleep(.05)
                request = urllib.request.Request(url, method='PUT',
                    data=json.dumps(records, ensure_ascii=False).encode('utf-8'),
                    headers={'Content-Type': 'application/json'})
                with urllib.request.urlopen(request, timeout=5) as response:
                    self.assertEqual(response.status, 200)
                with urllib.request.urlopen(url, timeout=5) as response:
                    self.assertEqual(json.load(response), records)
                self.assertEqual(json.loads((root / 'data/battle-records.json').read_text(encoding='utf-8')), records)
            finally:
                process.terminate()
                process.wait(timeout=10)


if __name__ == '__main__':
    unittest.main()
