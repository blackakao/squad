function getUnitTeamBattleRules(unit) {
  const base = {damagePercent:100, healingPercent:100, resourceCostPercent:100, cooldownPercent:100};
  return (unit?.runtimeRuleOverrides ?? []).reduce((rules,override)=>({
    damagePercent:rules.damagePercent * override.damagePercent / 100,
    healingPercent:rules.healingPercent * override.healingPercent / 100,
    resourceCostPercent:rules.resourceCostPercent * override.resourceCostPercent / 100,
    cooldownPercent:rules.cooldownPercent * override.cooldownPercent / 100
  }),{...base});
}

function getCharacterChoiceSkills(characterId, slot) {
  return (characterJson[characterId]?.skillIds ?? []).map(getSkillById).filter(skill => skill?.slot === slot && getSkillChoiceScope(skill)==="battle" && isSkillExecutable(skill));
}

function createSquadFromCharacterIds(ids, side = "player", activeMemberCount = null, skillSelections = {}) {
  const uniqueIds = [...new Set(ids)].filter(id => characterJson[id]).slice(0, MAX_PLAYER_SQUAD);
  const activeLimit = Math.max(1, Math.min(uniqueIds.length || 1, Math.floor(Number(activeMemberCount) || uniqueIds.length || 1)));
  const evaluation = typeof evaluateSynergies === "function" ? evaluateSynergies(uniqueIds.map(id => characterJson[id])) : null;
  return uniqueIds.map((id, index) => {
    const unit = createCharacter(characterJson[id], id, side, evaluation?.modifiers[index]);
    unit.skillSelections = {...(characterJson[id].skillSelections ?? {}), ...(skillSelections[id] ?? {})};
    for(const skillId of characterJson[id].skillIds ?? []) if(getSkillChoiceScope(getSkillById(skillId))==="character" && isChoiceSkill(getSkillById(skillId))) {
      const saved=characterJson[id].skillSelections?.[skillId];
      if(saved===undefined) delete unit.skillSelections[skillId];else unit.skillSelections[skillId]=structuredClone(saved);
    }
    unit.synergySources = evaluation?.sources[index] || [];
    unit.startsInReserve = index >= activeLimit;
    unit.squadActiveLimit = activeLimit;
    unit.reserveOrder = index;
    return unit;
  });
}

function getSelectedBattleCharacterIds() {
  if (battleMode === 'duel') return getDuelCharacterIds('player');
  return [...selectedBattleCharacterIds].slice(0, MAX_PLAYER_SQUAD);
}

function rebuildPlayerSquadFromSelection() {
  playerSquad = battleMode === 'duel' ? createDuelSquad('player')
    : createSquadFromCharacterIds(getSelectedBattleCharacterIds(), "player", null, selectedPreBattleSkillChoices);
}

function renderBattleSelectionSynergies(members) {
  // Monsters do not receive the character-composition synergy modifiers.
  const characters = members.filter(member => characterJson.includes(member));
  const active = evaluateSynergies(characters).states.filter(state => state.active.length);
  return `<div class="battle-selection-synergies" aria-label="활성 시너지">
    <div class="battle-selection-synergy-icons">${active.map(state => {
      const label = `${state.definition.name} · ${state.count}명`;
      const icon = recordImagePath(state.definition.icon);
      return `<span class="battle-selection-synergy-icon" tabindex="0" role="img" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}">${icon ? `<img src="${escapeHtml(icon)}" alt="" onerror="this.replaceWith(document.createTextNode('□'))">` : '□'}</span>`;
    }).join('') || '<span class="empty-text">활성 시너지 없음</span>'}</div>
    <div class="battle-selection-synergy-stats">${active.map(state => `<div><strong>${escapeHtml(state.definition.name)}</strong>: ${escapeHtml(synergyEffectsText(state.active.flatMap(tier => tier.effects)))}</div>`).join('') || '적용 능력치 없음'}</div>
  </div>`;
}

function renderBattleMemberList(title, members, emptyText = "선택 없음") {
  const characters = members.filter(member => characterJson.includes(member));
  const evaluation = evaluateSynergies(characters);
  const displayMembers = members.map(member => {
    const index = characters.indexOf(member);
    return index < 0 ? member : applyCharacterStatAbilities({...member, runtimeSynergyModifiers:evaluation.modifiers[index]});
  });
  return `
    <section class="battle-selection-section">
      <div class="battle-selection-section-title">${escapeHtml(title)} <span>${members.length}명</span></div>
      ${members.length ? `
        <table class="battle-selection-table">
          <thead>
            <tr>
              <th>이름</th>
              <th>계열</th>
              <th>HP</th>
              <th>공격</th>
              <th>방어</th>
            </tr>
          </thead>
          <tbody>
            ${displayMembers.map(member => `
              <tr>
                <td>${escapeHtml(member.name ?? member.label ?? "")}</td>
                <td>${renderCategoryIcon("role", normalizeRole(member.role), getRoleLabel(member.role))}</td>
                <td>${Math.floor(Number(member.hp) || Number(member.maxHp) || 0)}</td>
                <td>${Number(member.atk) || 0} / ${Number(member.magic) || 0}</td>
                <td>${Number(member.defense) || 0} / ${Number(member.resistance) || 0}</td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      ` : `<div class="empty-text">${escapeHtml(emptyText)}</div>`}
      ${renderBattleSelectionSynergies(members)}
    </section>
  `;
}

