window.Accounts = (() => {
  const panel = document.querySelector('#usersPage section');
  const nav = document.querySelector('.nav');
  const title = document.querySelector('body > h2');
  const pages = {dungeon:'던전 테스트',worldmap:'월드맵', hub:'거점 활동', roster:'캐릭터 관리', equipment:'장비 착용', stats:'스탯 관리', bag:'인벤토리'};
  const h = value => escapeHtml(String(value ?? ''));
  const date = value => value ? new Date(value).toLocaleString('ko-KR') : '—';
  const lookup = (rows,id) => rows.find(r=>r.id===id)?.name || id;
  const quantities = (bag, name) => Object.entries(bag).map(([id,n])=>h(name(id))+' × '+n).join(', ') || '없음';
  let player=false, data, id, directory, sort=5, direction=-1;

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
      [data.guild || '길드 미등록', lookup(data.rows,s.hub), s.gold+' G',
       s.travel ? '이동 중 → '+lookup(data.rows,s.travel.destination) : '체류 중'].join(' · ');
    if (ready) {
      itemsJson=normalizeItemJson(data.items);
      characterJson=normalizeCombatJson(data.characters, [], 'name');
    }
  }

  async function request(op,args={}) {
    const next=await post('play',{...args,op,userId:id,revision:data?.revision});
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
    const mode=await (await fetch('/api/mode')).json();
    player=mode.player;
    id=mode.id;
    if (!player) {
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
    if (!data.guild) {
      panel.parentElement.classList.remove('hidden');
      panel.innerHTML='<form><h4>길드 생성</h4><input required maxlength="60" placeholder="길드명"><button>생성</button></form>';
      panel.querySelector('form').onsubmit=async e=>{
        e.preventDefault();
        try { await request('guild',{name:panel.querySelector('input').value}); location.reload(); }
        catch(error) { alert(error.message); }
      };
      return;
    }
    for (const [key,text] of Object.entries(pages)) {
      const button=document.createElement('button');
      button.textContent=text;
      button.onclick=()=>showPage(key);
      nav.append(button);
    }
  }

  function details(u) {
    const {rows,items}=directory, s=u.state;
    const names=Object.entries(u.owned).map(([name,c])=>{
      const equipment=c.equipmentSets[c.activeEquipmentSet]?.equipment || {};
      return h(name)+' · '+h([...new Set(Object.values(equipment).filter(Boolean))].map(k=>items[k]).join(', ')||'착용 없음');
    });
    panel.querySelector('aside').innerHTML=`<h5>${h(u.name)} · ${h(u.guild||'길드 없음')} · ${h(u.id)}</h5>
      <p>${h(lookup(rows,s.hub))} · ${s.travel?'이동 중 → '+h(lookup(rows,s.travel.destination))+' '+date(s.travel.end):'체류 중'} · ${s.gold} G</p>
      구성원 / 착용: ${names.join(' / ')||'없음'}<br>장비: ${quantities(u.items,k=>items[k]||k)}
      <br>가방: ${quantities(s.bag,k=>lookup(rows,k))}<br>평판: ${quantities(s.rep,k=>lookup(rows,k))}`;
  }

  function edit(u) {
    const aside=panel.querySelector('aside');
    aside.innerHTML=`<form class="data-toolbar">
      <span>${u?h(u.id):'ID 자동 생성'}</span>
      <input required maxlength="60" name="name" placeholder="유저명" value="${h(u?.name)}">
      <input maxlength="60" name="guild" placeholder="길드명 (선택)" value="${h(u?.guild)}">
      ${u?'':`<select required name="hub"><option value="">초기 거점</option>${directory.rows.filter(r=>r.type==='hub').map(r=>`<option value="${h(r.id)}">${h(lookup(directory.rows,r.region))} / ${h(r.name)}</option>`).join('')}</select>`}
      <select name="status"><option value="active">활성</option><option value="disabled" ${u?.status==='disabled'?'selected':''}>정지</option></select>
      <button>저장</button></form>`;
    aside.querySelector('form').onsubmit=async e=>{
      e.preventDefault();
      const button=e.target.querySelector('button');
      button.disabled=true;
      try {
        await post('users',{op:u?'edit':'create',id:u?.id,version:u?.state.version,...Object.fromEntries(new FormData(e.target))});
        await open('users');
      } catch(error) { alert(error.message); button.disabled=false; }
    };
  }

  function list() {
    const query=panel.querySelector('input[type=search]').value.toLowerCase();
    const rows=directory.users.map(u=>[u,[u.id,u.name,u.guild,lookup(directory.rows,u.state.hub),
      Object.keys(u.owned).length,u.state.gold,u.created,u.last||'',u.status==='active'?'활성':'정지']])
      .filter(([,cells])=>cells.join(' ').toLowerCase().includes(query))
      .sort(([,a],[,b])=>direction*String(a[sort]).localeCompare(String(b[sort]),'ko',{numeric:true}));
    panel.querySelector('tbody').innerHTML=rows.map(([u,cells],i)=>`<tr>${cells.map((v,k)=>`<td>${h(k===6||k===7?date(v):v)}</td>`).join('')}
      <td><button data-i="${i}">상세</button> <button data-i="${i}">수정</button> <button data-i="${i}" ${u.status==='active'?'':'disabled'}>테스트</button></td></tr>`).join('');
    panel.querySelector('tbody').onclick=async e=>{
      const b=e.target.closest('button');
      if (!b) return;
      const u=rows[b.dataset.i][0];
      if (b.textContent==='상세') return details(u);
      if (b.textContent==='수정') return edit(u);
      try {
        const result=await post('users',{op:'test',id:u.id});
        sessionStorage.setItem('returnKey',result.secret);
        location.reload();
      } catch(error) { alert(error.message); }
    };
  }

  async function open(page) {
    panel.textContent='불러오는 중…';
    try {
      if (page==='users') {
        directory=await post('users',{op:'list'});
        panel.innerHTML=`<div class="data-toolbar"><h4>유저 현황</h4><input type="search" placeholder="ID · 유저 · 길드 · 거점 검색"><button>+ 신규 유저</button></div>
          <aside></aside><table class="data-table"><thead><tr>${['ID','유저명','길드','거점','인원','재화','생성일','최근 활동','상태'].map(t=>'<th><button>'+t+'</button></th>').join('')}<th>관리</th></tr></thead><tbody></tbody></table>`;
        panel.querySelector('button').onclick=()=>edit();
        panel.querySelector('input').oninput=list;
        panel.querySelectorAll('th button').forEach((b,i)=>b.onclick=()=>{
          direction=sort===i?-direction:1; sort=i; list();
        });
        list();
        return;
      }
      await request('sync');
      if (page==='roster') {
        panel.innerHTML='<h4>길드 구성원</h4>'+ (characterJson.map(c=>{
          const preview=getCharacterStatPreview(c), m=data.state.members[c.name];
          return `<details><summary>${h(c.name)} · ${h(c.faction)} · 경험치 ${m.xp}</summary>
            <p>HP ${m.hp/100}% · MP ${m.mp/100}% · 피로도 ${m.fatigue}%</p>
            ${ABILITY_ROWS.map(([label,key])=>h(label)+' '+h(preview[key])).join(' · ')}</details>`;
        }).join('')||'소속 캐릭터가 없습니다.');
        return;
      }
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
    return response;
  }
  return {dungeon,init,open,request,start,save,allowed:key=>!player||Boolean(ready && Object.hasOwn(pages,key)),
    get player(){return player;},get data(){return data;}};
})();
