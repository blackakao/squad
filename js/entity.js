let entitiesJson = [];
let battleEntitySnapshot = null;
let entityEditorRow = null;
let entityEditorOriginalId = "";
let entityPreviewFrame = null;
const EXTERNAL_RESOURCE_GROUPS = {
  spirit: {label: '정령술사 · 정령', ids: ['spirit_destroy', 'spirit_enhance', 'spirit_heal']},
  beast: {label: '조련사 · 야수', ids: ['legacy_4ac380c5973655c4', 'tamer_elephant', 'tamer_raptor']},
  engineer: {label: '갑사 · 소환수', ids: ['engineer_ballista', 'engineer_recoilless_cannon', 'engineer_talisman_cannon', 'engineer_haetae']},
  puppet: {label: '인형술사 · 인형', ids: ['puppet_doll']},
  demon: {label: '악마 · 소환수', ids: ['demon_brute', 'demon_general', 'demon_minion']}
};

function renderEquippedSkillEditors(ids) {
  return ids.map(id => {
    const skill = getSkillById(id);
    if (!skill) return '<div class="empty-text">등록되지 않은 장착 스킬</div>';
    return `<div class="entity-equipped-skill">${renderRecordImageName(skill)}
      <button type="button" data-skill-id="${escapeHtml(id)}" onclick="editEquippedSkill(this)"
        aria-label="${escapeHtml(skill.name)} 스킬 수정">스킬 수정</button></div>`;
  }).join('');
}

function refreshEquippedSkillEditors(select) {
  const host = document.getElementById('entityEquippedSkills');
  host.innerHTML = entityEditorRow ? '' : renderEquippedSkillEditors([...select.selectedOptions].map(option => option.value));
}

function editEquippedSkill(button) {
  const index = skillsJson.findIndex(skill => skill.id === button.dataset.skillId);
  if (index < 0) return alert('장착 스킬을 찾을 수 없습니다.');
  const editor = button.closest('#entityEditorModal');
  openSkillModal(index, () => {
    editor?.classList.remove('hidden');
    button.focus({preventScroll:true});
  });
  if (editor) {
    stopEntityPreview();
    editor.classList.add('hidden');
  }
  document.querySelector('#skillNumberEditor .skill-number-help').textContent =
    '스킬 저장은 소환수 설정과 별개이며 이 스킬을 사용하는 모든 대상에 반영됩니다.';
}

function renderExternalResources() {
  const selector = document.getElementById('externalResourceGroup');
  if (!selector) return;
  const group = selector.value;
  document.getElementById('externalEntityPanel').classList.toggle('hidden', group === 'rune');
  document.getElementById('externalRunePanel').classList.toggle('hidden', group !== 'rune');
  if (!EXTERNAL_RESOURCE_GROUPS[group]) return;
  const entries = entitiesJson.filter(entity => EXTERNAL_RESOURCE_GROUPS[group].ids.includes(entity.entityId) || entity.tags?.includes(`external:${group}`));
  document.getElementById('externalResourceList').innerHTML = entries.map(entity => {
    const preview = getExternalEntityPreview(entity);
    const icon = safeEntityIcon(entity.icon);
    const main = entity.mainSummon ?? MAIN_SUMMON_STATUS_ENTITY_IDS.has(entity.entityId);
    return `<article class="external-resource-card"><div class="external-resource-heading">${icon ? `<img src="${escapeHtml(icon)}" alt="${escapeHtml(entity.name)} 초상화">` : '<span class="external-resource-placeholder">초상화 없음</span>'}<div><h5>${escapeHtml(entity.name)}</h5><small>${main ? '주소환수' : '일반 소환수'} · ${entity.summonType === 'persistent' ? '영구' : '임시'} · ${escapeHtml(ENTITY_ROLES[entity.role] || entity.role)}</small></div></div>
      <p>${escapeHtml(entity.description || '')}</p>${preview.note}<dl class="external-resource-stats">${Object.entries(ENTITY_STAT_FIELDS).map(([key,label]) => `<div><dt>${label}</dt><dd>${Number(Number(preview.stats[key] || 0).toFixed(2))}</dd></div>`).join('')}</dl>
      ${entity.skillIds?.length ? `<strong>장착 스킬</strong>${renderEquippedSkillEditors(entity.skillIds)}` : ''}
      <p class="empty-text">사용 스킬: ${entityUsages(entity.entityId).map(skill => escapeHtml(skill.name)).join(', ') || '연결 없음'}</p>
      <button type="button" data-entity-id="${escapeHtml(entity.entityId)}" onclick="openExternalResource(this.dataset.entityId)">능력치 · 초상화 · 주소환수 설정</button></article>`;
  }).join('') || '<p class="empty-text">등록된 소환수가 없습니다.</p>';
}

