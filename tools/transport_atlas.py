"""Read-only transport audit and atlas: python -m tools.transport_atlas (Pillow)."""
import json
from zipfile import ZipFile
from PIL import Image, ImageDraw, ImageFont
from navigation import ROOT, Graph, KINDS, WIDTH, HEIGHT, load
from navigation_planner import components

out=ROOT/'exports/world3d'
folder=out/'transport'
folder.mkdir(exist_ok=True)
with ZipFile(out/'transport-before.zip') as z:
    before=Graph(*(json.loads(z.read(n+'.json')) for n in ('regions','world-navigation')))
# Archived snapshot: only the four Tamra roads failed the old validator.
before.info={e['id']:dict(reason='다른 육지' if 'JUS-022' in (e['a'],e['b']) and e['kind']!='해상항로' else '') for e in before.data['routes']}
content=load(ROOT/'data/regions.json')
g=Graph(content,load(ROOT/'data/world-navigation.json'))
g.build()
fix=load(out/'transport-fixes.json')
names={r['id']:r['name'] for r in content['rows'] if r['type']=='region'}
assert before.xy.keys()==g.xy.keys() and before.info.keys()<=g.info.keys()
assert {i for i in g.xy if before.xy[i]!=g.xy[i]}==fix.keys()
for i,r in g.hubs.items():
    assert all(before.hubs[i][k]==v for k,v in r.items() if k not in ('x','y'))
routes=g.data['routes']
assert len(routes)==len(g.info)==len({frozenset((e['a'],e['b'])) for e in routes})
conditions=list({v for t in g.info.values() for v in t['conditions']})
for e in routes:
    if not g.info[e['id']]['reason']:
        assert 'path' in g.search(dict(a=e['a'],b=e['b'],review=True,conditions=conditions))
        assert not g.evaluate(dict(e,review=False,engineeringApproved=True))['reason']
groups,isolated=components(g)
old,prior=components(before)
colors=dict(zip(KINDS,['#cfbda0','#f29b58','#ffd000','#56daff','#c298ff','#ffea83','#86ce85','#ffa9d4','#d7a8fd','#ffbc63','#ff7165']))
palette={'~':'#10283d','R':'#3688ac','L':'#3384a3','Q':'#416071','C':'#56515a','M':'#645958','S':'#899499','F':'#244c43','H':'#565940','D':'#876741','I':'#93764e','J':'#796048','A':'#958362','W':'#285451'}
base=Image.new('RGB',(WIDTH,HEIGHT))
base.putdata([tuple(bytes.fromhex(palette.get(k,'#425943')[1:])) for row in g.grid for k in row])
def font(n):
    for path in ('malgun.ttf','NotoSansCJK-Regular.ttc','DejaVuSans.ttf'):
        try:return ImageFont.truetype(path,n)
        except OSError:pass
    return ImageFont.load_default()
title,small,label=map(font,(30,17,14))
def render(country=None):
    ids=[i for i in g.xy if not country or g.hubs[i]['region']==country]
    w,h=(1600,1000) if country else (3400,1796)
    xs,ys=zip(*(g.xy[i] for i in ids))
    scale=min(w/(max(xs)-min(xs)+18),h/(max(ys)-min(ys)+18)) if country else 2
    x0,y0=((max(xs)+min(xs)-w/scale)/2,(max(ys)+min(ys)-h/scale)/2) if country else (0,0)
    def pt(p):return (round((p[0]-x0)*scale),round((p[1]-y0)*scale))
    im=base.transform((w,h),Image.Transform.EXTENT,(x0,y0,x0+w/scale,y0+h/scale),fillcolor='#10283d')
    draw=ImageDraw.Draw(im)
    for wall in g.data['walls']:draw.line(list(map(pt,wall)),'#fc4949',4)
    for e in routes:
        a,b=e['a'],e['b']
        if country and not (a in ids or b in ids):continue
        line=list(map(pt,[g.xy[a],*e['via'],g.xy[b]]))
        color=colors[e['kind']]
        if g.info[e['id']]['reason']:
            for (x,y),(u,v) in zip(line,line[1:]):
                n=max(1,int(((u-x)**2+(v-y)**2)**.5/10))
                for j in range(0,n,2):draw.line([(x+(u-x)*t/n,y+(v-y)*t/n) for t in (j,j+1)],'#ff3578',2)
        else:draw.line(line,color,4 if e['kind'] in ('국가 간선도로','해상항로') else 2)
    for i in ids:
        x,y=pt(g.xy[i]);port=i in g.data['ports']
        r=6 if port else 4
        draw.ellipse((x-r,y-r,x+r,y+r),'#54efff' if port else '#fff6df','#101c24',2)
        if country or port:
            draw.text((x+6,y-11),g.hubs[i]['name'],font=label,fill='white',stroke_width=2,stroke_fill='#142634')
    result=Image.new('RGB',(w,h+116),'#0b1928')
    result.paste(im,(0,72));d=ImageDraw.Draw(result)
    d.text((30,15),names.get(country,'전체 월드맵')+'   /   교통망 검토안',font=title,fill='white')
    d.text((w-510,25),f'{len(ids)} 거점   ·   청록 항구   ·   분홍 점선 차단   ·   적색 성벽',font=small,fill='#bfd4df')
    for j,(k,color) in enumerate(colors.items()):
        x=20+j*w//len(colors)
        d.line((x,h+94,x+23,h+94),color,4)
        d.text((x+29,h+81),k,font=small,fill='white')
    result.save(folder/((country or 'world')+'.png'))
