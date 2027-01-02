// Use the launcher's tab-scoped session for same-origin editor requests.
const mapFetch=window.frameElement?.worldData?.request ?? window.fetch.bind(window);
import {legend} from './legend.js';
import {dungeonPanel,entrances} from './dungeon-panel.js';
import {catalogPanel,hubPanel,routePanel} from './route-panel.js';
import * as T from 'three';

export function start({frame:[width,depth],points,invalidate,filter,move,follow,clearSelection,refreshProfile,nature,ink,project,flags,setHeight,focus}){
  const hubs=new Map(points.filter(p=>!p.reserved).map(p=>[p.id,p]));
  const name=id=>hubs.get(id)?.title||id;
  const mode=document.createElement('select');
  mode.setAttribute('aria-label','지도 편집 모드');
  for(const label of ['일반 보기','거점 편집','지형 편집','도로 편집','항로 편집','국경 편집','이동 경로 테스트','거점 종류 관리','경로 종류 관리','자연지형 편집'])mode.add(new Option(label));
  const $=id=>document.getElementById(id);
  const tools=$('tools'),properties=$('properties'),detail=document.querySelector('aside');
  tools.hidden=false;
  mode.add(new Option('던전 배치'));
  let dungeon,selectedSite,markers=[];
  const modes=[[0,'↖','일반 선택'],[1,'⌂','거점 편집'],[3,'⌁','경로 편집'],[10,'◆','던전 배치'],[9,'△','자연지형 편집'],[6,'▷','이동 테스트']];
  for(const [i,icon,title] of modes){
    const el=document.createElement('button');el.dataset.mode=i;el.setAttribute('aria-label',title);
    const symbol=document.createElement('b');symbol.textContent=icon;el.append(symbol,title);
    el.onclick=()=>{mode.selectedIndex=i;mode.onchange();};tools.append(el);
  }
  const more=document.createElement('details');more.innerHTML='<summary>모든 도구</summary>';more.append(mode);tools.append(more);
  const force=document.createElement('input');force.type='checkbox';
  const label=document.createElement('label');label.append(force,' 확대 제한 해제');label.title='확대 단계와 관계없이 표시';
  force.onchange=invalidate;tools.append(label);
  const reset=document.createElement('button');reset.textContent='선택 초기화';tools.append(reset);
  const edit=document.createElement('button');edit.textContent='종류·기능 편집';
  detail.append(edit);
  const box=document.createElement('section');box.id='routeBox';properties.append(box,detail);
  const keys=legend(()=>draw());
  let lines=[];
  const paths=new WeakMap();
  let height,terrain;
  const layers=new Set();
  const gridReady=mapFetch('/data/world-grid.json',{cache:'no-store'}).then(async r=>{
    if(r.status===403)throw Error('지도 편집 권한이 없습니다. 개발자 모드로 복귀한 뒤 월드맵을 다시 열어 주세요.');
    if(!r.ok)throw Error('지도 높이 데이터 요청 실패 (HTTP '+r.status+')');
    const grid=await r.json();
    terrain=grid.terrain;
    if(!Array.isArray(grid.height)||grid.height.length!==depth)
      throw Error('지도 높이 데이터와 지형 크기가 일치하지 않습니다.');
    height=grid.height.map(row=>Uint8Array.fromHex ? Uint8Array.fromHex(row) : Uint8Array.from(row.match(/../g),v=>parseInt(v,16)));
    setHeight(height);
  });
  let state,fields={},highlight=[],pair=[],player,editing,shown=true,requestNumber=0;
  const marker={position:new T.Vector3(),visible:false,active:false};
  function paintMarker(){
    ink.traveller(marker.visible?project(marker.position.x+width/2,marker.position.z+depth/2,marker.position.y):null);
  }
  function locate(point,track,leg){
    marker.active=!!point;marker.visible=!!point&&shown;
    if(point){
      const [x,y]=point;
      const h=(height[Math.floor(y)]?.[Math.floor(x)]||0)/4;
      const tunnel=state.data.routes.find(e=>e.id===leg.id)?.kind==='지하통로';
      marker.position.set(x-width/2,h+(tunnel?-3:0),y-depth/2);
      if(track)follow(marker.position);
    }
    paintMarker();
  }
  function emphasize(ids){highlight=ids;draw();}
  function setPair(ids){
    pair=ids.filter((id,i)=>id&&ids.indexOf(id)===i);
    for(const p of hubs.values())p.endpoint=p.id===pair[0]?'A':p.id===pair[1]?'B':'';
    filter();
  }
  function choose(ids,test=false){
    setPair(ids);
    mode.selectedIndex=pair.length===2?(test?6:3):0;
    if(!pair.length){editing=null;clearSelection();}
    render();
  }
  reset.onclick=()=>choose([]);

  const message=document.createElement('div');
  message.role='status';
  function field(label,key,options,value){
    const row=document.createElement('label');
    row.append(label);
    const el=document.createElement(options?'select':'input');
    el.setAttribute('aria-label',label);
    if(options)for(const item of options)el.add(new Option(item[1],item[0]));
    if(typeof value==='boolean'){el.type='checkbox';el.checked=value;}
    else if(value!=null)el.value=value;
    row.append(el);
    box.append(row);
    fields[key]=el;
    return el;
  }
  function button(label,fn){
    const el=document.createElement('button');
    el.textContent=label;
    el.onclick=()=>Promise.resolve().then(fn).catch(e=>message.textContent=e.message);
    box.append(el);
  }
  const list=k=>fields[k].value.split(',').map(s=>s.trim()).filter(Boolean);
  const coords=()=>{
    const points=JSON.parse(fields.coords.value);
    if(!Array.isArray(points)||!points.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)))throw Error('좌표 [x,y] 목록을 확인하세요.');
    return points;
  };
  function draw(){
    lines=[];
    if(!state){invalidate();return;}

    function line(points,color,style={},extra={}){
      const cached=paths.get(extra.route);
      const path=cached?.path||[];
      if(!cached)for(let i=1;i<points.length;i++){
        const [a,b]=points[i-1],[c,d]=points[i];
        const n=Math.max(1,Math.ceil(Math.hypot(c-a,d-b)));
        for(let j=i===1?0:1;j<=n;j++){
          const x=a+(c-a)*j/n,y=b+(d-b)*j/n;
          const end=extra.route&&(i===1&&j===0?extra.route.a:i===points.length-1&&j===n?extra.route.b:null);
          const z=end?hubs.get(end).pos.y:(height?.[Math.floor(y)]?.[Math.floor(x)]||0)/4;
          path.push([x,y,z]);
        }
      }
      let bounds=cached?.bounds;
      if(extra.route&&!cached){
        bounds=new T.Box3();
        const point=new T.Vector3();
        for(const [x,y,z] of path)bounds.expandByPoint(point.set(x-width/2,z,y-depth/2));
        bounds.expandByScalar(2);
        paths.set(extra.route,{path,bounds});
      }
      lines.push({points:path,bounds,style:{width:1.6,dashed:false,...style,color:typeof color==='number'?'#'+color.toString(16).padStart(6,'0'):color},minZoom:0,active:false,...extra});
    }
    markers=[];
    if($('layer').value!=='지하'&&mode.selectedIndex!==6){
      const draft=dungeon?.draft();
      for(const s of [...(state.data.dungeonSites||[]),draft]){
        if(!s||s!==draft&&s.id===fields.site?.value)continue;
        const pathsToSite=entrances(s);
        const def=state.dungeons.find(d=>d.id===s.dungeon);
        const country=$('country').value;
        if(s!==draft&&country&&def?.region!==country&&!pathsToSite.some(r=>hubs.get(r.hub)?.region===country))continue;
        markers.push({site:s,text:'던전 · '+(def?.name||s.dungeon)+(pathsToSite.length?'':' · 미연결'),active:s===draft});
        for(const r of pathsToSite){
          const h=hubs.get(r.hub);
          if(h&&shown)line([[h.x*width,h.y*depth],...r.via,r.entry],'#e19cff',{width:2.5,dashed:true},{active:s===draft});
          if(r.kind==='일반 진입')continue;
          markers.push({site:s,entry:r.entry,text:'입구 · '+r.kind,active:s===draft});
          if(shown)line([r.entry,s.point],'#ffb438',{width:3,dashed:false},{active:s===draft});
        }
      }
    }
    if(mode.selectedIndex===2)for(const key of Object.keys(state.data.tiles)){
      const [x,y]=key.split(',').map(Number);
      line([[x,y],[x+1,y],[x+1,y+1],[x,y+1],[x,y]],0x66ffff);
    }
    function mark(id,color){
      const p=hubs.get(id);if(!p)return;
      const x=p.x*width,y=p.y*depth;
      line([[x-2,y],[x,y-2],[x+2,y],[x,y+2],[x-2,y]],color);
    }
    if(flags.pins&&layers.has('고립'))state.isolated.forEach(id=>mark(id,0xff3344));
    if(flags.pins&&layers.has('검토 좌표'))Object.keys(state.issues).forEach(id=>mark(id,0xf38cff));
    if(shown&&layers.has('항구')&&flags.pins)state.data.ports.forEach(id=>mark(id,0x00ffff));
    if(flags.borders)for(const [x,y] of state.data.gates||[])line([[x-1,y-1],[x+1,y+1],[x+1,y-1],[x-1,y+1]],0x00ffff);
    if(flags.borders)for(const wall of state.data.walls)line(wall,0xce4943);
    if(shown)for(const route of state.data.routes){
      const a=hubs.get(route.a),b=hubs.get(route.b);
      if(!a||!b)continue;
      const active=highlight.includes(route.id);
      const t=state.info[route.id],status=t.reason?'차단':route.review?'검토':'확정';
      if(mode.selectedIndex===6 && (t.reason||route.review||(highlight.length&&!active)))continue;
      if(!active&&(!keys.allows(route,status)||!matches(route)))continue;
      const style={...state.data.routeTypes[route.kind]};
      for(const k of route.overrides||[])style[k]=route[k];
      const color=style.color;
      const group=state.groups[a.region]?.findIndex(part=>part.includes(a.id));
      const tint=layers.has('연결망')&&!highlight.includes(route.id)?new T.Color().setHSL((group*.31+[...Object.keys(state.groups)].indexOf(a.region)*.137)%1,.88,.63).getHex():color;
      const minZoom=['국가 간선도로','고속도로'].includes(route.kind)||route.kind==='해상항로'&&a.region!==b.region?0:
        ['지역도로','군사도로','해상항로','국경 통로'].includes(route.kind)?1:2;
      const title=route.name||a.title+' – '+b.title;
      const text=title+' · '+style.name+'\n'+a.title+(route.both?' ↔ ':' → ')+b.title+'\n'+t.distance.toFixed(2)+' 단위 · '+(route.source==='manual'?'수동':'자동')+' · '+status+' · '+route.id.slice(0,8);
      line([[a.x*width,a.y*depth],...route.via,[b.x*width,b.y*depth]],tint,style,
        {route,active,minZoom,blocked:!!t.reason,crossings:t.crossings||[],text});
    }

    if(fields.coords&&shown){
      let draft;
      try{draft=coords();}catch{draft=[];}
      const a=hubs.get(fields.a?.value),b=hubs.get(fields.b?.value);
      if(a&&!b&&draft.length)line([[a.x*width,a.y*depth],draft[0]],0xffed57);
      if(a&&b&&fields.route.value&&JSON.stringify(draft)===JSON.stringify(state.data.routes.find(r=>r.id===fields.route.value)?.via))draft=[];
      if(a&&b&&(draft.length||fields.placing.checked))line([[a.x*width,a.y*depth],...draft,[b.x*width,b.y*depth]],0xffffff);
      else line(draft,0xffffff);
      for(const [x,y] of draft)line([[x-1,y],[x+1,y],[x,y-1],[x,y+1]],0xffffff);
    }
    invalidate();
  }
  function matches(e){
    const country=fields.country?.value,type=fields.type?.value,status=fields.status?.value;
    const source=fields.source?.value;
    const region=document.getElementById('country').value;
    return (!region||[e.a,e.b].some(i=>hubs.get(i)?.region===region))
      &&(!source||source===(e.source==='manual'?'manual':'auto'))&&(!country||[e.a,e.b].some(i=>hubs.get(i)?.region===country))&&(!type||type===e.kind)
      &&(status==="신규"?e.source==="manual"||e.source==="교통망 A*"||e.source==="교통망 보강":!status||status===(state.info[e.id].reason?'차단':e.review?'검토':'확정'));
  }
  function multiple(label,key,options){
    const el=field(label,key,options);
    el.multiple=true;el.size=6;el.selectedIndex=-1;
    return el;
  }
  const selected=el=>Array.from(el.selectedOptions,o=>o.value);
  async function request(op,value,extra={}){
    const number=++requestNumber;
    const form=fields;
    await gridReady;
    message.textContent='처리 중…';
    const res=await mapFetch('/api/world-navigation',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({op,value,version:state?.version,...extra})});
    const result=await res.json();
    if((op==='preview'||op==='search')&&(number!==requestNumber||fields!==form||
      fields.a.value!==(value||extra).a||fields.b.value!==(value||extra).b))return;
    if(op==='search'&&(fields.strategy.value!==extra.strategy||fields.mode.value.trim()!==extra.mode))return;
    if(!res.ok)throw Error(result.error);
    if(op==='preview'){
      if(value.kind!==fields.kind.value)return;
      fields.coords.value=JSON.stringify(result.via);highlight=[];draw();
      message.textContent='저장 전 후보 · '+result.info.distance+' 단위 · '+result.info.seconds+'초';return;
    }
    if(op==='search'){
      if(result.error)player.clear();else player.load(result);
      message.textContent=result.error||'탐색 완료';
      return;
    }
    if(op==='apply')return window.frameElement.worldData.sync();
    state=result;keys.load(state.data);
    for(const p of hubs.values()){
      p.issue=result.issues[p.id];p.profile=result.profiles[p.id];
      p.category=result.data.hubTypes[p.profile.type];
      p.features=p.profile.features.map(k=>result.features[k]);
    }
    refreshProfile(result.data.hubTypes);
    filter();
    render();
    if(op==='route'&&fields.route){
      fields.route.value=state.data.routes.at(-1).id;
      fields.route.onchange();
      message.textContent='저장 완료 · '+message.textContent;
    }else if(op==='batch'){
      const done=value.ids.filter(id=>value.action==='delete'?!state.info[id]:!state.info[id].reason&&!state.data.routes.find(e=>e.id===id)?.review).length;
      message.textContent=done+'개 처리 · '+(value.ids.length-done)+'개 제외(차단·터널·부두 개별 검토)';
    }else if(op!=='read')message.textContent='저장 완료 · 경로 '+state.data.routes.length+'개 '+Object.entries(state.diagnostics||{}).map(([k,v])=>k+' '+v).join(' · ');
  }
  function render(){
    dungeon=null;
    player?.clear();player=null;
    const m=mode.selectedIndex;
    for(const el of tools.querySelectorAll('[data-mode]'))el.setAttribute('aria-pressed',String(+el.dataset.mode===(m===4?3:m)));
    if(m!==9)nature.clear();
    properties.hidden=!m&&!editing;properties.open=true;
    properties.querySelector('summary').textContent=m?mode.options[m].textContent:'거점 정보';
    if(m||editing)$('legend').open=false;
    detail.hidden=m!==0||!editing;
    box.hidden=!m;
    $('mapChoices').hidden=true;
    document.querySelector('main>canvas').style.cursor='default';
    fields={};highlight=[];
    box.replaceChildren();
    message.textContent='';
    if(!m||!state){draw();return;}
    const {data,info,kinds,issues}=state;
    const options=[...hubs].map(([id,p])=>[id,p.title+' · '+id+(issues[id]?' ⚠ '+issues[id]:'')]);
    const endpoints=()=>({a:fields.a.value,b:fields.b.value});
    const props=()=>({open:fields.open.checked,speed:+fields.speed.value,risk:+fields.risk.value,condition:fields.condition.value.trim()});
    function settings(){
      field('통행 가능','open',null,true);
      field('속도 배율','speed',null,1);
      field('위험도 0–100','risk',null,0);
      field('필요 조건','condition');
    }
    function fill(obj){
      for(const [key,v] of Object.entries(obj)){
        const el=fields[key];
        if(el)el[el.type==='checkbox'?'checked':'value']=v;
      }
    }
    function placement(){
      field('지도 클릭으로 지정','placing',null,false);
      field('좌표 [x,y] 목록','coords',null,'[]').onchange=draw;
      button('마지막 점 취소',()=>{fields.coords.value=JSON.stringify(coords().slice(0,-1));draw();});
    }

    const toggles=document.createElement('details');
    toggles.innerHTML='<summary>표시 레이어 · 연결망</summary>';
    for(const key of ['항구','고립','검토 좌표','연결망']){
      const el=field(key,'show'+key,null,layers.has(key));
      toggles.append(el.parentElement);
      el.onchange=()=>{if(el.checked)layers.add(key);else layers.delete(key);draw();};
    }
    if(m!==9)box.append(toggles);
    const ui={box,state,fields,field,button,multiple,request,name,pair,options,hubs,draw,choose,locate,emphasize,placement,coords,message,matches,setPair};
    if(m===10){
      dungeon=dungeonPanel(ui,mapFetch,selectedSite,focus,terrain);
      selectedSite=null;
    }else if(m===9)nature.panel(ui);
    else if(m===7||m===8)catalogPanel(ui,m===7);
    else if(m===1){
      field('거점','a',options);
      if(editing)fields.a.value=editing;
      const profile=hubPanel(ui);
      fields.a.onchange=()=>{editing=fields.a.value;profile();const p=hubs.get(fields.a.value);fields.coords.value=JSON.stringify([[p.x*width,p.y*depth]]);draw();};
      placement();fields.a.onchange();
      button('좌표 저장',()=>{const [x,y]=coords()[0];return move({id:fields.a.value,x:x/width,y:y/depth});});
      const fixes=multiple('좌표 보정 후보','fixes',Object.entries(state.candidates).map(([id,c])=>[id,name(id)+' · '+c.layer+' · '+c.distance+(c.enclosed?' · 고립 주의':'')]));
      const preview=document.createElement('div');
      box.append(preview);
      fixes.onchange=()=>{
        const id=selected(fixes)[0],c=state.candidates[id];
        if(!c)return;
        fields.a.value=id;
        fields.coords.value=JSON.stringify([c.point]);
        preview.textContent=name(id)+' · '+c.reason+' · '+c.old.map(n=>n.toFixed(2)).join(', ')+' → '+c.point.join(', ')+' · 선택 '+selected(fixes).length;
        draw();
      };
      button('후보 전체 선택',()=>{for(const o of fixes.options)o.selected=true;fixes.onchange();});
      button('선택 좌표 적용',()=>{const ids=selected(fixes);if(ids.length&&confirm(ids.length+'곳의 원본 좌표를 변경할까요?'))return request('apply',ids);});
      button('의도적 고립 전환',()=>{const ids=new Set(data.intentional||[]),id=fields.a.value;if(ids.has(id))ids.delete(id);else ids.add(id);return request('intentional',[...ids]);});
      box.append(' 고립 유지: '+((data.intentional||[]).map(name).join(', ')||'없음'));
      const ports=field('항구 후보','ports',[['','선택'],...Object.entries(state.portCandidates).map(([i,p])=>[i,name(i)+' · '+p.kind+' · '+p.distance])]);
      ports.onchange=()=>{if(ports.value){
        fields.a.value=ports.value;fields.a.onchange();
        preview.textContent=name(ports.value)+' · 접안 후보 '+state.portCandidates[ports.value].shore.join(', ');
      }};
      button('항구 지정 / 해제',()=>{
        const id=fields.a.value;
        return request('ports',data.ports.includes(id)?data.ports.filter(i=>i!==id):[...data.ports,id]);
      });
      box.append(' 항구: '+(data.ports.map(name).join(', ')||'없음'));
    }else if(m===2){
      const key=field('지형','key',Object.entries(data.rules).map(([k,r])=>[k,r.name]));
      settings();field('허용 수단(쉼표)','modes');
      key.onchange=()=>fill(data.rules[key.value]);key.onchange();
      button('속성 저장',()=>request('rule',{...data.rules[key.value],...props(),modes:list('modes')}));
      placement();
      button('선택 칸 지형 적용',()=>request('tile',{point:coords()[0],key:key.value}));
    }else if(m===5){
      const wall=field('국경 성벽','wall',[['','새 성벽'],...data.walls.map((_,i)=>[i,'성벽 '+(i+1)])]);
      placement();
      wall.onchange=()=>{fields.coords.value=JSON.stringify(data.walls[wall.value]||[]);draw();};
      field('관문 좌표 목록','gates',null,JSON.stringify(data.gates||[]));
      button('선택 성벽 첫 구간 중앙 추가',()=>{
        const [a,b]=coords();
        fields.gates.value=JSON.stringify([...JSON.parse(fields.gates.value),a.map((v,j)=>(v+b[j])/2)]);
      });
      button('관문 저장',()=>request('gates',JSON.parse(fields.gates.value)));
      button('성벽 저장',()=>{const lines=data.walls.slice();lines[wall.value||lines.length]=coords();return request('walls',lines);});
      button('삭제',()=>request('walls',data.walls.filter((_,i)=>String(i)!==wall.value)));
    }else{
      player=routePanel(ui,m===6,m===4);
    }
    box.append(message);
    properties.scrollTop=0;
    draw();
  }
  const error=e=>{properties.hidden=false;box.hidden=false;message.textContent=e.message;box.append(message);};
  mode.onchange=()=>{
    more.open=false;
    if(![3,4,6].includes(mode.selectedIndex))setPair([]);
    if(mode.selectedIndex!==1){editing=null;clearSelection();}
    if(state)render();
  };
  box.addEventListener('change',()=>{document.querySelector('main>canvas').style.cursor=fields.placing?.checked||nature.placing()?'crosshair':'default';});
  edit.onclick=()=>{mode.selectedIndex=1;render();};
  document.getElementById('country').addEventListener('change',()=>fields.country?.onchange?fields.country.onchange():draw());
  request('read').catch(error);
  $('layer').addEventListener('change',draw);
  return {
    markers:()=>{if(flags.pins)for(const item of markers)ink.dungeon(project(...(item.entry||item.site.point)),item);},
    show:value=>{shown=value;marker.visible=value&&!!marker.active;draw();},
    paint:(zoom,frustum)=>{
      ink.roads(lines,project,zoom,force.checked,highlight.length>0,frustum);
      paintMarker();
    },
    force:()=>force.checked,
    mode:()=>mode.selectedIndex,
    detail:()=>mode.selectedIndex===0,
    reset:()=>choose([]),
    select:item=>{
      if(item.site){
        if(!item.site.id)return;
        selectedSite=item.site;mode.selectedIndex=10;mode.onchange();return;
      }
      if(item.feature){nature.select(item.feature);properties.open=true;return;}
      if(!item.route)return;
      const e=item.route;
      editing=null;clearSelection();setPair([e.a,e.b]);
      mode.selectedIndex=e.kind==='해상항로'?4:3;render();
      fields.route.value=e.id;fields.route.onchange();
    },
    placing:()=>fields.placing?.checked||nature.placing(),
    place:p=>{
      if(dungeon){dungeon.place(p);return;}
      if(nature.placing()){nature.place(p);return;}
      try{
        fields.coords.value=JSON.stringify([1,2].includes(mode.selectedIndex)?[p]:[...coords(),p]);
        if(fields.waypoints)fields.waypoints.value=JSON.stringify([...JSON.parse(fields.waypoints.value),p]);
        draw();
      }catch{message.textContent='좌표 배열을 확인하세요';}
    },
    pick:p=>{
      if(p.reserved){choose([]);return;}
      editing=p.id;
      if(!mode.selectedIndex){render();return;}
      if(mode.selectedIndex===1&&fields.a){properties.open=true;fields.a.value=p.id;fields.a.onchange();return;}
      if(![3,4,6].includes(mode.selectedIndex))return;
      if(pair.length!==1){setPair([p.id]);render();}
      else if(pair[0]!==p.id)choose([pair[0],p.id],mode.selectedIndex===6);
    }
  };
}