function renderBattleSelectionSummary() {
  if (!battleSelectionSummaryEl) {
    return;
  }
  if (battleMode === 'duel') {
    battleSelectionSummaryEl.innerHTML = `${renderDuelSkillChoices()}<p>각 진영 1~10명. 캐릭터를 다시 누르면 제외되며, 몬스터는 여러 마리 추가할 수 있습니다.</p><div class="battle-selection-grid">${['player','enemy'].map(side => renderBattleMemberList(side === 'player' ? '아군' : '상대', [...getDuelCharacterIds(side).map(id=>characterJson[id]),...duelMonsterIds[side].map(id=>({...monsterJson[id],name:monsterJson[id]?.label ?? '삭제된 몬스터',role:monsterJson[id]?.role}))], '참전자를 선택해주세요.')).join('')}</div>`;
    return;
  }

  battleSelectionSummaryEl.innerHTML = renderBattleMemberList('아군', playerSquad)
    + renderBattleMemberList('상대', enemySquad) + renderPreBattleSkillChoices();
}

function renderPreBattleSkillChoices() {
  const rows = getSelectedBattleCharacterIds().flatMap(characterId => getCharacterChoiceSkills(characterId, "choice_prebattle").map(skill => ({characterId,skill})));
  const runeRows=getSelectedBattleCharacterIds().map(id=>typeof renderRuneChoices === "function" ? renderRuneChoices(id,selectedPreBattleSkillChoices[id],"prebattle") : "").join("");
  if (!rows.length && !runeRows) return "";
  return `<section class="battle-selection-section"><div class="battle-selection-section-title">전투 직전 선택 스킬 <span>${rows.length}개</span></div>
    <div class="battle-skill-choice-list">${rows.map(({characterId,skill}) => {
      const choice = getAvailableSkillChoice(skill,characterJson[characterId]?.skillIds);
      const selected = getChoiceSkillOption(skill, selectedPreBattleSkillChoices[characterId]?.[skill.id] ?? characterJson[characterId]?.skillSelections?.[skill.id],characterJson[characterId]?.skillIds)?.id;
      return `<label class="battle-skill-choice-row"><span>${escapeHtml(characterJson[characterId].name)} · ${escapeHtml(skill.name)}</span><select onchange="setPreBattleSkillChoice(${characterId},'${escapeHtml(skill.id)}',this.value)">${choice.options.map(option =>
        `<option value="${escapeHtml(option.id)}" ${option.id === selected ? "selected" : ""}>${escapeHtml(option.label)}</option>`).join("")}</select></label>`;
    }).join("")}${runeRows}</div></section>`;
}

function setPreBattleSkillChoice(characterId, skillId, optionId) {
  selectedPreBattleSkillChoices[characterId] ??= {};
  selectedPreBattleSkillChoices[characterId][skillId] = optionId;
  rebuildPlayerSquadFromSelection();
}