render()
lines=['# 월드맵 교통망 검토 · 2026-12-29','','[전체 지도](transport/world.png) · [원본 백업](transport-before.zip) · [좌표 변경 원장](transport-fixes.json)','',
'원본은 이관 직전 판정(탐라 육로 4개 차단). 이후는 최신 격자와 관문 규칙 기준. 고립은 유효 간선 0개, 국내망은 단독 거점을 포함한 약연결이며 검토·제한 경로를 포함한다. 실제 개방 수와 다르다.','',
'|구분|전|후|','|---|---:|---:|']
def row(*args):lines.append('|'+'|'.join(map(str,args))+'|')
valid=[e for e in routes if not g.info[e['id']]['reason']]
row('전체',len(before.info),len(routes))
row('유효',1488,len(valid))
row('차단',4,len(routes)-len(valid))
row('규칙 통과 검토 후보',1488,sum(e['review'] for e in valid))
row('일괄 확정 가능',1488,sum(e['review'] and not g.info[e['id']]['individual'] for e in valid))
row('확정',0,sum(not e['review'] for e in valid))
row('좌표 보정 누적',0,len(fix))
row('고립',len(prior),len(isolated))
row('의도적 고립',0,len(set(isolated)&set(g.data.get('intentional',[]))))
row('오류·미분류 고립',len(prior),len(set(isolated)-set(g.data.get('intentional',[]))))
for k in colors:row(k,*(sum(e['kind']==k for e in graph.data['routes']) for graph in (before,g)))
lines+=['','## 국내 연결망 · 국가명 클릭 시 확대','','|국가|전|후|고립 전|고립 후|','|---|---:|---:|---:|---:|']
for k,name in names.items():
    render(k)
    row(f'[{name}](transport/{k}.png)',len(old[k]),len(groups[k]),*(sum(g.hubs[i]['region']==k for i in ids) for ids in (prior,isolated)))
lines+=['','## 해상항로 · 모두 개설 전','','|출항|도착|조건|판정|','|---|---|---|---|']
def name(i):return g.hubs[i]['name']
for e in routes:
    if e['kind']=='해상항로':row(name(e['a']),name(e['b']),e['condition'] or '자유',g.info[e['id']]['reason'] or '접안·해상 검사 통과')
lines+=['','## 항만 역할','','|거점|분류|','|---|---|']
for i,v in g.data['portKinds'].items():row(name(i),v)
lines+=['','## 변경 파일','',
'기능: [경로 검증](../../navigation.py), [A*](../../navigation_planner.py), [유저 연동](../../user_store.py), [편집기](../../assets/world3d/editor.js).',
'데이터: [거점](../../data/regions.json), [교통망](../../data/world-navigation.json). 검증·출력: [검사](../../tools/check_navigation.py), [지도 생성](../../tools/transport_atlas.py).',
'문서: [README](../../README.MD), [3D 지도](../../docs/world3d.md), [지역](../../docs/regions.md), [구조](../../docs/data_structure.md), [할 일](../../docs/todo.md), [이력](../../docs/changelog.md), [재개](../../docs/resume.md). 산출물은 위 백업·원장·지도 22장 및 본 보고서다.',
'','## 확인 필요','',
'- 기존 ID 전부 유지. 탐라 육로 4개 중지, 관문 없는 타국 도로 35개 차단. 외교 조약표와 국가 경계 폴리곤이 없어 국제 노선은 허가제이며 성벽 안쪽 정정 5곳은 소속 주망 기준 추정이다.',
'- 모든 유효 간선은 허가 충족·검토 포함 탐색과 확정 모의 재판정 통과. 실제 유저는 개별 확정 전 출발 불가. 모든 허가가 실제 발급되었다는 뜻이 아니다.',
'- 산악 터널 20개와 신규 부두 관련 항로 3개는 일괄 확정에서 제외한다. 산악 터널은 지표 장애물을 피할 개통 제안으로 지질·공사 가능성은 미확인이다. 바펜호프·메르카투스·야우틀란은 신규 부두 제안이며 항구 설정 확인이 필요하다.',
'- 하천 진입 격자는 도하 후보로 기록하며 교량 시공·수심은 미검증. 휼은 운하 연안 도로만 반영했으며 별도 내륙 수운은 미구현. 북방은 오아시스 2곳의 물가를 경유한다.',
'- 지형은 현행 격자 기준이다. 3D 원본 메시 재투영, 외교·세력·탐험 허가 발급 UI, 실계정 이동 및 브라우저 체감 검증은 별도 과제다.',
'','## 개별 검토 터널','','|국가|양 끝점|','|---|---|']
for a,b in g.data['bores'].values():row(names[g.hubs[a]['region']],name(a)+' ↔ '+name(b))
lines+=['','## 좌표 변경 · 지도 단위','','|ID|이름|기존|변경|사유|','|---|---|---|---|---|']
for i,f in fix.items():row(i,name(i),f['old'],f['point'],f['reason'])
lines+=['','## 차단 기록','','|출발|도착|사유|','|---|---|---|']
for e in routes:
    if g.info[e['id']]['reason']:row(name(e['a']),name(e['b']),g.info[e['id']]['reason'])
(out/'transport.md').write_text('\n'.join(lines)+'\n','utf8')
print(len(valid),len(prior),len(isolated),len(names))
