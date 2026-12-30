const WorldMap = (() => {
  function render(root, model, path, send) {
    const dev = !Accounts.player;
    const {rows, state} = model;
    const travel=state.travel;
    const index = new Map(rows.map(r=>[r.id,r]));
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
      else if (state.travel) box.append('이동 중입니다.');
      else {
        const routes=rows.filter(t=>t.type==='route' && t.enabled && t.hub===state.hub && t.destination===point.id);
        if (!routes.length) box.append('현재 거점에서 연결된 경로가 없습니다.');
        for (const route of routes) for (const via of route.transports) {
          const t=index.get(via);
          action(t.name+' 이동 · '+t.cost+' G · '+Math.ceil(route.seconds*t.factor)+'초','travel',{id:route.id,via});
        }
      }
    }
    const frame=document.createElement('iframe');
    frame.title='3D 월드맵';
    frame.worldData={journey:travel&&{...travel,from:state.hub,offset:model.now-Date.now()},request:window.fetch.bind(window),showActions,sync:()=>send('sync',{}),move:args=>send('mapPosition',args),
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
    root.replaceChildren(feedback,frame);
  }
  return {render};
})();