function openExternalResource(id) {
  openEntityEditor(null, true, id);
  const form = document.getElementById('entityEditorForm');
  form.elements.saveMode.closest('label').classList.add('hidden');
}

function getExternalEntityPreview(entity) {
  if (entity.entityId !== 'puppet_doll') return {stats:entity.stats,note:''};
  const owners=characterJson.filter(character => (character.skillIds ?? []).some(id => getSkillById(id)?.actions?.some(action => action.type === 'summon_entity' && action.entityId === entity.entityId))).sort(compareCharacterNames);
  if (!owners.length) return {stats:entity.stats,note:'<p>예상 능력치 산출 불가: 연결된 소환자가 없습니다. 아래는 원본 능력치입니다.</p>'};
  const owner=owners[0], source=createDpsPreviewUnit(owner);
  const action=owner.skillIds.map(getSkillById).flatMap(skill=>skill?.actions ?? []).find(action=>action.type === 'summon_entity' && action.entityId===entity.entityId);
  return {stats:getSummonConfiguration(source,action) ?? entity.stats,note:`<p><strong>${escapeHtml(owner.name)} 기준 예상 능력치</strong> · 현재 스탯·장비·선택 스킬 반영, 전투 중 버프 제외. 원본 능력치는 편집창에서 수정합니다.</p>`};
}

function addExternalResource() {
  const group = document.getElementById('externalResourceGroup').value;
  if (!EXTERNAL_RESOURCE_GROUPS[group]) return;
  openEntityEditor(null);
  const form = document.getElementById('entityEditorForm');
  form.elements.tags.value = `summon, external:${group}`;
  form.elements.saveMode.closest('label').classList.add('hidden');
}
const ENTITY_STAT_FIELDS = {hp:"HP",mp:"MP",st:"ST",atk:"공격력",magic:"마력",defense:"방어력",resistance:"저항력",speed:"이동속도",attackSpeed:"공격 간격(초)",castTime:"시전시간(초)",attackRange:"사거리"};
const ENTITY_ROLES = {melee:"근접",ranged:"원거리",healer:"치유 (힐)",tank:"방어",special:"특수"};
const ENTITY_AI = {melee:"근접",ranged:"원거리",healer:"치유",stationary:"설치형"};

function createDefaultEntity() {
  return {entityId:"",name:"새 Entity",description:"",icon:"",role:"melee",ai:"melee",attackType:"physical",attackSkillId:"",summonType:"temporary",tags:["summon"],stats:{hp:100,mp:100,st:100,atk:10,magic:10,defense:0,resistance:0,speed:1,attackSpeed:1,castTime:0,attackRange:1}};
}

async function entityRequest(path = "", method = "GET", body) {
  const response = await fetch(`/api/entities/${path}`, {method,cache:"no-store",headers:body ? {"Content-Type":"application/json"} : {},body:body ? JSON.stringify(body) : undefined});
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || `Entity API: ${response.status}`);
  return result;
}

async function loadEntityJson() {
  entitiesJson = await entityRequest();
}

function getEntityById(id) {
  return entitiesJson.find(entity => entity.entityId === id);
}

function getSelectedSummonModifiers(owner,entityId) {
  return limitOptionalSkillIds(owner?.skillIds).map(getSkillById).filter(skill=>skill?.slot === "optional" && !isUnitSkillDisabled(owner,skill))
    .flatMap(skill=>skill.selectionModifier?.summonModifiers ?? []).filter(value=>!value.entityIds.length || value.entityIds.includes(entityId));
}

