// Use the same local, immediate battle engine as hunts, without consuming either roster.
async function resolveArenaBattle(match) {
  if (isBattleRunning || isImmediateBattleResolving || battleResultSink) throw Error('다른 전투가 진행 중입니다.');
  const previous=[characterJson,itemsJson,playerSquad,enemySquad];
  let result;
  try {
    playerSquad=[];
    enemySquad=[];
    itemsJson=normalizeItemJson(match.items);
    characterJson=normalizeCombatJson(match.fighters,[],'name');
    if (characterJson.length!==2) throw Error('결투 용병 정보를 확인하세요.');
    battleResultSink=value=>{result=value;};
    isImmediateBattleResolving=true;
    if (!canvas.width || !canvas.height) { canvas.width=400; canvas.height=300; scale=1; }
    const hunt={ids:[0],opponents:[1],enemies:[],initialize(){}};
    if (!prepareBattleSession({openScreen:false,hunt})) throw Error('결투 준비 실패');
    let slice=performance.now();
    for (let i=0;i<36000 && isBattleRunning;i++) {
      runBattleTick(1);
      if (performance.now()-slice>32) {
        await new Promise(resolve=>setTimeout(resolve,0));
        slice=performance.now();
      }
    }
    return result || '무승부';
  } finally {
    battleResultSink=null;
    isImmediateBattleResolving=false;
    abortBattle();
    battleStartedAt=lastResourceUpdateAt=null;
    battleStartedAtText='';
    projectiles=[];
    [characterJson,itemsJson,playerSquad,enemySquad]=previous;
    updateBattleButton();
  }
}

async function openArena(root,model={}) {
  const h=escapeHtml;
  const dialog=document.createElement('dialog');
  dialog.className='simulation-setting-dialog rg-roster';
  dialog.innerHTML=`<header><strong>투기장 · 1:1 결투</strong><button type="button">닫기</button></header>
    <p>거점과 관계없이 평점이 가까운 유저의 보유 용병 한 명과 대전합니다. 체력과 자원은 소모하지 않습니다.</p>
    <div class="rg-line"></div><p role="status">랭킹을 불러오는 중…</p><div class="rg-arena-board"></div>`;
  root.append(dialog);
  dialog.onclose=()=>dialog.remove();
  const close=dialog.querySelector('header button');
  close.onclick=()=>dialog.close();
  dialog.showModal();
  const status=dialog.querySelector('[role=status]');
  const controls=dialog.querySelector('.rg-line');
  const members=Accounts.player ? Object.keys(model.state.members) : [];
  function draw(data) {
    const ranked=data.table.filter(r=>r.wins+r.losses+r.draws);
    const opponents=data.table.filter(r=>r.id!==model.id && r.eligible);
    dialog.querySelector('.rg-arena-board').innerHTML=`<h3>전체 랭킹</h3>
      <p>시작 평점 1,000 · 대전 가능 상대 ${opponents.length}명</p>
      <div class="rg-scroll"><table class="table table-sm"><thead><tr><th>순위</th><th>유저명(길드명)</th><th>평점</th><th>승 / 무 / 패</th></tr></thead>
      <tbody>${ranked.map((r,i)=>`<tr><td>${i+1}</td><td>${h(r.name)}${r.id===model.id?' (나)':''}</td><td>${r.rating}</td><td>${r.wins} / ${r.draws} / ${r.losses}</td></tr>`).join('')}</tbody></table>
      ${ranked.length?'':'아직 정산된 결투가 없습니다.'}</div>
      <h3>최근 결투 · 도전자 기준</h3>${data.history.map(r=>'<p>'+h(new Date(r.at).toLocaleString('ko-KR')+' · '+r.challenger+' ('+r.fighters[0]+') vs '+r.opponent+' ('+r.fighters[1]+') · '+r.result)+'</p>').join('')}`;
    if (!Accounts.player) { status.textContent='유저 모드에서 매칭할 수 있습니다.'; return; }
    if (!members.length || !opponents.length) {
      status.textContent=!members.length?'먼저 용병을 고용하세요.':'대전 가능한 다른 유저가 없습니다.';
      controls.replaceChildren();
      return;
    }
    if (controls.children.length) return;
    const picker=document.createElement('select');
    picker.setAttribute('aria-label','출전 용병');
    members.forEach(n=>picker.add(new Option(n,n)));
    const matchButton=document.createElement('button');
    matchButton.textContent='자동 매칭 · 결투 시작';
    controls.append(picker,matchButton);
    matchButton.onclick=async()=>{
      close.disabled=picker.disabled=matchButton.disabled=true;
      dialog.oncancel=e=>e.preventDefault();
      try {
        status.textContent='매칭 중…';
        const match=await Accounts.arena('match',{member:picker.value});
        status.textContent=match.rival+' · '+match.fighters[1].name+' 상대와 결투 중…';
        await new Promise(resolve=>setTimeout(resolve,60));
        const result=await resolveArenaBattle(match);
        const next=await Accounts.arena('resolve',{token:match.token,result});
        const delta=next.entry.delta;
        status.textContent=match.rival+' 상대 '+result+' · 평점 '+(delta>0?'+':'')+delta;
        draw(next);
      } catch(error) {status.textContent=error.message;}
      finally {close.disabled=picker.disabled=matchButton.disabled=false;dialog.oncancel=null;}
    };
  }
  try {const data=await Accounts.arena('board');status.textContent='';draw(data);}
  catch(error) {status.textContent=error.message;}
}
