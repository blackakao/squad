function growthResults(events) {
  return (events??[]).map(e=>`<div>${escapeHtml(e.name)} · ${e.failed?'보존 ':''}+${e.xp} XP · Lv.${e.level}${e.levels?' ↑'+e.levels+' · +'+e.points+'P':''}
    ${e.previousCircle?`<strong> · ${e.previousCircle} → ${e.circle}서클 (${e.circlePercent}%)</strong>
      <div>기본 능력치 · ${circleComparison(e.role,e.previousPercent,e.circlePercent,true)}</div>`:''}</div>`).join('');
}

window.Accounts = (() => {
  // A browser shares cookies across tabs. Only the server can read the
  // corresponding HttpOnly credential; this tab keeps just its selector.
  const developerTab = sessionStorage.getItem('rpgDeveloperTab') || crypto.randomUUID().replaceAll('-', '');
  sessionStorage.setItem('rpgDeveloperTab', developerTab);
  const playTab = sessionStorage.getItem('rpgPlayTab');
  const tab = playTab || developerTab;
  const nativeFetch = window.fetch.bind(window);
  window.fetch = (input, options) => {
    const url = new URL(input instanceof Request ? input.url : input, location.href);
    if (url.origin !== location.origin || !/^\/(api|data)\//.test(url.pathname)) return nativeFetch(input,options);
    const headers = new Headers(options?.headers ?? (input instanceof Request ? input.headers : undefined));
    headers.set('X-RPG-Tab', tab);
    return nativeFetch(input,{...options,headers});
  };
  const panel = document.querySelector('#usersPage section');
  const nav = document.querySelector('.nav');
  const title = document.querySelector('body > h2');
  const pages = {hub:'거점 활동', character:'캐릭터 관리', equipment:'장비 착용', stats:'스탯 관리', bag:'인벤토리', worldmap:'월드맵'};
  const h = value => escapeHtml(String(value ?? ''));
  const date = value => value ? new Date(value).toLocaleString('ko-KR') : '—';
  const lookup = (rows,id) => rows.find(r=>r.id===id)?.name || id;
  const quantities = (bag, name) => Object.entries(bag).map(([id,n])=>h(name(id))+' × '+n).join(', ') || '없음';
  let player=false, data, id, directory, sort=4, direction=-1;

  async function post(path, body) {
    const response=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    const result=await response.json();
    if (!response.ok) throw Error(result.error);
    return result;
  }

  function apply(next) {
    data=next;
    const s=data.state;
    document.getElementById('guildSummary').textContent =
      [lookup(data.rows,s.hub), s.gold+' G',
       s.travel ? '이동 중 → '+lookup(data.rows,s.travel.destination) : '체류 중'].join(' · ');
    if (ready) {
      itemsJson=normalizeItemJson(data.items);
      characterJson=normalizeCombatJson(data.characters, [], 'name');
    }
  }

  async function request(op,args={}) {
    const next=await post('play',{...args,op,userId:id,revision:data?.revision});
    if (op==='previewStop') return next;
    if (next.id!==id) throw Error('테스트 세션이 변경되었습니다.');
    if (!data || next.revision[1]>=data.revision[1]) apply(next);
    return data;
  }

  async function save() {
    const changes=characterJson.map(({name,attributes,equipmentSets,activeEquipmentSet})=>({
      name,attributes,equipmentSets,activeEquipmentSet,
      instanceId:data.characters.find(c=>c.name===name).instanceId
    }));
    try { await request('customize',{changes}); }
    catch(error) {
      alert(error.message);
      location.reload();
      throw error;
    }
  }

  let ready=false;
  function start() {
    ready=true;
    apply(data);
  }

  async function init() {
    const response=await fetch('/api/mode');
    if (!response.ok) throw Error('모드를 확인하지 못했습니다.');
    const mode=await response.json();
    if (playTab && !mode.player) throw Error('유저 세션을 확인하지 못했습니다.');
    player=mode.player;
    id=mode.id;
    if (!player) {
      developerCircles=(await post('users',{op:'growth'})).circles;
      title.append(' · 개발자 모드');
      document.body.style.visibility='';
      if (location.hash==='#users') showPage('users');
      return;
    }
    battlePageEl.classList.add('hidden');
    document.querySelector('.stat-settings-buttons').classList.add('hidden');
    nav.replaceChildren();
    title.innerHTML='<small id="testIdentity">유저 테스트</small> <span id="guildSummary"></span> <button>개발자 모드 복귀</button>';
    title.querySelector('button').onclick=async()=>{
      try {
        await post('leave',{secret:sessionStorage.getItem('returnKey')});
        sessionStorage.removeItem('rpgPlayTab');
        sessionStorage.removeItem('returnKey');
        location.hash='users';
        location.reload();
      } catch { alert('테스트를 시작한 탭에서 복귀하세요.'); }
    };
    document.body.style.visibility='';
    if (!id) {
      document.getElementById('guildSummary').textContent='세션 만료';
      return;
    }
    try { await request('sync'); }
    catch(error) {
      document.getElementById('guildSummary').textContent=error.message;
      return;
    }
    document.getElementById('testIdentity').textContent='테스트 · '+data.name+' ('+id+')';
    for (const [key,text] of Object.entries(pages)) {
      const button=document.createElement('button');
      button.textContent=text;
      button.onclick=()=>showPage(key);
      nav.append(button);
    }
  }

  function memberIcon(name, portrait) {
    return `<span class="team-portrait">${portrait?renderPortraitCell(portrait,name):h(name.slice(0,1))}</span>`;
  }

  function memberCard(name, character, busy) {
    const gear=character?.equipmentSets[character.activeEquipmentSet]?.equipment || {};
    const worn=[...new Set(Object.values(gear).filter(Boolean))].map(k=>directory.items[k]||k);
    const portrait=character?.profile?.portrait || characterJson.find(c=>c.name===name)?.portrait;
    return `<div class="user-member">${memberIcon(name,portrait)}
      <div><strong>${h(name)}</strong><small>${character?h(worn.join(', ')||'착용 없음'):'추가 예정'}</small></div>
      <button type="button" data-remove="${h(name)}" ${busy?'disabled title="활동 정산 또는 던전 종료 후 제외 가능"':''}>${busy?'참여 중':'제외'}</button></div>`;
  }

  function chooseMembers(roster, refresh) {
    const picker=document.createElement('dialog');
    picker.className='user-dialog user-picker';
    picker.setAttribute('aria-label','구성원 추가');
    const choices=characterJson.filter(c=>!roster.has(c.name)).sort((a,b)=>a.name.localeCompare(b.name,'ko'));
    picker.innerHTML=`<form method="dialog">
      <header><h4>구성원 추가</h4><button value="cancel" aria-label="닫기">×</button></header>
      <div class="user-members">${choices.map(c=>`<label class="user-member">
        <input type="checkbox" value="${h(c.name)}">${memberIcon(c.name,c.portrait)}<strong>${h(c.name)}</strong></label>`).join('')||'추가할 클래스가 없습니다.'}</div>
      <footer><button value="cancel">취소</button><button value="add" disabled>선택 추가</button></footer>
    </form>`;
    const add=picker.querySelector('[value="add"]');
    const checked=()=>picker.querySelectorAll('input:checked');
    picker.onchange=()=>{
      const count=checked().length;
      add.disabled=!count;
      add.textContent=`${count}명 추가`;
    };
    picker.onclose=()=>{
      if (picker.returnValue==='add') {
        checked().forEach(input=>roster.add(input.value));
        refresh();
      }
      picker.remove();
    };
    panel.append(picker);
    picker.showModal();
  }

  function details(u) {
    const {rows,items}=directory, s=u.state;
    return `<div class="user-summary">${h(lookup(rows,s.hub))} · ${s.travel?'이동 중 → '+h(lookup(rows,s.travel.destination))+' '+date(s.travel.end):'체류 중'} · ${s.gold.toLocaleString()} G</div>
      <header><strong data-count></strong><button type="button" data-add>+ 구성원 추가</button></header>
      <div class="user-members"></div>
      <div class="user-assets">장비: ${quantities(u.items,k=>items[k]||k)}
      <br>가방: ${quantities(s.bag,k=>lookup(rows,k))}<br>평판: ${quantities(s.rep,k=>lookup(rows,k))}
      <br>생성일: ${date(u.created)} · 최근 활동: ${date(u.last)}</div>`;
  }

  function edit(u) {
    const dialog=document.createElement('dialog');
    dialog.className='user-dialog';
    dialog.setAttribute('aria-labelledby','userDialogTitle');
    dialog.innerHTML=`<form>
      <header><h4 id="userDialogTitle">${u?'유저 상세 및 수정':'신규 유저'}</h4>
        <button type="button" data-close aria-label="닫기">×</button></header>
      <small>${u?'ID · '+h(u.id):'ID 자동 생성 · 0 G · 용병 및 보유품 없음'}</small>
      <div class="user-fields">
        <label>유저명(길드명)<input required maxlength="60" name="name" value="${h(u?.name)}"></label>
        ${u?'':`<label>초기 거점<select required name="hub"><option value="">선택</option>${directory.rows.filter(r=>r.type==='hub').map(r=>`<option value="${h(r.id)}">${h(lookup(directory.rows,r.region))} / ${h(r.name)}</option>`).join('')}</select></label>`}
        <label>상태<select name="status"><option value="active">활성</option><option value="disabled" ${u?.status==='disabled'?'selected':''}>정지</option></select></label>
      </div>
      ${u?details(u):''}
      <footer>${u?`<button type="button" data-delete>삭제</button><button type="button" data-test ${u.status==='active'?'':'disabled'}>테스트</button>`:''}
        <button type="button" data-close>취소</button><button type="submit" class="btn btn-primary">저장</button></footer>
    </form>`;
    panel.append(dialog);
    dialog.onclose=()=>dialog.remove();
    dialog.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>dialog.close());
    const form=dialog.querySelector('form');
    const roster=new Set(Object.keys(u?.owned||{}));
    const removed=()=>Object.keys(u.owned).filter(n=>!roster.has(n));
    function refreshMembers() {
      form.querySelector('[data-count]').textContent=`구성원 · ${roster.size}명`;
      const grid=form.querySelector('.user-members');
      grid.innerHTML=[...roster].map(name=>{
        const own=Object.hasOwn(u.owned,name)?u.owned[name]:null;
        const busy=u.state.jobs.some(j=>!j.claimed && j.party.includes(name)) ||
          u.dungeonRuns?.some(r=>['ready','won'].includes(r.status) && r.party.includes(own?.instanceId));
        return memberCard(name,own,busy)+(own?`<label>피로도 % <input data-fatigue="${h(name)}" type="number" min="0" max="100" value="${u.state.members[name].fatigue}"></label>`:'');
      }).join('')||'구성원이 없습니다.';
      grid.querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{
        roster.delete(b.dataset.remove);
        refreshMembers();
      });
      const changed=removed().length>0 || roster.size!==Object.keys(u.owned).length;
      form.querySelector('[data-test]').disabled=changed || u.status!=='active';
      if (changed) form.querySelector('[data-count]').textContent+=' · 저장 후 적용';
    }
    async function submit(op) {
      if (form.inert) return;
      if (op==='edit' && removed().length && !confirm(removed().join(', ')+' 구성원을 제외하면 성장·스킬·장비 설정이 사라집니다. 보유 장비는 유지됩니다. 저장할까요?')) return;
      if (op==='delete' && !confirm('“'+u.name+'” 유저와 모든 보유품·진행 기록을 삭제할까요? 복구할 수 없습니다.')) return;
      form.inert=true;
      dialog.oncancel=e=>e.preventDefault();
      try {
        const fields=['create','edit'].includes(op)?Object.fromEntries(new FormData(form)):{};
        if (op==='edit') {
          fields.members=[...roster];
          fields.fatigue=Object.fromEntries([...form.querySelectorAll('[data-fatigue]')].filter(el=>el.value!==el.defaultValue).map(el=>[el.dataset.fatigue,Number(el.value)]));
        }
        const result=await post('users',{op,id:u?.id,version:u?.state.version,...fields});
        if (op==='test') {
          sessionStorage.setItem('rpgPlayTab',result.tab);
          sessionStorage.setItem('returnKey',result.secret);
          location.reload();
          return;
        }
        dialog.close();
        await open('users');
      } catch(error) { alert(error.message); }
      finally { form.inert=false; dialog.oncancel=null; }
    }
    form.onsubmit=e=>{ e.preventDefault(); submit(u?'edit':'create'); };
    if (u) {
      refreshMembers();
      form.querySelector('[data-add]').onclick=()=>chooseMembers(roster,refreshMembers);
      form.querySelector('[data-delete]').onclick=()=>submit('delete');
      form.querySelector('[data-test]').onclick=()=>submit('test');
    }
    dialog.showModal();
  }

  const headings=['ID','유저명(길드명)','거점','인원','재화','생성일','최근 활동','상태'];
  function cellText(value,k) {
    if (k===0) return value.slice(0,8);
    if (k===4) return value.toLocaleString()+' G';
    if (k!==5 && k!==6) return value;
    if (!value) return '—';
    const d=new Date(value), pad=n=>String(n).padStart(2,'0');
    return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function list() {
    const query=panel.querySelector('input[type=search]').value.toLowerCase();
    const rows=directory.users.map(u=>[u,[u.id,u.name,lookup(directory.rows,u.state.hub),
      Object.keys(u.owned).length,u.state.gold,u.created,u.last||'',u.status==='active'?'활성':'정지']])
      .filter(([,cells])=>cells.join(' ').toLowerCase().includes(query))
      .sort(([,a],[,b])=>direction*String(a[sort]).localeCompare(String(b[sort]),'ko',{numeric:true}));
    const tbody=panel.querySelector('tbody');
    tbody.innerHTML=rows.map(([u,cells],i)=>`<tr tabindex="0" data-index="${i}" aria-label="${h(u.name)} 상세 및 수정">
      ${cells.map((v,k)=>`<td data-label="${headings[k]}" title="${h(k===5||k===6?date(v):v)}">${h(cellText(v,k))}</td>`).join('')}</tr>`).join('');
    tbody.onclick=e=>{
      const row=e.target.closest('tr[data-index]');
      if (row) edit(rows[row.dataset.index][0]);
    };
    tbody.onkeydown=e=>{
      if (e.key==='Enter'||e.key===' ') { e.preventDefault(); e.target.click(); }
    };
    panel.querySelector('.user-empty').hidden=!!rows.length;
  }

  async function open(page) {
    panel.textContent='불러오는 중…';
    try {
      if (page==='users') {
        directory=await post('users',{op:'list'});
        panel.innerHTML=`<div class="users-toolbar"><h4>유저 현황</h4>
          <input type="search" aria-label="유저 검색" placeholder="ID · 유저명(길드명) · 거점 검색">
          <button>+ 신규 유저</button><button data-random>무작위 유저 생성</button>
          <button data-growth>성장 설정</button><button data-arena>투기장 통합 랭킹</button></div>
          <table class="data-table users-table"><thead><tr>${headings.map(t=>'<th><button>'+t+'</button></th>').join('')}</tr></thead><tbody></tbody></table>
          <p class="user-empty" hidden>표시할 유저가 없습니다.</p>`;
        panel.querySelector('button').onclick=()=>edit();
        panel.querySelector('[data-growth]').onclick=async()=>{
          const dialog=document.createElement('dialog');
          dialog.innerHTML='<h3>구성원 성장 설정</h3><p>hourly: 시간당 XP · Keep: 실패 보존율(%) · resetDays: 초기화 일수</p><p>circles: 시작 레벨·목표 일수·기본 능력치 % · regionXpPercent: 권장보다 0~4서클 높을 때 XP %</p><textarea rows="22" cols="65" aria-label="성장 설정 JSON"></textarea><footer><button>저장</button><button>취소</button></footer>';
          const field=dialog.querySelector('textarea');
          field.value=JSON.stringify(await post('users',{op:'growth'}),null,2);
          dialog.querySelector('button').onclick=async()=>{
            try {
              developerCircles=(await post('users',{op:'growth',settings:JSON.parse(field.value)})).circles;
              await loadItemJson();
              characterJson=characterJson.map(applyCharacterStatAbilities);
              refreshCharacterUI();
              dialog.close();
            }
            catch(error){alert(error.message);}
          };
          dialog.querySelector('button:last-child').onclick=()=>dialog.close();
          dialog.onclose=()=>dialog.remove();
          document.body.append(dialog);
          dialog.showModal();
        };
        panel.querySelector('[data-arena]').onclick=()=>openArena(panel);
        panel.querySelector('[data-random]').onclick=async e=>{
          const button=e.currentTarget;
          button.disabled=true;
          try {
            const user=await post('users',{op:'random'});
            await open('users');
            if (panel.querySelector('.users-table')) edit(user);
          } catch(error) { alert(error.message); button.disabled=false; }
        };
        panel.querySelector('input').oninput=list;
        panel.querySelectorAll('th button').forEach((b,i)=>b.onclick=()=>{
          direction=sort===i?-direction:1; sort=i; list();
        });
        list();
        return;
      }
      await request('sync');
      const all=[...itemsJson.map(i=>[i.name,getSlotLabel(i.slot),data.counts[i.id]]),
        ...Object.entries(data.state.bag).map(([k,n])=>{
          const row=data.rows.find(r=>r.id===k);
          return [row?.name||k,data.schema[row?.type]?.[0]||'물품',n];
        })];
      panel.innerHTML='<h4>인벤토리 · 착용 포함</h4><input type="search" placeholder="아이템 검색"><table class="data-table"><thead><tr><th>이름</th><th>종류</th><th>수량</th></tr></thead><tbody></tbody></table>';
      let key=0, dir=1;
      const input=panel.querySelector('input');
      function draw() {
        panel.querySelector('tbody').innerHTML=all.filter(r=>r.join(' ').toLowerCase().includes(input.value.toLowerCase()))
          .sort((a,b)=>dir*String(a[key]).localeCompare(String(b[key]),'ko',{numeric:true}))
          .map(r=>'<tr>'+r.map(v=>'<td>'+h(v)+'</td>').join('')+'</tr>').join('');
      }
      input.oninput=draw;
      panel.querySelectorAll('th').forEach((th,i)=>th.onclick=()=>{dir=key===i?-dir:1; key=i; draw();});
      draw();
    } catch(error) { panel.textContent=error.message; }
  }
  async function dungeon(args) {
    const response=await post('play',{...args,op:'dungeon',userId:id,revision:data.revision});
    if(response.userId!==id) throw Error('세션 변경');
    data.revision[1]=response.version;
    if(args.action==='result') await request('sync');
    return response;
  }
  function arena(action,args={}) {
    return player ? post('play',{...args,op:'arena',action,userId:id,revision:data.revision})
                  : post('users',{op:'arenaBoard'});
  }
  return {arena,dungeon,init,open,request,start,save,allowed:key=>player ? ready && Object.hasOwn(pages,key) : key!=='hub',
    get player(){return player;},get data(){return data;}};
})();
