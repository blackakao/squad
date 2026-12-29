import * as T from 'three';

export function start({frame:[width,depth],points,scene,invalidate,filter,move}){
  const hubs=new Map(points.filter(p=>!p.reserved).map(p=>[p.id,p]));
  const name=id=>hubs.get(id)?.title||id;
  const mode=document.createElement('select');
  mode.setAttribute('aria-label','지도 편집 모드');
  for(const label of ['일반 보기','거점 편집','지형 편집','도로 편집','항로 편집','국경 편집','이동 경로 테스트'])mode.add(new Option(label));
  document.querySelector('header').append(mode);
  const box=document.createElement('section');
  box.id='routeBox';
  box.hidden=true;
  document.querySelector('main').append(box);
  const layer=new T.Group();
  scene.add(layer);
  let height;
  const layers=new Set(['도로','성벽','항구']);
  const gridReady=fetch('/data/world-grid.json').then(r=>r.json()).then(grid=>{
    height=grid.height.map(row=>Uint8Array.fromHex ? Uint8Array.fromHex(row) : Uint8Array.from(row.match(/../g),v=>parseInt(v,16)));
  });
  let state,fields={},highlight=[],path=[];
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
  const coords=()=>JSON.parse(fields.coords.value);
  function draw(){
    for(const obj of [...layer.children]){
      layer.remove(obj);obj.geometry.dispose();obj.material.dispose();
    }
    if(!mode.selectedIndex||!state){invalidate();return;}
    const groups=new Map();
    const heights=new Map([...hubs.values()].map(p=>[[p.x*width,p.y*depth].join(','),p.pos.y]));
    function line(points,color){
      if(!groups.has(color))groups.set(color,[]);
      const values=groups.get(color);
      for(let i=1;i<points.length;i++){
        const [a,b]=points[i-1], [c,d]=points[i];
        const n=Math.max(1,Math.ceil(Math.hypot(c-a,d-b)));
        for(let j=0;j<=n;j++){
          const x=a+(c-a)*j/n,y=b+(d-b)*j/n;
          const z=heights.get([x,y].join(','))??((height?.[Math.floor(y)]?.[Math.floor(x)]||0)/4);
          values.push(x-width/2,z+1,y-depth/2);
          if(j&&j<n)values.push(x-width/2,z+1,y-depth/2);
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
    if(layers.has('고립'))state.isolated.forEach(id=>mark(id,0xff3344));
    if(layers.has('검토 좌표'))Object.keys(state.issues).forEach(id=>mark(id,0xf38cff));
    if(layers.has('항구'))state.data.ports.forEach(id=>mark(id,0x00ffff));
    if(layers.has('성벽'))for(const [x,y] of state.data.gates||[])line([[x-1,y-1],[x+1,y+1],[x+1,y-1],[x-1,y+1]],0x00ffff);
    if(layers.has('성벽'))for(const wall of state.data.walls)line(wall,0xce4943);
    for(const route of state.data.routes){
      if(layers.has('숨김:'+route.kind)&&!highlight.includes(route.id))continue;
      const a=hubs.get(route.a),b=hubs.get(route.b);
      if(!a||!b)continue;
      if(!highlight.includes(route.id)&&(!layers.has('도로')||!matches(route)))continue;
      const color=highlight.includes(route.id)?0xffee00:state.info[route.id].reason?0xee4070:route.review?0xffba68:0x42ffcd;
      const group=state.groups[a.region]?.findIndex(part=>part.includes(a.id));
      const tint=layers.has('연결망')&&!highlight.includes(route.id)?new T.Color().setHSL((group*.31+[...Object.keys(state.groups)].indexOf(a.region)*.137)%1,.88,.63).getHex():color;
      line([[a.x*width,a.y*depth],...route.via,[b.x*width,b.y*depth]],tint);
    }
    if(fields.coords){
      const draft=coords();
      const a=hubs.get(fields.a?.value),b=hubs.get(fields.b?.value);
      if(a&&!b&&draft.length)line([[a.x*width,a.y*depth],draft[0]],0xffed57);
      if(a&&b&&(draft.length||fields.placing.checked||fields.route.value))line([[a.x*width,a.y*depth],...draft,[b.x*width,b.y*depth]],0xffffff);
      else line(draft,0xffffff);
      for(const [x,y] of draft)line([[x-1,y],[x+1,y],[x,y-1],[x,y+1]],0xffffff);
    }
    for(const [color,values] of groups){
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(values,3));
      const obj=new T.LineSegments(geo,new T.LineBasicMaterial({color,depthTest:false,depthWrite:false,transparent:true,opacity:.85}));
      obj.renderOrder=color===0xffee00?9:5;
      layer.add(obj);
    }
    invalidate();
  }
  function matches(e){
    const country=fields.country?.value,type=fields.type?.value,status=fields.status?.value;
    return (!country||[e.a,e.b].every(i=>hubs.get(i)?.region===country))&&(!type||type===e.kind)
      &&(!status||status===(state.info[e.id].reason?'차단':e.review?'검토':'확정'));
  }
  function multiple(label,key,options){
    const el=field(label,key,options);
    el.multiple=true;el.size=6;el.selectedIndex=-1;
    return el;
  }
  const selected=el=>Array.from(el.selectedOptions,o=>o.value);
  async function request(op,value,extra={}){
    await gridReady;
    message.textContent='처리 중…';
    const res=await fetch('/api/world-navigation',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({op,value,version:state?.version,...extra})});
    const result=await res.json();
    if(!res.ok)throw Error(result.error);
    if(op==='search'){
      highlight=result.ids||[];
      draw();
      message.textContent=result.error||result.path.map(name).join(' → ')+' · '+result.distance+' 단위 · '+result.seconds+'초 · 통행 가능';
      return;
    }
    if(op==='apply')return window.frameElement.worldData.sync();
    state=result;
    for(const p of points)p.issue=result.issues[p.id];
    filter();
    render();
    if(op==='route'){
      fields.route.value=state.data.routes.at(-1).id;
      fields.route.onchange();
      message.textContent='저장 완료 · '+message.textContent;
    }else if(op==='batch'){
      const done=value.ids.filter(id=>value.action==='delete'?!state.info[id]:!state.info[id].reason).length;
      message.textContent=done+'개 처리 · '+(value.ids.length-done)+'개 차단 제외';
    }else if(op!=='read')message.textContent='저장 완료 · 경로 '+state.data.routes.length+'개';
  }
  function render(){
    const m=mode.selectedIndex;
    box.hidden=!m;
    fields={};highlight=[];path=[];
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
    box.append('검토 '+Object.keys(issues).length+'곳 · 주황 검토 / 민트 확정 / 분홍 차단');
    const toggles=document.createElement('details');
    toggles.innerHTML='<summary>표시 레이어 · 연결망</summary>';
    for(const key of ['도로','성벽','항구','고립','검토 좌표','연결망']){
      const el=field(key,'show'+key,null,layers.has(key));
      toggles.append(el.parentElement);
      el.onchange=()=>{if(el.checked)layers.add(key);else layers.delete(key);draw();};
    }
    for(const kind of kinds){
      const key='숨김:'+kind;
      const el=field(kind,key,null,!layers.has(key));
      toggles.append(el.parentElement);
      el.onchange=()=>{if(el.checked)layers.delete(key);else layers.add(key);draw();};
    }
    box.append(toggles);
    if(m===1){
      field('거점','a',options);
      fields.a.onchange=()=>{const p=hubs.get(fields.a.value);fields.coords.value=JSON.stringify([[p.x*width,p.y*depth]]);draw();};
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
      const sea=m===4;
      const routes=data.routes.filter(e=>(e.kind===kinds[3])===sea);
      if(m!==6)field('경로','route',[]);
      const choices=options.filter(([id])=>!sea||data.ports.includes(id));
      field('출발','a',choices);
      field('도착','b',choices).selectedIndex=1;
      if(m===6){
        const connected=new Set(data.routes.filter(e=>!info[e.id].reason).flatMap(e=>[e.a,e.b]));
        const isolated=options.filter(([id])=>!connected.has(id));
        field('고립 '+isolated.length+'곳','isolated',[['','검토 포함'],...isolated]).onchange=e=>{
          if(e.target.value)fields.a.value=e.target.value;
        };
        field('검토 경로 포함','review',null,true);
        field('이동수단','mode');field('충족 조건(쉼표)','conditions');
        button('최단 시간 탐색',()=>request('search',null,{...endpoints(),review:fields.review.checked,mode:fields.mode.value,conditions:list('conditions')}));
      }else{
        field('유형','kind',kinds.filter(k=>(k===kinds[3])===sea).map(k=>[k,k]));
        field('양방향','both',null,true);field('검토 중','review',null,true);
        settings();field('허용 수단(쉼표)','modes');placement();
        const countries=new Map([...hubs.values()].map(p=>[p.region,p.country]));
        field('국내 연결망','country',[['','모든 국가'],...countries]);
        field('도로 유형 필터','type',[['','모든 유형'],...kinds.map(k=>[k,k])]);
        field('상태 필터','status',[['','전체'],...['검토','확정','차단'].map(k=>[k,k])]);
        const batch=multiple('다중 선택','batch',[]);
        const summary=document.createElement('div');box.append(summary);
        function update(){
          const visible=routes.filter(matches);
          batch.replaceChildren();fields.route.replaceChildren(new Option('새 경로',''));
          for(const e of visible){
            const label=(info[e.id].reason?'차단 ':e.review?'검토 ':'확정 ')+name(e.a)+(e.both?' ↔ ':' → ')+name(e.b);
            batch.add(new Option(label,e.id));fields.route.add(new Option(label,e.id));
          }
          const groups=state.groups[fields.country.value];
          summary.textContent=visible.length+'개'+(groups?' · 연결망 '+groups.length+' · 최대 '+groups[0].length+'곳':'');
          highlight=[];fields.coords.value='[]';draw();
        }
        for(const el of [fields.country,fields.type,fields.status])el.onchange=update;
        update();
        batch.onchange=()=>{highlight=selected(batch);draw();};
        button('필터 전체 선택',()=>{for(const o of batch.options)o.selected=true;batch.onchange();});
        button('유효 경로 확정',()=>request('batch',{ids:selected(batch),action:'confirm'}));
        button('선택 삭제',()=>{const ids=selected(batch);if(ids.length&&confirm(ids.length+'개 경로 삭제?'))return request('batch',{ids,action:'delete'});});
        button(sea?'확정 항구 자동 연결':'A* 분리망 연결',()=>request(sea?'shipping':'detour'));
        fields.route.onchange=()=>{
          const e=routes.find(r=>r.id===fields.route.value);
          if(!e)return render();
          fill(e);fields.modes.value=(e.modes||[]).join(",");fields.coords.value=JSON.stringify(e.via);
          highlight=[e.id];draw();
          const t=info[e.id];message.textContent=(t.distance??'-')+' 단위 · '+(t.reason||t.seconds+'초');
        };
        fields.a.onchange=fields.b.onchange=draw;
        button('경로 저장',()=>request('route',{...endpoints(),...props(),modes:list('modes'),id:fields.route.value,kind:fields.kind.value,both:fields.both.checked,review:fields.review.checked,via:coords()}));
        button('삭제',()=>fields.route.value&&request('delete',{id:fields.route.value}));
        if(!sea)button('인접 도로 자동 생성',()=>request('generate'));
        else if(choices.length<2)box.append(' 거점 편집에서 항구 2곳을 지정하세요.');
      }
    }
    box.append(message);
    draw();
  }
  mode.onchange=()=>{if(!state)request('read').catch(e=>{box.hidden=false;box.textContent=e.message;});else render();};
  return {
    placing:()=>fields.placing?.checked,
    place:p=>{
      try{fields.coords.value=JSON.stringify([1,2].includes(mode.selectedIndex)?[p]:[...coords(),p]);draw();}
      catch{message.textContent='좌표 배열을 확인하세요';}
    },
    pick:p=>{
      if(!fields.a||p.reserved)return;
      const key=fields.b&&path.length%2?'b':'a';
      if([...fields[key].options].some(o=>o.value===p.id)){
        fields[key].value=p.id;fields[key].onchange?.();path.push(p.id);
      }
    }
  };
}
