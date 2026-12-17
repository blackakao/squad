// Rune definitions are independent of classes; effects reuse ordinary skill actions.
let runesJson = [];
let battleRunes = [];
let battleRuneCatalog = null;
const RUNE_EFFECT_TYPES = ["deal_damage","heal","drain_resource","add_buff","add_state","delete_buff","delete_state","interrupt"];

function normalizeRune(definition) {
  return {family:["myth","apocalypse"].includes(definition.family) ? definition.family : "",id:String(definition.id ?? "").trim(),name:String(definition.name ?? "").trim(),
    icon:recordImagePath(definition.icon),radius:Number(definition.radius),interval:Number(definition.interval),
    installationSide:definition.installationSide === "enemy" ? "enemy" : "ally",
    color:/^#[0-9a-f]{6}$/i.test(definition.color ?? "") ? definition.color : "#a78bfa",
    effectSkillId:String(definition.effectSkillId ?? "").trim()};
}

function isRuneDefinitionValid(rune) {
  return /^[a-z0-9_-]{1,80}$/.test(rune.id) && rune.name && Number.isFinite(rune.radius) && rune.radius>=.001 && rune.radius<=100000
    && Number.isFinite(rune.interval) && rune.interval>=1/60 && rune.interval<=100000 && rune.effectSkillId;
}

function getRuneEffectSkill(rune) {
  const skill=getSkillById(rune.effectSkillId);
  return skill && ["active","basic"].includes(skill.slot) && isSkillExecutable(skill)
    && skill.actions.every(action=>RUNE_EFFECT_TYPES.includes(action.type) && ["ally","enemy","self"].includes(action.target)) ? skill : null;
}

async function loadRuneJson() {
  runesJson=(await loadJsonFile("runes")).map(normalizeRune).filter(isRuneDefinitionValid);
}

function getRuneLoadout(unit,passive,catalog=runesJson) {
  const count=Math.max(1,Math.min(10,Math.floor(Number(passive.passiveTrigger?.runeCount) || 3)+getSelectedSkillModifiers(unit,passive).reduce((sum,m)=>sum+m.runeCountAdd,0)));
  const selected=unit.skillSelections?.[passive.id];
  const requested=Array.isArray(selected) ? selected : [];
  const defaults=Array.isArray(passive.passiveTrigger?.defaultRuneIds) ? passive.passiveTrigger.defaultRuneIds : [];
  const valid=new Set(catalog.map(rune=>rune.id));
  return [...new Set([...requested,...defaults,...catalog.map(rune=>rune.id)].filter(id=>valid.has(id)))].slice(0,count);
}

function resetBattleRunes() {
  battleRunes=[];
  battleRuneCatalog=runesJson.map(rune=>({...structuredClone(rune),effectSkill:structuredClone(getRuneEffectSkill(rune))}));
}

function installRuneLoadout(owner,passive) {
  if (!owner.alive || owner.isEntityPreview) return;
  battleRuneCatalog ??= runesJson.map(rune=>({...structuredClone(rune),effectSkill:structuredClone(getRuneEffectSkill(rune))}));
  const ids=getRuneLoadout(owner,passive,battleRuneCatalog);
  const families=ids.map(id=>battleRuneCatalog.find(rune=>rune.id===id)?.family);
  const uniform=families.length>0 && families[0] && families.every(family=>family===families[0]);
  const reduction=uniform ? getSelectedSkillModifiers(owner,passive).reduce((sum,m)=>sum+m.unifiedRuneIntervalReduction,0) : 0;
  for (const id of ids) {
    if (battleRunes.some(rune=>rune.owner === owner && rune.loadoutSkillId === passive.id && rune.definition.id === id)) continue;
    const definition=battleRuneCatalog.find(rune=>rune.id === id);
    if (!definition?.effectSkill) continue;
    const installed=structuredClone(definition);installed.interval=Math.max(1/BASE_ATTACK_COOLDOWN,installed.interval-reduction);
    battleRunes.push({owner,loadoutSkillId:passive.id,definition:installed,x:null,y:null,
      nextTick:Math.max(1,Math.ceil(installed.interval*BASE_ATTACK_COOLDOWN))});
  }
  placePendingRunes();
}

function placePendingRunes() {
  for (const rune of battleRunes.filter(rune=>rune.x === null)) {
    const owner=rune.owner,own=owner.side === "enemy" ? enemySquad : playerSquad;
    const other=owner.side === "enemy" ? playerSquad : enemySquad;
    const candidates=getActiveBattleEntities(rune.definition.installationSide === "enemy" ? other : own);
    const target=rune.definition.installationSide === "ally" && candidates.includes(owner) ? owner
      : candidates.sort((a,b)=>distance(owner,a)-distance(owner,b))[0];
    if (!target) continue;
    rune.x=target.x;rune.y=target.y;
    publishBattleEvents([{type:"rune_install",source:owner,target,skill:{id:rune.loadoutSkillId,name:rune.definition.name}}]);
  }
}

