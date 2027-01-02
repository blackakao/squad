import {playback} from './travel.js';

const attributes={speed:'속도 배율',risk:'위험도',fee:'통행료 G',modes:'허용 수단(쉼표)',condition:'필요 조건',color:'표시 색상',width:'선 굵기',dashed:'점선'};
const blank={speed:1,risk:0,fee:0,modes:[],condition:'',color:'#cbaf83',width:1,dashed:false};
const states=['자유 통행','조건부 통행','통행료 필요','특정 세력만 통행 가능','평판 조건 필요','탐험 조건 필요','통행 불가'];
const options=items=>items.map(k=>[k,k]);
const choices=types=>Object.entries(types).map(([key,t])=>[key,t.name]);
const values=el=>Array.from(el.selectedOptions,o=>o.value);
function select(el,ids){for(const o of el.options)o.selected=ids.includes(o.value);}
function attributesForm({field,box,fields},individual){
  const controls={};
  for(const [k,label] of Object.entries(attributes)){
    const el=field(label,k,null,blank[k]);
    if(k==='color')el.type='color';
    if(typeof blank[k]==='number'){el.type='number';el.step='any';}
    if(individual){
      const check=document.createElement('input');check.type='checkbox';
      check.title='개별 설정 · '+label;check.setAttribute('aria-label',check.title);
      el.parentElement.classList.add('override');
      el.after(check);controls[k]=check;
      check.onchange=()=>{el.disabled=!check.checked;if(!check.checked)set(k,base[k]);};
    }
  }
  let base;
  function set(k,v){const el=fields[k];if(k==='dashed')el.checked=v;else el.value=v;}
  function fill(type,e={}){
    base=type;
    for(const k of Object.keys(attributes)){
      const own=individual&&(e.overrides?.includes(k)??(e[k]!=null&&String(e[k])!==String(blank[k])));
      if(individual){controls[k].checked=own;fields[k].disabled=!own;}
      set(k,own?e[k]:type[k]);
    }
  }
  function read(){
    const v={};
    for(const k of Object.keys(attributes)){
      const el=fields[k];
      v[k]=k==='dashed'?el.checked:k==='modes'?el.value.split(',').map(s=>s.trim()).filter(Boolean):
        typeof blank[k]==='number'?Number(el.value):el.value.trim();
    }
    if(individual)v.overrides=Object.keys(controls).filter(k=>controls[k].checked);
    return v;
  }
  return {fill,read};
}

export function catalogPanel(ui,hub){
  const {box,state,field,button,multiple,request}=ui;
  const op=hub?'hubTypes':'routeTypes',types=state.data[op];
  const picker=field('등록 종류','catalog',[['','새 종류'],...choices(types)]);
  const title=field('명칭','title'),description=field('설명','description');
  const icon=hub&&field('아이콘','icon'),active=hub&&field('사용','active',null,true);
  const features=hub&&multiple('기본 기능','features',Object.entries(state.features));
  const attrs=!hub&&attributesForm(ui,false);
  picker.onchange=()=>{
    const item=types[picker.value];
    title.value=item?.name||'';description.value=item?.description||'';
    if(hub){icon.value=item?.icon||'';active.checked=item?.active??true;select(features,item?.features||[]);}
    else attrs.fill(item||blank);
  };
  picker.onchange();
  button('종류 저장',()=>request(op,{id:picker.value,name:title.value.trim(),description:description.value,
    ...hub?{icon:icon.value,active:active.checked,features:values(features)}:attrs.read()}));
  if(!hub){
    const pairs=state.data.excludedPairs;
    const blocked=field('자동 생성 제외','excluded',pairs.map(([a,b],i)=>[i,ui.name(a)+' ↔ '+ui.name(b)]));
    button('제외 해제',()=>blocked.value&&request('allowPair',pairs[+blocked.value]));
  }
}

export function hubPanel({state,field,button,request,fields,multiple,box,hubs}){
  const traits=document.createElement('p');
  traits.style.whiteSpace='pre-wrap';
  traits.style.overflowWrap='anywhere';
  box.append(traits);
  const types=state.data.hubTypes;
  const type=field('거점 종류','hubType',[]);
  const summary=document.createElement('p');box.append(summary);
  const add=multiple('기능 추가','add',Object.entries(state.features));
  const remove=multiple('기능 제외','remove',Object.entries(state.features));
  function update(){
    const t=types[type.value==='미지정'?state.profiles[fields.a.value].baseType:type.value],features=new Set([...t.features,...values(add)]);
    values(remove).forEach(k=>features.delete(k));
    summary.textContent=t.description+' · 적용: '+([...features].map(k=>state.features[k]).join(', ')||'없음');
  }
  type.onchange=add.onchange=remove.onchange=update;
  button('거점 종류·기능 저장',()=>request('profile',{id:fields.a.value,type:type.value,add:values(add),remove:values(remove)}));
  return ()=>{
    const p=state.profiles[fields.a.value];
    traits.textContent='특징 · '+(hubs.get(fields.a.value)?.traits?.trim()||'미등록');
    type.replaceChildren();
    for(const [key,t] of Object.entries(types))if(t.active||p.type===key)
      type.add(new Option(key==='미지정'?'원본 사용 · '+types[p.baseType].name:t.name,key));
    type.value=state.data.hubProfiles[fields.a.value]?.type||'미지정';
    select(add,p.add);select(remove,p.remove);update();
  };
}

