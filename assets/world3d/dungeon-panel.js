export function entrances(site){
  return site.entrances??(site.hub?[{...site,entry:site.point,kind:'일반 진입',auto:true,seconds:0,risk:0,gear:'',specialDistance:0}]:[]);
}

export function dungeonPanel({state,box,field,button,message,name,draw},fetchMap,selected,focus,terrain){
  const catalog=state.dungeons||[];
  const title=id=>catalog.find(d=>d.id===id)?.name||id;
  const list=field('등록 위치','site',[]);
  const picker=field('던전 목록','dungeon',[]);
  function refreshPicker(site){
    const assigned=new Set(window.frameElement?.worldData?.linkedDungeons||[]);
    for(const s of state.data.dungeonSites||[])assigned.add(s.dungeon);
    picker.replaceChildren();
    for(const d of catalog){
      const current=d.id===site?.dungeon;
      if(assigned.has(d.id)&&!current)continue;
      const option=new Option(d.name+(d.active?'':' (비활성)'),d.id);
      // Keep the existing value for edits without offering it as a new placement.
      option.hidden=current;
      picker.add(option);
    }
    if(site)picker.value=site.dungeon;
    if(!picker.options.length)picker.add(new Option('배치 가능한 던전 없음',''));
  }
  const place=field('지도 클릭으로 지정','placing',null,true);
  const target=field('클릭 대상','clickTarget',[['site','던전 위치'],['entry','입구 직접 지정']]);
  const info=document.createElement('p');info.className='routeCard';box.append(info);
  const tab=field('진입로','entryIndex',[]);
  const kind=field('진입 방식','entryKind',state.entryTypes.map(k=>[k,k]));
  const seconds=field('특수 이동시간(초)','entryTime',null,0);
  const risk=field('위험도 0~100','entryRisk',null,0);
  const gear=field('필요 장비·조건','entryGear');
  for(const input of [seconds,risk]){input.type='number';input.min=0;}
  seconds.max=86400;risk.max=100;gear.maxLength=120;
  let draft,serial=0,entries=[],index=0,point,ready=false;
  const fresh=()=>({kind:'암벽 등반',auto:true,seconds:0,risk:0,gear:''});
  function refreshList(){
    list.replaceChildren(new Option('새 위치',''));
    for(const s of state.data.dungeonSites||[]){
      const hubs=entrances(s).map(r=>name(r.hub)).join(', ')||'미연결';
      list.add(new Option(title(s.dungeon)+' · '+hubs+' · '+s.point.join(','),s.id));
    }
  }
  function cursor(on){
    place.checked=on;
    document.querySelector('main>canvas').style.cursor=on?'crosshair':'default';
  }
  function controls(){
    picker.disabled=!Array.from(picker.options).some(o=>!o.hidden&&o.value);
    tab.replaceChildren(...entries.map((r,i)=>new Option((i+1)+' · '+r.kind+(r.auto?' · 자동':' · 직접'),i)));
    tab.selectedIndex=index;
    const r=entries[index];
    for(const el of [tab,kind,seconds,risk,gear])el.disabled=!r;
    kind.value=r?.kind||'';seconds.value=r?.seconds||0;risk.value=r?.risk||0;gear.value=r?.gear||'';
  }
  function display(s){
    draft=s;
    const lines=s?['던전 위치 '+s.point.join(', ')+' · '+(s.terrain||'지형 확인 중')]:['던전을 선택한 뒤 지도에서 위치를 찍으세요.'];
    if(s&&!s.entrances.length)lines.push(entries.length?'접근로 미확정':'미연결 · 입구 없음');
    for(const [i,r] of (s?.entrances||[]).entries()){
      lines.push((i+1)+'. '+name(r.hub)+' → 입구 '+r.entry.join(', ')+' · '+r.distance.toFixed(2)+' 단위',
        r.kind+' → '+title(s.dungeon)+' · '+r.specialDistance.toFixed(2)+' 단위');
    }
    info.textContent=lines.join('\n');draw();
  }
  function load(s){
    serial++;message.textContent='';list.value=s?.id||'';
    refreshPicker(s);
    target.value='site';cursor(!s);point=s?.point;index=0;ready=!!s;
    entries=s?entrances(s).map(r=>({...r})):[{...fresh(),kind:'일반 진입'}];
    controls();display(s?{...s,entrances:entries}:null);
  }
  list.onchange=()=>{const s=state.data.dungeonSites?.find(v=>v.id===list.value);load(s);if(s)focus(s.point);};
  tab.onchange=()=>{index=tab.selectedIndex;controls();};
  target.onchange=()=>cursor(true);
  async function send(op){
    const preview=op==='dungeonPreview',token=++serial;
    if(preview){
      ready=false;
      display(point?{point,dungeon:picker.value,entrances:[]}:null);
      if(!point)return;
    }
    if(!picker.value){message.textContent='던전 목록을 확인하세요.';return;}
    const value={id:list.value,dungeon:picker.value,point,entrances:entries.map(({kind,auto,entry,seconds,risk,gear})=>({kind,auto,entry,seconds,risk,gear}))};
    message.textContent=preview?'인근 거점 접근로 탐색 중…':'저장 중…';
    if(!preview)for(const el of box.querySelectorAll('input,select,button'))el.disabled=true;
    try{
      const res=await fetchMap('/api/world-navigation',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({op,value,version:state.version})});
      const data=await res.json();
      if(preview&&(token!==serial||!info.isConnected))return;
      if(!res.ok)throw Error(data.error);
      if(preview){
        ready=true;display(data);message.textContent='미리보기 · 등록 전입니다.';return;
      }
      state.version=data.version;state.data.dungeonSites=data.sites;
      if(!info.isConnected){draw();return;}
      refreshList();load(op==='dungeonRemove'?null:data.sites.at(-1));
      message.textContent=op==='dungeonRemove'?'배치 해제 완료':'던전 배치 저장 완료';
    }catch(e){if(token===serial&&info.isConnected)message.textContent=e.message;}
    finally{if(!preview){for(const el of box.querySelectorAll('input,select,button'))if(el!==picker)el.disabled=false;controls();}}
  }
  const preview=()=>send('dungeonPreview');
  picker.onchange=preview;
  kind.onchange=()=>{
    const r=entries[index];r.kind=kind.value;
    if(r.kind==='일반 진입'){r.auto=true;delete r.entry;}
    controls();preview();
  };
  for(const el of [seconds,risk,gear])el.oninput=()=>{
    Object.assign(entries[index],{seconds:+seconds.value,risk:+risk.value,gear:gear.value});
  };
  button('입구 자동 탐색',()=>{
    if(!entries.length){entries.push(fresh());index=0;}
    const r=entries[index];if(r.kind==='일반 진입')r.kind='암벽 등반';
    r.auto=true;delete r.entry;target.value='site';cursor(false);controls();return preview();
  });
  button('입구 직접 지정',()=>{target.value='entry';cursor(true);message.textContent='통행 가능한 지상 입구를 클릭하세요.';});
  button('입구 추가',()=>{
    if(entries.length>=8)throw Error('입구는 최대 8곳입니다.');
    index=entries.push(fresh())-1;controls();return preview();
  });
  button('입구 삭제',()=>{
    entries.splice(index,1);index=Math.max(0,index-1);controls();return preview();
  });
  button('미연결로 설정',()=>{entries=[];index=0;target.value='site';controls();return preview();});
  button('던전 등록 / 변경',()=>{
    if(!ready)throw Error('위치를 지정하고 탐색 완료를 기다리거나 미연결로 설정하세요.');
    return send('dungeonPlace');
  });
  button('배치 해제',()=>{
    if(list.value&&confirm('원본은 유지하고 지도 배치와 모든 입구를 해제할까요?'))return send('dungeonRemove');
  });
  button('새 위치',()=>load(null));
  refreshList();load(selected);
  return {draft:()=>draft,place:p=>{
    if(place.disabled)return;
    if(document.getElementById('layer').value==='지하'){message.textContent='지상으로 전환하세요.';return;}
    if(target.value==='entry'){
      if(!point){message.textContent='먼저 던전 위치를 지정하세요.';return;}
      if(!entries.length)entries.push(fresh());
      const r=entries[index];if(r.kind==='일반 진입')r.kind='암벽 등반';
      r.auto=false;r.entry=p;controls();
    }else{
      const [x,y]=p.map(Math.floor);
      const key=state.data.tiles[x+','+y]??terrain[y]?.[x];
      if(!point&&entries[0]?.kind==='일반 진입'&&key==='C'){
        entries[0].kind='암벽 등반';controls();
      }
      point=p;
    }
    preview();
  }};
}