function advanceOwnedRunes(owner,seconds) {
  const ticks=Math.max(0,Number(seconds)*BASE_ATTACK_COOLDOWN);
  for (const rune of battleRunes.filter(rune=>rune.owner === owner && rune.x !== null)) rune.nextTick=Math.max(0,rune.nextTick-ticks);
}

function updateBattleRunes() {
  placePendingRunes();
  for (const rune of [...battleRunes]) {
    if (rune.x === null || rune.owner.channelAction?.skill?.runeChannel?.suspendTimers || --rune.nextTick>0) continue;
    rune.nextTick=Math.max(1,Math.ceil(rune.definition.interval*BASE_ATTACK_COOLDOWN));
    pulseBattleRune(rune);
  }
}

function drawBattleRunes() {
  for (const rune of battleRunes.filter(rune=>rune.x !== null)) {
    ctx.save();ctx.strokeStyle=rune.definition.color;ctx.fillStyle=rune.definition.color;ctx.globalAlpha=.08;
    ctx.beginPath();ctx.arc(rune.x,rune.y,rune.definition.radius*ATTACK_RANGE_UNIT,0,Math.PI*2);ctx.fill();ctx.globalAlpha=.65;ctx.stroke();
    ctx.globalAlpha=1;ctx.font="18px sans-serif";ctx.textAlign="center";ctx.fillText("◇",rune.x,rune.y);
    ctx.font="11px sans-serif";ctx.fillText(`${rune.definition.name} · ${(Math.max(0,rune.nextTick)/BASE_ATTACK_COOLDOWN).toFixed(1)}초`,rune.x,rune.y-15);ctx.restore();
  }
}

function renderRuneChoices(characterId,selections,scope) {
  const character=characterJson[characterId];
  const passives=(character?.skillIds ?? []).map(getSkillById).filter(skill=>skill?.slot === "passive" && skill.passiveTrigger?.runeCount>0);
  return passives.map(passive=>{
    const ids=getRuneLoadout({...character,skillSelections:selections},passive);
    return `<fieldset class="rune-choice-panel"><legend>룬 선택 · ${escapeHtml(character.name)} (${ids.length}개)</legend><p>전투 진입 시 설치할 서로 다른 룬을 고르세요.</p>${ids.map((selected,index)=>
      `<label>룬 ${index+1}<select onchange="setRuneChoice('${scope}',${characterId},'${escapeHtml(passive.id)}',${index},this.value)">${runesJson.map(rune=>`<option value="${escapeHtml(rune.id)}" ${selected === rune.id ? "selected" : ""} ${ids.includes(rune.id) && rune.id !== selected ? "disabled" : ""}>${escapeHtml(rune.name)} · ${rune.family === "myth" ? "신화룬" : rune.family === "apocalypse" ? "종말룬" : "기타"}</option>`).join("")}</select></label>`).join("")}</fieldset>`;
  }).join("");
}

function setRuneChoice(scope,id,skillId,index,runeId) {
  if (isBattleRunning) return;
  const store=scope === "prebattle" ? selectedPreBattleSkillChoices : duelSkillChoices[scope];
  if (!store) return;
  const passive=getSkillById(skillId),ids=getRuneLoadout({...characterJson[id],skillSelections:store[id]},passive);
  if (!runesJson.some(rune=>rune.id === runeId) || ids.some((value,i)=>i !== index && value === runeId)) return;
  ids[index]=runeId;store[id] ??= {};store[id][skillId]=ids;
  if (scope === "prebattle") rebuildPlayerSquadFromSelection();
  else {playerSquad=createDuelSquad("player");enemySquad=createDuelSquad("enemy");renderBattleSelectionSummary();}
}

function renderRunePage() {
  const list=document.getElementById("runeList");
  list.innerHTML=runesJson.map((rune,index)=>`<tr tabindex="0" role="button" aria-label="${escapeHtml(rune.name)} 편집" onclick="editRune(${index})" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();editRune(${index});}"><td>${renderRecordImageName(rune)} · ${rune.family === "myth" ? "신화룬" : rune.family === "apocalypse" ? "종말룬" : "기타"}</td><td>${rune.radius}m</td><td>${rune.interval}초</td><td>${rune.installationSide === "enemy" ? "적" : "아군"}</td><td>${escapeHtml(getSkillDescription(getSkillById(rune.effectSkillId) ?? {actions:[]}) || '')}<br>${escapeHtml((getSkillById(rune.effectSkillId)?.actions ?? []).map(formatActionSummary).join(' · '))}</td></tr>`).join("");
  const select=document.getElementById("runeEffectSkill");const selected=select.value;
  select.innerHTML=skillsJson.filter(skill=>getRuneEffectSkill({effectSkillId:skill.id})).map(skill=>`<option value="${escapeHtml(skill.id)}">${escapeHtml(skill.name)}</option>`).join("");
  if ([...select.options].some(option=>option.value === selected)) select.value=selected;
}

function editRune(index=-1) {
  const form=document.getElementById("runeForm");form.reset();form.elements.editIndex.value=index;
  const rune=runesJson[index];
  if (rune) for (const key of ["id","name","radius","interval","installationSide","family","color","effectSkillId"]) form.elements[key].value=rune[key];
  form.elements.id.readOnly=Boolean(rune);
  openRecordImageEditor('runes',rune?.icon || '');
  renderRuneEffectDetails();
  document.getElementById('runeModal').showModal();
}

