// Read-only projection of region rows. All mutations stay in RegionPage.
function createRegionTable(root, sites, openDetail) {
  const h=escapeHtml;
  const collator=new Intl.Collator('ko',{numeric:true});
  const filters=['landmass','region','district','kind','circle'];
  const labels=['대륙권','국가·세력·지역','권역','거점 유형','권장 서클'];
  const facilities=[...sites.filter(k=>k!=='arena'),'dungeonLink'];
  const symbols={수도:'♛',대도시:'🏙',소도시:'🏘',성:'🏰',요새:'🛡','소규모 거점':'🏡',야영지:'⛺',탐험지역:'🧭'};
  const columns=['거점명',...labels.slice(1,4),'특징',labels[4]];
  const state={landmass:'',region:'',district:'',kind:'',circle:''};
  let source, entries=[], matches=[], index, sort=0, direction=1, first=-1, frame=0;
  const height=40;
  root.innerHTML=`<div class="rg-line rg-directory-title"><h2>지역 관리</h2>
    <strong id="rg-count" role="status"></strong><button id="rg-manage">지역 편집 · 등록</button>
    <a href="docs/facility-audit.html" target="_blank" rel="noopener">설비 일괄 배치 보고서</a></div>
    <div class="rg-panel rg-filters" role="group" aria-label="지역 필터">
      ${filters.map((k,i)=>`<label class="rg-picker">${labels[i]}<select data-filter="${k}"></select></label>`).join('')}
      <label class="rg-picker">거점명<input id="rg-find" type="search" placeholder="거점명 검색"></label>
      <button id="rg-reset">필터 초기화</button>
    </div>
    <div class="rg-line rg-directory-key"><span class="rg-present">✓</span> 배치
      <span class="rg-absent">—</span> 미배치 · 숙소와 던전은 배치 개수 · 기본 노숙·야영 제외 · 합계는 투기장 포함</div>
    <div class="rg-directory" tabindex="0" role="region" aria-label="거점별 설비 현황">
      <table class="data-table"><thead><tr></tr></thead><tbody></tbody></table>
    </div>`;
  const viewport=root.querySelector('.rg-directory');
  viewport.style.setProperty("--rg-row-height",height+"px");
  const head=viewport.querySelector('thead tr'), body=viewport.querySelector('tbody');
  const search=root.querySelector('#rg-find');
  const selects=Array.from(root.querySelectorAll('[data-filter]'));
  const count=root.querySelector('#rg-count');
  const multi=new Set(['innSite','dungeonLink']);
  const legacy={shop:'shopSite',market:'marketSite',club:'clubSite'};
  function project(model,placeable) {
    index=new Map(model.rows.map(r=>[r.id,r]));
    const counts=new Map();
    for (const r of model.rows) {
      if (!r.hub) continue;
      if (!counts.has(r.hub)) counts.set(r.hub,new Map());
      const bucket=counts.get(r.hub);
      if (r.type==='lodgingLink' && !placeable(r.lodging)) continue;
      const key=legacy[r.type]||r.type;
      bucket.set(key,(bucket.get(key)||0)+1);
    }
    return model.rows.filter(r=>r.type==='hub').map(hub=>{
      const region=index.get(hub.region), land=index.get(region?.landmass), district=index.get(hub.district);
      const bucket=counts.get(hub.id);
      const n=k=>bucket?.get(k)||0;
      const amounts=facilities.map(k=>k==='innSite'?Math.max(n(k),n('inn')+n('lodgingLink')):
        k==='dungeonLink'?n(k):Number(n(k)>0));
      const values=[hub.name,region?.name||'미지정',district?.name||'미지정',
        hub.kind||'미지정',hubTraitsText(hub),region?.recommendedCircle?region.recommendedCircle+'서클':'미지정',...amounts,amounts.reduce((a,b)=>a+b,Number(n('arena')>0))];
      return {hub,values,landmass:land?.id||'@none',region:hub.region,district:district?.id||'@none',kind:values[3],circle:values[5]};
    });
  }
  function applyFilters(reset=true) {
    let rows=entries;
    for (const select of selects) {
      const key=select.dataset.filter;
      const values=new Map();
      for (const r of rows) {
        const id=r[key];
        if (values.has(id)) continue;
        let label=key==='kind'||key==='circle'?id:index.get(id)?.name||'미지정';
        if (key==='district'&&!state.region&&id!=='@none') label=r.values[1]+' / '+label;
        values.set(id,label);
      }
      if (!values.has(state[key])) state[key]='';
      select.replaceChildren(new Option('전체',''),...[...values].sort((a,b)=>collator.compare(a[1],b[1]))
        .map(([id,label])=>new Option(label,id)));
      select.value=state[key];
      if (state[key]) rows=rows.filter(r=>r[key]===state[key]);
    }
    filtered=rows;
    orderRows(reset);
  }
  let filtered=[];
  function orderRows(reset) {
    const term=search.value.trim().toLocaleLowerCase();
    matches=filtered.filter(r=>r.hub.name.toLocaleLowerCase().includes(term));
    matches.sort((a,b)=>{
      const x=a.values[sort],y=b.values[sort];
      return direction*(typeof x==='number'?x-y:collator.compare(x,y)) ||
        collator.compare(a.hub.name,b.hub.name) || collator.compare(a.hub.id,b.hub.id);
    });
    count.textContent='전체 '+entries.length+'개 · 표시 '+matches.length+'개';
    for (const th of head.cells) th.setAttribute('aria-sort',th.cellIndex!==sort?'none':direction===1?'ascending':'descending');
    if (reset) viewport.scrollTop=0;
    first=-1;
    draw();
  }
  function draw() {
    const size=Math.ceil(viewport.clientHeight/height)+20;
    const start=Math.max(0,Math.min(Math.floor(viewport.scrollTop/height)-10,matches.length-size));
    // Keep a buffer on both sides rather than replacing rows on every scroll step.
    if (start===first) return;
    if (first>=0 && start>0 && start+size<matches.length && Math.abs(start-first)<6) return;
    first=start;
    const spacer=n=>n>0?`<tr aria-hidden="true" class="rg-spacer"><td colspan="${head.cells.length}" style="height:${n*height}px"></td></tr>`:'';
    const visible=matches.slice(start,start+size);
    body.innerHTML=matches.length?spacer(start)+visible.map(({hub,values},i)=>
      `<tr data-hub="${h(hub.id)}" aria-rowindex="${start+i+2}">
        <td><button class="rg-hub-link" title="${h(hub.name)}">${h(hub.name)}</button></td>
        ${values.slice(1,3).map(v=>`<td title="${h(v)}">${h(v||'—')}</td>`).join('')}
        <td title="${h(values[3])}"><span aria-hidden="true">${symbols[values[3]]||'◆'}</span> ${h(values[3])}</td>
        <td title="${h(values[4])}">${h(values[4]||'—')}</td>
        <td>${h(values[5])}</td>
        ${facilities.map((k,j)=>{
          const n=values[columns.length+j];
          return `<td><span class="${n?'rg-present':'rg-absent'}" aria-label="${n?n+'개 배치':'미배치'}">${n?multi.has(k)?n:'✓':'—'}</span></td>`;
        }).join('')}<td><b>${values.at(-1)}</b></td></tr>`).join('')+spacer(matches.length-start-visible.length):
      `<tr><td colspan="${head.cells.length}">조건에 맞는 거점이 없습니다.</td></tr>`;
    viewport.querySelector('table').setAttribute('aria-rowcount',matches.length+1);
  }
  function update(model,placeable) {
    if (model===source) return;
    source=model;
    if (!head.cells.length) {
      const names=[...columns,...facilities.map(k=>k==='dungeonLink'?'던전':model.schema[k][0]),'전체 배치 설비 수'];
      const short={'국가·세력·지역':'국가·세력','토산물 상점':'토산물','공장(공방)':'공장','전체 배치 설비 수':'합계'};
      head.innerHTML=names.map(label=>`<th scope="col"><button title="${h(label)}" aria-label="${h(label)}">${h(short[label]||label)}</button></th>`).join('');
    }
    entries=project(model,placeable);
    applyFilters(false);
  }
  head.onclick=e=>{
    const th=e.target.closest('th');
    if (!th) return;
    direction=sort===th.cellIndex?-direction:1;
    sort=th.cellIndex;
    orderRows(true);
  };
  body.onclick=e=>{
    const id=e.target.closest('[data-hub]')?.dataset.hub;
    if (id) openDetail(index.get(id));
  };
  root.querySelector('#rg-manage').onclick=()=>openDetail(matches[0]?.hub,true);
  for (const select of selects) select.onchange=()=>{
    state[select.dataset.filter]=select.value;
    applyFilters();
  };
  search.oninput=()=>orderRows(true);
  root.querySelector('#rg-reset').onclick=()=>{
    for (const key of filters) state[key]='';
    search.value='';
    applyFilters();
  };
  viewport.onscroll=()=>{
    if (!frame) frame=requestAnimationFrame(()=>{frame=0;draw();});
  };
  const observer=new ResizeObserver(()=>{first=-1;draw();});
  observer.observe(viewport);
  return {update,dispose:()=>{observer.disconnect();cancelAnimationFrame(frame);},
    position:id=>matches.findIndex(r=>r.hub.id===id), at:i=>matches[i]?.hub, get length(){return matches.length;}};
}