export function routePanel(ui,test,sea){
  const {state,box,fields,field,button,multiple,request,name,pair,options:hubs,draw,choose,locate,emphasize,placement,coords,message}=ui;
  const {data,info}=state;
  const types=data.routeTypes;
  const a=field('출발 A','a',hubs),b=field('도착 B','b',hubs);
  a.value=pair[0]||hubs[0][0];b.value=pair[1]||hubs[1][0];
  const endpoints=()=>({a:a.value,b:b.value});
  const key=e=>types[e.kind].name+' · '+name(e.a)+(e.both?' ↔ ':' → ')+name(e.b);
  button('A ⇄ B',()=>choose([b.value,a.value],test));
  button('선택 초기화',()=>choose([]));
  button(test?'직접 경로 관리':'이동 테스트',()=>choose([a.value,b.value],!test));
  if(test){
    if(state.isolated.length){
      field('고립 거점','isolated',[['','고립 거점 선택'],...state.isolated.map(i=>[i,name(i)])]).onchange=e=>{
        if(e.target.value){a.value=e.target.value;a.onchange();}
      };
    }
    const strategy=field('탐색 방식','strategy',options(['최단시간','최단거리','안전우선','지정 경로']));
    const mode=field('이동수단','mode');
    mode.placeholder='자동 · 선택 입력';
    const available=e=>!e.review&&!info[e.id].reason&&
      (!mode.value.trim()||!info[e.id].modes||info[e.id].modes.includes(mode.value.trim()));
    const custom=document.createElement('details');
    custom.innerHTML='<summary>지정 경로 · 구간 순서</summary>';box.append(custom);
    const next=field('다음 구간','next',[]),order=[];
    custom.append(next.parentElement);
    const trail=document.createElement('p');custom.append(trail);
    function update(){
      const current=order.at(-1)?.to||a.value;
      next.replaceChildren();
      for(const e of data.routes)if(available(e)&&(e.a===current||e.both&&e.b===current))next.add(new Option(key(e),e.id));
      trail.textContent=[a.value,...order.map(s=>s.to)].map(name).join(' → ');
      emphasize(order.map(s=>s.id));
    }
    button('구간 추가',()=>{
      const e=data.routes.find(r=>r.id===next.value);
      if(!e)return;
      order.push({id:e.id,to:e.a===(order.at(-1)?.to||a.value)?e.b:e.a});
      strategy.value='지정 경로';player.clear();update();
    });custom.append(box.lastChild);
    button('구간 취소',()=>{order.pop();player.clear();update();});custom.append(box.lastChild);
    strategy.onchange=()=>{player.clear();custom.open=strategy.value==='지정 경로';};
    button('경로 탐색',()=>{
      player.clear();
      return request('search',null,{...endpoints(),strategy:strategy.value,plan:true,
        ids:order.map(s=>s.id),mode:mode.value.trim()});
    });
    const player=playback({box,field,button,name,locate,emphasize});
    a.onchange=b.onchange=()=>{player.clear();order.length=0;update();ui.setPair([a.value,b.value]);};
    mode.oninput=()=>{player.clear();order.length=0;update();};
    update();return player;
  }
  const direct=field('두 거점 직결만','direct',null,pair.length===2);
  const route=field('경로','route',[]);
  const title=field('경로 명칭','routeName');
  const card=document.createElement('p');card.className='routeCard';box.append(card);
  const kind=field('경로 종류','kind',choices(types));
  const both=field('양방향','both',null,true),open=field('활성','open',null,true),review=field('검토 중','review',null,true);
  const access=field('통행 상태','access',options(states));
  const tuning=document.createElement('details');
  tuning.innerHTML='<summary>개별 속성 · 오른쪽 체크 시 기본값 대체</summary>';
  const first=box.children.length;
  const attrs=attributesForm(ui,true);
  tuning.append(...Array.from(box.children).slice(first));box.append(tuning);
  placement();
  const guide=field('A* 필수 경유점','waypoints',null,'[]');
  guide.title='[ [x,y], … ] · 경유점을 바꾼 뒤 다시 미리보기';
  const draft=()=>({...endpoints(),...attrs.read(),name:title.value.trim(),id:route.value,kind:kind.value,both:both.checked,open:open.checked,
    review:review.checked,access:access.value,via:coords()});
  button('경유점으로 복사',()=>{guide.value=fields.coords.value;});
  button('경유점 비우기',()=>{guide.value=fields.coords.value='[]';draw();});
  button('A* 미리보기',()=>request('preview',{...draft(),via:JSON.parse(guide.value)}));
  button('경로 저장',()=>request('route',draft()));
  button('경로 삭제',()=>route.value&&confirm('선택한 경로를 삭제할까요?')&&request('delete',{id:route.value}));
  const filters=document.createElement('details');filters.innerHTML='<summary>목록 필터 · 일괄 검토 · 자동 생성</summary>';
  const start=box.children.length;
  const country=field('국가별 경로','country',[['','모든 국가'],...new Map(hubs.map(([i])=>[ui.hubs.get(i).region,ui.hubs.get(i).country]))]);
  const type=field('유형 필터','type',[['','모든 유형'],...choices(types)]);
  const status=field('상태 필터','status',[['','전체'],...options(['검토','신규','확정','차단'])]);
  const source=field('생성 방식','source',[['','전체'],['auto','자동'],['manual','수동']]);
  const batch=multiple('다중 선택','batch',[]);
  const summary=document.createElement('p');box.append(summary);
  function update(){
    const visible=data.routes.filter(e=>ui.matches(e)&&(direct.checked?
      (e.a===a.value&&e.b===b.value||e.b===a.value&&e.a===b.value):(e.kind==='해상항로')===sea));
    route.replaceChildren(new Option('새 경로 · '+visible.length+'개 조회',''));batch.replaceChildren();
    for(const e of visible){
      const label=(info[e.id].reason?'차단 ':e.review?'검토 ':'확정 ')+(e.source==='manual'?'수동 ':'자동 ')+key(e);
      route.add(new Option(label,e.id));batch.add(new Option(label,e.id));
    }
    summary.textContent=visible.length+'개'+(country.value?' · 국내망 '+state.groups[country.value].length:'');
    route.onchange();
  }
  route.onchange=()=>{
    const e=data.routes.find(r=>r.id===route.value);
    if(e){a.value=e.a;b.value=e.b;ui.setPair([e.a,e.b]);}
    kind.value=e?.kind||(sea?'해상항로':'일반도로');
    attrs.fill(types[kind.value],e);
    both.checked=e?.both??true;open.checked=e?.open??true;review.checked=e?.review??true;
    access.value=e?.access||(e?.condition?'조건부 통행':'자유 통행');
    guide.value='[]';fields.coords.value=JSON.stringify(e?.via||[]);
    const t=e&&info[e.id];
    title.value=e?.name||'';title.placeholder=name(a.value)+' – '+name(b.value);
    card.hidden=!e;
    card.textContent=e?[e.id,key(e),[e.source==='manual'?'수동':'자동',t.reason?'차단 · '+t.reason:e.review?'검토':'확정',t.distance+' 단위'].join(' · '),
      '속도 ×'+fields.speed.value+' · 위험 '+fields.risk.value+' · '+access.value+' '+fields.condition.value].join('\n'):'';
    message.textContent=t?(t.individual?'개별 확인 필요 · ':'')+(t.reason||t.distance+' 단위 · '+t.seconds+'초 · '+t.fee+' G · 도하 '+t.crossings.map(p=>p.join(',')).join(' / ')):'';
    emphasize(e?[e.id]:[]);
  };
  kind.onchange=()=>{attrs.fill(types[kind.value],attrs.read());draw();};
  access.onchange=()=>{if(access.selectedIndex){tuning.open=true;const check=fields.condition.nextElementSibling;check.checked=true;check.onchange();}};
  for(const el of [direct,country,type,status,source])el.onchange=update;
  a.onchange=b.onchange=()=>{ui.setPair([a.value,b.value]);direct.checked=true;update();};
  batch.onchange=()=>emphasize(values(batch));
  button('필터 전체 선택',()=>{for(const o of batch.options)o.selected=true;batch.onchange();});
  button('유효 경로 확정',()=>request('batch',{ids:values(batch),action:'confirm'}));
  button('선택 삭제',()=>{const ids=values(batch);if(ids.length&&confirm(ids.length+'개 삭제?'))return request('batch',{ids,action:'delete'});});
  button(sea?'확정 항구 자동 연결':'A* 분리망 연결',()=>request(sea?'shipping':'detour'));
  filters.append(...Array.from(box.children).slice(start));box.append(filters);
  update();
}
