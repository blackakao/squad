window.Dungeon = (() => {
  const root=document.querySelector('#dungeonPage section');
  const h=v=>escapeHtml(String(v??''));
  const date=t=>t?new Date(t).toLocaleString('ko-KR'):'—';
  const uid=()=>crypto.randomUUID();
  const wave=()=>({id:uid(),description:'',packs:[]});
  const rank=m=>({boss:'보스',final:'최종 보스'})[m?.rank]||'일반';
  const boss=(w,ms=monsterJson)=>w.packs.some(p=>rank(ms.find(m=>m.id===p.id))!=='일반');
  const difficulty={easy:'쉬움',medium:'중간',hard:'어려움',highest:'최고 난도'};
  const label=d=>h(d.name)+(d.test?' [테스트]':'');
  const button=(text,action,i='',disabled=false)=>`<button data-act="${action}" data-i="${i}" ${disabled?'disabled':''}>${text}</button>`;
  let skip=true;
  let rows=[], runs=[], free=[], now, d, index, run, pending=false;
  async function admin(op='list',definition) {
    const res=await fetch('/api/dungeon',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op,definition})});
    const data=await res.json();
    if(!res.ok) throw Error(data.error);
    return data;
  }
  async function references(ids) {
    return (await admin()).flatMap(r=>r.waves.filter(w=>w.packs.some(p=>ids.includes(p.id))).map(w=>r.name+' '+w.order+'웨이브'));
  }
  async function request(action,args={}) {
    const data=await Accounts.dungeon({action,id:d?.id,attempt:run?.id,wave:run?.current,...args});
    ({rows,runs,free,now}=data);
  }
  async function open() {
    try {
      if(Accounts.player) {await Accounts.request('sync');await request('list');}
      else {await loadMonsterJson();rows=await admin();}
      list();
    } catch(e){root.textContent=e.message;}
  }
  const status=a=>!a?'입장 가능':a.status==='clear'?(a.nextAt>now?'클리어 · 대기 '+date(a.nextAt):'클리어 · 재입장 가능'):
    a.status==='failed'?'패배 · 테스트 재시작 가능':a.current+'웨이브 · '+(a.status==='won'?'승리':'공략 중');
  function list(){
    const player=Accounts.player;
    root.innerHTML=`<h3>${player?'던전 테스트':'던전 관리'}</h3><input placeholder="던전명 검색"> ${button('새로고침','refresh')} ${player?'':button('신규 생성','new')}
      <table><thead><tr>${['던전명','웨이브','최대 인원','초기화',player?'공략 상태':'활성',player?'설명':'수정일'].map(t=>'<th style="cursor:pointer">'+t+'</th>').join('')}<th>작업</th></tr></thead><tbody></tbody></table>`;
    const search=root.querySelector('input');
    let key=0,dir=1;
    function draw(){
      root.querySelector('tbody').innerHTML=rows.map((r,i)=>({i,r,v:[r.name,r.waves.length,r.limit,r.days,player?status(runs.find(a=>a.dungeonId===r.id)):r.active,player?r.description:r.updated]}))
        .filter(x=>x.r.name.toLowerCase().includes(search.value.toLowerCase()))
        .sort((a,b)=>dir*String(a.v[key]).localeCompare(String(b.v[key]),'ko',{numeric:true}))
        .map(({i,r,v})=>`<tr><td>${label(r)}</td><td>${v[1]}</td><td>${r.limit}명</td><td>${r.days}일</td><td>${player?h(v[4]):r.active?'활성':'비활성'}</td><td>${player?h(r.description):date(r.updated)}</td><td>
          ${player?'':button('수정 · 웨이브 편집','edit',i)+button('복제','copy',i)+button('삭제','delete',i)}
          ${button(player?'상세':'테스트 실행','detail',i)}</td></tr>`).join('')||'<tr><td colspan="7">등록된 던전이 없습니다.</td></tr>';
    }
    search.oninput=draw;
    root.querySelectorAll('th').forEach((th,i)=>{if(i<6)th.onclick=()=>{dir=key===i?-dir:1;key=i;draw();};});
    draw();
  }
  function warnings(){
    if(d.limit<=3)return '';
    const n=d.waves.length,k=Math.min(n,4),missing=[];
    for(let i=0;i<k;i++){
      const start=Math.ceil(n*i/k),end=Math.ceil(n*(i+1)/k);
      if(!d.waves.slice(start,end).some(w=>boss(w))) missing.push((start+1)+'~'+end+' 보스 권장');
    }
    if(!d.waves.at(-1).packs.some(p=>monsterJson.find(m=>m.id===p.id)?.rank==='final'))missing.push('마지막 최종 보스 권장');
    return missing.join(' · ');
  }
  function editor(){
    const ws=d.waves,w=ws[index],n=ws.length;
    root.innerHTML=`<h3>던전 편집 · ${h(d.id)} ${button('저장','save')} ${button('목록','cancel')}</h3>
      생성 ${date(d.created)} · 수정 ${date(d.updated)}
      <p>이름 <input data-field="name" value="${h(d.name)}"> 설명 <input data-field="description" value="${h(d.description)}">
      최대 <select data-field="limit">${[1,3,5,10].map(v=>`<option value="${v}" ${v===d.limit?'selected':''}>${v}명</option>`).join('')}</select>
      초기화 <input type="number" min="0" data-field="days" value="${d.days}">일
      <label><input type="checkbox" data-field="active" ${d.active?'checked':''}>활성</label>
      <label><input type="checkbox" data-field="test" ${d.test?'checked':''}>테스트</label></p>
      ${d.region?'소속 지역 ID: '+h(d.region)+' · ':''}위치 <select data-field="placement">${['독립','거점 내부','거점 주변','월드맵'].map(v=>`<option ${v===d.placement?'selected':''}>${v}</option>`).join('')}</select>
      <input data-field="locationId" placeholder="지역 / 거점 ID (선택)" value="${h(d.locationId)}">
      웨이브 수 <input type="number" min="1" max="40" id="dgSize" value="${n}">${button('적용','size')}
      <p style="color:#ce8720">${warnings()} ${ws.some(x=>!x.packs.length)?'빈 웨이브는 입장 불가':''}</p>
      <div class="dg-grid"><aside>${ws.map((x,i)=>button((i===index?'▶ ':'')+(i+1)+' · '+x.packs.reduce((s,p)=>s+p.count,0)+'마리 '+(boss(x)?'보스':''),'select',i)).join('')}</aside>
      <div><h4>${index+1}웨이브 <input data-field="note" placeholder="웨이브 설명" value="${h(w.description)}"></h4>
      ${button('추가','add','',n>=40)+button('복제','clone','',n>=40)+button('삭제','remove','',n===1)+button('위로','up','',!index)+button('아래로','down','',index===n-1)}
      ${w.packs.map((p,i)=>`<p>${monsterLabel(monsterJson.find(m=>m.id===p.id))}
        <select data-lane="${i}" aria-label="배치">${[['','기본'],['front','전열'],['middle','중열'],['back','후열']].map(([key,text])=>`<option value="${key}" ${p.formation===key?'selected':''}>${text}</option>`).join('')}</select> × <input type="number" min="1" max="10" data-pack="${i}" value="${p.count}">${button('제거','drop',i)}</p>`).join('')}
      <hr><input id="dgSearch" placeholder="몬스터명 검색"> 수량 <input type="number" id="dgQty" min="1" max="10" value="1"> (합계 최대 10마리)
      <div id="dgCatalog"></div></div></div>`;
    const aside=root.querySelector('aside');
    aside.scrollTop=aside.children[index].offsetTop-aside.offsetTop-100;
    const search=root.querySelector('#dgSearch');
    search.oninput=()=>root.querySelector('#dgCatalog').innerHTML=monsterJson.map((m,i)=>m.label.includes(search.value)?
      `<p>${button('추가','pack',i)} ${monsterLabel(m)} · ${h(getRoleLabel(m.role))} Lv.${m.level??'—'} · HP ${m.hp} 공격 ${m.atk} 마력 ${m.magic} 방어 ${m.defense}</p>`:'').join('');
    search.oninput();
  }
  function monsterLabel(m){
    return m?renderPortraitCell(m.portrait,m.label)+' '+h(m.label)+' · '+rank(m)+(m.test?' [테스트]':''):'참조 없음';
  }
  root.oninput=e=>{
    const el=e.target,k=el.dataset.field;
    if(k==='note')d.waves[index].description=el.value;
    else if(k)d[k]=el.type==='checkbox'?el.checked:['limit','days'].includes(k)?Number(el.value):el.value;
    if(k==='limit')editor();
  };
  root.onchange=e=>{
    if(e.target.closest('.dg-party')){
      const full=root.querySelectorAll('.dg-party input:checked').length>=d.limit;
      root.querySelectorAll('.dg-party input').forEach(el=>{
        el.disabled=(!el.checked&&full)||(Accounts.player&&!free.includes(roster()[+el.value].instanceId));
      });
      return;
    }
    if(e.target.dataset.lane!==undefined){
      const pack=d.waves[index].packs[e.target.dataset.lane];
      if(e.target.value)pack.formation=e.target.value;
      else delete pack.formation;
      return;
    }
    const i=e.target.dataset.pack;
    if(i!==undefined){
      const packs=d.waves[index].packs,v=+e.target.value;
      if(Number.isInteger(v)&&v>0&&packs.reduce((s,p,j)=>s+(j===+i?v:p.count),0)<=10)packs[i].count=v;
      else alert('수량 합계 1~10');
      editor();
    }
  };

  function roster(){
    return Accounts.player?Accounts.data.characters:characterJson.map((c,i)=>({...c,instanceId:String(i)}));
  }
  function rewardText(def){
    if(!def.rewards||def.test)return '보상 없음';
    const earned=run?.reward;
    const names=new Map((Accounts.data?.rows??[]).map(row=>[row.id,row.name]));
    const goods=def.rewards.goods.map(item=>{
      const quantity=earned?earned.goods[item.id]:item.quantity;
      if(!quantity)return '';
      const name=names.get(item.id)??item.name??item.id;
      const icon=iconMappings.some(row=>row.group==='goods' && row.key===item.id && row.icon)
        ? renderCategoryIcon('goods',item.id,name)+' ' : '';
      return icon+h(name)+' × '+h(quantity)+(earned?'':' ('+h(item.chance)+'%)');
    }).filter(Boolean);
    return (earned?'지급 완료':Accounts.player?'완주 보상':'완주 보상 미리보기 · 테스트 미지급')+
      ' · 인당 경험치 '+h(earned?.xp??def.rewards.xp)+' · '+goods.join(', ');
  }
  function detail(){
    const active=run&&['ready','won'].includes(run.status);
    const def=active?run.definition:d;
    const waiting=run?.nextAt>now;
    root.innerHTML=`<h3>${label(def)} ${button('목록','refresh')}</h3>
      ${def.intro?`<p>${h(def.intro)}</p>`:''}<p>${h(def.description)}</p>
      ${difficulty[def.difficulty]?h(difficulty[def.difficulty])+' · ':''}${def.waves.length}웨이브 · 최대 ${def.limit}명 · 초기화 ${def.days}일 · ${status(run)}
      <p>입장 시 ${!Accounts.player||def.test?"HP/MP/ST 100%":"길드원 현재 자원"} · 고정 멤버로 자원과 전투불능 상태 유지 · 궁극기는 보스전에서만 사용 · 일반 효과 미승계 · 패배 시 새 시도로 재시작${Accounts.player?'':' · 개발자 테스트는 기록 및 대기 없음'}</p>
      <p>${rewardText(run?.reward?run.definition:def)}</p>
      ${run?.status==='clear'?`<p>${h(run.definition.completion)}</p>`:''}
      ${run?progress():''}
      ${active||waiting?'':`<h4>참가자 선택 (1~${d.limit}명)</h4><div class="dg-party">${roster().map((c,i)=>`<label><input type="checkbox" value="${i}" ${Accounts.player&&!free.includes(c.instanceId)?'disabled':''}>${renderBattleCharacterButtonContent(c)}</label>`).join('')}</div>
      <p>이동 중, 활동 중, 팀 전용 또는 HP 0인 길드원은 참가할 수 없습니다.</p>${button(run?.status==='failed'?'테스트 재시작':'입장','enter')}`}`;
  }
  function progress(){
    const ws=run.definition.waves,w=ws[run.current-1],ms=run.monsters;
    const result=run.results.at(-1);
    return `<div class="dg-track">${ws.map((x,i)=>`<span class="${run.cleared.includes(i+1)?'done':run.current===i+1?'current':''}">${i+1}${boss(x,ms)?' 보스':''}</span>`).join('')}</div>
      <h4>${run.current} / ${ws.length} 웨이브 · ${h(w.description)}</h4>
      ${w.packs.map(p=>monsterLabel(ms.find(m=>m.id===p.id))+' × '+p.count+({front:' (전열)',middle:' (중열)',back:' (후열)'}[p.formation]??'')).join(' · ')}
      <p>참가자 · ${run.party.map(id=>h(roster().find(c=>c.instanceId===id)?.name)).join(', ')}</p>
      ${['ready','won'].includes(run.status)?'<label><input type="checkbox" data-skip '+(skip?'checked':'')+'> 전투 스킵</label>':''}
      ${run.status==='ready'?button('전투 시작','fight'):run.status==='won'?button('다음 웨이브','next'):''}
      ${result?`<div class="dg-log-heading">
        <h4>${['failed','clear'].includes(run.status)?'최종 ':''}전투 로그</h4>
        <select data-log aria-label="전투 로그 웨이브">${run.results.map((r,i)=>`<option value="${i}" ${r===result?'selected':''}>${r.wave}웨이브 · ${h(r.result)}</option>`).join('')}</select>
      </div><div data-wave-result>${waveResult(result)}</div>`:''}`;
  }

  function memberVitals(m){
    const state=m.lifeCycle?'형태 전환 중':m.revivalTicks?'복귀 대기':m.hp<=0?'전투불능':'';
    return `<div class="dg-vitals">${state?`<strong>${state}</strong>`:''}
      <span>HP ${Math.ceil(m.hp)}/${h(m.maxHp)}</span>
      <span>MP ${Math.floor(m.mp)}/${h(m.maxMp)}</span>
      <span>ST ${Math.floor(m.st)}/${h(m.maxSt)}</span></div>`;
  }

  function waveResult(result){
    const hasDetail=[...result.allies,...result.enemies].some(m=>m.contribution);
    return `<small>${hasDetail?'초상화나 이름을 클릭하면 이 웨이브의 사용 스킬과 기여도를 볼 수 있습니다.':'이전 기록 · 캐릭터별 세부 기록 없음'}</small>
      ${result.durationSeconds?`<strong> · ${Number(result.durationSeconds).toFixed(1)}초</strong>`:''}
      <div class="dg-results">
        <div><h5>아군</h5>${renderMemberTable(result.allies,memberVitals)}</div>
        <div><h5>적군</h5>${renderMemberTable(result.enemies,memberVitals)}</div>
      </div>
      ${renderRecordEvents(normalizeRecordEvents(result.events))}`;
  }
  root.addEventListener('change',e=>{
    if(e.target.matches('[data-skip]'))skip=e.target.checked;
    if(e.target.matches('[data-log]')){
      root.querySelector('[data-wave-result]').innerHTML=waveResult(run.results[e.target.value]);
    }
  });

  function initializeParty(units){
    const packs=run.definition.waves[run.current-1].packs;
    const positions=packs.flatMap(p=>Array(p.count??1).fill(p.formation));
    const lanes={front:.7,middle:.81,back:.92};
    enemySquad.forEach((u,i)=>{
      const lane=positions[i];
      if(!Object.hasOwn(lanes,lane))return;
      const row=positions.slice(0,i).filter(v=>v===lane).length;
      const count=positions.filter(v=>v===lane).length;
      u.x=canvas.width*lanes[lane];
      u.y=canvas.height*(row+1)/(count+1);
      clampPosition(u);
      u.battleStartX=u.x;u.battleStartY=u.y;
    });
    const last=run.results.at(-1)?.allies;
    const isBoss=boss(run.definition.waves[run.current-1],run.monsters);
    for(const u of [...units,...enemySquad])u.dungeonBossWave=isBoss;
    units.forEach((u,i)=>{
      const id=run.party[i];
      u.dungeonMemberId=id;
      u.revivesRemaining=0;
      // Record rows are DPS-sorted. Only legacy rows lack instance IDs.
      const prior=last?.find(m=>m.instanceId===id || (m.instanceId==null && m.name===u.name));
      const entry=run.entryVitals?.[id];
      if(prior?.lifeCycle){
        tryEnterLethalTransformation(u);
        const form=getLifeCycleForm(u);
        if(form)Object.assign(form,prior.lifeCycle);
      }
      for(const [key,max] of [['hp',u.maxHp],['mp',u.maxMp],['st',u.maxSt]]){
        u[key]=Math.min(max,Math.max(0,prior?.[key] ?? Math.ceil(max*(entry?.[key]??10000)/10000)));
      }
      u.exhausted=prior?.exhausted ?? (u.st<=0);
      if(u.hp<=0 && !getLifeCycleForm(u)){
        u.alive=false;u.isWaiting=false;u.entryTicks=0;
        u.battleDeathX=u.x;u.battleDeathY=u.y;
      }
    });
    for(const u of units){
      const prior=last?.find(m=>m.instanceId===u.dungeonMemberId);
      if(!u.alive && prior?.revivalTicks && queueRepeatingRevival(u))u.reviveTicks=prior.revivalTicks;
    }
  }

  async function fight(){
    if(isBattleRunning||isImmediateBattleResolving||battleResultSink)throw Error('다른 전투 진행 중');
    const ids=run.party.map(id=>characterJson.findIndex(c=>c.name===roster().find(x=>x.instanceId===id)?.name));
    const enemies=run.definition.waves[run.current-1].packs.flatMap(p=>Array(p.count).fill(run.monsters.findIndex(m=>m.id===p.id)));
    if(ids.includes(-1)||enemies.includes(-1))throw Error('전투 참조 오류');
    const previous=[playerSquad,enemySquad,monsterJson];
    const watch=!skip;
    let complete,fail;
    const finished=new Promise((resolve,reject)=>{complete=resolve;fail=reject;});
    try {
      playerSquad=[];enemySquad=[];
      monsterJson=normalizeCombatJson(structuredClone(run.monsters),[],'label');
      if(!canvas.width||!canvas.height){canvas.width=400;canvas.height=300;scale=1;}
      battleResultSink=result=>{
        try{complete(capture(result));}catch(error){fail(error);}
      };
      battleResultSink.onAbort=()=>complete(null);
      function capture(result){
        function snapshot(units){
          return createRecordMembers(units,combatEventTick/60).map(m=>{
            const u=units.find(x=>snapshotEventUnit(x).id===m.eventId);
            const form=getLifeCycleForm(u);
            return {...m,instanceId:u.dungeonMemberId,hp:u.temporaryRevival?0:u.hp,mp:u.mp,st:u.st,exhausted:u.exhausted,
              lifeCycle:form?{remainingTicks:form.remainingTicks,soulRegenTicks:form.soulRegenTicks}:null,
              revivalTicks:u.revivalState?u.reviveTicks:0,bp:u.bp??0,alive:u.alive,resources:structuredClone(u.customResources||{}),
              effects:(u.activeEffects||[]).map(({id,name,remaining})=>({id,name,remaining}))};
          });
        }
        return {result,durationSeconds:combatEventTick/60,events:normalizeRecordEvents(getBattleEvents()),allies:snapshot(getOriginalBattleSquad('player')),enemies:snapshot(getOriginalBattleSquad('enemy'))};
      }
      if(!prepareBattleSession({openScreen:watch,hunt:{ids,enemies,initialize:initializeParty}}))throw Error('전투 준비 실패');
      if(!watch){
        for(let i=0;i<36000&&isBattleRunning;i++)runBattleTick(1);
        if(isBattleRunning)throw Error('전투 시간 초과');
      }
      return await finished;
    } finally {
      battleResultSink=null;
      abortBattle();
      if(watch)closeBattleScreenModal();
      battleStartedAt=lastResourceUpdateAt=null;
      battleStartedAtText='';
      projectiles=[];
      [playerSquad,enemySquad,monsterJson]=previous;
      updateBattleButton();
    }
  }
  async function act(action,i){
    if(action==='refresh'||action==='cancel'&&confirm('저장하지 않은 변경을 버릴까요?'))return open();
    if(action==='cancel')return;
    if(action==='detail'){
      d=rows[i];run=runs.find(a=>a.dungeonId===d.id);
      return detail();
    }
    if(['enter','fight','next'].includes(action)){
      const args={};
      if(action==='enter'){
        args.party=Array.from(root.querySelectorAll('.dg-party input:checked'),el=>roster()[+el.value].instanceId);
        if(!args.party.length||args.party.length>d.limit||d.waves.some(w=>!w.packs.length))throw Error('참가 인원과 빈 웨이브를 확인하세요.');
      }
      if(action==='fight'){
        if(Accounts.player){
          await Accounts.request('sync');
          await request('list');
          if(!run.party.every(id=>free.includes(id)))throw Error('활동 상태를 확인하세요.');
        }
        const result=await fight();
        if(!result)return;
        Object.assign(args,result);
      }
      if(Accounts.player){
        await request(action==='fight'?'result':action,args);
        run=runs.find(a=>a.dungeonId===d.id);
        if(action==='fight'&&run.reward)await Accounts.request('sync');
      }else if(action==='enter'){
        run={...args,definition:d,monsters:structuredClone(monsterJson),current:1,status:'ready',cleared:[],results:[]};
      }else if(action==='next'){
        run.current++;run.status='ready';
      }else{
        run.results.push({...args,wave:run.current});
        run.status='failed';
        if(args.result==='승리'){
          run.cleared.push(run.current);
          run.status=run.current===d.waves.length?'clear':'won';
        }
      }
      return detail();
    }
    if(action==='delete'){
      if(confirm(rows[i].name+' 삭제?')){rows=await admin('delete',rows[i]);list();}
      return;
    }
    if(action==='save'){
      if(!d.name.trim()||!Number.isInteger(d.days)||d.days<0)throw Error('이름과 초기화 일수를 확인하세요.');
      rows=await admin('save',d);return list();
    }
    if(['new','copy','edit'].includes(action)){
      index=0;
      d=action==='new'?{id:uid(),name:'',description:'',days:1,limit:3,active:false,test:true,waves:[wave()]}:structuredClone(rows[i]);
      if(action==='copy'){
        d.name+=' 복제';d.id=uid();delete d.updated;delete d.created;
        d.waves.forEach(w=>w.id=uid());
      }
      return editor();
    }
    const ws=d.waves,w=ws[index];
    switch(action){
      case 'select':index=i;break;
      case 'size':{
        const n=+root.querySelector('#dgSize').value;
        if(!Number.isInteger(n)||n<1||n>40)throw Error('1~40 입력');
        if(n<ws.length&&!confirm((n+1)+'웨이브 이후 배치를 삭제할까요?'))return;
        while(ws.length<n)ws.push(wave());
        ws.length=n;index=Math.min(index,n-1);break;
      }
      case 'add':case 'clone':ws.splice(++index,0,action==='add'?wave():{...structuredClone(w),id:uid()});break;
      case 'remove':if(!confirm('선택 웨이브와 배치를 삭제할까요?'))return;
        ws.splice(index,1);index=Math.min(index,ws.length-1);break;
      case 'up':case 'down':ws.splice(index,1);index+=action==='up'?-1:1;ws.splice(index,0,w);break;
      case 'drop':w.packs.splice(i,1);break;
      case 'pack':{
        const id=monsterJson[i].id,count=+root.querySelector('#dgQty').value;
        if(!id||!Number.isInteger(count)||count<1||w.packs.reduce((s,p)=>s+p.count,count)>10)throw Error('몬스터 ID 또는 합계 1~10 확인');
        const p=w.packs.find(x=>x.id===id);
        if(p)p.count+=count;else w.packs.push({id,count});
      }
    }
    editor();
  }
  root.onclick=async e=>{
    const el=e.target.closest('[data-act]');
    if(!el||pending)return;
    pending=true;
    try{await act(el.dataset.act,+el.dataset.i);}
    catch(error){alert(error.message);}
    finally{pending=false;}
  };
  if(typeof window.simState==='function'){
    return {simulate(attempt){ run=attempt;return fight(); }};
  }
  return {open,references};
})();
