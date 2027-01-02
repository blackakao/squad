const WorldMap = (() => {
  function render(root, model, path, send, choosingRoute=false) {
    const dev = !Accounts.player;
    const {rows, state} = model;
    const travel=state.travel;
    const index = new Map(rows.map(r=>[r.id,r]));
    const origin=index.get(state.hub);
    const selecting=choosingRoute && !dev && !travel && origin;
    const blocked=state.jobs.some(j=>!j.claimed)?'진행 중인 활동을 먼저 정산하세요.':
      model.fatigueBlock && Object.values(state.members).some(m=>m.fatigue>=model.fatigueMax)?'탈진한 구성원을 먼저 쉬게 하세요.':'';
    const exportRestricted=origin && !state.civic?.[origin.region]?.merchant &&
      Object.keys(state.bag).some(id=>index.get(id)?.type==='goods') &&
      rows.some(r=>r.type==='office' && index.get(r.hub)?.region===origin.region);
    // Server-projected departures already account for direction, permits and route status.
    const departures=new Map();
    if(!dev && origin && !travel && !blocked)for(const route of rows){
      if(route.type!=='route'||!route.enabled||route.hub!==origin.id)continue;
      const target=index.get(route.destination);
      if(!target || (exportRestricted && target.region!==origin.region))continue;
      for(const via of route.transports){
        const t=index.get(via);
        if(!t || t.cost>state.gold)continue;
        if(!departures.has(target.id))departures.set(target.id,[]);
        departures.get(target.id).push({route,t});
      }
    }
    function showActions(box, point) {
      box.replaceChildren();
      if (point.reserved) {
        box.textContent='원본 확인 대기 · 입장 불가';
        return;
      }
      const local=rows.filter(t=>t.hub===point.id && t.enabled!==false && t.type!=='route'
        && (t.type!=='quest'||model.quests?.includes(t.id)));
      const services=new Set(local.map(t=>model.schema[t.type]?.[0]).filter(Boolean));
      const info=box.ownerDocument.createElement('p');
      info.textContent=[path({...point,name:''}),[...services].join(' · ')||'등록된 활동 없음'].join('\n');
      box.append(info);
      if (travel){box.append('이동 중입니다.');return;}
      if (dev) return;
      function action(label,op,args) {
        const button=box.ownerDocument.createElement('button');
        button.textContent=label;
        button.onclick=()=>send(op,args);
        box.append(button);
      }
      if (point.id===state.hub) action('현재 거점 활동 열기','openHub',{});
      else {
        const routes=departures.get(point.id)||[];
        if (!routes.length) box.append(blocked || (exportRestricted && point.region!==origin?.region?
          '토산물 반출은 교역청 상인 등록이 필요합니다.':'현재 이용 가능한 직행 경로가 없습니다.'));
        for (const {route,t} of routes) {
          const preview=Object.entries(state.members).map(([name,m])=>name+' '+(
            model.fatigueBlock&&m.fatigue>=model.fatigueMax?'탈진 · 이동 불가':RegionPage.forecast(m,t,route.seconds*t.factor)));
          action(t.name+' 출발 · '+t.cost+' G · '+Math.ceil(route.seconds*t.factor)+'초','travel',{id:route.id,via:t.id});
          if(preview.length){
            const detail=box.ownerDocument.createElement('details');
            const summary=box.ownerDocument.createElement('summary');
            summary.textContent='구성원 피로도 예상';
            detail.append(summary,preview.join(' / '));
            box.append(detail);
          }
        }
      }
    }
    const frame=document.createElement('iframe');
    frame.title='3D 월드맵';
    async function dungeonIcon(id){
      const row=iconMappings.find(r=>r.group==='dungeon'&&r.key===id);
      const path=safeCategoryIcon(row?.icon);
      if(!path)return '';
      const url=new URL(path,document.baseURI).href;
      if(row.removeBackground===false)return url;
      try{return await getIconBackgroundPreview(path,row.backgroundTolerance);}
      catch{return url;}
    }
    frame.worldData={journey:travel&&{...travel,from:state.hub,offset:model.now-Date.now()},request:window.fetch.bind(window),showActions,sync:()=>send('sync',{}),move:args=>send('mapPosition',args),
      dungeonIcon,linkedDungeons:dev?rows.filter(r=>r.type==='dungeonLink').map(r=>r.dungeon):[],
      rows:rows.filter(r=>r.type==='hub'||r.type==='region'),developer:dev,reservations:dev?model.reservations||[]:[]};
    frame.src='assets/world3d/index.html';
    frame.style.cssText='display:block;width:100%;height:max(460px,calc(100dvh - 196px));border:0;border-radius:10px';
    const feedback=document.createElement('div');
    feedback.id='rg-feedback';feedback.role='status';
    if(travel){
      const start=index.get(state.hub),end=index.get(travel.destination);
      const label=document.createElement('strong'),bar=document.createElement('progress'),remaining=document.createElement('span');
      label.textContent=start.name+' → '+end.name+' · 이동 중';
      bar.max=1;bar.value=(model.now-travel.start)/Math.max(1,travel.end-travel.start);
      remaining.dataset.journey='';
      remaining.textContent=Math.ceil((travel.end-model.now)/1000)+'초 남음';
      feedback.className='rg-line rg-panel';
      feedback.append(label,bar,remaining);
    }
    if(selecting){
      const bar=document.createElement('div');
      bar.className='rg-line rg-panel';
      const control=(text,click)=>{
        const button=document.createElement('button');
        button.textContent=text;
        button.onclick=click;
        bar.append(button);
        return button;
      };
      control('← 거점 활동',()=>send('openHub',{}));
      const center=control('현재 위치 · '+origin.name,()=>frame.worldData.locate());
      center.disabled=true;
      const buttons=[center];
      bar.append(blocked||(!departures.size?'지금 이동 가능한 직행 경로가 없습니다.':'이동 가능 '+departures.size+'곳'));
      for(const id of departures.keys()){
        const button=control(index.get(id).name,()=>frame.worldData.locate(id));
        button.disabled=true;
        buttons.push(button);
      }
      frame.worldData.selection={origin:origin.id,targets:[...departures.keys()],ready:locate=>{
        frame.worldData.locate=locate;
        buttons.forEach(button=>button.disabled=false);
      }};
      root.replaceChildren(bar,feedback,frame);
      return;
    }
    root.replaceChildren(feedback,frame);
  }
  return {render};
})();
