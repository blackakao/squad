// Management drafts are local to each window. Battle code continues to use monsterJson.
const MonsterManager = (() => {
  const {el,table,field,identity,button,status,notify,floatingDialog,focusModal} = DesignUI;
  const selected = new Set(), editors = new Map();
  const sources = new WeakMap();
  let list, search, role, remove, message, loading, saving = false;
  const stats = [
    ['hp','HP',1,1,2000], ['mp','MP',0,.1,DEFAULT_RESOURCE_VALUE], ['st','ST',0,.1,DEFAULT_RESOURCE_VALUE],
    ['atk','공격력',1,1,10], ['magic','마력',0,.1], ['speed','이동속도',.1,.1,1],
    ['attackSpeed','공격속도',.1,.1], ['castSpeed','시전속도',0,.1],
    ['defense','방어력',0,.1,undefined,100], ['resistance','저항력',0,.1,undefined,100],
    ['attackRange','사정거리',1,.1]
  ];
  const roles = () => ROLES.map(key => [key,getRoleLabel(key)]);
  const skillName = id => getSkillById(id)?.name ?? '없는 스킬';
  const skillIcon = id => identity(skillName(id),{src:getSkillById(id)?.icon});
  const keyOf = row => row.id || row;
  function check(label,checked,change) {
    const input = el('input');
    input.type = 'checkbox';
    input.checked = checked;
    input.setAttribute('aria-label',label);
    input.onchange = () => change(input.checked);
    return input;
  }
  function nameCell(name,row) {
    const tags = [row.circle && row.circle+'서클',row.test && '[테스트]',
      row.rank === 'final' ? '최종 보스' : row.rank === 'boss' ? '보스' : ''].filter(Boolean);
    const cell = el('div','',identity(name,{src:row.portrait}),el('small','d-block',tags.join(' · ')));
    cell.title = [row.pattern,row.appearanceHint].filter(Boolean).join(' · ');
    return cell;
  }
  function init() {
    search = field('몬스터 이름',{type:'search',placeholder:'이름 검색'}).input;
    role = field('계열',{choices:[['','전체 계열'],...roles()]}).input;
    search.setAttribute('aria-label','몬스터 이름 검색');
    role.setAttribute('aria-label','계열 필터');
    search.oninput = role.onchange = refresh;
    remove = button('선택 삭제',() => confirmDelete(monsterJson.filter(m => selected.has(keyOf(m)))),'danger');
    message = el('div');
    list = table({label:'몬스터 목록',rowKey:keyOf,onRow:row => edit(row),columns:[
      {label:'선택',sortable:false,width:'5%',render:(_,row) => check(row.label+' 선택',selected.has(keyOf(row)),yes => {
        if (yes) selected.add(keyOf(row)); else selected.delete(keyOf(row));
        updateCount();
      })},
      {label:'이름',key:'label',width:'14%',render:nameCell},
      ...stats.map(([key,label]) => ({key,label,type:'number'})),
      {label:'계열',width:'9%',value:m => getRoleLabel(m.role),render:(label,m) => identity(label,{group:'role',key:m.role})},
      {label:'사용 스킬',width:'14%',value:m => m.skillIds.map(skillName).join(', '),
        render:(_,m) => m.skillIds.length ? el('div','',...m.skillIds.map(id => el('div','',skillIcon(id)))) : '-'}
    ]});
    DesignUI.page(monsterPageEl,'몬스터 관리',[button('몬스터 추가',() => edit(null),'primary'),remove],
      [search,role],message,list.node);
  }
  function updateCount() {
    remove.disabled = !selected.size;
    remove.textContent = selected.size ? '선택 삭제 ('+DesignUI.number(selected.size)+')' : '선택 삭제';
  }
  function refresh() {
    if (!list) return;
    const query = search.value.trim().toLocaleLowerCase();
    list.update(monsterJson.filter(m => (!role.value || role.value === m.role) && m.label.toLocaleLowerCase().includes(query)));
    updateCount();
  }
  async function load() {
    if (!list) init();
    if (loading) return loading;
    const layout = list.node.parentElement;
    layout.inert = true;
    message.replaceChildren(status('loading','몬스터를 불러오는 중입니다…'));
    loading = (async () => {
      try {
        if (saving) await saving;
        const data = await loadJsonFile('monsters',[],{strict:true});
        const rows = normalizeCombatJson(data,[],'label');
        if (!Array.isArray(data) || rows.length !== data.length) throw Error('몬스터 데이터 형식을 확인하세요.');
        rows.forEach((row,i) => sources.set(row,{raw:data[i],baseline:structuredClone(row)}));
        monsterJson = rows;
        selected.clear();
        message.replaceChildren();
        list.node.hidden = false;
        return true;
      } catch (error) {
        list.node.hidden = true;
        message.replaceChildren(status('error','몬스터 조회 실패: '+error.message),button('다시 시도',() => showPage('monster')));
        return false;
      } finally {
        layout.inert = false;
        layout.querySelector('header').hidden = list.node.hidden;
        loading = null;
      }
    })();
    return loading;
  }

  async function commit(build) {
    if (saving || loading) throw Error('목록 처리 중입니다. 잠시 후 다시 시도하세요.');
    saving = (async () => {
      const next = await build();
      // Normalization supplies optional defaults for combat. Do not persist those
      // defaults or erase unrelated source properties on an editor round trip.
      const payload = next.map(row => {
        const source = sources.get(row);
        if (!source) return row;
        const result = {...source.raw};
        for (const [key,value] of Object.entries(row)) {
          if (JSON.stringify(value) !== JSON.stringify(source.baseline[key])) result[key] = value;
        }
        return result;
      });
      await saveJsonFile('monsters',payload);
      next.forEach((row,i) => sources.set(row,{raw:payload[i],baseline:structuredClone(row)}));
      monsterJson = next;
    })();
    try { await saving; }
    finally { saving = false; }
  }

  function confirmDelete(rows) {
    if (!rows.length) return;
    const keys = new Set(rows.map(keyOf));
    focusModal({host:monsterPageEl,title:'몬스터 삭제',action:'삭제',kind:'danger',
      content:el('div','',el('p','',DesignUI.number(rows.length)+'개를 삭제하시겠습니까? 편집 중인 변경사항도 폐기됩니다.'),
        ...rows.map(m => el('div','',nameCell(m.label,m)))),
      submit:async () => {
        await commit(async () => {
          const refs = await Dungeon.references(rows.map(m => m.id).filter(Boolean));
          if (refs.length) throw Error('던전에서 먼저 제거하세요: '+refs.join(', '));
          return monsterJson.filter(m => !keys.has(keyOf(m)));
        });
        for (const key of keys) {
          selected.delete(key);
          editors.get(key)?.close();
        }
        refreshMonsterUI();
        updateStatusUI();
        renderBattleSelectionSummary();
        notify('몬스터를 삭제했습니다.');
      }});
  }

  function edit(row) {
    const key = row ? keyOf(row) : 'new';
    const dialogKey = 'monster:' + (row?.id || (row ? monsterJson.indexOf(row) : 'new'));
    if (editors.get(key)?.open) return floatingDialog({key:dialogKey});
    const content = el('div','monster-editor');
    const refs = status('loading','던전 참조 확인 중…');
    if (row) {
      content.append(nameCell(row.label,row),refs);
      Dungeon.references([row.id]).then(names => {
        refs.textContent = '참조 던전: ' + (names.join(', ') || '-');
      }).catch(error => refs.replaceWith(status('error','던전 조회 실패: '+error.message)));
    }
    const fields = {};
    const grid = el('div','monster-fields');
    function add(key,label,props) {
      const control = field(label,props);
      fields[key] = control.input;
      grid.append(control.node);
    }
    add('label','이름',{required:true,pattern:'.*\\S.*',value:row?.label ?? ''});
    add('role','계열',{required:true,choices:roles(),value:row?.role ?? 'melee'});
    add('level','표시 레벨',{type:'number',min:1,value:row?.level ?? '',placeholder:'미지정'});
    add('rank','분류',{choices:[['normal','일반'],['boss','보스'],['final','최종 보스']],value:row?.rank || 'normal'});
    add('entityGrade','개체 등급',{type:'number',min:1,max:10,step:1,value:row?.entityGrade ?? 2});
    const test = check('테스트용',!!row?.test,() => {});
    grid.append(el('label','du-line',test,'테스트용'));
    for (const [name,label,min,step,fallback,max] of stats) {
      const value = row?.[name] ?? fallback ?? getDefaultAbility(row?.role ?? 'melee',name);
      // Existing dungeon definitions include hundredths. Never round them on unrelated edits.
      add(name,label,{type:'number',required:true,min,step:Math.abs(value/step-Math.round(value/step)) < 1e-8 ? step : 'any',
        ...(max == null ? {} : {max}),value});
    }
    const file = field('초상화',{type:'file',accept:'image/*'});
    const portrait = {input:file.input,preview:el('img','portrait-preview')};
    portrait.preview.alt = '몬스터 초상화 미리보기';
    resetPortraitDraft(portrait,row?.portrait);
    let reading;
    file.input.onchange = () => { reading = previewPortraitFile(portrait); };
    content.append(grid,file.node,el('div','du-line',portrait.preview,
      button('초상화 제거',() => clearPortrait(portrait),'danger')));

    // Keep the canonical skill eligibility rules and order independent of view sorting.
    const options = el('select');
    options.multiple = true;
    options.innerHTML = getCharacterSkillOptionsHtml(row?.skillIds ?? []);
    const available = Array.from(options.options);
    const chosen = new Set(row?.skillIds ?? []);
    const skillSearch = field('사용 스킬',{type:'search',placeholder:'스킬 이름 검색'});
    const skills = table({label:'사용 스킬',secondary:true,columns:[
      {label:'선택',width:'20%',sortable:false,render:(_,option) => {
        const input = check(option.text,chosen.has(option.value),yes => {
          if (yes) chosen.add(option.value); else chosen.delete(option.value);
        });
        input.disabled = option.disabled;
        return input;
      }},
      {label:'스킬',value:o => skillName(o.value),render:(_,o) => skillIcon(o.value)},
      {label:'유형',value:o => o.text.slice(skillName(o.value).length).trim()}
    ]});
    function showSkills() {
      const query = skillSearch.input.value.trim().toLowerCase();
      skills.update(available.filter(o => o.text.toLowerCase().includes(query))
        .sort((a,b) => Number(chosen.has(b.value))-Number(chosen.has(a.value))));
    }
    skillSearch.input.addEventListener('input',showSkills);
    showSkills();
    const resources = el('div','custom-resource-list');
    renderCustomResourceEditor(resources,row?.customResources);
    function styleResources() {
      resources.querySelectorAll('input').forEach(i => i.classList.add('du-input'));
      resources.querySelectorAll('button').forEach(b => {
        b.classList.add('du-btn','du-danger');
        b.textContent = '자원 삭제';
      });
    }
    styleResources();
    content.append(skillSearch.node,skills.node,el('div','du-line','커스텀 자원',button('자원 추가',() => {
      addCustomResourceRow(resources);
      styleResources();
    })),el('small','','ID는 영문 소문자, 숫자, _, -만 사용합니다.'),resources);

    function values() {
      return Object.fromEntries(Object.entries(fields).map(([name,input]) => [name,
        input.type === 'number' ? input.valueAsNumber : input.value]));
    }
    const resourceValues = () => [...resources.querySelectorAll('input')].map(i => i.value);
    const initialResources = JSON.stringify(resourceValues());
    const snapshot = () => JSON.stringify([values(),test.checked,[...chosen].sort(),portrait.draft.dataUrl,resourceValues()]);
    const initial = snapshot();
    const original = JSON.stringify(row);
    const box = floatingDialog({host:monsterPageEl,key:dialogKey,resize:true,
      title:row ? '몬스터 수정 · '+row.label : '몬스터 추가',content,
      dirty:() => snapshot() !== initial || !!file.input.files.length || [...content.querySelectorAll('input')].some(i => i.validity.badInput),
      submit:async () => {
        await reading;
        let index;
        await commit(async () => {
          index = row ? monsterJson.findIndex(m => keyOf(m) === key) : -1;
          if (row && JSON.stringify(monsterJson[index]) !== original) throw Error('목록이 변경됐습니다. 창을 다시 열어 주세요.');
          const v = values();
          const monster = {...row,...v,id:row?.id || crypto.randomUUID(),label:v.label.trim(),level:v.level || undefined,
            test:test.checked,entityGrade:v.entityGrade || 2,
            skillIds:[...chosen],customResources:readCustomResourcesFromEditor(resources),
            portrait:await getPortraitForSave(portrait,row?.portrait,v.label.trim())};
          if (row) {
            if (JSON.stringify(resourceValues()) === initialResources) monster.customResources = row.customResources;
            if (!row.rank && v.rank === 'normal') monster.rank = row.rank;
            if (row.entityGrade == null && v.entityGrade === 2) monster.entityGrade = row.entityGrade;
            if (row.test == null && !test.checked) monster.test = row.test;
            const source = sources.get(monsterJson[index]);
            if (source) sources.set(monster,source);
          }
          const next = monsterJson.slice();
          if (row) next[index] = monster; else next.push(monster);
          return next;
        });
        if (row && !isBattleRunning) {
          enemySquad.filter(unit => unit.sourceMonsterIndex === index).forEach(unit => {
            unit.skillIds = [...monsterJson[index].skillIds];
          });
        }
        refreshMonsterUI();
        notify('몬스터를 저장했습니다.');
      }});
    if (row) box.querySelector('footer').prepend(button('삭제',() => confirmDelete([row]),'danger'));
    editors.set(key,box);
    box.addEventListener('close',() => { if (editors.get(key) === box) editors.delete(key); },{once:true});
  }
  return {load,refresh};
})();
