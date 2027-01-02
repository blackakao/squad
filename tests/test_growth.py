import unittest
from copy import deepcopy
from growth import DEFAULT as C, DAY, award, initialize, invest, settle, threshold
from tools.growth_sim import recruit


class Growth(unittest.TestCase):
    def setUp(self):
        self.user = recruit()
        initialize(self.user,C,0)
        self.own = self.user["owned"]["AI"]
        self.g = self.own["growth"]

    def test_curve(self):
        self.assertEqual(self.g["unused"],3)
        self.assertEqual(threshold(C,50),28420)
        award(self.user,["AI"],235,"quest",100,C)
        self.assertEqual((self.g["level"],self.g["xp"],self.g["unused"]),(3,15,9))
        award(self.user,["AI"],99999,"quest",200,C)
        self.assertEqual((self.g["level"],self.g["total"],self.g["points"],self.g["xp"]),(50,28420,150,0))
        self.assertEqual(award(self.user,["AI"],50,"hunt",300,C)[0]["xp"],0)

    def test_party_and_failure(self):
        self.user["owned"]["B"]=deepcopy(self.own)
        self.user["state"]["members"]["B"]=dict(xp=0,hp=0)
        job=dict(row=dict(type="hunt",level=1,xp=5),party=["AI","B"],result="패배")
        def fight(now):
            return [e["xp"] for e in settle(self.user,job,dict(progress=10000),now,C)]
        self.assertEqual(fight(1),[7,7])
        self.assertEqual(fight(2),[0,0])
        self.assertEqual([e["xp"] for e in award(self.user,job["party"],51,"hunt",3,C)],[26,25])
        self.assertEqual(award(self.user,["AI"],90,"dungeon",DAY,C,True)[0]["xp"],45)

    def test_reset(self):
        base=self.g["base"]
        invest(self.own,dict(base,str=3),1,C)
        invest(self.own,base.copy(),2,C)
        self.assertEqual(self.g["unused"],3)
        invest(self.own,dict(base,vit=2),3,C)
        with self.assertRaises(ValueError):
            invest(self.own,base.copy(),4,C)
        invest(self.own,base.copy(),30*DAY+2,C)
        self.assertEqual(self.g["unused"],3)

    def test_fractions(self):
        job=dict(row=dict(type="gather"),party=["AI"],result="완료",start=0,end=30000)
        for _ in range(120):
            settle(self.user,job,{},0,C)
        self.assertEqual(self.g["total"],42)

    def test_circles(self):
        from growth import refresh, stage
        member=self.user["state"]["members"]["AI"]
        member.update(hp=0,mp=3000,st=9999)
        for level in range(1,51):
            self.assertEqual(stage(C,level),(level-1)//10+1)
        event=award(self.user,["AI"],threshold(C,41),"quest",500,C)[0]
        self.assertEqual([r["level"] for r in self.g["promotions"]],[11,21,31,41])
        self.assertEqual((event["previousCircle"],event["circle"],event["points"]),(1,5,120))
        self.assertEqual([member[k] for k in ("hp","mp","st")],[0,3000,9999])
        self.g["circle"]=1
        self.assertEqual(refresh(self.own,C)["circle"],5)
        self.assertEqual(self.g["points"],123)

    def test_region(self):
        from growth import validate, region_rate
        self.assertEqual([region_rate(C,5,r) for r in (None,5,4,3,2,1)],[100,100,80,60,40,20])
        self.assertEqual(region_rate(C,1,5),100)
        award(self.user,["AI"],threshold(C,21),"quest",10,C)
        self.assertEqual(award(self.user,["AI"],100,"hunt",20,C,recommended=1)[0]["xp"],60)
        c=deepcopy(C)
        c["circles"][1]["level"]=12
        c["circles"][1]["percent"]=45
        validate(c)
        from growth import stage, settings
        from types import SimpleNamespace
        self.assertEqual(stage(c,11),1)
        self.assertEqual(stage(c,12),2)
        legacy=settings(SimpleNamespace(read=lambda key,default: {"waveXp":30}))
        self.assertEqual(legacy["waveXp"],30)
        self.assertEqual(stage(legacy,11),2)
        c["circles"][1]["level"]=1
        with self.assertRaises(ValueError):
            validate(c)