function renderRuneEffectDetails() {
  const skill=getSkillById(document.getElementById('runeEffectSkill').value);
  const fields=skill ? getSkillNumberFields(skill).filter(field=>field.path[0]==='actions') : [];
  document.getElementById('runeEffectDetails').innerHTML=skill ? `<label>효과 설명<textarea id="runeDescription" rows="3">${escapeHtml(skill.description || '')}</textarea></label>${skill.actions.map(action=>`<p>${escapeHtml(formatActionSummary(action))}</p>`).join('')}<div class="skill-number-grid">${fields.map(field=>`<label>${escapeHtml(field.label)}<input type="number" required step="${field.step}" ${field.min!==null ? `min="${field.min}"` : ''} data-rune-path="${escapeHtml(JSON.stringify(field.path))}" value="${field.value}"></label>`).join('')}</div><small>연결 효과를 공유하는 모든 룬에 적용됩니다. 룬 설정과 함께 저장됩니다.</small>` : '효과 스킬 없음';
}

function editRuneEffect() {
  const index=skillsJson.findIndex(skill=>skill.id===document.getElementById('runeEffectSkill').value);
  if(index>=0) openSkillModal(index);
}

async function saveRune(event) {
  event.preventDefault();const form=event.target;if (!form.reportValidity()) return;
  const rune=normalizeRune(Object.fromEntries(new FormData(form))),index=Number(form.elements.editIndex.value);
  try { rune.icon=getRecordImageSelection('runes'); } catch(error) {alert(error.message);return;}
  if (!isRuneDefinitionValid(rune) || !getRuneEffectSkill(rune)) {alert("룬 설정과 발동효과 스킬을 확인해주세요.");return;}
  if (runesJson.some((entry,i)=>entry.id === rune.id && i !== index)) {alert("이미 사용 중인 룬 ID입니다.");return;}
  const next=runesJson.map(entry=>({...entry}));if (index>=0) next[index]=rune;else next.push(rune);
  const button=form.querySelector('[type="submit"]');button.disabled=true;
  try {
    const skillIndex=skillsJson.findIndex(skill=>skill.id===rune.effectSkillId);
    const changed=structuredClone(skillsJson[skillIndex]);
    changed.description=document.getElementById('runeDescription').value.trim();
    for(const input of form.querySelectorAll('[data-rune-path]')) {
      const path=JSON.parse(input.dataset.runePath);let target=changed;
      for(const key of path.slice(0,-1)) target=target[key];
      target[path.at(-1)]=Number(input.value);
    }
    if(!isSkillExecutable(changed)) throw new Error('효과 수치 조합을 확인해주세요.');
    const updated=skillsJson.map((skill,i)=>i===skillIndex ? changed : skill);
    await saveJsonFile('skills',updated);skillsJson=updated;invalidateSkillIdIndex();
    await saveJsonFile("runes",next);runesJson=next;renderRunePage();renderSkillPage();document.getElementById('runeModal').close();
  }
  catch(error){logError("runes","룬 저장 실패",error);alert("룬 저장에 실패했습니다.");}
  finally {button.disabled=false;}
}


function getOwnedBattleRunes(owner) {
  return battleRunes.filter(rune=>rune.owner===owner && rune.x!==null);
}

function pulseOwnedRunes(owner) {
  for (const rune of getOwnedBattleRunes(owner)) pulseBattleRune(rune);
}

function resetOwnedRuneTimers(owner) {
  for (const rune of battleRunes.filter(rune=>rune.owner===owner)) rune.nextTick=Math.max(1,Math.ceil(rune.definition.interval*BASE_ATTACK_COOLDOWN));
}

function pulseBattleRune(rune) {
    const skill={...rune.definition.effectSkill,triggered:true};
    const executions=new Map();
    for (const action of skill.actions) {
      const own=rune.owner.side === "enemy" ? enemySquad : playerSquad;
      const other=rune.owner.side === "enemy" ? playerSquad : enemySquad;
      const pool=action.target === "self" ? [rune.owner] : action.target === "enemy" ? other : own;
      let targets=getActiveBattleEntities(pool).filter(unit=>distance(rune,unit)<=rune.definition.radius*ATTACK_RANGE_UNIT
        && isActionTargetEligible(rune.owner,unit,action,skill));
      targets.sort((a,b)=>distance(rune,a)-distance(rune,b));
      if (action.maxTargets>0) targets=targets.slice(0,action.maxTargets);
      for (const target of targets) {
        if (!executions.has(target)) executions.set(target,createSkillExecutionContext());
        applySkillAction(rune.owner,target,{...action,
          area:0,chainCount:0,splashPercent:0,splashRadius:0,battlefieldArea:false,originEntityId:"",_origin:undefined,periodic:true},skill,executions.get(target));
      }
    }
    publishBattleEvents([{type:"rune_tick",source:rune.owner,skill:{id:rune.loadoutSkillId,name:rune.definition.name}}]);
}
