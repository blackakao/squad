"""Map metadata stays in the versioned navigation document, not region rows."""
import re
from uuid import uuid4
from region_store import SCHEMA, is_capital

KINDS=["일반도로","산길","국경 통로","해상항로","지하통로","국가 간선도로","소로","순례길","탐험로","지역도로","군사도로","고속도로","비밀통로","기타 특수 경로"]
FEATURES={k:SCHEMA[k][0] for k in ("inn","shop","market","gather","hunt","patrol","club","auction","arena","localGoods")}
FEATURES.update({k:SCHEMA[k][0] for k in ("office","commission","delivery","training","bank","estate","physical","mental","factory") if k in SCHEMA})
FEATURES["repair"]="정비"
BASE=dict(speed=1,risk=0,fee=0,modes=[],condition="")
STYLE=dict(color="#cbaf83",width=1,dashed=False)

ROUTE_STYLES={
    "일반도로":('#f1dcb1', 2, False),
    "산길":('#ad693c', 2, True),
    "국경 통로":('#ffe876', 2.5, True),
    "해상항로":('#63d9ff', 2.5, True),
    "지하통로":('#93a9bf', 2.5, True),
    "국가 간선도로":('#ff8b26', 3.5, False),
    "소로":('#ac9686', 1.5, True),
    "순례길":('#c082ff', 2.5, False),
    "탐험로":('#58d889', 2, True),
    "지역도로":('#ffbb70', 2.5, False),
    "군사도로":('#f15454', 3, False),
    "고속도로":('#ffcf39', 5, False),
    "비밀통로":('#ff91c5', 2, True),
    "기타 특수 경로":('#bec5ce', 2, False),
}

def defaults(data):
    if "routeTypes" not in data:
        data["routeTypes"]={k:dict(BASE,name=k,description="",color=color,width=w,dashed=dash,
            speed=3 if k=="고속도로" else 1) for k,(color,w,dash) in ROUTE_STYLES.items()}
    if "hubTypes" not in data:
        names=["미지정","수도","대도시","소도시","성","요새","소규모 거점","야영지","기타"]
        icons=["","♛","🏙","🏘","🏰","🛡","🏡","⛺","◆"]
        roles=["종류 미확정","모든 기능","대부분의 기능","다수 생활 기능","성 특화","군사 특화","생활·보급","제한적 휴식","별도 정의"]
        sets=[[],list(FEATURES),list(FEATURES)[:-1],["inn","shop","market","gather","hunt","club"],["inn","shop","patrol","repair"],["patrol","repair","hunt"],["inn","shop"],["inn"],[]]
        data["hubTypes"]={k:dict(name=k,icon=i,description=r,features=f,active=True) for k,i,r,f in zip(names,icons,roles,sets)}
    if not any(t["name"]=="탐험지역" for t in data["hubTypes"].values()):
        data["hubTypes"].setdefault("탐험지역",dict(name="탐험지역",icon="◇",description="탐험지역",features=[],active=True))
    data.setdefault("hubProfiles",{})
    data.setdefault("excludedPairs",[])

def effective(data,e):
    definition=data["routeTypes"][e["kind"]]
    # Original neutral values predate the catalog; preserve non-neutral settings.
    keys=e.get("overrides",[k for k,v in {**BASE,**STYLE}.items() if k in e and e[k]!=v])
    return {**e,**{k:e[k] if k in keys and k in e else definition[k] for k in (*BASE,*STYLE)}}

def profile(data,hub):
    types=data["hubTypes"]
    kind="수도" if is_capital(hub) else hub.get("kind")
    base=kind if kind in types else next((k for k,t in types.items() if t["name"]==kind),"미지정")
    p=data["hubProfiles"].get(hub["id"],dict(type="미지정",add=[],remove=[]))
    if p["type"]=="미지정":
        p=dict(p,type=base)
    features=set(data["hubTypes"][p["type"]]["features"])
    return dict(p,baseType=base,features=sorted((features|set(p["add"]))-set(p["remove"])))

def validate_values(v):
    if not (0<v["speed"]<=1000 and 0<=v["risk"]<=100 and type(v["fee"]) is int and 0<=v["fee"]<=10**9
            and isinstance(v["condition"],str) and isinstance(v["modes"],list) and all(isinstance(x,str) for x in v["modes"])
            and type(v["width"]) in (int,float) and 1<=v["width"]<=8 and type(v["dashed"]) is bool
            and re.fullmatch("#[0-9a-fA-F]{6}",v["color"])):
        raise ValueError("속도·위험도·통행료·수단·색상·굵기를 확인하세요")

def manage(g,op,v):
    data=g.data
    if op=="profile":
        key=v["id"]
        if key not in g.hubs or (not data["hubTypes"][v["type"]]["active"] and v["type"]!=profile(data,g.hubs[key])["type"]):
            raise ValueError("사용 가능한 거점 종류를 선택하세요")
        if not (set(v["add"])|set(v["remove"]))<=FEATURES.keys() or set(v["add"])&set(v["remove"]):
            raise ValueError("기능 추가와 제외는 중복할 수 없습니다")
        data["hubProfiles"][key]={k:v[k] for k in ("type","add","remove")}
        return
    if op=="allowPair":
        data["excludedPairs"].remove(sorted(v))
        return
    catalog=data[op]
    if v["id"] and v["id"] not in catalog:raise ValueError("없는 종류입니다")
    key=v.pop("id") or uuid4().hex
    if not v["name"].strip() or any(k!=key and d["name"]==v["name"] for k,d in catalog.items()):
        raise ValueError("종류 이름이 비어 있거나 중복됩니다")
    if op=="routeTypes":
        validate_values(v)
    elif not set(v["features"])<=FEATURES.keys() or type(v["active"]) is not bool or key=="미지정" and not v["active"]:
        raise ValueError("거점 기능·활성 상태 오류")
    catalog[key]=v

def exclude(data,e):
    pair=sorted((e["a"],e["b"]))
    if e.get("source")!="manual" and pair not in data["excludedPairs"]:data["excludedPairs"].append(pair)


def save_nature(store,content,cmd):
    """Only metadata is writable. Neither source geometry nor navigation is saved."""
    from navigation import check, valid_point
    db=store.read("world-nature",{})
    check(cmd["version"]==db["version"],"자연지형이 변경되었습니다. 다시 열어 주세요.")
    v=cmd["value"]
    row=next((r for r in db["rows"] if r["id"]==v["id"]),None)
    check(row is not None,"없는 자연지형")
    check(isinstance(v["name"],str) and len(v["name"])<=100 and isinstance(v["description"],str)
          and len(v["description"])<=4000,"명칭 또는 설명 오류")
    check(type(v["visible"]) is bool and valid_point(v["label"]) and type(v["priority"]) is int
          and 0<=v["priority"]<=100 and type(v["minZoom"]) is int and 0<=v["minZoom"]<=3,"표시 설정 오류")
    countries={r["id"] for r in content["rows"] if r["type"]=="region"}
    check(isinstance(v["countries"],list) and set(v["countries"])<=countries,"관련 국가 오류")
    check(isinstance(v.get("district",""),str) and len(v.get("district",""))<=100,"지역 오류")
    row.update({k:v[k] for k in ("name","description","visible","label","priority","minZoom","countries")})
    row["district"]=v.get("district","")
    db["version"]+=1
    store.save("world-nature",db)
    return dict(version=db["version"],row=row)