function renderBattleEnemyControls() {
  if (!enemyButtonsEl) {
    return;
  }
  const duel = battleMode === 'duel';
  document.getElementById('battleGroupSelection')?.classList.toggle('hidden',duel);
  document.getElementById('battleDuelPlayer')?.classList.toggle('hidden',!duel);
  if (duel) {
    document.getElementById('battleDuelPlayer').innerHTML = renderDuelPicker('player');
    enemyControlTitleEl.innerText = '상대 진영';
    enemyStatusTitleEl.innerText = '상대 캐릭터 상태';
    enemyButtonsEl.innerHTML = renderDuelPicker('enemy');
    renderBattleSelectionSummary();
    return;
  }

  enemyControlTitleEl.innerText = "적 추가";
  enemyStatusTitleEl.innerText = "적 상태";
  if (typeof refreshMonsterUI === "function") refreshMonsterUI();
}

function getDuelCharacterIds(side) {
  return duelCharacterIds[side].filter(id=>Number.isInteger(id) && characterJson[id]);
}

function createDuelSquad(side) {
  const ids = getDuelCharacterIds(side);
  const squad=createSquadFromCharacterIds(ids,side,null,duelSkillChoices[side]);
  for (const index of duelMonsterIds[side]) {
    const unit=createEnemy(index);
    if (!unit) continue;
    Object.assign(unit,{side,id:`${side}-monster-${squad.length}`,name:`${monsterJson[index].label}-${squad.length+1}`});
    squad.push(unit);
  }
  squad.forEach(unit=>{unit.squadActiveLimit=squad.length;unit.startsInReserve=false;});
  return squad;
}

const duelRoleFilters = {player:'',enemy:''};

function filterDuelCharacters(side, role) {
  duelRoleFilters[side] = role;
  const list = document.getElementById(`duel-${side}`);
  list.previousElementSibling.querySelectorAll('[data-role-filter]').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.roleFilter === role));
  });
  list.querySelectorAll('[data-character-id]').forEach(button => {
    button.hidden = Boolean(role && normalizeRole(characterJson[button.dataset.characterId].role) !== role);
  });
}

function renderDuelPicker(side) {
  const label = side === 'player' ? '아군 캐릭터' : '상대 캐릭터';
  const active = duelRoleFilters[side];
  const filters = ['', ...Object.keys(ROLE_LABELS)].map(role => {
    const name = role ? getRoleLabel(role) : '전체';
    const icon = role ? renderCategoryIcon('role',role,name) : name;
    return `<button type="button" data-role-filter="${role}" aria-pressed="${active === role}" title="${name}" aria-label="${name}" onclick="filterDuelCharacters('${side}','${role}')">${icon}</button>`;
  }).join('');
  return `<div class="duel-role-filters" role="group" aria-label="${label} 계열 필터">${filters}</div>
    <div id="duel-${side}" class="duel-character-buttons" role="group" aria-label="${label} 선택">${characterEntriesByName().map(([id,character])=>{
    const selected = getDuelCharacterIds(side).includes(id);
    return `<button type="button" class="duel-character-button ${selected ? 'selected' : ''}" data-character-id="${id}" ${active && normalizeRole(character.role) !== active ? "hidden" : ""} aria-pressed="${selected}" onclick="selectDuelCharacter('${side}',${id})">${renderBattleCharacterButtonContent(character)}</button>`;
  }).join('') || '<p class="empty-text">등록된 캐릭터가 없습니다.</p>'}</div><hr><h4>몬스터 추가</h4><div>${monsterJson.map((monster,id)=>`<button type="button" onclick="selectDuelMonster('${side}',${id})">+ ${escapeHtml(monster.label)}</button>`).join('')}</div><div>${duelMonsterIds[side].map((id,index)=>`<button type="button" onclick="selectDuelMonster('${side}',${id},${index})">${escapeHtml(monsterJson[id]?.label ?? '삭제된 몬스터')} ×</button>`).join('')}</div>`;
}

