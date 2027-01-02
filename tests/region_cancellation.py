"""Boundary checks for timed hub activities, without accessing user saves."""
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from region_store import cancellation_quote, apply_action


class CancellationTests(unittest.TestCase):
    rows = [dict(id="h", type="hub", region="r")]

    def state(self, kind, **fields):
        row = dict(id="task", type=kind, hub="h", **fields)
        job = dict(id="job", row=row, start=0, end=10000, claimed=False, party=["A", "B"])
        return dict(hub="h", travel=None, gold=0, rep={}, bag={}, jobs=[job],
                    members={n:dict(fatigue=f, xp=0) for n,f in [("A", 50), ("B", 99)]})

    def stop(self, state, now):
        quote = cancellation_quote(state, "job", now)
        apply_action(state, self.rows, dict(op="stopJob", id="job", quote=quote), now)
        return quote

    def test_boundaries(self):
        for now, pct in [(0,0),(1999,0),(2000,20),(3999,20),(4000,40),(5999,40),
                         (6000,60),(7999,60),(8000,80),(9999,80)]:
            state = self.state("patrol", gold=17, xp=9, rep=5)
            self.assertEqual(self.stop(state, now)["percent"], pct)
            self.assertEqual(state["gold"], 17*pct//100)
            self.assertEqual(state["members"]["B"]["xp"], 9*pct//100)
            self.assertEqual(state["rep"].get("r",0), pct//20)
            with self.assertRaises(ValueError):
                apply_action(state, self.rows, dict(op="claim",id="job"),10000)

    def test_rest(self):
        state = self.state("inn",fatigue=20)
        quote = cancellation_quote(state,"job",3999)
        with self.assertRaises(ValueError):
            apply_action(state,self.rows,dict(op="stopJob",id="job",quote=quote),4000)
        self.assertFalse(state["jobs"][0]["claimed"])
        self.assertEqual(self.stop(state,4000)["rewards"]["fatigue"], {"A":-8,"B":-8})
        self.assertEqual([m["fatigue"] for m in state["members"].values()], [42,91])

    def test_gather(self):
        for chance in (0,42,100):
            state = self.state("gather",chance=chance,goods="ore",quantity=13)
            first = cancellation_quote(state,"job",8000)
            self.assertEqual(first,self.stop(state,9000))
            self.assertEqual(state["bag"].get("ore",0),first["rewards"]["quantity"])
            if chance != 42:
                self.assertEqual(state["bag"].get("ore",0),10 if chance else 0)

    def test_completed(self):
        state = self.state("training",xp=11)
        with self.assertRaises(ValueError):
            self.stop(state,10000)
        apply_action(state,self.rows,dict(op="claim",id="job"),10000)
        self.assertEqual(state["members"]["A"]["xp"],11)


if __name__ == "__main__":
    unittest.main()
