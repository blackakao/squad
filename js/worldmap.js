const WorldMap = (() => {
  const h = value => escapeHtml(String(value ?? ''));
  const hidden = new Set();
  let scale = 1, underground = false, showReserved = true, selected, editing = false;
  let scroll = [0, 0];
  function render(root, model, path, send) {
    const dev = !Accounts.player;
    const {rows, state} = model;
    const index = new Map(rows.map(r=>[r.id,r]));
    const regions = rows.filter(r=>r.type==='region');
    const points = rows.filter(r=>r.type==='hub' && r.x!=null && r.y!=null);
    if (dev) points.push(...(model.reservations || []));
    const reserved = r=>r.status==='reserved';
    const name = r=>reserved(r)?'예약 · '+r.id:r.name;
    const category = r=>{
      if (reserved(r)) return '예약';
      if (r.layer==='탐험' || r.kind?.includes('탐험')) return '탐험지역';
      if (/수도|중심도시/.test(r.kind) || r.description?.includes('쥬신 수도')) return '수도';
      if (/군사|요새|성채/.test(r.kind) || index.get(r.district)?.name==='지상 화산 군사') return '군사시설';
      return '일반 거점';
    };
    const symbols = {'수도':'★','일반 거점':'●','군사시설':'■','탐험지역':'◆','예약':'○'};
    if (!dev) editing=false;
    root.innerHTML=`<div class="rg-line wm-tools">
      <strong>월드맵</strong><button id="wm-three">3D 월드맵</button><select aria-label="지도 레이어" id="wm-layer"><option>지상</option><option>지하</option></select>
      <button id="wm-minus" aria-label="축소">−</button><button id="wm-reset"></button><button id="wm-plus" aria-label="확대">＋</button>
      <input id="wm-search" placeholder="거점명 또는 ID 검색" aria-label="거점 검색">
      <select id="wm-results" aria-label="표시 거점"></select>
      ${dev?'<label><input type="checkbox" id="wm-reserved"> 예약 표시</label><label><input type="checkbox" id="wm-edit"> 좌표 편집</label>':''}
      </div><details class="wm-filter"><summary>국가·세력 필터</summary>
      <button id="wm-all">전체 표시</button><button id="wm-none">전체 해제</button>
      ${regions.map(r=>`<label><input type="checkbox" value="${h(r.id)}" ${hidden.has(r.id)?'':'checked'}> ${h(r.name)}</label>`).join('')}</details>
      <div class="wm-layout"><div id="wm-view"><div id="wm-plane"><img src="assets/worldmap.png" draggable="false" alt="대륙과 세력 분포 지도">
      <div class="wm-title">월드맵</div><div id="wm-pins"></div></div></div>
      <aside class="wm-info"><div class="wm-key">${Object.entries(symbols).filter(([k])=>dev||k!=='예약').map(([k,v])=>`<span><b data-kind="${k}">${v}</b> ${k}</span>`).join('')}</div>
      <div id="wm-detail"></div><div id="rg-feedback" role="status"></div></aside></div>`;
    const el=id=>root.querySelector('#wm-'+id);
    el('three').onclick=()=>{
      root.innerHTML='<div class="rg-line wm-tools"><button id="wm-flat">← 2D 월드맵</button><button id="wm-full">전체 화면</button></div>';
      const frame=document.createElement('iframe');
      frame.title='3D 월드맵';
      frame.worldData={sync:()=>send('sync',{}),move:args=>send('mapPosition',args),rows:rows.filter(r=>r.type==='hub'||r.type==='region'),
        developer:dev,reservations:dev?model.reservations||[]:[]};
      frame.src='assets/world3d/index.html';
      frame.style.cssText='display:block;width:100%;height:max(460px,calc(100dvh - 240px));border:0;border-radius:10px';
      root.append(frame);
      el('flat').onclick=()=>render(root,model,path,send);
      el('full').onclick=()=>frame.requestFullscreen();
      el('full').hidden=!document.fullscreenEnabled;
    };
    const view=el('view'), plane=el('plane'), pins=el('pins'), results=el('results');
    let visible, drag, draft, active;
    function zoom(next,x=view.clientWidth/2,y=view.clientHeight/2) {
      const u=(view.scrollLeft+x)/plane.offsetWidth, v=(view.scrollTop+y)/plane.offsetHeight;
      scale=Math.min(12,Math.max(1,next));
      plane.style.width=100*scale+'%';
      el('reset').textContent=Math.round(scale*100)+'% ↺';
      view.scrollTo(u*plane.offsetWidth-x,v*plane.offsetHeight-y);
    }
    zoom(scale);
    view.scrollTo(...scroll);
    view.onscroll=()=>{ scroll=[view.scrollLeft,view.scrollTop]; };
    view.onwheel=e=>{
      e.preventDefault();
      const rect=view.getBoundingClientRect();
      zoom(scale*(e.deltaY<0?1.25:0.8),e.clientX-rect.left,e.clientY-rect.top);
    };
    el('plus').onclick=()=>zoom(scale*1.5);
    el('minus').onclick=()=>zoom(scale/1.5);
    el('reset').onclick=()=>{zoom(1);view.scrollTo(0,0);};
    function select(r,center=false) {
      if (draft) position(active,draft.original);
      draft=null;
      active?.classList.remove('wm-active');
      selected=r?.id;
      active=r && pins.children[visible.indexOf(r)];
      results.value=selected||'';
      const detail=el('detail');
      if (!r) {
        detail.innerHTML='<h3>거점 선택</h3>지도에서 거점을 누르거나 이름으로 검색하세요.<p>휠로 확대·축소하고 드래그로 이동합니다.</p>'+(editing?'<p>거점을 끌어 놓은 후 좌표 저장을 누르세요.</p>':'');
        return;
      }
      active.classList.add('wm-active');
      if (center) {
        zoom(Math.max(scale,3));
        view.scrollTo(r.x*plane.offsetWidth-view.clientWidth/2,r.y*plane.offsetHeight-view.clientHeight/2);
      }
      const local=rows.filter(t=>t.hub===r.id && t.enabled!==false);
      const services=[...new Set(local.filter(t=>t.type!=='route').map(t=>model.schema[t.type][0]))];
      detail.innerHTML=`<h3>${h(name(r))}</h3><p>${h(path({...r,name:''}))}</p>
        <p>${category(r)} · ${h(r.layer)}<br>${h(r.description)}</p>
        ${dev?'<p id="wm-pos">'+r.x+' / '+r.y+'</p><div id="wm-save"></div>':''}
        ${reserved(r)?'원본 확인 대기 · 입장 불가':'<p>'+h(services.join(' · ')||'등록된 활동 없음')+'</p>'}`;
      if (reserved(r)) return;
      const action=(label,op,args)=>{
        const b=document.createElement('button');
        b.textContent=label;
        b.onclick=()=>send(op,args);
        detail.append(b);
      };
      if (r.id===state.hub) action('현재 거점 활동 열기','sync',{});
      else if (state.travel) detail.append('이동 중입니다.');
      else if (dev) action('거점 입장',state.hub?'selectHub':'enter',{id:r.id});
      else {
        const routes=rows.filter(t=>t.type==='route' && t.enabled && t.hub===state.hub && t.destination===r.id);
        if (!routes.length) detail.append('현재 거점에서 연결된 경로가 없습니다.');
        for (const route of routes) for (const via of route.transports) {
          const t=index.get(via);
          action(t.name+' 이동 · '+t.cost+' G · '+Math.ceil(route.seconds*t.factor)+'초','travel',{id:route.id,via});
        }
      }
    }
    function position(pin,r) {
      pin.style.left=r.x*100+'%';
      pin.style.top=r.y*100+'%';
    }
    function draw() {
      const q=el('search').value.trim().toLowerCase();
      visible=points.filter(r=>!hidden.has(r.region) && (r.layer==='지하')===underground &&
        (!reserved(r)||showReserved) && (name(r)+' '+r.id).toLowerCase().includes(q));
      plane.classList.toggle('wm-under',underground);
      pins.replaceChildren();
      results.replaceChildren(new Option('표시 거점 '+visible.length+'개',''));
      for (const r of visible) {
        const pin=document.createElement('button');
        const kind=category(r);
        pin.dataset.kind=kind;
        pin.title=name(r);
        pin.setAttribute('aria-label',pin.title);
        pin.textContent=symbols[kind];
        pin.className='wm-pin'+(r.id===state.hub?' wm-current':'');
        position(pin,r);
        pin.onclick=e=>{if (!e.detail) select(r);};
        pins.append(pin);
        results.add(new Option(name(r),r.id));
      }
      select(visible.find(r=>r.id===selected));
    }
    results.onchange=()=>select(visible.find(r=>r.id===results.value),true);
    el('search').oninput=draw;
    el('layer').selectedIndex=Number(underground);
    el('layer').onchange=e=>{underground=!!e.target.selectedIndex;draw();};
    const filters=root.querySelectorAll('.wm-filter input');
    for (const box of filters) box.onchange=()=>{
      if (box.checked) hidden.delete(box.value); else hidden.add(box.value);
      draw();
    };
    function toggleAll(on) {
      hidden.clear();
      for (const box of filters) {box.checked=on;if (!on) hidden.add(box.value);}
      draw();
    }
    el('all').onclick=()=>toggleAll(true);
    el('none').onclick=()=>toggleAll(false);
    if (dev) {
      el('reserved').checked=showReserved;
      el('reserved').onchange=e=>{showReserved=e.target.checked;draw();};
      el('edit').checked=editing;
      el('edit').onchange=e=>{editing=e.target.checked;draw();};
    }
    plane.onpointerdown=e=>{
      if (e.button!==0 || drag) return;
      const pin=e.target.closest('.wm-pin');
      const r=pin && visible[Array.prototype.indexOf.call(pins.children,pin)];
      drag={id:e.pointerId,r,left:view.scrollLeft,top:view.scrollTop,x:e.clientX,y:e.clientY};
      plane.setPointerCapture(e.pointerId);
    };
    plane.onpointermove=e=>{
      if (drag?.id!==e.pointerId) return;
      const dx=e.clientX-drag.x, dy=e.clientY-drag.y;
      if (!drag.moved && Math.hypot(dx,dy)<4) return;
      drag.moved=true;
      if (!editing || !drag.r) return view.scrollTo(drag.left-dx,drag.top-dy);
      if (draft?.original!==drag.r) {
        select(drag.r);
        draft={original:drag.r};
        el('save').innerHTML='<button id="wm-commit">좌표 저장</button> <button id="wm-cancel">취소</button>';
        el('commit').onclick=()=>send('mapPosition',{id:selected,x:draft.x,y:draft.y});
        el('cancel').onclick=()=>select(draft.original);
      }
      const rect=plane.getBoundingClientRect();
      const clamp=v=>Number(Math.max(0,Math.min(1,v)).toFixed(6));
      draft.x=clamp((e.clientX-rect.left)/rect.width);
      draft.y=clamp((e.clientY-rect.top)/rect.height);
      position(active,draft);
      el('pos').textContent=draft.x+' / '+draft.y+' · 미저장';
    };
    plane.onpointerup=e=>{
      if (drag?.id!==e.pointerId) return;
      if (!drag.moved && drag.r) select(drag.r);
      drag=null;
    };
    plane.onpointercancel=()=>{drag=null;};
    draw();
  }
  return {render};
})();
