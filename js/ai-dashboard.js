function renderAiDashboard(root,model,raw) {
  const h=x=>escapeHtml(String(x??'판단 불가'));
  const cell=x=>h(AiReport.fmt(x));
  const get=s=>root.querySelector(s);
  const tag=x=>'<span class="ai-tag" data-level="'+h(x)+'">'+h(x)+'</span>';
  const table=(headers,rows,attrs=()=>'',render=cell)=>'<div class="ai-scroll"><table class="table table-sm table-hover"><thead><tr>'+
    headers.map(x=>'<th>'+h(x)+'</th>').join('')+'</tr></thead><tbody>'+
    rows.map((r,i)=>'<tr '+attrs(i)+'>'+r.map((x,j)=>'<td>'+render(x,j,i)+'</td>').join('')+'</tr>').join('')+
    '</tbody></table>'+(rows.length?'':'<p>기록 없음</p>')+'</div>';
  const section=s=>'<h5>'+h(s.title)+'</h5>'+table(s.headers,s.rows,undefined,(v,j)=>
    s.title==='경험치 경로'&&j===2&&Number.isFinite(v)?'<progress max="100" value="'+v+'"></progress> '+cell(v)+'%':cell(v));
  const {summary,metrics,users,notes,issues,distribution,columns}=model;
  const grouped=new Map();
  issues.forEach((p,i)=>{
    const key=p.level+p.title;
    if(!grouped.has(key))grouped.set(key,[]);
    grouped.get(key).push({...p,i});
  });
  root.innerHTML='<section class="panel"><h4>01　종합 요약</h4>'+
    '<div class="ai-meta">'+summary.headers.map((k,i)=>'<span>'+h(k)+' <b>'+h(summary.rows[0][i])+'</b></span>').join('')+'</div>'+
    '<div class="ai-cards">'+metrics.map(([k,v])=>'<div>'+h(k)+'<strong>'+v+'</strong></div>').join('')+'</div>'+
    '<small>'+h(model.basis)+'</small></section>'+
    '<section class="panel"><h4>02　종합 분석 및 문제 발견</h4>'+
    [...grouped.values()].sort((a,b)=>Number(b[0].level==='오류')-Number(a[0].level==='오류')).map(list=>
      '<details class="ai-finding"><summary>'+tag(list[0].level)+' <b>'+h(list[0].title)+'</b> · '+list.length+'건　'+h(users[list[0].index].b.guild)+' 예시: '+h(list[0].reason)+'</summary>'+
      list.map(p=>'<div><button data-evidence="'+p.i+'">'+h(users[p.index].b.guild)+' · 근거 보기</button> '+h(p.reason)+'</div>').join('')+'</details>').join('')+
    notes.map(([level,title,reason])=>'<div class="ai-note">'+tag(level)+' <b>'+h(title)+'</b> '+h(reason)+'</div>').join('')+
    '<details><summary>평균 · 중앙값 · 최소 · 최대</summary>'+section(distribution)+'</details></section>'+
    '<section class="panel"><h4>03　유저 비교</h4><input type="search" data-search placeholder="유저명 · 성향 검색"> <label>정렬 <select data-sort>'+
    columns.map((k,i)=>'<option value="'+i+'">'+h(k)+'</option>').join('')+'</select></label> <button data-order>오름차순</button><div data-users></div></section>'+
    '<section class="panel" data-person></section><details class="panel" data-logs><summary>05　상세 실행 로그</summary>'+
    '<div data-context></div><input data-query type="search" placeholder="행동 · 결과 · ID 검색"> <select data-filter aria-label="명령 필터"></select> <select data-direction aria-label="로그 정렬"><option>시간순</option><option>최신순</option><option>골드 증감순</option></select> <button data-reset>전체 로그</button>'+
    '<div data-events></div><details data-raw><summary>실행 전체 원본 JSON</summary><pre></pre></details></details>';
  let selected=users[0], direction=1, refs=null;
  function compare(){
    const q=get('[data-search]').value.toLowerCase(), key=+get('[data-sort]').value;
    const rows=users.filter(u=>u.row.slice(0,2).join(' ').toLowerCase().includes(q)).sort((a,b)=>{
      const x=a.row[key], y=b.row[key];
      if(x==null||y==null)return Number(x==null)-Number(y==null);
      return direction*(typeof x==='number'?x-y:String(x).localeCompare(String(y),'ko',{numeric:true}));
    });
    get('[data-users]').innerHTML=table(columns,rows.map(u=>u.row),i=>'data-user="'+rows[i].index+'" class="'+(rows[i]===selected?'table-primary':'')+'"',
      (x,j)=>j===0?'<button class="btn btn-link btn-sm">'+cell(x)+'</button>':cell(x));
  }
  function logs(){
    const q=get('[data-query]').value.toLowerCase(), filter=get('[data-filter]').value, sort=get('[data-direction]').selectedIndex;
    const events=selected.b.events||[];
    const rows=selected.log.filter((r,i)=>(!refs||refs.includes(i))&&(!filter||r[2]===filter)&&
      (!q||(r.join(' ')+JSON.stringify(events[i])).toLowerCase().includes(q)));
    if(sort===1)rows.reverse();
    if(sort===2)rows.sort((a,b)=>b[6]-a[6]);
    get('[data-events]').innerHTML=table([...AiReport.logHeaders,'상태'],rows.map(r=>[...r,r[0]-1]),undefined,(v,j)=>j===7?
      '<button data-event="'+v+'">전후 · 원본</button>':cell(v));
  }
  function choose(user,issue){
    selected=user;
    compare();
    const b=user.b;
    get('[data-person]').innerHTML='<h4>04　'+h(b.guild)+' · '+h(b.style)+' '+tag(user.complete)+'</h4>'+
      '<p>'+h(b.stall||'정체 기록 없음')+' · '+h(user.row[7])+'</p>'+
      user.details.map(s=>['방문 순서','캐릭터별 XP 경로'].includes(s.title)?
        '<details><summary>'+h(s.title)+' 펼치기</summary>'+section(s)+'</details>':section(s)).join('');
    refs=issue?.refs.length?issue.refs:null;
    get('[data-context]').innerHTML='<h5>'+h(b.guild)+' · '+(refs?'근거 '+refs.length+'건':'전체')+'</h5>'+
      (issue?'<p>'+h(issue.title)+' · '+h(issue.reason)+'</p>':'')+
      (b.errors||[]).map(e=>'<p class="text-danger">'+h(e)+'</p>').join('')+
      '<details><summary>초기 · 최종 상태 원본</summary><pre>'+h(JSON.stringify({initial:b.initial,final:b.final},null,2))+'</pre></details>';
    get('[data-filter]').replaceChildren(new Option('모든 명령',''),...[...new Set(user.log.map(r=>r[2]))].map(k=>new Option(k,k)));
    get('[data-query]').value='';
    get('[data-direction]').selectedIndex=0;
    get('[data-logs]').open=!!issue;
    logs();
  }
  get('[data-raw]').ontoggle=e=>{if(e.target.open)get('[data-raw] pre').textContent=JSON.stringify(raw,null,2);};
  get('[data-search]').oninput=compare;
  get('[data-sort]').onchange=compare;
  get('[data-order]').onclick=e=>{direction*=-1;e.target.textContent=direction===1?'오름차순':'내림차순';compare();};
  get('[data-filter]').onchange=get('[data-direction]').onchange=get('[data-query]').oninput=logs;
  get('[data-reset]').onclick=()=>{choose(selected);get('[data-logs]').open=true;};
  root.onclick=e=>{
    const tr=e.target.closest('[data-user]'), {evidence,event}=e.target.dataset;
    if(tr){choose(users[+tr.dataset.user]);get('[data-person]').scrollIntoView();}
    if(evidence!=null){
      const p=issues[+evidence];
      choose(users[p.index],p);
      get('[data-logs]').scrollIntoView();
    }
    if(event!=null){
      const row=e.target.closest('tr'), i=+event, b=selected.b;
      if(row.nextElementSibling?.classList.contains('ai-state'))return row.nextElementSibling.remove();
      const extra=document.createElement('tr');
      extra.className='ai-state';
      extra.innerHTML='<td colspan="8"><pre></pre></td>';
      extra.querySelector('pre').textContent=JSON.stringify({'직전 기록':i?b.events[i-1]:b.initial,'처리 후 원본':b.events[i]},null,2);
      row.after(extra);
    }
  };
  if(selected)choose(selected);
}