function getSummonConfiguration(source, action) {
  const definitions = typeof isBattleRunning !== "undefined" && isBattleRunning && battleEntitySnapshot ? battleEntitySnapshot : entitiesJson;
  const entityId=action.entityChoiceSkillId ? getChoiceSummonEntityId(source,action.entityChoiceSkillId,action.entityId) : action.entityId;
  const entity = definitions.find(candidate => candidate.entityId === entityId);
  if (!entity) return null;
  const stats={...entity.stats};
  const sourceFields={hp:"maxHp",mp:"maxMp",st:"maxSt",atk:"atk",magic:"magic",defense:"defense",resistance:"resistance",speed:"speed"};
  for(const stat of SUMMON_INHERIT_STATS) stats[stat]=(action.inheritMode === "replace" ? 0 : Number(stats[stat]) || 0)+(Number(source?.[sourceFields[stat]]) || 0)*(Number(action.inheritStats?.[stat]) || 0)/100;
  const modifiers=action._ignoreSummonModifiers ? [] : getSelectedSummonModifiers(getSummonOwner(source),entityId);
  stats.hp=Math.max(1,stats.hp+modifiers.reduce((sum,value)=>sum+value.hpAdd,0));
  stats.atk=Math.max(0,(Number(stats.atk) || 0)+modifiers.reduce((sum,value)=>sum+value.atkAdd,0));
  stats.attackSpeed=Math.max(.1,(Number(stats.attackSpeed) || 1)+modifiers.reduce((sum,value)=>sum+value.attackIntervalAdd,0));
  stats.magic=Math.max(0,(Number(stats.magic) || 0)*modifiers.reduce((value,m)=>value*m.magicPercent/100,1));
  if (action.inheritOwnerRange) stats.attackRange=Math.max(0,Number(source.attackRange) || 0);
  const durationModifier=[...modifiers].reverse().find(m=>m.durationOverride != null);
  const mobile=entity.ai === "stationary" && modifiers.some(value=>value.mobile);
  const movement=mobile ? modifiers.find(value=>value.mobile) : null;
  const speed=mobile ? ((typeof ROLE_STATS !== "undefined" ? ROLE_STATS[entity.role]?.speedMultiplier : 1) ?? 1)*movement.movementBasePercent/100 : entity.ai === "stationary" ? 0 : stats.speed;
  const lockedSpeed=mobile && modifiers.some(value=>value.movementLocked) ? speed : null;
  return {...stats, entityId:entity.entityId,name:entity.name,icon:entity.icon,role:entity.role,ai:mobile ? entity.role : entity.ai,attackType:entity.attackType === "magic" ? "magic" : "physical",attackSkillId:String(entity.attackSkillId ?? ""),
    summonType:entity.summonType === "persistent" ? "persistent" : "temporary",
    speed,lockedSpeed,focusAttackPercent:Math.max(0,...modifiers.map(value=>value.focusAttackPercent)),
    skillIds:[...(entity.skillIds ?? [])],basicAttackDisabled:entity.basicAttackDisabled === true,
    limitScope:action.limitScope ?? "skill",count:(action.count ?? 1)+modifiers.reduce((sum,m)=>sum+m.countAdd,0),limit:Math.max(1,(action.limit ?? 3)+modifiers.reduce((sum,value)=>sum+value.limitAdd,0)),lifetime:durationModifier ? durationModifier.durationOverride : action.duration ?? 20,summonCenter:action.summonCenter ?? "self",
    copyAppearance:action.copyAppearance === true,
    entityGrade:Math.max(1,Math.min(10,Math.floor(Number(entity.entityGrade) || 2))),
    ownerDiesOnDeath:entity.ownerDiesOnDeath === true,receivedDamagePercent:Math.max(0,Number(entity.receivedDamagePercent ?? 100)),
    commandOnly:entity.commandOnly === true,targetable:entity.targetable !== false,collidable:entity.collidable !== false,
    protectOwnerPercent:action.protectOwnerPercent ?? 0,protectOwnerScope:action.protectOwnerScope ?? "all",
    protectOwnerPriority:action.protectOwnerPriority ?? 0,transferStateScope:action.transferStateScope ?? "none",
    transferStatePriority:action.transferStatePriority ?? 0};
}

function safeEntityIcon(value) {
  const text = String(value || "").trim();
  return /^(https?:\/\/|assets\/|data:image\/(png|jpeg|webp|gif);base64,)/i.test(text) ? text : "";
}

function entityUsages(id) {
  return skillsJson.filter(skill => skill.actions.some(action => action.type === "summon_entity" && action.entityId === id));
}

