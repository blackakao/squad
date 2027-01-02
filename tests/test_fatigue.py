import unittest

import fatigue
from region_store import apply_action


class FatigueTests(unittest.TestCase):
    def test_conversion_and_bands(self):
        state = dict(members={"a":dict(fatigue=100), "b":dict(fatigue=20)})
        fatigue.migrate(state)
        fatigue.migrate(state)
        self.assertEqual([m["fatigue"] for m in state["members"].values()], [0,80])
        self.assertEqual([fatigue.band(dict(fatigue=f))[1] for f in (0,49,50,79,80,99,100)],
                         [100,100,80,80,50,50,0])

    def test_offline_limit_and_recovery(self):
        rows = [dict(type="hub", id="h", region="r"),
                dict(type="training", hub="h", id="gym", name="훈련", seconds=60, cost=0, xp=1),
                dict(type="inn", hub="h", id="rest", seconds=60, fatigue=20)]
        m = dict(fatigue=94, xp=0)
        s = dict(hub="h", travel=None, jobs=[], members={"a":m}, rep={}, gold=0, bag={})
        start = dict(op="start", id="gym", hours=24, party=["a"])
        apply_action(s, rows, start, 0)
        job = s["jobs"][0]
        self.assertEqual(job["end"],3600000)
        claim = dict(op="claim", id=job["id"])
        apply_action(s, rows, claim, 86400000)
        self.assertEqual(m["fatigue"],100)
        for cmd in (claim,start):
            with self.assertRaises(ValueError):
                apply_action(s, rows, cmd, 86400000)
        apply_action(s, rows, dict(start,id="rest"), 86400000)
        apply_action(s, rows, dict(op="claim",id=s["jobs"][0]["id"]), 86460000)
        self.assertEqual(m["fatigue"],80)
        apply_action(s, rows, start, 86460000)

    def test_arrival_once(self):
        s = dict(members={"a":dict(fatigue=98)},travel=dict(end=100,destination="h",fatigue=5))
        for now in (100,101):
            apply_action(s, [], dict(op="sync"), now)
        self.assertEqual(s["arrivalFatigue"],{"a":2})
        self.assertEqual(s["members"]["a"]["fatigue"],100)
