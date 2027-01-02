(() => {
  const dialog = document.getElementById('aiPlay');
  const get = selector => dialog.querySelector(selector);
  const form = get('form'), history = get('[data-history]'), output = get('[data-report]');
  let timer, active, report, loaded, serial = 0;

  async function request(op, body = {}) {
    const response = await fetch('/api/ai-play', {
      method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({op,...body})
    });
    const data = await response.json();
    if (!response.ok) throw Error(data.error);
    return data;
  }

  let model;
  let removable=[], deleting=false;
  function error(e) { get('[role=status]').textContent=e.message; }
  async function refresh(selected=history.value) {
    const ticket=++serial;
    clearTimeout(timer);
    try {
      const runs=await request('list');
      if(ticket!==serial)return;
      active=runs.find(r=>r.status==='실행 중');
      get('[data-stop]').disabled=!active;
      get('form button').disabled=!!active;
      history.replaceChildren(...runs.map(r=>new Option(r.id+' · '+r.status+' '+r.done+'/'+r.settings.count,r.id)));
      if(!selected)selected=runs.find(r=>r.status==='완료'&&r.done)?.id;
      if(!runs.length||active)get('[data-settings]').open=true;
      if(runs.some(r=>r.id===selected))history.value=selected;
      const run=runs.find(r=>r.id===history.value);
      removable=runs.filter(r=>r.canClear).map(r=>r.id);
      get('[data-remove]').disabled=deleting||!run?.canClear;
      get('[data-clear]').disabled=deleting||!removable.length;
      get('[role=status]').textContent=active?'실행 중 · 현재 행동이 끝나면 중단할 수 있습니다.':'보관 '+runs.length+' / 30회';
      const key=run ? run.id+':'+run.done+':'+run.status : 'empty';
      if(key!==loaded){
        report=null;
        get('[data-json]').disabled=get('[data-md]').disabled=true;
        output.textContent=!run?'실행 기록이 없습니다.':run.done?'분석 중…':run.status==='실행 중'?'저장된 봇 결과를 기다리는 중입니다.':run.status+' · 저장된 유저 결과 없음';
        if(run?.done){
          const data=await request('report',{id:run.id});
          if(ticket!==serial)return;
          const catalog=await request('catalog',{id:run.id}).catch(()=>({}));
          if(ticket!==serial)return;
          model=AiReport.analyze(data,run,catalog);
          renderAiDashboard(output,model,data);
          report=data;
          get('[data-json]').disabled=get('[data-md]').disabled=false;
        }
        loaded=key;
      }
      if(active && dialog.open)timer=setTimeout(()=>refresh(),2000);
    } catch(e){error(e);}
  }
  form.onsubmit=async e=>{
    e.preventDefault();
    const settings=Object.fromEntries(new FormData(form));
    for(const k of ['count','hours','seed'])settings[k]=Number(settings[k]);
    get('form button').disabled=true;
    try { await refresh((await request('start',settings)).id); }
    catch(e){get('form button').disabled=false;error(e);}
  };
  get('[data-stop]').onclick=()=>request('stop',{id:active.id}).then(()=>refresh()).catch(error);
  history.onchange=()=>refresh();
  async function removeHistory(all){
    const ids=all?removable.slice():[history.value];
    if(deleting || !ids.length || !ids.every(id=>removable.includes(id)))return;
    const scope=all?'종료된 실행 기록 '+ids.length+'건 전체':'실행 기록 '+ids[0];
    if(!confirm(scope+'를 영구 삭제할까요?\n테스트 계정, 정의 사본, 보고서와 로그가 함께 삭제됩니다. 복구할 수 없습니다.\n실행 중인 기록과 실제 유저 데이터는 유지됩니다.'))return;
    deleting=true;
    ++serial;
    clearTimeout(timer);
    get('[data-remove]').disabled=get('[data-clear]').disabled=true;
    let failure;
    try { await request('clear',{ids}); }
    catch(e){failure=e;}
    finally {
      deleting=false;
      await refresh(ids.includes(history.value)?'':history.value);
      if(failure)error(failure);
    }
  }
  get('[data-remove]').onclick=()=>removeHistory(false);
  get('[data-clear]').onclick=()=>removeHistory(true);
  dialog.onclose=()=>clearTimeout(timer);
  for(const ext of ['json','md'])get('[data-'+ext+']').onclick=()=>{
    if(!report)return;
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob([ext==='json'?JSON.stringify(report,null,2):AiReport.markdown(model)],{type:'text/plain;charset=utf-8'}));
    link.download='ai-'+history.value+'.'+ext;
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),1000);
  };
  window.openAiPlay=()=>{dialog.showModal();refresh();};
})();