function renderEntityActionArea(action) {
  return `<div class="entity-action-panel" data-action-field="summon">
    <strong>Entity</strong>
    <input class="entity-search" placeholder="이름 · 역할 · 태그 검색" aria-label="Entity 검색" oninput="filterEntityOptions(this)">
    <select class="skill-action-entity-id" aria-label="Entity 선택" onchange="refreshEntityAction(this.closest('.skill-action-row'))" data-selected="${escapeHtml(action.entityId || "")}"></select>
    <div class="entity-toolbar">
      <button type="button" onclick="openEntityEditor(this)">새 Entity</button>
      <button type="button" data-entity-required onclick="copyEntityFromAction(this)">복사</button>
      <button type="button" data-entity-required onclick="openEntityEditor(this, true)">수정</button>
      <button type="button" data-entity-required onclick="deleteEntityFromAction(this)">삭제</button>
    </div>
    <div class="entity-preview-info"></div><div class="entity-usages"></div>
    <div class="entity-summon-options">
      <label>소환 수<input class="skill-action-count" type="number" min="1" max="10" step="1" value="${action.count ?? 1}"></label>
      <label>동시 유지 수<input class="skill-action-limit" type="number" min="1" max="20" step="1" value="${action.limit ?? 3}"></label>
      <label>유지시간(초, 0: 무제한)<input class="skill-action-duration" type="number" min="0" step="0.1" value="${action.duration ?? 20}"></label>
      <label>소환 위치<select class="skill-action-summon-center"><option value="self" ${action.summonCenter !== "target" ? "selected" : ""}>시전자 주변</option><option value="target" ${action.summonCenter === "target" ? "selected" : ""}>선택 대상 주변</option></select></label>
      <label><input type="checkbox" class="skill-action-copy-appearance" ${action.copyAppearance ? "checked" : ""}>시전자 외형 복제</label>
      <label><input type="checkbox" class="skill-action-retreat-summons" ${action.retreatBehindSummons ? "checked" : ""}>소환 후 소환수 뒤로 이동</label>
      <label>소환 종류 선택 스킬 ID<input class="skill-action-entity-choice" value="${escapeHtml(action.entityChoiceSkillId ?? "")}"></label><label>상한 집계<select class="skill-action-limit-scope"><option value="skill">같은 소환 스킬</option><option value="entity" ${action.limitScope === "entity" ? "selected" : ""}>내 같은 Entity 전체</option></select></label>
      <label>계승 방식<select class="skill-action-inherit-mode"><option value="add">Entity 능력치에 가산</option><option value="replace" ${action.inheritMode === "replace" ? "selected" : ""}>계승 능력치로 대체</option></select></label>
      <div class="skill-subsection-header">소환자 능력치 계승 (%)</div>
      ${SUMMON_INHERIT_STATS.map(stat=>`<label>${ENTITY_STAT_FIELDS[stat] ?? stat}<input class="skill-action-inherit-stat" data-stat="${stat}" type="number" min="0" max="1000" step="1" value="${action.inheritStats?.[stat] ?? 0}"></label>`).join("")}
      <label>소환자 피해 대리(%)<input class="skill-action-protect-percent" type="number" min="0" max="100" step="1" value="${action.protectOwnerPercent ?? 0}"></label>
      <label>피해 대리 범위<select class="skill-action-protect-scope"><option value="all" ${action.protectOwnerScope === "all" ? "selected" : ""}>모든 피해</option><option value="basic" ${action.protectOwnerScope === "basic" ? "selected" : ""}>기본 공격</option><option value="skill" ${action.protectOwnerScope === "skill" ? "selected" : ""}>스킬 피해</option></select></label>
      <label>피해 대리 우선순위<input class="skill-action-protect-priority" type="number" min="0" max="999" step="1" value="${action.protectOwnerPriority ?? 0}"></label>
      <label>해로운 상태이상 이전<select class="skill-action-transfer-state"><option value="none" ${action.transferStateScope === "none" ? "selected" : ""}>사용 안 함</option><option value="all" ${action.transferStateScope === "all" ? "selected" : ""}>모든 분류</option><option value="general" ${action.transferStateScope === "general" ? "selected" : ""}>일반</option><option value="physical" ${action.transferStateScope === "physical" ? "selected" : ""}>물리</option><option value="magic" ${action.transferStateScope === "magic" ? "selected" : ""}>마법</option></select></label>
      <label>상태이상 이전 우선순위<input class="skill-action-transfer-priority" type="number" min="0" max="999" step="1" value="${action.transferStatePriority ?? 0}"></label>
    </div>
    <small>Entity 변경은 즉시 저장됩니다. 현재 스킬의 연결 변경은 스킬 저장 시 적용됩니다.</small>
  </div>`;
}

function filterEntityOptions(input) {
  const row = input.closest('.skill-action-row');
  const select = row.querySelector('.skill-action-entity-id');
  const selected = select.value || select.dataset.selected || "";
  const query = input.value.trim().toLocaleLowerCase();
  const matches = entitiesJson.filter(entity => `${entity.name} ${entity.role} ${ENTITY_ROLES[entity.role]} ${entity.tags.join(' ')}`.toLocaleLowerCase().includes(query));
  const selectedEntity = getEntityById(selected);
  if (selectedEntity && !matches.includes(selectedEntity)) matches.unshift(selectedEntity);
  select.innerHTML = '<option value="">Entity 선택</option>' + matches.map(entity => `<option value="${escapeHtml(entity.entityId)}">${escapeHtml(entity.name)} · ${ENTITY_ROLES[entity.role] || entity.role} (${escapeHtml(entity.entityId)})</option>`).join('');
  if (selected && !selectedEntity) select.insertAdjacentHTML('beforeend',`<option value="${escapeHtml(selected)}">없는 Entity: ${escapeHtml(selected)}</option>`);
  select.value = selected;
}

