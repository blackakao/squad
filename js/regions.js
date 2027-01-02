function hubTraitsText(hub) {
  return (hub.traits||'').replace(/\[\s*보완\s*설정\s*\]\s*|권역\s*특성\s*[:：]\s*/g,'').trim();
}

function hubTraitsMarkup(hub) {
  return `<p style="white-space:pre-wrap;overflow-wrap:anywhere"><strong>특징</strong> · ${escapeHtml(hubTraitsText(hub) || '미등록')}</p>`;
}

function fatigueMeter(m,data) {
  if(!data.fatigueBands)return '';
  const [,,label,color]=data.fatigueBands.find(([min])=>m.fatigue>=min);
  return `<small style="color:${color}">${label} · 피로도 ${m.fatigue}%</small><progress style="width:100%;accent-color:${color}" max="${data.fatigueMax}" value="${m.fatigue}"></progress>`;
}
function fatigueResult(changes){
  return Object.entries(changes||{}).map(([name,d])=>' · '+escapeHtml(name)+' 피로도 '+(d>0?'+':'')+d+'%p').join('');
}

const RegionPage = (() => {
  const root = document.getElementById('regionPage');
  const h = escapeHtml;
  let model, page, offset, pending = false, query = '', order = 1, column = 'name';
  const get = id => model.rows.find(r => r.id === id);
  const list = type => model.rows.filter(r => r.type === type);
  const now = () => Date.now() + offset;
  const option = (value, label, selected) => `<option value="${h(value)}" ${selected ? 'selected' : ''}>${h(label)}</option>`;
  const button = (op, id, label) => `<button data-op="${op}" data-id="${h(id)}">${h(label)}</button>`;
  const time = ms => new Date(ms).toLocaleString('ko-KR');
  const fields = type => [['name','명칭','str'], ...model.schema[type][1]];
  function display(value, type) {
    if (Array.isArray(value)) return value.map(v => display(v,type.slice(0,-2))).join(', ');
    if (type === 'bool') return value ? '가능' : '불가';
    return model.schema[type] ? get(value)?.name ?? value : value;
  }
  function details(row) {
    return fields(row.type).slice(1).filter(([key]) => key !== 'hub' && row[key] !== '')
      .map(([key,label,type]) => h(label + ' ' + display(row[key],type))).join(' · ');
  }
  async function request(op, args = {}) {
    if (window.Accounts?.player) {
      const response = await Accounts.request(op, args);
      if (op==='previewStop') return response;
      model = response;
      offset = model.now - Date.now();
      return;
    }
    const response = await fetch('/api/region', {method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({op, revision:model?.revision, ...args})});
    const data = await response.json();
    if (!response.ok) throw Error(data.error);
    if (op==='previewStop') return data;
    model = data;
    offset = data.now - Date.now();
  }
  async function run(action, inlineError=false) {
    if (pending) return;
    pending = true;
    try {
      await action();
      render();
    } catch (error) {
      logError('region','거점 처리 실패',error);
      if (inlineError && root.querySelector('#rg-feedback')) root.querySelector('#rg-feedback').textContent=error.message;
      else alert(error.message);
      if (!model) root.textContent = error.message;
    } finally { pending = false; }
  }
  let pendingRest, choosingRoute=false;
  function open(name) {
    if (directory && name!=='region') {
      directory.dispose();
      directory=null;
      detail=null;
    }
    root.querySelectorAll('dialog[open]').forEach(dialog=>dialog.close());
    choosingRoute=false;
    page = name;
    const visible = ['hub','region','resources','worldmap'].includes(name);
    root.classList.toggle('hidden', !visible);
    if (visible) run(() => request('sync')).then(()=>{
      if(page==='hub' && pendingRest && model) partyMenu(...pendingRest);
      pendingRest=null;
    });
  }
  let landId, regionId, districtId, hubId, resource = 'transport';
  const sites = ['innSite','shopSite','gearShop','auction','arena','clubSite','marketSite','office','training','factory','bank','estate'];
  const transportNames = ['도보','말','마차','비행정','공간이동'];
  const actions = r => button('edit',r.id,'수정')+button('delete',r.id,'삭제');
  const choices = (rows, selected) => rows.map(r=>option(r.id,r.name,r.id===selected)).join('');
  let directory, detail;
  const placeableLodging=id=>![model.basicRest?.street,model.basicRest?.camp].includes(id);
  function admin() {
    if (page==='resources') return resources();
    if (!directory) directory=createRegionTable(root,sites,showHubDetail);
    directory.update(model,placeableLodging);
    if (detail?.open) renderDetail();
  }
  function showHubDetail(base,editing=false) {
    if (pending) return;
    if (base) {
      hubId=base.id;
      districtId=base.district||'';
      regionId=base.region;
      landId=get(regionId)?.landmass||'';
    }
    if (!detail) {
      detail=document.createElement('dialog');
      detail.className='simulation-setting-dialog rg-detail';
      detail.setAttribute('aria-labelledby','rg-detail-title');
      detail.oncancel=e=>{if (pending) e.preventDefault();};
      detail.onclose=({currentTarget})=>{
        if (currentTarget.open) return;
        currentTarget.remove();
        if (detail===currentTarget) detail=null;
      };
      root.append(detail);
    }
    renderDetail(true,editing);
    if (!detail.open) detail.showModal();
    detail.scrollTop=0;
  }
  function renderDetail(reset=false,editing=false) {
    const top=reset?0:detail.scrollTop;
    const editingRegion=editing||(!reset&&detail.querySelector('.rg-edit-tools')?.open);
    const previousTarget=!reset&&detail.querySelector('#rg-edit-target')?.value;
    const lands = list('landmass');
    const allRegions = list('region');
    const unassigned = {id:'',name:'미지정'};
    if (allRegions.some(r=>!r.landmass)) lands.push(unassigned);
    const land = lands.find(r=>r.id===landId) || lands[0];
    landId = land?.id;
    const regions = allRegions.filter(r=>(r.landmass||'')===landId);
    const region = regions.find(r=>r.id===regionId) || regions[0];
    regionId = region?.id;
    const districts = list('district').filter(r=>r.region===regionId);
    const local = list('hub').filter(r=>r.region===regionId);
    if (local.some(r=>!r.district)) districts.push(unassigned);
    const district = districts.find(r=>r.id===districtId) || districts[0];
    districtId = district?.id;
    const hubs = local.filter(r=>(r.district||'')===(districtId||''));
    const base = hubs.find(r=>r.id===hubId) || hubs[0];
    hubId = base?.id;
    const filters = [
      ['landmass',lands,land], ['region',regions,region],
      ['district',districts,district], ['hub',hubs,base]
    ];
    const editable = region ? filters : filters.slice(0,2);
    const position=directory.position(hubId);
    const prev=position>0?directory.at(position-1):null;
    const next=position>=0?directory.at(position+1):null;
    detail.innerHTML = `<header class="rg-line rg-detail-head">
      <h2 id="rg-detail-title">${h(base?.name||'지역 편집')}</h2>
      <span>${h([land,region,district].map(r=>r?.name).filter(Boolean).join(' / '))}</span>
      <small>${position>=0?(position+1)+' / '+directory.length:'필터 결과 외'}</small>
      <button data-step="-1" ${prev?'':'disabled'}>이전 거점</button>
      <button data-step="1" ${next?'':'disabled'}>다음 거점</button>
      <button id="rg-detail-close">닫기</button></header>
      <details class="rg-edit-tools" ${editingRegion?'open':''}>
        <summary>지역 편집 · 등록</summary>
      <div class="rg-panel rg-filters" role="group" aria-label="지역 편집 대상">
        ${filters.map(([type,rows,current])=>`<label class="rg-picker">${h(model.schema[type][0])}
          <select data-picker="${type}" ${rows.length?'':'disabled'}>${choices(rows,current?.id)||'<option>등록된 항목 없음</option>'}</select>
        </label>`).join('')}
      </div>
        <div class="rg-line"><label>편집 대상 <select id="rg-edit-target">
          ${editable.map(([type,,current])=>option(type,model.schema[type][0]+' · '+(current?.name||'없음'),type===editable.at(-1)[0])).join('')}
        </select></label><span id="rg-edit-actions"></span></div>
      </details>
      <p>권장 서클 ${region?.recommendedCircle??'미지정'} · ${h(region?.classification||'')} · 지역 거점 ${local.length}개 / 권역 거점 ${hubs.length}개</p>
      ${[land,region,district].filter(r=>r?.description).map(r=>'<p><b>'+h(r.name)+'</b> '+h(r.description)+'</p>').join('')}
      ${base?'<p>'+h([base.name,base.layer,base.kind,base.description,base.x==null?'좌표 미지정':base.x+', '+base.y].filter(Boolean).join(' · '))+'</p>':''}
      ${base?hubTraitsMarkup(base):''}
      <div id="rg-editor"></div><div id="rg-feedback" role="status"></div>${base?configuration(base):'<p>등록된 거점이 없습니다.</p>'}`;
    detail.querySelector('#rg-detail-close').onclick=()=>{if(!pending)detail.close();};
    for (const step of detail.querySelectorAll('[data-step]')) {
      step.onclick=()=>showHubDetail(Number(step.dataset.step)<0?prev:next);
    }
    const target=detail.querySelector('#rg-edit-target');
    if (editable.some(([type])=>type===previousTarget)) target.value=previousTarget;
    target.onchange=()=>{
      const [type,,current]=editable[target.selectedIndex];
      root.querySelector('#rg-edit-actions').innerHTML=button('new',type,'등록')+(current?.id?actions(current):'');
    };
    target.onchange();
    detail.scrollTop=top;
    detail.querySelectorAll('[data-picker]').forEach(select=>select.onchange=()=>{
      if (pending) return renderDetail();
      if (select.dataset.picker==='landmass') landId=select.value;
      else if (select.dataset.picker==='region') regionId=select.value;
      else if (select.dataset.picker==='district') districtId=select.value;
      else hubId=select.value;
      renderDetail(true,true);
    });
  }
  function resourceIcon(row) {
    if (!row) return '';
    const type = row.type === 'inn' ? 'lodging' : row.type;
    const key = row.lodging || row.id;
    if (!iconMappings.some(m=>m.group===type && m.key===key && m.icon)) return '';
    return '<span class="rg-resource-icon">'+renderCategoryIcon(type,key,row.name)+'</span>';
  }
  function resolvedInn(link) {
    return {...get(link.lodging),type:'inn',lodging:link.lodging,id:link.id,hub:link.hub};
  }
  function lodgingCard(local, site, legacy) {
    const links = local.filter(r=>r.type==='lodgingLink'&&placeableLodging(r.lodging));
    const available = list('lodging').filter(r=>placeableLodging(r.id)&&!links.some(link=>link.lodging===r.id));
    const picker = available.length
      ? '<div class="rg-line"><select id="rg-lodging" aria-label="배치할 숙소">'+
        available.map(r=>option(r.id,r.name+' · '+r.grade+' · '+r.cost+' G')).join('')+
        '</select>'+button('placeInn','','배치')+'</div>'
      : '<p>'+(links.length?'등록된 숙소를 모두 배치했습니다.':'자원 관리 → 숙소에서 먼저 등록하세요.')+'</p>';
    return `<article class="rg-panel"><b>숙소</b>${picker}
      ${links.map(resolvedInn).map(r=>'<p><strong>'+resourceIcon(r)+h(r.name)+'</strong> '+button('detach',r.id,'배치 해제')+'<br>'+details(r)+'</p>').join('')}
      ${legacy.map(r=>'<p>'+h(r.name)+' · '+details(r)+actions(r)+'</p>').join('')}
      ${site?'<p>기존 숙소 설비 '+button('detach',site.id,'기존 설비 해제')+'</p>':''}</article>`;
  }
  function mercPortrait(name) {
    const c = characterJson.find(c=>c.name===name);
    const face = c?.portrait ? renderPortraitCell(c.portrait,name) : h(name.slice(0,1));
    return `<span class="team-portrait">${face}</span><span>${h(name)}</span>`;
  }
  function clubCard(site, rows) {
    return `<article class="rg-panel"><div class="rg-line"><b>용병클럽</b>
      ${site?button('detach',site.id,'배치 해제'):button('place','clubSite','배치')}</div>
      ${site||rows.length?button('roster',site?.id||'','용병 추가·해제'):''}
      <div class="rg-merc-grid">${rows.map(r=>`<button class="rg-merc" data-op="edit" data-id="${h(r.id)}"
        title="고용 조건 수정 · ${r.cost} G · 평판 ${r.minimum}">${mercPortrait(r.character)}</button>`).join('')}</div></article>`;
  }
  function openRoster(siteId) {
    const dialog=document.createElement('dialog');
    dialog.className='simulation-setting-dialog rg-roster';
    dialog.setAttribute('aria-label','용병 추가 및 해제');
    dialog.innerHTML=`<header><strong>${h(get(hubId).name)} · 용병클럽</strong><button type="button">닫기</button></header>
      <div class="rg-line"><input type="search" placeholder="캐릭터 이름 검색" aria-label="캐릭터 이름 검색">
      <b></b></div><p>초상화를 누르면 바로 추가하거나 해제합니다. 고용 조건은 등록 후 거점에서 초상화를 눌러 수정하세요.</p>
      <div role="status"></div><div class="rg-merc-grid"></div>`;
    root.append(dialog);
    const grid=dialog.querySelector('.rg-merc-grid'), search=dialog.querySelector('input');
    function draw() {
      const offers=list('club').filter(r=>r.hub===hubId);
      dialog.querySelector('b').textContent='등록 '+offers.length+'명';
      const query=search.value.trim().toLowerCase();
      grid.innerHTML=characterJson.map((c,i)=>{
        if (!c.name.toLowerCase().includes(query)) return '';
        const selected=offers.some(r=>r.character===c.name);
        return `<button class="rg-merc" data-index="${i}" aria-pressed="${selected}">
          ${mercPortrait(c.name)}<small>${selected?'✓ 해제':'+ 추가'}</small></button>`;
      }).join('')||'<p>검색 결과가 없습니다.</p>';
    }
    const close=dialog.querySelector('header button');
    close.onclick=()=>dialog.close();
    dialog.oncancel=e=>{ if (pending) e.preventDefault(); };
    dialog.onclose=()=>{ dialog.remove(); if(page==='region') admin(); };
    search.oninput=draw;
    grid.onclick=async e=>{
      const target=e.target.closest('button[data-index]');
      if (!target||pending) return;
      const name=characterJson[target.dataset.index].name;
      const offer=list('club').find(r=>r.hub===hubId && r.character===name);
      const status=dialog.querySelector('[role=status]');
      pending=true;
      close.disabled=true;
      try {
        if (offer) await request('delete',{id:offer.id});
        else {
          const row={type:'club',name,character:name,hub:hubId,growth:'',cost:0,minimum:0};
          if (siteId) row.site=siteId;
          await request('save',{row});
        }
        directory.update(model,placeableLodging);
        status.textContent=name+(offer?' 해제됨':' 추가됨');
        draw();
        grid.querySelector(`[data-index="${target.dataset.index}"]`)?.focus({preventScroll:true});
      } catch(error) {
        status.textContent=error.message;
        logError('region','용병 목록 저장 실패',error);
      } finally { pending=false; close.disabled=false; }
    };
    draw();
    dialog.showModal();
  }
  function routeLabel(route, label) {
    const color=/^#[0-9a-f]{6}$/i.test(route?.color)?route.color:'#8493aa';
    const width=Number(route?.width)||2;
    const distance=Number.isFinite(route?.distance)?route.distance.toFixed(2)+' 단위':'—';
    return `<span class="rg-road"><svg width="40" height="14" viewBox="0 0 40 14" aria-hidden="true"
      stroke-linecap="round" stroke-dasharray="${route?.dashed?'6 5':'none'}">
      <path d="M3 7H37" stroke="#102735b0" stroke-width="${width+1.8}"/>
      <path d="M3 7H37" stroke="${color}" stroke-width="${width}"/></svg>${h(label)}</span>
      <span class="rg-distance">거리 ${distance}</span>`;
  }
  function networkList(id,admin=false) {
    const available=new Set((model.departures||model.rows).filter(r=>r.type==='route' && r.hub===id).map(r=>r.id));
    return (model.routes||[]).filter(r=>r.hub===id && (admin||!available.has(r.id))).map(r=>{
      const status=!admin && r.status==='확정'?'조건 미충족 또는 통행 불가':r.status;
      return '<div class="rg-line rg-route"><strong>'+h(get(r.destination)?.name||r.destination)+'</strong>'+routeLabel(r,r.name)+'<span>'+status+'</span></div>';
    }).join('');
  }
  function dungeonCard(local) {
    const links=local.filter(r=>r.type==='dungeonLink');
    const catalog=new Map((model.dungeons||[]).map(d=>[d.id,d]));
    const available=[...catalog.values()].filter(d=>!links.some(r=>r.dungeon===d.id));
    const label=d=>d.name+' · '+d.limit+'인'+(d.active?'':' · 비활성');
    const picker=available.length
      ? '<div class="rg-line"><select id="rg-dungeon" aria-label="배치할 던전">'+
        available.map(d=>option(d.id,label(d))).join('')+'</select>'+button('placeDungeon','','배치')+'</div>'
      : '<p>'+(catalog.size?'모든 던전을 배치했습니다.':'던전 관리에서 던전을 먼저 등록하세요.')+'</p>';
    return '<article class="rg-panel"><b>던전</b>'+picker+links.map(link=>{
      const d=catalog.get(link.dungeon);
      return '<p class="rg-line">'+h(d?label(d):link.dungeon)+button('detach',link.id,'배치 해제')+'</p>';
    }).join('')+'</article>';
  }
  function configuration(base) {
    const local = model.rows.filter(r=>r.hub===base.id);
    const goods = list('goods');
    const cards = sites.map(type=>{
      const site = local.find(r=>r.type===type);
      if (['office','training','factory','bank','estate','arena'].includes(type)) {
        const capital=/수도|중심도시/.test(base.kind||'')||base.name==='한성' || (base.kind==='대도시' && /^(수도|쥬신 수도|공동수도|지하 수도|수도 및 대성당)$/.test(base.traits));
        const simple=['factory','bank','arena'].includes(type);
        const allowed=['training','bank','estate','arena'].includes(type)||capital||(type==='factory'&&base.kind?.includes('대도시'));
        const label=model.schema[type][0];
        const description={arena:'전체 유저 자동 매칭 · 1:1 결투 · 통합 랭킹',office:'행정청 · 군사본부 · 교역청 · 길드연합',training:'안전 훈련 · 교관 고급훈련',factory:'대도시급 이상 · 육체노동 / 정신노동',bank:'거점별 금화·물품 보관',estate:'길드 전용 주소 · 숙소 · 금고'}[type];
        const action=site?(simple?'':button('edit',site.id,'설정'))+button('detach',site.id,'배치 해제'):
          !allowed?(type==='office'?'수도급 전용':'대도시급 이상'):button(simple?'place':'new',type,'배치');
        const children=site?({office:['commission','delivery'],factory:['physical','mental']}[type]||[]).map(k=>
          '<div>'+button('new',k,model.schema[k][0]+' 등록')+local.filter(r=>r.type===k).map(r=>'<p>'+h(r.name)+' · '+details(r)+actions(r)+'</p>').join('')+'</div>').join(''):'';
        return '<article class="rg-panel"><div class="rg-line"><b>'+h(label)+'</b>'+action+'</div><p>'+description+'</p>'+
          (site&&!simple?'<small>'+h(site.name)+' · '+details(site)+'</small>':'')+children+'</article>';
      }
      if (type==='gearShop') return '<article class="rg-panel"><div class="rg-line"><b>장비상점</b>'+
        (site?button('detach',site.id,'배치 해제'):button('place',type,'배치'))+
        '</div><p>전 서클 장비 구매 · 구매가의 50%로 판매</p></article>';
      const offer = type.replace('Site','');
      const rows = type==='auction'?[]:local.filter(r=>r.type===offer);
      if (type==='innSite') return lodgingCard(local,site,rows);
      if (type==='clubSite') return clubCard(site,rows);
      const add = {market:'거래 상품 등록',shop:'판매 상품 등록'}[offer];
      return `<article class="rg-panel"><div class="rg-line"><b>${h(model.schema[type][0])}</b>
        ${site?button('detach',site.id,'배치 해제'):button('place',type,'배치')}</div>
        ${site && add ? button('new',offer,add):''}
        ${site && !add?'<p>'+(type==='auction'?'경매 거래 미구현':'상품 설정 준비 중')+'</p>':''}
        ${rows.map(r=>'<p>'+h(r.name)+' · '+details(r)+actions(r)+'</p>').join('')}</article>`;
    }).join('');
    return `<h3>${h(base.name)} · 거점 설비</h3><p>${h(base.description)}</p>
      <div class="rg-sites">${cards}${dungeonCard(local)}</div>
      <h3>거점 퀘스트 ${button('new','quest','퀘스트 등록')}</h3>
      ${local.filter(r=>r.type==='quest').map(r=>questCard(r,actions(r))).join('')||'<p>등록된 퀘스트가 없습니다.</p>'}
      <h3>이동 경로 ${button('new','route','경로 등록')}</h3>
      ${local.filter(r=>r.type==='route').map(r=>'<div class="rg-line rg-route"><strong>'+h(get(r.destination).name)+'</strong>'+routeLabel(r,r.name)+actions(r)+'</div>').join('')}
      ${networkList(base.id,true)}
      <h3>거점 토산물</h3><div class="rg-panel"><div class="rg-line">
      ${goods.length?'<select aria-label="등록된 토산물" id="rg-goods">'+choices(goods)+'</select>'+button('assign','','추가')+' 같은 토산물을 여러 번 추가할 수 있습니다.':'자원 관리에서 토산물을 먼저 등록하세요.'}
      </div><div class="rg-line">${local.filter(r=>r.type==='localGoods').map(r=>
        '<span>'+resourceIcon(get(r.goods))+h(get(r.goods).name)+button('detach',r.id,'제거')+'</span>').join('')}</div></div>`;
  }
  let categoryId = '';
  const categoryName = goods => get(goods.category)?.name ?? '미분류';
  function categoryPicker() {
    const categories = list('goodsCategory');
    const current = categories.find(r=>r.id===categoryId);
    if (!current) categoryId='';
    return `<div class="rg-line rg-panel"><label>상위 카테고리
      <select id="rg-category"><option value="">전체</option>${choices(categories,categoryId)}</select></label>
      ${button('new','goodsCategory','카테고리 추가')}
      ${current?actions(current)+'<span>'+h(current.description)+'</span>':''}</div>`;
  }
  function resources() {
    root.innerHTML = `<div class="rg-line"><h2>자원 관리</h2>
      ${['transport','goods','lodging'].map(t=>'<button data-op="tab" data-id="'+t+'" aria-pressed="'+(resource===t)+'">'+model.schema[t][0]+'</button>').join('')}</div>
      ${resource==='goods'?categoryPicker():''}
      <div class="rg-line"><input type="search" placeholder="명칭 · 설정 검색" value="${h(query)}">
      ${resource==='goods' ? (list('goodsCategory').length ? button('new','goods','하위 자원 등록') : '상위 카테고리를 먼저 추가하세요.') : button('new',resource,model.schema[resource][0]+' 등록')}</div>
      ${resource==='transport'?'<div class="rg-line">빠른 등록 '+transportNames.filter(n=>!list(resource).some(r=>r.name===n)).map(n=>button('preset',n,n)).join('')+'<small>속도 2배는 같은 거리에서 소요 시간의 절반입니다.</small></div>':''}
      <div id="rg-editor"></div><div class="rg-scroll"></div>`;
    root.querySelector('input').oninput = e => { query=e.target.value; table(); };
    if (resource==='goods') root.querySelector('#rg-category').onchange = e=>{
      categoryId=e.target.value; query=''; resources();
    };
    table();
  }
  function table() {
    const cols = resource==='transport' ? [['name','교통수단'],['speed','속도 (배)'],['cost','비용 (G)']] :
      resource==='lodging' ? fields(resource) : [['category','상위 카테고리'],['name','토산물명'],['description','설명']];
    const rows = list(resource).filter(r=>resource!=='goods'||!categoryId||r.category===categoryId)
      .map(r=>resource==='transport'?{...r,speed:Number((1/r.factor).toPrecision(10))}:
        resource==='goods'?{...r,category:categoryName(r)}:r)
      .filter(r=>cols.some(([k])=>String(r[k]).toLowerCase().includes(query.toLowerCase())))
      .sort((a,b)=>order*(typeof a[column]==='number'?a[column]-b[column]:a[column].localeCompare(b[column],'ko',{numeric:true})));
    root.querySelector('.rg-scroll').innerHTML = `<table><thead><tr>${cols.map(([k,label]) =>
      '<th>'+button('sort',k,label+(column===k?(order===1?' ↑':' ↓'):''))+'</th>').join('')}<th>관리</th></tr></thead>
      <tbody>${rows.map(r=>'<tr>'+cols.map(([k])=>'<td>'+(k==='name'?resourceIcon(r):'')+h(r[k])+'</td>').join('')+'<td>'+actions(r)+'</td></tr>').join('')}</tbody></table>
      ${rows.length?'':'<p>등록된 항목이 없습니다.</p>'}`;
  }
  function editor(type,row={}) {
    const cols = fields(type).filter(([k])=>!['hub','region','conditions'].includes(k));
    const input = (key,t) => {
      const v = row[key] ?? (key==='name'&&['training','office','estate'].includes(type)?model.schema[type][0]:
        (type==='office'&&t==='int'||type==='training'&&['premium','bonus'].includes(key))?0:key==='category'?categoryId:undefined);
      if (type==='quest') {
        if (key==='objective') return '<select name="objective">'+['토벌','배달','연구'].map(n=>option(n,n,n===v)).join('')+'</select>';
        if (key==='goal') return '<textarea required name="goal" rows="2">'+h(v??'')+'</textarea>';
        if (key==='previous') return '<select name="previous"><option value="">없음 · 단독 또는 첫 단계</option>'+
          list('quest').filter(q=>q.id!==row.id).map(q=>option(q.id,get(q.hub).name+' / '+q.name,q.id===v)).join('')+'</select>';
        if (key==='target') return '<select name="target" required></select>';
        if (t==='int') return `<input required type="number" min="0" name="${key}" value="${h(v??(key==='seconds'?60:key==='amount'?1:0))}">`;
      }
      if (t==='circle') return '<select name="'+key+'"><option value="">미지정</option>'+
        [1,2,3,4,5].map(n=>option(n,n+'서클',n===v)).join('')+'</select>';
      if (t==='landmass'||t==='district') {
        const parents=list(t).filter(r=>t==='landmass'||r.region===regionId);
        const selected=row.id?v:(t==='landmass'?landId:districtId);
        return `<select name="${key}"><option value="">미지정</option>${choices(parents,selected)}</select>`;
      }
      if (key==='kind'&&type==='hub') return '<input name="kind" list="rg-city-kind" value="'+h(v||'')+'"><datalist id="rg-city-kind"><option>대도시</option><option>소도시</option><option>성</option><option>소규모 거점</option><option>야영지</option><option>탐험지역</option></datalist>';
      if (t==='layer') return '<select name="layer">'+['지상','지하','탐험'].map(l=>option(l,l,v===l)).join('')+'</select>';
      if (t==='coordinate') return `<input name="${key}" type="number" min="0" max="1" step="any" value="${h(v??'')}">`;
      if (key==='traits') return `<textarea name="traits" rows="4" cols="42" placeholder="이 거점만의 지형, 문화, 주요 산업 등">${h(v??'')}</textarea>`;
      if (key==='description') return `<textarea name="description" rows="3" cols="42">${h(v??'')}</textarea>`;
      if (t==='transport[]') return `<select multiple required name="${key}">${list('transport').map(r=>option(r.id,r.name,v?.includes(r.id))).join('')}</select>`;
      if (key==='destination') return `<select required name="destination">${list('hub').filter(r=>r.id!==hubId).map(r=>option(r.id,hubPath(r),r.id===v)).join('')}</select>`;
      if (t==='goodsCategory') return `<select required name="category"><option value="">카테고리 선택</option>${choices(list(t),v)}</select>`;
      if (t==='bool') return `<input type="checkbox" name="${key}" ${v!==false?'checked':''}>`;
      if (t==='character') return `<input name="character" readonly value="${h(v)}">`;
      const options = model.schema[t]?list(t).map(r=>option(r.id,r.name,r.id===v)):null;
      if (options) return `<select required name="${key}">${options.join('')||'<option value="">먼저 자원을 등록하세요</option>'}</select>`;
      if (key==='notes') return `<textarea name="notes" rows="2" cols="38">${h(v??'')}</textarea>`;
      const numeric = !['text','str'].includes(t);
      const value = t==='factor' && v ? 1/v : v ?? '';
      return `<input name="${key}" value="${h(value)}" ${t==='text'?'':'required'} ${t==='percent'?'max="100"':''}
        ${numeric?'type="number" '+(t==='factor'?'min="0.001" max="1000" step="any"':'min="'+(t==='duration'?1:0)+'"'):''}>`;
    };
    root.querySelector('#rg-editor').innerHTML = `<form class="rg-line"><b>${model.schema[type][0]}</b>${cols.map(([k,label,t]) =>
      '<label>'+(type==='training'&&k==='cost'?label:k==='factor'?'속도 (배)':k==='cost'?'비용 (G)':label)+input(k,t)+'</label>').join('')}
      <button>저장</button><button type="button" data-op="close">취소</button></form>`;
    if (type==='quest') {
      const form=root.querySelector('#rg-editor form');
      const {objective,target,amount,seconds}=form.elements;
      const toggle=(field,on)=>{
        field.disabled=!on;
        field.closest('label').hidden=!on;
      };
      objective.onchange=()=>{
        const delivery=objective.value==='배달', hunt=objective.value==='토벌';
        toggle(target,delivery||hunt);
        toggle(amount,delivery);
        toggle(seconds,!hunt);
        amount.min=seconds.min=1;
        if (!amount.valueAsNumber) amount.value=1;
        if (!seconds.valueAsNumber) seconds.value=60;
        target.innerHTML='<option value="">'+(delivery?'배달할 토산물 선택':'토벌할 몬스터 선택')+'</option>'+
          (delivery?choices(list('goods'),row.target):hunt?monsterJson.map(m=>option(m.label,m.label,m.label===row.target)).join(''):'');
      };
      objective.onchange();
      form.scrollIntoView({block:'nearest'});
    }
    if(['physical','mental'].includes(type))root.querySelector('#rg-editor').insertAdjacentHTML('afterbegin','<p>'+
      (type==='physical'?'군수공장·대장간·허드렛일 등 · 힘 + 체력 + 민첩':'연구소·도서관·관공서 허드렛일 등 · 지능 + 지혜 + 집중')+
      ' / 인당 기본 1작업에 능력치 합이 설정 기준을 채울 때마다 1작업 추가</p>');
    if(type==='office'||type==='training')root.querySelector('#rg-editor').insertAdjacentHTML('afterbegin','<p>'+
      (type==='office'?'관공서를 배치하면 해당 국가의 야외 활동은 길드 또는 용병 등록이, 토산물 판매·국외 반출은 상인 등록이 필요합니다. 고지번호·이동권 조건키·비서명을 비워 두면 해당 업무는 비활성화됩니다.':
      '비용과 경험치는 인당 기준입니다. 교관명을 입력하면 고급훈련이 열립니다. 교관비와 추가 경험치는 기본값에 더합니다.')+'</p>');
    if (page==='region') {
      const form=root.querySelector('#rg-editor form');
      form.scrollIntoView({block:'center'});
      form.querySelector('input,select,textarea')?.focus({preventScroll:true});
    }
    root.querySelector('form').onsubmit = e=>{
      e.preventDefault();
      const data=new FormData(e.target), record={type};
      if (type==='hub'||type==='district') record.region=regionId;
      if (type==='transport') record.conditions=row.conditions||'';
      if (fields(type).some(([k])=>k==='hub')) {
        record.hub=hubId;
        const site=list(type+'Site').find(r=>r.hub===hubId);
        if (site) record.site=site.id;
      }
      for (const [key,,t] of cols) {
        const value=data.get(key);
        if (type==='quest' && value===null) {record[key]=t==='int'?0:'';continue;}
        if ((t==='landmass'||t==='district')&&!value) continue;
        if (t==='circle') { if(value) record[key]=Number(value); continue; }
        if (t==='coordinate') { record[key]=value===''?null:Number(value); continue; }
        if (t==='transport[]') { record[key]=data.getAll(key); continue; }
        record[key]=t==='bool'?data.has(key):t==='factor'?1/Number(value):
          ['int','duration','percent'].includes(t)?Number(value):value.trim();
      }
      run(async ()=>{
        await request('save',{id:row.id,row:record});
        const saved=model.rows.at(-1);
        if (type==='goodsCategory'||type==='goods') {
          categoryId=type==='goodsCategory'?saved.id:saved.category;
          query='';
        }
        if (type==='landmass') landId=saved.id;
        if (type==='region') { landId=saved.landmass||''; regionId=saved.id; }
        if (type==='district') districtId=saved.id;
        if (type==='hub') districtId=saved.district||'';
        if (type==='hub') hubId=saved.id;
      });
    };
  }
  function activityLabel(key, fallback, resourceRow) {
    const label = HUB_ACTIVITY_LABELS[key] || fallback;
    const fallbackIcon = resourceRow && !iconMappings.some(m=>m.group==='activity' && m.key===key && m.icon)
      ? resourceIcon(resourceRow) : '';
    const icon = fallbackIcon || renderCategoryIcon('activity',key,label.slice(0,1));
    return `<span class="rg-activity">${icon}<strong>${h(label)}</strong></span>`;
  }
  function rewardText(r, showIcon=true) {
    const parts=[];
    if (r.goods) parts.push((get(r.goods)?.name || '자원')+' × '+r.quantity);
    if(model.growthRates?.[r.type]!=null) parts.push('시간당 '+model.growthRates[r.type]+' XP');
    else if(model.pools?.[r.id]!=null) parts.push('파티 기본 보상 '+model.pools[r.id]+' XP');
    else if (r.xp) parts.push('인당 XP +'+r.xp);
    if (r.rep) parts.push('지역 평판 +'+r.rep);
    if (r.gold) parts.push(r.gold+' G');
    return (showIcon && r.goods?resourceIcon(get(r.goods)):'')+h(parts.join(' · '));
  }
  const combatJob=r=>r.type==='hunt'||(r.type==='quest'&&r.objective==='토벌');
  function questCard(q,controls) {
    const objective=q.objective==='토벌'?'자동전투 승리 · '+q.target:
      (q.objective==='배달'?get(q.target).name+' × '+q.amount+' 시작 시 소모 · ':'')+q.seconds+'초';
    const link=r=>get(r.hub).name+' / '+r.name;
    const next=list('quest').filter(r=>r.previous===q.id).map(link);
    const chain=[q.previous?'선행: '+link(get(q.previous)):'',next.length?'후속: '+next.join(', '):''].filter(Boolean).join(' · ');
    return `<article class="rg-panel"><div class="rg-line"><strong>[${h(q.objective)}] ${h(q.name)}</strong>${controls}</div>
      <p>${h(q.goal)} · ${h(objective)}</p><div>보상 · ${rewardText(q)}</div><small>${h(chain||'단독 퀘스트')}</small></article>`;
  }
  function questMenu() {
    const dialog=document.createElement('dialog');
    dialog.className='simulation-setting-dialog rg-roster';
    dialog.innerHTML='<header><strong>수행 가능한 퀘스트</strong>'+button('dismiss','','닫기')+'</header>'+
      model.quests.map(id=>questCard(get(id),button('pickParty',id,'참여자 선택'))).join('');
    dialog.onclose=()=>dialog.remove();
    root.append(dialog);
    dialog.showModal();
  }
  function outdoors(local) {
    const gathers=local.filter(r=>r.type==='gather');
    const activities=local.filter(r=>r.type==='hunt'||r.type==='patrol');
    return `<section><h3>야외 활동</h3>
      ${gathers.length?`<article><button data-op="gatherMenu">${activityLabel('gather')} ›</button>
        <p>${gathers.map(r=>h(r.name)).join(' · ')}</p></article>`:''}
      ${activities.map(r=>`<article><div class="rg-line">${activityLabel(r.type)}
        ${button('pickParty',r.id,'참여자 선택')}</div>
        <p>${h(r.name)} · ${r.type==='hunt'?h(r.monsters.join(', '))+' · 권장 수준 '+r.level:r.seconds+'초 · '+h(r.difficulty)}</p>
        <p>${r.type==='hunt'?'승리 시':'완료 시'} · ${rewardText(r)}</p></article>`).join('')}
      ${!gathers.length&&!activities.length?'등록된 야외 활동이 없습니다.':''}</section>`;
  }
  function gatherMenu() {
    const dialog=document.createElement('dialog');
    dialog.className='simulation-setting-dialog';
    dialog.setAttribute('aria-label','채집 활동 선택');
    const rows=list('gather').filter(r=>r.hub===model.state.hub);
    dialog.innerHTML=`<header><strong>채집 활동 선택</strong><button data-op="dismiss">닫기</button></header>
      <div class="rg-gather">${rows.map(r=>`<button data-op="pickParty" data-id="${h(r.id)}">
        ${activityLabel(r.method||'gather',r.name,get(r.goods))}${r.name!==HUB_ACTIVITY_LABELS[r.method||'gather']?'<span>'+h(r.name)+'</span>':''}
        <span>${rewardText(r,false)}</span><small>${r.seconds}초 · 성공률 ${r.chance}% · ${r.required}명 이상</small></button>`).join('')}</div>`;
    dialog.onclose=()=>dialog.remove();
    root.append(dialog);
    dialog.showModal();
  }
  function officeCard(r) {
    const s=model.state,region=get(r.hub).region,c=s.civic?.[region]||{};
    const citizen=s.nation===region, registered=citizen||c.mercenary;
    const service=(key,label)=>button('civic:'+key,r.id,label);
    const bill=r.bill.trim(),pass=r.passKey.trim();
    const equipment=(model.items||[]).filter(item=>model.counts[item.id]>0);
    const unreported=equipment.filter(item=>!c.declared?.includes(item.id));
    const tasks=model.rows.filter(t=>t.hub===r.hub&&['commission','delivery'].includes(t.type)).map(t=>
      '<p>'+activityLabel(t.type)+(t.name===HUB_ACTIVITY_LABELS[t.type]?'':' · '+h(t.name))+' · '+details(t)+(registered?(t.type==='commission'?button('pickParty',t.id,'인원 배정'):button('deliver',t.id,'납품')):' · 등록 필요')+'</p>').join('');
    return `<article>${activityLabel('office')} · ${h(get(region).name)}
      <details><summary>행정청</summary>
        <p>${s.nation?'소속: '+h(get(s.nation)?.name):'국가에 소속되면 납세 의무와 복지 혜택이 생깁니다. '+service('join','길드 등록')}</p>
        <p>복지 · ${h(r.benefits||'등록된 혜택 없음')}</p>
        ${citizen?(bill?'<p>고지 '+h(bill)+' · '+r.tax+' G '+(c.paid?.includes(bill)?'납부 완료':service('tax','세금 납부'))+'</p>':'<p>납부할 고지 없음</p>')+
          (c.pending?'보조금 신청 접수 · 심사 대기':service('subsidy','보조금 신청')):''}</details>
      <details><summary>군사본부</summary>
        <p>${registered?'국내 활동 가능':service('mercenary','용병 등록')+' 시민권·납세 의무 없이 국내 활동 가능'}</p>
        ${tasks||'<p>등록된 군사 의뢰·군수물자 납품 없음</p>'}</details>
      <details><summary>교역청</summary>
        <p>${c.merchant?'상인 등록 완료':service('merchant','상인 활동 등록')} · 토산물 판매 및 반출 허가</p>
        <p>고가품 경매 · 고등급 장비 사전 신고 필요 (등급 판정·경매 준비 중)</p>
        ${unreported.length?'<select aria-label="신고할 장비" data-equipment>'+choices(unreported)+'</select>'+service('declare','장비 사전 신고'):''}
        <p>신고 장비 · ${equipment.filter(item=>c.declared?.includes(item.id)).map(item=>h(item.name)).join(', ')||'없음'}</p>
        ${pass?(s.permits?.includes(pass)?'이동권 보유 · '+h(pass):service('pass',pass+' 이동권 구매 · '+r.passCost+' G')):'판매 중인 이동권 없음'}</details>
      <details><summary>길드연합</summary><p>${!citizen?'소속 길드 전용':h(r.benefits||'등록된 혜택 없음')}</p>
        ${citizen?(c.secretary?'고용 중 · '+h(c.secretary):r.secretary.trim()?service('secretary',r.secretary+' 비서 고용 · '+r.salary+' G'):'고용 가능한 비서 없음'):''}</details></article>`;
  }
  function vaultCard(r) {
    const s=model.state, vault=s.vaults?.[r.id], estate=r.type==='estate';
    const title=activityLabel(r.type)+(estate?' · '+h(r.name):'');
    const rest=estate?'<p>휴식 '+r.seconds+'초 · 피로도 -'+r.fatigue+'% · '+(model.estateCost||0)+' G</p>':'';
    if(estate&&!vault)return '<article>'+title+rest+'전용 주소와 금고 '+button('purchaseEstate',r.id,'영지 구입 · '+r.price+' G')+'</article>';
    const transfer=(deposit,bag,items,gold)=>{
      const opts=[option('gold','금화 · '+gold+' G')];
      for(const [id,count] of Object.entries(bag||{}))opts.push(option('bag:'+id,(get(id)?.name||id)+' × '+count));
      for(const [id,count] of Object.entries(items||{})){
        const name=model.items?.find(item=>item.id===id)?.name||model.vaultNames?.[id]||id;
        opts.push(option('items:'+id,'장비 · '+name+' × '+count));
      }
      const label=deposit?'맡기기':'찾기';
      return `<div class="rg-line"><select aria-label="${label} 대상">${opts.join('')}</select>
        <input type="number" min="1" value="1" aria-label="${label} 수량" style="width:5rem">
        ${button(deposit?'deposit':'withdrawVault',r.id,label)}</div>`;
    };
    return `<article>${title}${estate?'<p>주소 · '+h(get(r.hub).name)+' '+h(vault.address)+'</p>'+rest+button('pickParty',r.id,'영지 휴식'):''}
      <details><summary>금고 · ${vault?.gold||0} G · 물품 ${Object.keys(vault?.bag||{}).length+Object.keys(vault?.items||{}).length}종</summary>
      ${transfer(true,s.bag,model.counts,s.gold)}${transfer(false,vault?.bag,vault?.items,vault?.gold||0)}</details></article>`;
  }
  function workUnits(row,name){
    const worker=characterJson.find(c=>c.name===name);
    const stats=worker?getCharacterEffectiveAttributes(worker):{};
    const keys=row.type==='physical'?['str','vit','agi']:['int','wis','focus'];
    return 1+Math.floor(keys.reduce((sum,k)=>sum+Math.floor((stats[k]||0)*(worker?.fatigueRate??100)/100),0)/row.step);
  }
  function gearMenu(id, filter={}) {
    const dialog=document.createElement('dialog');
    dialog.className='simulation-setting-dialog rg-roster';
    dialog.setAttribute('aria-label','장비상점');
    dialog.innerHTML=`<header><strong>장비상점 · ${model.state.gold} G</strong>${button('dismiss','','닫기')}</header>
      <div class="rg-line"><input type="search" aria-label="장비명 검색" placeholder="장비명 검색">
        <select aria-label="장비 서클"><option value="">전체 서클</option>${[1,2,3,4,5].map(c=>option(c,c+'서클')).join('')}</select>
        <label><input type="checkbox"> 보유 장비만</label></div>
      <p>전 서클 구매 가능 · 판매가는 구매가의 절반입니다. 장비 세트에 필요한 수량은 판매할 수 없습니다.</p>
      <div class="rg-scroll"><table class="data-table"><thead><tr><th>서클</th><th style="width:36%">장비명</th><th>보유</th><th>판매 가능</th><th>구매</th><th>판매</th></tr></thead><tbody></tbody></table></div>`;
    const search=dialog.querySelector('[type=search]'), circle=dialog.querySelector('select');
    const owned=dialog.querySelector('[type=checkbox]'), scroll=dialog.querySelector('.rg-scroll');
    search.value=filter.query||'';
    circle.value=filter.circle||'';
    owned.checked=!!filter.owned;
    const offers=Object.entries(model.gearOffers||{}).sort(([,a],[,b])=>a.circle-b.circle||a.name.localeCompare(b.name,'ko'));
    function draw(){
      const term=search.value.trim().toLowerCase();
      dialog.querySelector('tbody').innerHTML=offers.filter(([key,r])=>
        (!circle.value||r.circle===Number(circle.value))&&(!owned.checked||model.counts[key])&&r.name.toLowerCase().includes(term)
      ).map(([key,r])=>`<tr data-gear="${h(key)}"><td>${r.circle}</td><td>${h(r.name)}</td>
        <td>${model.counts[key]||0}</td><td>${r.available}</td>
        <td><button data-op="buyGear" ${model.state.gold<r.buy?'disabled':''}>구매 ${r.buy}G</button></td>
        <td><button data-op="sellGear" ${!r.available?'disabled':''}>판매 ${r.sell}G</button></td></tr>`).join('')||
        '<tr><td colspan="6">조건에 맞는 장비가 없습니다.</td></tr>';
    }
    dialog.oninput=draw;
    dialog.onclick=async event=>{
      const op=event.target.dataset.op;
      if(!['buyGear','sellGear'].includes(op))return;
      event.stopPropagation();
      if(pending)return;
      const item=event.target.closest('tr').dataset.gear;
      const next={query:search.value,circle:circle.value,owned:owned.checked,top:scroll.scrollTop};
      await run(()=>request(op,{id,item}));
      if(!dialog.isConnected && page==='hub' && !model.state.travel)gearMenu(id,next);
    };
    dialog.onclose=()=>dialog.remove();
    root.append(dialog);
    draw();
    dialog.showModal();
    scroll.scrollTop=filter.top||0;
  }
  function facility(r) {
    const s = model.state;
    let controls = '', info = '';
    switch (r.type) {
      case 'gearShop': return '<article>'+activityLabel(r.type)+' '+button('gearMenu',r.id,'장비 구매 · 판매')+'</article>';
      case 'office': return officeCard(r);
      case 'bank': case 'estate': return vaultCard(r);
      case 'factory': {
        const work=model.rows.filter(t=>t.hub===r.hub&&['physical','mental'].includes(t.type));
        return '<article>'+activityLabel('factory')+(work.map(t=>'<p>'+activityLabel(t.type)+' · '+h(t.name)+
          ' · '+t.seconds+'초 · 작업당 '+t.wage+' G '+button('pickParty',t.id,'일하기')+'</p>').join('')||'<p>등록된 일감 없음</p>')+'</article>';
      }
      case 'training':
        return `<article>${activityLabel('training')} · ${h(r.name)}<p>${r.seconds}초 · HP/MP 소모 없음</p>
          <p>일반 · 인당 ${r.cost} G · ${model.growthRates?'시간당 '+model.growthRates.training+' XP':'XP +'+r.xp} ${button('pickParty',r.id,'일반훈련')}</p>
          ${r.instructor.trim()?'<p>교관 '+h(r.instructor)+' · 인당 '+(r.cost+r.premium)+' G · '+(model.growthRates?'시간당 '+Math.floor(model.growthRates.training*(r.xp+r.bonus)/r.xp)+' XP':'XP +'+(r.xp+r.bonus))+' '+button('advanced',r.id,'고급훈련')+'</p>':''}</article>`;
      case 'arena': controls=button('arena',r.id,'매칭 · 랭킹'); break;
      case 'auction': return `<article>구성원 정가 거래
        ${model.market?`<p>다음 계정 변경 시 등록 종료 · 장비 해제 필요</p>
        <select>${Object.keys(s.members).map(n=>option(n,n)).join('')}</select>
        <input type="number" min="1" placeholder="가격 G">${button('listMember',r.id,'등록')}
        ${model.market.map(m=>`<p>${h(m.name)} Lv.${m.level} · ${m.price} G ${button(m.mine?'unlist':'buyMember',m.token,m.mine?'취소':'구매')}</p>`).join('')}`:'유저 전용'}</article>`;
      case 'club': {
        const c = characterJson.find(c => c.name===r.character);
        controls = Object.hasOwn(s.members,r.character) ? '고용됨' : button('hire',r.id,'고용');
        const stats = c ? h(`${getRoleLabel(c.role)} · ${c.faction || ''} · HP ${c.hp} MP ${c.mp} 공격 ${c.atk} 마법 ${c.magic} 방어 ${c.defense}`) : '';
        return `<article class="rg-line"><div class="rg-merc">${mercPortrait(r.character)}</div>
          <div>${activityLabel('club')}${r.name===r.character?'':' / '+h(r.name)}
          <p>${r.cost} G · 필요 평판 ${r.minimum}</p>
          ${model.starters ? `<p>Lv.1 · 1서클 · 지급 장비: ${h((model.starters[r.character] || []).join(", ") || "없음")}</p>` : ''}
          <details><summary>능력치·성장 정보</summary>${stats}<p>${h(r.growth)}</p></details></div>${controls}</article>`;
      }
      case 'market': controls = button('sell',r.id,'판매') + button('buy',r.id,'구매'); break;
      case 'shop': controls = r.enabled ? button('buy',r.id,'구매') : '판매 중지'; break;
      case 'innSite': case 'shopSite': case 'clubSite': case 'marketSite':
        return '<article>'+activityLabel(r.type.replace('Site',''))+'<p>등록된 이용 항목이 없습니다.</p></article>';
      case 'inn': controls = button('pickParty',r.id,'숙박 인원 선택'); break;
    }
    return `<article>${r.type==='inn' && resourceIcon(r) ? resourceIcon(r)+'<strong>숙소</strong>' : activityLabel(r.type)}${r.name===model.schema[r.type][0]?'':' / '+h(r.name)}<p>${details(r)}</p>${info}<div>${controls}</div></article>`;
  }
  function forecast(m,row,seconds) {
    const [fixed,rate]=model.fatigueRules?.[row.id]||[0,0];
    const delta=['inn','estate'].includes(row.type)?-row.fatigue:fixed||(rate?Math.max(1,Math.floor(rate*seconds/3600)):0);
    const after=Math.max(0,Math.min(model.fatigueMax??100,m.fatigue+delta));
    return '피로도 '+m.fatigue+' → '+after+'% ('+(after>m.fatigue?'+':'')+(after-m.fatigue)+'%p)'+(after===model.fatigueMax?' 탈진':'');
  }
  function partyMenu(id,advanced=false,selected) {
    const s=model.state, source=get(id);
    const row=source.type==='lodgingLink'?resolvedInn(source):source.type==='lodging'?{...source,type:'inn'}:source;
    const required=row.required || 1;
    const dialog=document.createElement('dialog');
    dialog.className='simulation-setting-dialog rg-roster';
    dialog.dataset.advanced=String(advanced);
    const work=['physical','mental'].includes(row.type);
    const training=row.type==='training',price=training?row.cost+(advanced?row.premium:0):0;
    dialog.setAttribute('aria-label',row.name+' 참여자 선택');
    dialog.innerHTML=`<header><strong>${h(row.name)} · 참여자 선택</strong><button data-op="dismiss">닫기</button></header>
      ${row.type==='quest'?questCard(row,''):'<p>'+ (training?(advanced?'고급훈련 · '+h(row.instructor):'일반훈련')+' · '+row.seconds+'초 · 인당 '+price+' G':work||['inn','estate'].includes(row.type)?details(row):rewardText(row))+'</p>'}
      <div class="rg-line">
      ${model.growthRates && ['training','physical','mental','gather'].includes(row.type)?
        `<label>연장 연습 (생산·비용 1회, 시간당 ${model.growthRates[row.type]} XP)
        <select data-hours><option value="0">기본 시간</option>${[1,4,8,12,16,20,24].map(n=>option(n,n+'시간')).join('')}</select></label>`:''}
      <button type="button" class="rg-all">대기 인원 선택</button><button type="button" class="rg-none">선택 해제</button></div>
      <div class="rg-party-grid"></div><p role="status"></p>
      ${button('start',id,combatJob(row)?'자동전투 시작':row.type==='inn'?'숙박 시작':'활동 시작')}`;
    const free=Object.keys(s.members);
    const grid=dialog.querySelector('.rg-party-grid');
    const update=()=>{
      const checked=[...grid.querySelectorAll('input:checked')];
      const count=checked.length;
      let seconds=Number(dialog.querySelector('[data-hours]')?.value||0)*3600;
      const rate=model.fatigueRules?.[id]?.[1];
      if(rate && count) seconds=Math.min(seconds,...checked.map(el=>Math.ceil((model.fatigueMax-s.members[el.value].fatigue)*3600/rate)));
      grid.querySelectorAll('input:enabled').forEach(el=>{
        el.parentElement.querySelector('[data-effort]').textContent=forecast(s.members[el.value],row,Math.max(seconds,row.seconds||0));
      });
      dialog.querySelector('[role=status]').textContent=!grid.children.length?'먼저 용병을 고용하세요.':
        `선택 ${count}명 · 최소 ${required}명 / 최대 10명`;
      if(work){
        const units=[...grid.querySelectorAll('input:checked')].reduce((sum,input)=>sum+workUnits(row,input.value),0);
        dialog.querySelector('[role=status]').textContent+=' · 예상 작업량 '+units+' · 품삯 '+(units*row.wage)+' G';
      }
      if(training)dialog.querySelector('[role=status]').textContent+=' · 총 '+(count*price)+' G'+(count*price>s.gold?' · 재화 부족':'');
      dialog.querySelector('[data-op=start]').disabled=count<required || count>10 || count*price>s.gold;
    };
    grid.innerHTML=free.map(name=>{
        const job=s.jobs.find(j=>!j.claimed && j.party.includes(name));
        const m=s.members[name];
        const reason=job?job.row.name+' · '+(job.end<=now() && !combatJob(job.row)?'수령 대기':'활동 중'):
          model.fatigueBlock && m.fatigue>=model.fatigueMax && !['inn','estate'].includes(row.type)?'탈진 · 휴식 필요':
          combatJob(row)&&!m.hp?'HP 부족':'';
        return `<label class="rg-unit"><input type="checkbox" value="${h(name)}" ${reason?'disabled':''}>
          ${mercPortrait(name)}${circleFit(name,s)}<small data-effort></small><small>${reason?h(reason):work?'작업량 '+workUnits(row,name)+' · '+workUnits(row,name)*row.wage+' G':'피로도 '+m.fatigue+'% · HP '+m.hp/100+'%'}</small></label>`;
      }).join('');
    if(selected) grid.querySelectorAll('input:enabled').forEach(el=>el.checked=el.value===selected);
    dialog.onchange=update;
    dialog.querySelector('.rg-all').onclick=()=>{
      grid.querySelectorAll('input:enabled').forEach((input,i)=>input.checked=i<10);
      update();
    };
    dialog.querySelector('.rg-none').onclick=()=>{
      grid.querySelectorAll('input').forEach(input=>input.checked=false);
      update();
    };
    update();
    dialog.onclose=()=>dialog.remove();
    root.append(dialog);
    dialog.showModal();
  }
  function hubPath(base) {
    const region=get(base.region);
    return [get(region.landmass)?.name,region.name,get(base.district)?.name,base.name].filter(Boolean).join(' / ');
  }
  function memberMeters(name,m,job) {
    const character=characterJson.find(c=>c.name===name);
    const stats=character && getCharacterStatPreview(character);
    const growth=model.characters?.find(c=>c.name===name)?.growth;
    const timed=job && !combatJob(job.row);
    const timer=timed ? `data-work-start="${job.start}" data-work-end="${job.end}"` : '';
    function meter(key,label,value,max,text) {
      const percent=max>0?Math.max(0,Math.min(100,100*value/max)):0;
      const color=key==='hp'?'background:'+getRoleColor(character?.role):'';
      return `<div class="rg-meter rg-stat rg-${key}" role="meter" aria-label="${h(label)}"
        aria-valuemin="0" aria-valuemax="${max||1}" aria-valuenow="${value}" aria-valuetext="${h(text)}">
        <i class="${key}-fill" style="width:${percent}%;${color}"></i><span>${h(label)} ${h(text)}</span></div>`;
    }
    const resources=['hp','mp','st'].map(key=>{
      const max=stats?.[key]??100;
      const value=Math.min(max,Math.max(0,Math.ceil(max*(m[key]??10000)/10000)));
      return meter(key,key.toUpperCase(),value,max,value+' / '+max);
    }).join('');
    const level=model.fatigueBands?.find(([min])=>m.fatigue>=min)?.[2];
    const fatigue=meter('fatigue','피로도',m.fatigue,model.fatigueMax||100,
      m.fatigue+' / '+(model.fatigueMax||100)+(level?' · '+level:''));
    const xp=growth?.needed?meter('xp','XP',growth.xp,growth.needed,growth.xp+' / '+growth.needed):
      meter('xp','XP',growth?1:0,1,growth?'MAX':'누적 '+m.xp);
    return `<div class="rg-meters">
      <div class="rg-meter rg-work" ${timer}><i></i><strong>${h(job?.row.name||'대기')}</strong>
        <span>${job && !timed?'전투 중':''}</span></div>${resources}${fatigue}${xp}</div>`;
  }
  function stopSummary(job,quote) {
    const rewards=quote.rewards, parts=[];
    if ('quantity' in rewards) parts.push((get(job.row.goods)?.name||'자원')+' × '+rewards.quantity);
    if ('gold' in rewards) parts.push('금화 +'+rewards.gold+' G');
    if (!model.growthRates && 'xp' in rewards) parts.push('인당 XP +'+rewards.xp);
    if ('rep' in rewards) parts.push('지역 평판 +'+rewards.rep);
    for (const [name,amount] of Object.entries(rewards.fatigue||{})) {
      parts.push(name+' 피로도 '+amount+'%p');
    }
    return '정산율 '+quote.percent+'% · '+parts.join(' · ');
  }
  async function stopJob(id) {
    const job=model.state.jobs.find(j=>j.id===id);
    const quote=await request('previewStop',{id});
    if (page!=='hub') return;
    const lines=[job.row.name+' · '+job.party.join(', '),'취소 시 '+stopSummary(job,quote),
      '진행률은 20% 단위로 내림하며 남은 보상은 받지 못합니다.'];
    if (job.row.cost || job.row.objective==='배달') lines.push('이미 지불한 비용과 제출한 물품은 반환되지 않습니다.');
    if (job.row.type==='quest') lines.push('퀘스트는 미완료로 남습니다.');
    lines.push('참여자 전원의 활동을 중도 취소할까요?');
    if (confirm(lines.join('\n\n'))) await request('stopJob',{id,quote});
  }
  function circleFit(name,s) {
    const c=model.characters?.find(c=>c.name===name);
    if(!c?.growth)return '';
    const target=get(get(s.hub)?.region)?.recommendedCircle;
    const n=c.growth.circle;
    const fit=!target?'':n===target?' · 적정':n<target?' · 어려움':' · 쉬움';
    return `<small>${n}서클${fit}${c.regionPercent<100?' · XP '+c.regionPercent+'%':''}</small>`;
  }
  function commandPanel(s) {
    const free=Object.keys(s.members);
    const people=free.map(name=>{
      const m=s.members[name];
      const job=s.jobs.find(j=>!j.claimed && j.party.includes(name));
      return `<div class="rg-unit">${mercPortrait(name)}
         ${circleFit(name,s)}
        ${memberMeters(name,m,job)}
        ${job && !combatJob(job.row)?button('stopJob',job.id,'중도 취소'):''}</div>`;
    }).join('');
    return `<div class="rg-panel"><strong>길드 구성원 · ${free.length}명</strong>
      <div id="rg-party" class="rg-line">${people || '소속 캐릭터가 없습니다. 용병클럽에서 고용 가능한 인원을 확인하세요.'}</div>
      <div id="rg-feedback" role="status"></div></div>`;
  }
  function hub() {
    const s = model.state, base = get(s.hub);
    if (!base) {
      const hubs = list('hub');
      root.innerHTML = '<h2>첫 거점 선택</h2>' + (hubs.length
        ? '<select id="rg-first"><option value="">거점 선택</option>' +
          hubs.map(r=>option(r.id,hubPath(r),false)).join('') + '</select>'
        : '지역 관리에서 지역과 거점을 등록하세요.');
      if (hubs.length) root.querySelector('#rg-first').onchange=e=>{
        const id=e.target.value;
        if (id) run(()=>request('enter',{id}));
      };
      return;
    }
    const score = s.rep[base.region] || 0;
    const tier = list('tier').filter(r => r.region===base.region && r.threshold<=score).sort((a,b)=>b.threshold-a.threshold)[0];
    const basic=model.basicRest||{};
    const rest=[basic.street,basic.camp].map(get).filter(Boolean);
    const offers = model.rows.filter(r=>r.hub===base.id && !(r.type==='lodgingLink'&&rest.some(t=>t.id===r.lodging))).map(r=>r.type==='lodgingLink'?resolvedInn(r):r);
    const local = offers.filter(r=>!r.type.endsWith('Site') || !offers.some(o=>o.type+'Site'===r.type));
    const section = (title,types) => `<section><h3>${title}</h3>${local.filter(r=>types.includes(r.type)).map(facility).join('') || '없음'}</section>`;
    root.innerHTML = `<div class="rg-line"><h2>${resourceIcon(get(base.region))}${h(get(base.region).name)} / ${h(base.name)}</h2><span class="rg-kind">${h(base.kind||"종류 미지정")}</span>
      <span>권장 서클 ${get(base.region).recommendedCircle??"미지정"}</span> <strong>${s.gold} G</strong> 평판 ${score} · ${h(tier?.name || '단계 없음')}
      ${s.travel ? '이동 중 → '+h(get(s.travel.destination).name)+' · '+time(s.travel.end)+' <b data-end="'+s.travel.end+'"></b>' : '체류 중'}
      ${button('sync','','새로고침')}</div>
      <div class="rg-line rg-hub-info">${hubTraitsMarkup(base)}
        <p><strong>토산물</strong> · ${local.filter(r=>r.type==='localGoods').map(r=>resourceIcon(get(r.goods))+h(get(r.goods).name)).join(' · ') || '없음'}</p></div>
      <p>${base.description?h(base.description)+' · ':''}가방: ${Object.entries(s.bag).map(([id,n])=>resourceIcon(get(id))+h(get(id).name)+' × '+n).join(' / ') || '비어 있음'}</p>
      ${s.travel ? '' : `${commandPanel(s)}
      <div class="rg-grid"><section><h3>기본 활동</h3>
      ${rest.map(r=>`<article>${resourceIcon(r)}<strong>${h(r.name)}</strong>
        <p>${r.seconds}초 · 피로도 -${r.fatigue}% · ${r.cost} G</p>
        ${r.id===basic.camp&&!s.bag[basic.tent]?'<small>'+resourceIcon(get(basic.tent))+'야영텐트 필요 · 가방에 없음</small>':button('pickParty',r.id,'휴식 인원 선택')}</article>`).join('')}
      <article><button data-op="moveMap">${activityLabel('move')} · 월드맵 열기</button>
      <details><summary>경로 목록</summary>${local.concat(model.departures||[]).filter(r=>r.type==='route' && r.enabled).flatMap(r=>
        r.transports.map(key=>{
          const via=get(key)||model.departures?.find(t=>t.id===key);
          const road=model.routes?.find(t=>t.id===r.id && t.hub===r.hub);
          return `<div class="rg-line rg-route"><strong>${h(get(r.destination).name)}</strong>${routeLabel(road,via.name)}
            <button data-op="travel" data-id="${h(r.id)}" data-via="${h(key)}">이동 · ${via.cost} G · ${Math.ceil(r.seconds*via.factor)}초</button><small>${Object.entries(s.members).map(([n,m])=>h(n)+' '+(model.fatigueBlock&&m.fatigue>=model.fatigueMax?'탈진 · 이동 불가':forecast(m,via,r.seconds*via.factor))).join(' / ')}</small></div>`;
        })).join('') || '현재 출발 가능한 경로 없음'}${networkList(base.id)}</details></article></section>
      ${outdoors(local)}
      ${model.quests?.length?`<section><h3>퀘스트</h3><button data-op="quests">${activityLabel('quest')} · ${model.quests.length}건 ›</button></section>`:''}
      ${section('길드 마스터 전용',['innSite','inn','training','factory','estate','office','bank','auction','arena','gearShop','shopSite','shop','marketSite','market','clubSite','club'])}</div>`}
      <h3>진행 및 최근 정산</h3>${s.arrivalFatigue?"최근 이동 "+fatigueResult(s.arrivalFatigue):""}<div class="rg-scroll">${s.jobs.filter(j=>j.row.hub===base.id).map(j =>
        `<article>${h(model.schema[j.row.type][0])} / ${h(j.row.name)} · ${h(j.party.join(', '))} · ${time(j.end)}
        ${j.cancellation ? '중도 취소 · '+h(stopSummary(j,j.cancellation)) :
          j.claimed ? (j.row.type==='gather' && j.result!=='수집 실패'?'':h(j.result)+' · ')+(combatJob(j.row) && j.result!=='승리'||j.result==='수집 실패'?'기본 보상 없음':'정산 완료 '+rewardText(j.row)) :
          combatJob(j.row) ? button('fight',j.id,'전투 재시도')+button('cancel',j.id,'중단') :
          '<span data-end="'+j.end+'"></span>'+button('claim',j.id,'수령')+button('stopJob',j.id,'중도 취소')}${growthResults(j.growth)}${fatigueResult(j.fatigue)}</article>`).join('') || '활동 없음' }</div>`;
    tick();
  }
  function tick() {
    if (page==='worldmap' && model?.state.travel) {
      const travel=model.state.travel, left=travel.end-now();
      const label=root.querySelector('[data-journey]');
      if(label){
        label.textContent=Math.max(0,Math.ceil(left/1000))+'초 남음';
        root.querySelector('progress').value=1-Math.max(0,left)/Math.max(1,travel.end-travel.start);
        if(left<=0&&!pending)run(async()=>{await request('sync');if(page==='worldmap'&&!model.state.travel)page='hub';},true);
      }
      return;
    }
    if (page!=='hub' || !model) return;
    const timestamp=now();
    root.querySelectorAll('[data-op="stopJob"]').forEach(el=>{
      const job=model.state.jobs.find(j=>j.id===el.dataset.id);
      el.hidden=!job || job.claimed || job.end<=timestamp;
    });
    root.querySelectorAll('[data-work-end]').forEach(el=>{
      const end=Number(el.dataset.workEnd);
      const remaining=Math.max(0,end-timestamp);
      const duration=Math.max(1,end-Number(el.dataset.workStart));
      el.querySelector('i').style.width=Math.min(100,remaining/duration*100)+'%';
      el.querySelector('span').textContent=remaining ? Math.ceil(remaining/1000)+'초 남음' : '완료 · 미수령';
    });
    root.querySelectorAll('[data-end]').forEach(el => {
      const left = Math.ceil((Number(el.dataset.end)-timestamp)/1000);
      el.textContent = left>0 ? left+'초 남음' : '완료 · 미수령';
      if (el.nextElementSibling) el.nextElementSibling.disabled = left>0;
      if (left<=0 && model.state.travel && !pending && !el.dataset.syncing) {
        el.dataset.syncing = 'true';
        el.textContent = '도착 확인 중';
        run(()=>request('sync'));
      }
    });
  }
  function render() {
    if (page==='hub' && model.state.travel) {
      page='worldmap';
      root.scrollIntoView({block:'start'});
    }
    if (page==='worldmap') WorldMap.render(root,model,hubPath,async (op,args)=>{
      if (pending) return;
      await run(async()=>{
        await request(op==='openHub'?'sync':op,args);
        if (op==='openHub' && page==='worldmap' && !model.state.travel) {
          page='hub';
        }
      },true);
    },choosingRoute);
    if (page==='region' || page==='resources') admin();
    if (page==='hub') hub();
  }

  async function fight(job) {
    if (isBattleRunning || isImmediateBattleResolving || battleResultSink) throw Error('다른 전투가 진행 중입니다.');
    const ids = job.party.map(n=>characterJson.findIndex(c=>c.name===n));
    const enemies = job.row.monsters.map(n=>monsterJson.findIndex(m=>m.label===n));
    if ([...ids,...enemies].includes(-1)) throw Error('전투 참조를 확인하세요.');
    const previous = [playerSquad,enemySquad];
    let result, units, progress=0;
    const vitals = Object.create(null);
    try {
      battleResultSink = value => {
        result = value;
        const foes=getOriginalBattleSquad('enemy');
        progress=Math.floor(10000*foes.reduce((sum,u)=>sum+(u.alive?1-Math.min(1,Math.max(0,u.hp/u.maxHp)):1),0)/foes.length);
      };
      playerSquad = [];
      enemySquad = [];
      const initialize = squad => {
        units = squad.slice();
        units.forEach((unit,i)=>{
          const roster = model.state.members;
          const m = roster[job.party[i]];
          // Stored vitals are fractions, not a second copy of the previous circle's maxima.
          for (const [key,max] of [['hp',unit.maxHp],['mp',unit.maxMp],['st',unit.maxSt]]) {
            unit[key]=Math.min(max,Math.max(0,Math.ceil(max*(m[key]??10000)/10000)));
          }
          unit.exhausted=unit.st<=0;
        });
      };
      // The player never opens the developer battle modal. Use the same
      // fallback bounds as character and monster placement, not a 0×0 arena.
      if (window.Accounts?.player && (!canvas.width || !canvas.height)) {
        canvas.width=400;
        canvas.height=300;
        scale=1;
      }
      if (!prepareBattleSession({openScreen:false,hunt:{ids,enemies,initialize}})) throw Error('사냥 준비 실패');
      for (let i=0; i<36000 && isBattleRunning; i++) runBattleTick(1);
      if (!result) throw Error('전투 제한 시간 초과');
      const ratio = (v,max) => max ? Math.max(0,Math.min(10000,Math.round(v/max*10000))) : 0;
      units.forEach((u,i)=>{ vitals[job.party[i]] = {hp:ratio(u.hp,u.maxHp),mp:ratio(u.mp,u.maxMp),st:ratio(u.st,u.maxSt)}; });
    } finally {
      battleResultSink = null;
      abortBattle();
      battleStartedAt = lastResourceUpdateAt = null;
      battleStartedAtText = '';
      projectiles = [];
      [playerSquad,enemySquad] = previous;
      updateBattleButton();
    }
    await request('resolve',{id:job.id,result,vitals,progress});
  }
  root.onclick = e => {
    const {op,id} = e.target.closest('[data-op]')?.dataset || {};
    if (!op || pending) return;
    if(op==='moveMap')return run(async()=>{
      await request('sync');
      if(page!=='hub')return;
      choosingRoute=true;
      page='worldmap';
      root.scrollIntoView({block:'start'});
    });
    if(op==='gearMenu')return gearMenu(id);
    if(op==='listMember'){
      const card=e.target.closest('article'),name=card.querySelector('select').value,price=card.querySelector('input').valueAsNumber;
      if(name && price>0 && confirm(name+' 판매 등록: '+price+' G'))return run(()=>request(op,{name,price}));
      return;
    }
    if(op==='unlist')return run(()=>request('listMember',{name:model.market.find(m=>m.token===id).name,price:0}));
    if(op==='buyMember')return confirm('이 구성원을 구매하시겠습니까?') && run(()=>request(op,{token:id}));
    if (op==='stopJob') return run(()=>stopJob(id),true);
    if (op==='arena') return openArena(root,model);
    if (op==='quests') return questMenu();
    if (op==='gatherMenu') return gatherMenu();
    if (op==='dismiss') return e.target.closest('dialog').close();
    if (op==='purchaseEstate'&&!confirm(get(id).price+' G로 이 거점에 길드영지를 구입하시겠습니까?'))return;
    if (op==='deposit'||op==='withdrawVault'){
      const line=e.target.closest('.rg-line'),key=line.querySelector('select').value;
      const amount=line.querySelector('input').valueAsNumber;
      if(!Number.isSafeInteger(amount)||amount<1)return alert('양의 정수 수량을 입력하세요.');
      const asset=key.split(':')[0], item=key.slice(asset.length+1);
      return run(()=>request(op,{id,amount,asset,item}));
    }
    if (op.startsWith('civic:')) {
      const service=op.slice(6);
      if(service==='join'&&!confirm('이 국가에 길드를 등록하면 납세 의무가 생깁니다. 등록하시겠습니까?'))return;
      const item=service==='declare'?e.target.closest('details').querySelector('[data-equipment]').value:undefined;
      return run(()=>request('civic',{id,service,item}));
    }
    if (op==='advanced') return partyMenu(id,true);
    if (op==='pickParty') { e.target.closest('dialog')?.close(); return partyMenu(id); }
    if (op==='detach') return run(()=>request('delete',{id}),true);
    if (op==='roster') return openRoster(id);
    if (op==='sort') { order = column===id ? -order : 1; column=id; return table(); }
    if (op==='tab') { resource=id; column='name'; order=1; query=''; return resources(); }
    if (op==='new') return editor(id);
    if (op==='edit') return editor(get(id).type,get(id));
    if (op==='preset') return editor('transport',{name:id});
    if (op==='place') return run(()=>request('save',{row:{type:id,name:model.schema[id][0],hub:hubId}}));
    if (op==='placeDungeon') {
      const dungeon=root.querySelector('#rg-dungeon').value;
      return run(()=>request('save',{row:{type:'dungeonLink',name:'던전 배치',hub:hubId,dungeon}}));
    }
    if (op==='placeInn') {
      const lodging=root.querySelector('#rg-lodging').value;
      return run(()=>request('save',{row:{type:'lodgingLink',name:'숙소 배치',hub:hubId,lodging}}));
    }
    if (op==='assign') {
      const goods=root.querySelector('#rg-goods').value;
      return run(()=>request('save',{row:{type:'localGoods',name:get(goods).name,hub:hubId,goods}}));
    }
    if (op==='close') return admin();
    if (op==='delete' && !confirm('삭제하시겠습니까?')) return;
    const args = {id};
    if (op==='travel') args.via=e.target.closest('[data-via]').dataset.via;
    if (op==='start') {
      const dialog=e.target.closest('dialog');
      args.hours=Number(dialog.querySelector('[data-hours]')?.value||0);
      if(dialog.dataset.advanced==='true')args.advanced=true;
      args.party=Array.from(dialog.querySelectorAll('input:checked'),input=>input.value);
      if (!args.party.length) return;
    }
    run(async () => {
      if (op==='fight') return fight(model.state.jobs.find(j=>j.id===id));
      await request(op,args);
      if (op==='start' && combatJob(get(id))) {
        render();
        await fight(model.state.jobs[0]);
      }
    });
  };
  setInterval(tick,1000);
  return {open,forecast,rest(id,name){
    pendingRest=[id,false,name];
    showPage('hub');
  }};
})();
