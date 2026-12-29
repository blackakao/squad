"""Run against a disposable server with an empty region catalog."""
import json
import sys
import time
from urllib.request import urlopen
from urllib.error import HTTPError

url=sys.argv[1]+"/api/"
revision=None

def call(op,reject=False,**args):
    global revision
    try:
        result=json.load(urlopen(url+"region",json.dumps(dict(op=op,revision=revision,**args)).encode()))
    except HTTPError as exc:
        if reject and exc.code==400:return
        raise RuntimeError(exc.read().decode()) from exc
    assert not reject
    revision=result["revision"]
    return result

def add(entity,**kwargs):
    return call("save",row=dict(type=entity,name=entity,**kwargs))["rows"][-1]["id"]

assert not call("sync")["rows"]
region=add("region",description="")
hub=add("hub",region=region,kind="수도급",description="")
small=add("hub",region=region,kind="일반 거점",description="")
call("save",True,row=dict(type="factory",name="factory",hub=small))
factory=add("factory",hub=hub)
bank=add("bank",hub=hub)
estate=add("estate",hub=hub,price=2,seconds=1,fatigue=20)
manual=add("physical",hub=hub,seconds=1,wage=3,step=10)
study=add("mental",hub=hub,seconds=1,wage=3,step=10)
call("delete",True,id=factory)
office=add("office",hub=hub,bill="test",tax=3,benefits="test",passKey="test",passCost=2,secretary="test",salary=1)
training=add("training",hub=hub,seconds=1,cost=2,xp=3,instructor="test",premium=2,bonus=4)
commission=add("commission",hub=hub,seconds=1,gold=15,xp=1)
category=add("goodsCategory",description="")
goods=add("goods",category=category,description="")
market=add("market",hub=hub,goods=goods,cost=1,bid=1)
delivery=add("delivery",hub=hub,goods=goods,quantity=1,gold=2)
hero=json.load(urlopen(url+"characters"))[0]["name"]
club=add("club",hub=hub,character=hero,growth="",cost=0,minimum=0)
call("enter",id=hub)
call("hire",id=club)
call("start",True,id=training,party=[hero])
call("start",True,id=commission,party=[hero])
call("civic",id=office,service="mercenary")
call("civic",True,id=office,service="tax")
job=call("start",id=commission,party=[hero])["state"]["jobs"][0]
time.sleep(1.1)
call("claim",id=job["id"])
call("buy",id=market)
call("sell",True,id=market)
call("deliver",id=delivery)
call("deliver",True,id=delivery)
for service in ("merchant","join","tax","pass","secretary","subsidy"):
    state=call("civic",id=office,service=service)["state"]
    call("civic",True,id=office,service=service)
assert state["gold"]==10 and state["permits"]==["test"] and state["nation"]==region
for advanced,xp,fee in [(False,3,2),(True,7,4)]:
    before=state["members"][hero]
    active=call("start",id=training,party=[hero],advanced=advanced)["state"]
    assert active["gold"]==state["gold"]-fee
    job=active["jobs"][0]
    call("claim",True,id=job["id"])
    time.sleep(1.1)
    state=call("claim",id=job["id"])["state"]
    assert state["members"][hero]==dict(before,xp=before["xp"]+xp)
    call("claim",True,id=job["id"])
call("start",True,id=estate,party=[hero])
call("deposit",True,id=estate,asset="gold",amount=1)
state=call("purchaseEstate",id=estate)["state"]
address=state["vaults"][estate]["address"]
assert address and state["gold"]==2
call("purchaseEstate",True,id=estate)
call("delete",True,id=estate)
call("deposit",id=bank,asset="gold",amount=2)
call("delete",True,id=bank)
call("withdrawVault",True,id=estate,asset="gold",amount=1)
call("withdrawVault",True,id=bank,asset="gold",amount=-1)
call("withdrawVault",id=bank,asset="gold",amount=2)
call("buy",id=market)
call("deposit",id=estate,asset="bag",item=goods,amount=1)
state=call("withdrawVault",id=estate,asset="bag",item=goods,amount=1)["state"]
assert state["bag"][goods]==1 and state["vaults"][estate]["address"]==address
stats=json.load(urlopen(url+"characters"))[0]["attributes"]
for site,keys in [(manual,["str","vit","agi"]),(study,["int","wis","focus"]),(estate,[])]:
    gold=state["gold"]
    job=call("start",id=site,party=[hero])["state"]["jobs"][0]
    time.sleep(1.1)
    state=call("claim",id=job["id"])["state"]
    assert state["gold"]==gold+(3*(1+sum(stats[k] for k in keys)//10) if keys else 0)
    call("claim",True,id=job["id"])
print("facilities, work, bank and estate API OK")