function refreshEntityAction(row, initialize = false) {
  const select = row.querySelector('.skill-action-entity-id');
  if (!select) return;
  if (initialize) filterEntityOptions(row.querySelector('.entity-search'));
  select.dataset.selected = select.value;
  const entity = getEntityById(select.value);
  row.querySelectorAll('[data-entity-required]').forEach(button => button.disabled = !entity);
  const info = row.querySelector('.entity-preview-info');
  if (!entity) {
    info.textContent = select.value ? "참조하는 Entity가 없습니다. 다른 Entity를 선택하세요." : "소환할 Entity를 선택하거나 생성하세요.";
    row.querySelector('.entity-usages').textContent = "";
    return;
  }
  const icon = safeEntityIcon(entity.icon);
  info.innerHTML = `${icon ? `<img class="entity-icon" src="${escapeHtml(icon)}" alt="Entity 아이콘">` : ''}<strong>${escapeHtml(entity.name)}</strong><p>${escapeHtml(entity.description || '')}</p>
    <dl><dt>역할 / AI</dt><dd>${ENTITY_ROLES[entity.role]} / ${ENTITY_AI[entity.ai]}</dd><dt>기본 공격 스킬</dt><dd>${escapeHtml(getSkillById(entity.attackSkillId)?.name ?? "기본 공격")}</dd>${Object.entries(ENTITY_STAT_FIELDS).map(([key,label])=>`<dt>${label}</dt><dd>${entity.stats[key]}</dd>`).join('')}<dt>태그</dt><dd>${escapeHtml(entity.tags.join(', '))}</dd></dl>`;
  const usages = entityUsages(entity.entityId);
  row.querySelector('.entity-usages').innerHTML = `<strong>사용 중인 Skill (${usages.length})</strong>${usages.length ? usages.map(skill=>`<button type="button" data-skill-id="${escapeHtml(skill.id)}" onclick="navigateEntityUsage(this)">${escapeHtml(skill.name)}</button>`).join('') : '<p>저장된 사용처 없음</p>'}`;
}

function refreshAllEntityActions() {
  document.querySelectorAll('#skillActions .skill-action-row').forEach(row => refreshEntityAction(row, true));
  renderSkillPage();
}

function linkEntityToAction(row, id) {
  row.querySelector('.skill-action-entity-id').dataset.selected = id;
  row.querySelector('.skill-action-entity-id').innerHTML = '';
  row.querySelector('.entity-search').value = '';
  refreshEntityAction(row, true);
}

function nextEntityCopyId(id) {
  const base = id.slice(0,65) + '_copy';
  let candidate = base, count = 2;
  while (getEntityById(candidate)) candidate = `${base}_${count++}`;
  return candidate;
}

async function copyEntityFromAction(button) {
  try {
    const row = button.closest('.skill-action-row');
    const original = getEntityById(row.querySelector('.skill-action-entity-id').value);
    const copy = structuredClone(original);
    copy.entityId = nextEntityCopyId(original.entityId);
    copy.name += ' (복사)';
    const saved = await entityRequest('', 'POST', copy);
    entitiesJson.push(saved);
    linkEntityToAction(row, saved.entityId);
    refreshAllEntityActions();
  } catch(error) { logError('entity','Entity 복사 실패',error); alert(error.message); }
}

async function deleteEntityFromAction(button) {
  try {
    const row = button.closest('.skill-action-row');
    const id = row.querySelector('.skill-action-entity-id').value;
    const usages = await entityRequest(`${encodeURIComponent(id)}/usages`);
    if (usages.length) { alert(`이 Entity는 ${usages.length}개의 Skill에서 사용 중입니다.\n\n${usages.map(s=>'- '+s.name).join('\n')}`); return; }
    // A draft reference cannot be persisted concurrently with DELETE: server validates both operations.
    if (!confirm('이 Entity를 DB에서 삭제할까요? 현재 편집 중인 연결도 해제됩니다.')) return;
    await entityRequest(encodeURIComponent(id),'DELETE');
    entitiesJson = entitiesJson.filter(e=>e.entityId!==id);
    document.querySelectorAll('#skillActions .skill-action-entity-id').forEach(select=>{
      if(select.value===id){select.value='';select.dataset.selected='';}
    });
    refreshAllEntityActions();
  } catch(error) { logError('entity','Entity 삭제 실패',error); alert(error.message); }
}

function navigateEntityUsage(button) {
  const index = skillsJson.findIndex(s=>s.id===button.dataset.skillId);
  if (index < 0 || String(index) === skillEditIndexEl.value) return;
  if (!confirm('현재 스킬의 저장하지 않은 편집을 버리고 선택한 스킬로 이동할까요?')) return;
  openSkillModal(index);
}