function selectDuelCharacter(side,value) {
  if (isBattleRunning || battleMode !== 'duel' || !['player','enemy'].includes(side)) return;
  const id = value === '' ? '' : Number(value);
  if (!Number.isInteger(id) || !characterJson[id]) return;
  const selectedIds=getDuelCharacterIds(side);
  if (!selectedIds.includes(id) && selectedIds.length+duelMonsterIds[side].length>=10) {alert('각 진영은 몬스터 포함 최대 10명입니다.');return;}
  duelCharacterIds[side] = selectedIds.includes(id) ? selectedIds.filter(value=>value!==id) : [...selectedIds,id];
  document.querySelectorAll(`#duel-${side} [data-character-id]`).forEach(button => {
    const selected = duelCharacterIds[side].includes(Number(button.dataset.characterId));
    button.classList.toggle('selected', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
  if (!duelCharacterIds[side].includes(id)) delete duelSkillChoices[side][id];
  playerSquad = createDuelSquad('player');
  enemySquad = createDuelSquad('enemy');
  renderBattleSelectionSummary();
  updateStatusUI();
}

function renderDuelSkillChoices() {
  return ['player','enemy'].map(side=>getDuelCharacterIds(side).map(id=>{
    const skills = ['choice_team','choice_prebattle'].flatMap(slot=>getCharacterChoiceSkills(id,slot));
    const runeRows=typeof renderRuneChoices === 'function' ? renderRuneChoices(id,duelSkillChoices[side][id],side) : '';
    if (!skills.length && !runeRows) return '';
    return `<section class="battle-selection-section"><h5>${side==='player' ? '아군' : '상대'} 선택 스킬</h5>${skills.map(skill=>{
      const selected=getChoiceSkillOption(skill,duelSkillChoices[side][id]?.[skill.id] ?? characterJson[id]?.skillSelections?.[skill.id],characterJson[id]?.skillIds)?.id;
      return `<label class="battle-skill-choice-row">${escapeHtml(characterJson[id].name)} · ${escapeHtml(skill.name)}<select onchange="setDuelSkillChoice('${side}',${id},'${escapeHtml(skill.id)}',this.value)">${getAvailableSkillChoice(skill,characterJson[id]?.skillIds).options.map(option=>`<option value="${escapeHtml(option.id)}" ${selected===option.id?'selected':''}>${escapeHtml(option.label)}</option>`).join('')}</select></label>`;
    }).join('')}${runeRows}</section>`;
  }).join('')).join('');
}

function setDuelSkillChoice(side,id,skillId,optionId) {
  if (isBattleRunning || !['player','enemy'].includes(side)) return;
  duelSkillChoices[side][id] ??= {};
  duelSkillChoices[side][id][skillId]=optionId;
  playerSquad=createDuelSquad('player');
  enemySquad=createDuelSquad('enemy');
}

function randomizeBattleCharacters(count) {
  if (isBattleRunning || battleMode !== 'duel' || ![3,5,10].includes(count)) return;
  if (characterJson.length < count) {
    alert(`랜덤 ${count}명 조합에는 등록된 캐릭터가 ${count}명 이상 필요합니다.`);
    return;
  }
  for (const side of ['player','enemy']) {
    const ids=characterJson.map((_,id)=>id);
    for (let i=ids.length-1;i>0;i--) {
      const j=Math.floor(Math.random()*(i+1));
      [ids[i],ids[j]]=[ids[j],ids[i]];
    }
    duelRoleFilters[side]='';
    duelCharacterIds[side]=ids.slice(0,count);
    duelMonsterIds[side]=[];
    duelSkillChoices[side]={};
  }
  playerSquad=createDuelSquad('player');
  enemySquad=createDuelSquad('enemy');
  renderBattleEnemyControls();
  updateStatusUI();
}

function selectDuelMonster(side,id,removeIndex=null) {
  if(isBattleRunning || battleMode!=='duel' || !['player','enemy'].includes(side)) return;
  if(removeIndex!==null) duelMonsterIds[side].splice(removeIndex,1);
  else {
    if(!monsterJson[id]) return;
    if(getDuelCharacterIds(side).length+duelMonsterIds[side].length>=10) {alert('각 진영은 몬스터 포함 최대 10명입니다.');return;}
    duelMonsterIds[side].push(id);
  }
  playerSquad=createDuelSquad('player');enemySquad=createDuelSquad('enemy');
  renderBattleEnemyControls();updateStatusUI();
}
