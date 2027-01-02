import unittest
from pathlib import Path

import growth
from ai_play import choose_equipment
from region_store import RegionStore
from user_store import EquipmentPolicy


class EquipmentGrowth(unittest.TestCase):
    def test_catalog(self):
        base = dict(id="item_basic_test", name="test", atk=159, hp=51, defense=6,
                    attackRange=7, attackSpeed=2, castSpeed=0.5, price=7, statModifiers={"str":9})
        other = dict(base, id="ordinary", requiredCircle=2)
        catalog = growth.equipment_catalog([base,other],growth.DEFAULT)
        self.assertEqual(catalog, growth.equipment_catalog(catalog,growth.DEFAULT))
        self.assertEqual(catalog[1],other)
        self.assertEqual(len(catalog),6)
        for tier,item in enumerate(catalog[2:],1):
            self.assertEqual(item["requiredCircle"],tier)
            self.assertEqual(item["baseItemId"],base["id"])
            for key in ("atk","hp","defense"):
                self.assertEqual(item[key],base[key]*tier//5)
            for key in ("attackRange","attackSpeed","castSpeed","price"):
                self.assertEqual(item[key],base[key])
            self.assertEqual(item["statModifiers"]["str"],9*tier//5)

    def test_ai_and_starters(self):
        game = RegionStore(Path(__file__).resolve().parents[1]/"data")
        items = {i["id"]:i for i in game.read("items",[])}
        policy = EquipmentPolicy(game,items)
        sword = "item_basic_oneHandSword_mainWeapon"
        mace = "item_basic_oneHandMace_mainWeapon:c1"
        items[mace]["atk"] = 9999
        c = dict(equipmentRules=dict(allowedWeaponCategories=["oneHandSword"]),
                 name="test",growth=dict(circle=2),equipment={},equipmentSets=[])
        view = dict(characters=[c],counts={mace:1,sword:1,sword+":c1":1,sword+":c2":1})
        choose_equipment(view,policy)
        self.assertEqual(c["equipment"],dict(mainWeapon=sword+":c2",subWeapon=sword+":c1"))
        self.assertEqual(choose_equipment(view,policy),[])
        self.assertEqual(policy.starter(c),dict(mainWeapon=sword+":c1",subWeapon=sword+":c1"))
        del items[sword+":c1"]
        self.assertEqual(policy.starter(c),{})
        bow = "item_basic_bow_mainWeapon"
        self.assertEqual(policy.quantities(dict(mainWeapon=bow,subWeapon=bow),False)[bow],1)
        self.assertEqual(policy.quantities(dict(mainWeapon=bow,subWeapon=bow),True)[bow],2)