function ensureEntityEditor() {
  if(document.getElementById('entityEditorModal')) return;
  const options = map => Object.entries(map).map(([key,label])=>`<option value="${key}">${label}</option>`).join('');
  document.body.insertAdjacentHTML('beforeend', `<div id="entityEditorModal" class="modal hidden entity-editor-modal"><div class="modal-content entity-editor-content">
    <h4>Entity 편집</h4><form id="entityEditorForm" onsubmit="saveEntityEditor(event)">
      <label>Entity ID (생성 시 빈칸: 자동)<input name="entityId" pattern="[a-z0-9](?:[a-z0-9]|_|-){0,79}"></label>
      <label>이름<input name="name" required></label><label>설명<textarea name="description"></textarea></label>
      <label><input name="basicAttackDisabled" type="checkbox">기본 공격 대신 장착 스킬만 사용</label><label>장착 스킬<select name="skillIds" multiple onchange="refreshEquippedSkillEditors(this)">${skillsJson.filter(skill=>skill.slot === "active" || skill.slot === "passive").map(skill=>`<option value="${escapeHtml(skill.id)}">${escapeHtml(skill.name)}</option>`).join("")}</select></label>
      <div id="entityEquippedSkills"></div>
      <label><input name="ownerDiesOnDeath" type="checkbox">사망 시 소환자도 사망</label><label>받는 피해 (%)<input name="receivedDamagePercent" type="number" min="0" max="100000" value="100"></label>
      <label><input name="commandOnly" type="checkbox">명령 전용 (자체 이동·기본 공격 없음)</label>
      <label><input name="targetable" type="checkbox" checked>적의 공격 대상·전투 지속 인원에 포함</label>
      <label><input name="collidable" type="checkbox" checked>개체 충돌 적용</label>
      <label>개체 등급 (기본 2)<input name="entityGrade" type="number" min="1" max="10" step="1" value="2"></label>
      <label>소환수 종류<select name="summonType"><option value="temporary">임시 · 사망/소멸 시 제거</option><option value="persistent">영구 · 사망 객체 보존</option></select></label>
      <label><input name="mainSummon" type="checkbox">주소환수로 표시 (전투 상태창의 주인 아래 표시)</label>
      <label>아이콘 URL / assets 경로<input name="icon"></label>
      <div id="entitiesImageEditor"></div>
      <label>역할<select name="role">${options(ENTITY_ROLES)}</select></label>
      <label>태그 (쉼표 구분)<input name="tags"></label>
      <fieldset><legend>능력치</legend><div class="entity-stat-grid">${Object.entries(ENTITY_STAT_FIELDS).map(([key,label])=>`<label>${label}<input name="${key}" type="number" min="${key==='hp'?1:['attackSpeed','attackRange'].includes(key)?0.1:0}" max="100000" step="any" required></label>`).join('')}</div></fieldset>
      <label>AI<select name="ai">${options(ENTITY_AI)}</select></label>
      <label>공격 타입<select name="attackType"><option value="physical">물리</option><option value="magic">마법</option></select></label>
      <label>기본 공격 스킬<select name="attackSkillId"><option value="">Entity 기본 공격</option>${getSkillOptionsHtml("")}</select></label>
      <p id="entityEditorUsage"></p>
      <label>저장 방식<select name="saveMode" onchange="updateEntitySaveMode()"><option value="update">기존 Entity 수정 (모든 Skill에 반영)</option><option value="new">새 Entity로 저장 (현재 액션만 연결)</option></select></label>
      <div class="entity-toolbar"><button type="submit">Entity 저장</button><button type="button" onclick="startEntityPreview()">미리보기</button><button type="button" onclick="stopEntityPreview()">미리보기 중지</button><button type="button" onclick="closeEntityEditor()">닫기</button></div>
    </form><p id="entityEditorError" role="alert"></p><canvas id="entityPreviewCanvas" width="600" height="320" class="hidden"></canvas><p id="entityPreviewCaption"></p>
  </div></div>`);
}

function openEntityEditor(button, edit = false, standaloneId = '') {
  ensureEntityEditor(); stopEntityPreview();
  entityEditorRow = button?.closest('.skill-action-row') ?? null;
  const entity = edit ? getEntityById(standaloneId || entityEditorRow.querySelector('.skill-action-entity-id').value) : createDefaultEntity();
  entityEditorOriginalId = edit ? entity.entityId : '';
  const form = document.getElementById('entityEditorForm');
  for(const key of ['entityId','name','description','icon','role','ai']) form.elements[key].value = entity[key] || '';
  form.elements.saveMode.closest('label').classList.remove('hidden');
  const selectPortrait = openRecordImageEditor('entities', entity.icon, {
    validate: safeEntityIcon,
    onSelect: path => { form.elements.icon.value = path; }
  });
  form.elements.icon.onchange = () => selectPortrait(form.elements.icon.value);
  form.elements.summonType.value = entity.summonType ?? 'temporary';
  form.elements.mainSummon.checked = entity.mainSummon ?? MAIN_SUMMON_STATUS_ENTITY_IDS.has(entity.entityId);
  form.elements.entityGrade.value=entity.entityGrade ?? 2;
  form.elements.basicAttackDisabled.checked=entity.basicAttackDisabled === true;
  [...form.elements.skillIds.options].forEach(option=>option.selected=(entity.skillIds ?? []).includes(option.value));
  refreshEquippedSkillEditors(form.elements.skillIds);
  form.elements.ownerDiesOnDeath.checked=entity.ownerDiesOnDeath === true;
  form.elements.receivedDamagePercent.value=entity.receivedDamagePercent ?? 100;
  form.elements.commandOnly.checked=entity.commandOnly === true;
  form.elements.targetable.checked=entity.targetable !== false;
  form.elements.collidable.checked=entity.collidable !== false;
  form.elements.attackType.value = entity.attackType === 'magic' ? 'magic' : 'physical';
  form.elements.attackSkillId.value = entity.attackSkillId ?? '';
  form.elements.tags.value = entity.tags.join(', ');
  for(const key of Object.keys(ENTITY_STAT_FIELDS)) form.elements[key].value = entity.stats[key];
  form.elements.saveMode.value = edit ? 'update' : 'new';
  form.elements.saveMode.querySelector('[value="update"]').disabled = !edit;
  document.getElementById('entityEditorUsage').textContent = `${entityUsages(entity.entityId).length}개 Skill에서 사용 중. 기존 Entity 수정은 모든 참조에 반영됩니다.`;
  document.getElementById('entityEditorError').textContent = '';
  document.getElementById('entityPreviewCanvas').classList.add('hidden');
  document.getElementById('entityPreviewCaption').textContent = '';
  updateEntitySaveMode();
  document.getElementById('entityEditorModal').classList.remove('hidden');
}

function updateEntitySaveMode() {
  const form = document.getElementById('entityEditorForm');
  const update = form.elements.saveMode.value === 'update';
  form.elements.entityId.readOnly = update;
  if(update) form.elements.entityId.value = entityEditorOriginalId;
  else if(entityEditorOriginalId && form.elements.entityId.value === entityEditorOriginalId) form.elements.entityId.value = nextEntityCopyId(entityEditorOriginalId);
}

function readEntityEditor() {
  const form = document.getElementById('entityEditorForm');
  getRecordImageSelection('entities'); // Block saving/previewing while an upload is in progress.
  return {entityId:form.elements.entityId.value.trim(),name:form.elements.name.value.trim(),description:form.elements.description.value,
    mainSummon:form.elements.mainSummon.checked,
    summonType:form.elements.summonType.value,
    entityGrade:Math.max(1,Math.min(10,Math.floor(Number(form.elements.entityGrade.value) || 2))),
    skillIds:[...form.elements.skillIds.selectedOptions].map(option=>option.value),basicAttackDisabled:form.elements.basicAttackDisabled.checked,ownerDiesOnDeath:form.elements.ownerDiesOnDeath.checked,receivedDamagePercent:Number(form.elements.receivedDamagePercent.value),
    commandOnly:form.elements.commandOnly.checked,targetable:form.elements.targetable.checked,collidable:form.elements.collidable.checked,
    icon:form.elements.icon.value.trim(),role:form.elements.role.value,ai:form.elements.ai.value,attackType:form.elements.attackType.value,attackSkillId:form.elements.attackSkillId.value,tags:form.elements.tags.value.split(',').map(s=>s.trim()).filter(Boolean),
    stats:Object.fromEntries(Object.keys(ENTITY_STAT_FIELDS).map(key=>[key,Number(form.elements[key].value)]))};
}

async function saveEntityEditor(event) {
  event.preventDefault();
  const form = document.getElementById('entityEditorForm');
  if(!form.reportValidity()) return;
  const button = form.querySelector('[type="submit"]');
  if(button.disabled) return;
  button.disabled = true;
  try {
    const entity = readEntityEditor();
    const update = form.elements.saveMode.value === 'update';
    const saved = await entityRequest(update ? encodeURIComponent(entityEditorOriginalId) : '',update?'PUT':'POST',entity);
    entitiesJson = [...entitiesJson.filter(e=>e.entityId!==saved.entityId),saved];
    if (entityEditorRow) linkEntityToAction(entityEditorRow,saved.entityId);
    renderExternalResources();
    refreshAllEntityActions();
    closeEntityEditor();
    log('Entity를 저장했습니다.','entity');
  } catch(error) {logError('entity','Entity 저장 실패',error);document.getElementById('entityEditorError').textContent=error.message;}
  finally {button.disabled=false;}
}

function closeEntityEditor() {
  stopEntityPreview();
  document.getElementById('entityEditorModal').classList.add('hidden');
}

function stopEntityPreview() {
  if(entityPreviewFrame != null) cancelAnimationFrame(entityPreviewFrame);
  entityPreviewFrame = null;
}

function startEntityPreview() {
  const form = document.getElementById('entityEditorForm');
  if(!form.reportValidity()) return;
  try { getRecordImageSelection('entities'); }
  catch(error) { document.getElementById('entityEditorError').textContent = error.message; return; }
  stopEntityPreview();
  const entity = readEntityEditor(), preview = document.getElementById('entityPreviewCanvas'), pen = preview.getContext('2d');
  preview.classList.remove('hidden');
  const width = canvas.width || 400, height = canvas.height || 300;
  const owner = {name:'미리보기',side:'player',x:width*.2,y:height*.5,isEntityPreview:true,previewBounds:{width,height}};
  const unit = createSummonedBattleUnit(owner,{...entity.stats,name:entity.name,icon:entity.icon,role:entity.role,ai:entity.ai,attackType:entity.attackType,attackSkillId:entity.attackSkillId ?? '',speed:entity.ai==='stationary'?0:entity.stats.speed});
  unit.x=width*.2;unit.y=height*.5;
  const dummy = createSummonedBattleUnit({...owner,side:'enemy'}, {...entity.stats,name:'훈련 대상',role:'melee',ai:'stationary',hp:100000,atk:0,magic:0,speed:0});
  dummy.x=width*.7;dummy.y=height*.5;
  if (entity.ai === 'stationary') dummy.x = Math.min(width - UNIT_RADIUS, unit.x + getUnitRange(unit) * 0.8);
  const friend = createSummonedBattleUnit(owner,{...entity.stats,name:'치유 대상',role:'melee',ai:'stationary',hp:100000,atk:0,magic:0,speed:0});
  friend.x=width*.45;friend.y=height*.5;friend.hp=100;
  let shots=[],last=performance.now(),accumulator=0;
  document.getElementById('entityPreviewCaption').textContent='저장 전 독립 전투 미리보기 · 원: 공격 사거리 · 실제 전투와 같은 크기/이동/공격 규칙 · 스탯 변경 후 미리보기를 다시 누르세요.';
  const frame = now => {
    accumulator += Math.min(100,now-last);last=now;
    const previousPlayers=playerSquad, previousEnemies=enemySquad, previousProjectiles=projectiles;
    try {
      playerSquad=[unit,friend];enemySquad=[dummy];projectiles=shots;
      while(accumulator>=1000/60){
        accumulator-=1000/60;
        unit.mp=Math.min(unit.maxMp,unit.mp+1);unit.st=Math.min(unit.maxSt,unit.st+1);
        dummy.hp=dummy.maxHp;dummy.alive=true;friend.hp=Math.min(friend.hp,friend.maxHp/2);
        moveUnit(unit,enemySquad);takeAction(unit,playerSquad,enemySquad);updateProjectiles();updateEffects();
      }
      shots=projectiles;
      pen.clearRect(0,0,preview.width,preview.height);
      pen.save();pen.scale(preview.width/width,preview.height/height);
      pen.strokeStyle='#60a5fa';pen.beginPath();pen.arc(unit.x,unit.y,getUnitRange(unit),0,Math.PI*2);pen.stroke();
      for(const [member,color] of [[unit,'#2563eb'],[dummy,'#dc2626'],[friend,'#16a34a']]){
        const portrait=getCachedPortraitImage(member.portrait);
        const radius=portrait?.complete && portrait.naturalWidth>0 ? UNIT_RADIUS*2.6 : UNIT_RADIUS;
        pen.fillStyle=color;pen.beginPath();pen.arc(member.x,member.y,radius,0,Math.PI*2);pen.fill();
        if(portrait?.complete && portrait.naturalWidth>0) pen.drawImage(portrait,member.x-radius,member.y-radius,radius*2,radius*2);
        pen.font='10px sans-serif';pen.fillText(member.name,member.x,member.y-15);
      }
      for(const shot of shots){pen.fillStyle='#f59e0b';pen.fillRect(shot.x,shot.y,3,3);}
      pen.restore();
      pen.fillStyle='#111827';pen.font='14px sans-serif';pen.fillText(`피해 ${Math.round(unit.stats.damage)} / 치유 ${Math.round(unit.stats.heal)} / 시전 ${(unit.castTimer/60).toFixed(1)}초`,10,20);
    } catch(error) {stopEntityPreview();document.getElementById('entityEditorError').textContent=error.message;return;}
    finally {playerSquad=previousPlayers;enemySquad=previousEnemies;projectiles=previousProjectiles;}
    entityPreviewFrame=requestAnimationFrame(frame);
  };
  entityPreviewFrame=requestAnimationFrame(frame);
}
