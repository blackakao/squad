// Browser-only skill editor presentation helpers.
// Loaded after skill.js; not needed by headless battle simulation.
function renderSkillClassIdentity(skill) {
  const className = inferSkillClassName(skill) || "미지정";
  const character = Array.isArray(characterJson) ? characterJson.find(item => String(item?.name ?? "").trim() === className) : null;
  const icon = character?.portrait ? renderPortraitCell(character.portrait, className) : `<span class="skill-class-placeholder">${escapeHtml(className === "공용" ? "공" : className.slice(0, 1) || "?")}</span>`;
  return `<span class="skill-class-identity">${icon}<span>${escapeHtml(className)}</span></span>`;
}

// Display-only links for effects implemented outside targetSkillIds.
const OPTIONAL_SUMMARY_TARGETS = {
  skill_class_viking_dried_herring:"skill_class_viking_giant",
  skill_class_soul_reaper_inclusive_soul:"skill_class_soul_reaper_share",
  skill_class_forbidden_perfect_match:"skill_class_forbidden_combine"
};

const OPTIONAL_SUMMARY_LABELS = {
  skill_class_tamer_legion:"대상: 야수",
  skill_class_tamer_one_body:"대상: 합체",
  skill_class_engineer_artillery_king:"대상: 16미리 무반동포",
  skill_class_demon_minion_horde:"대상: 졸개무리",
  skill_class_mimic_frugal:"대상: 복제",
  skill_class_mimic_wide:"대상: 복제",
  skill_class_mimic_talkative:"대상: 복제",
  skill_class_mimic_efficient:"대상: 복제",
  skill_class_magic_hunter_resource_recycling:"자원 회복",
  skill_class_forbidden_thanks:"자원 회복",
  skill_class_forbidden_bystander:"자원 회복",
  skill_class_fairy_hunter_poison_cycle:"자원 회복",
  skill_class_fairy_hunter_bleed_value:"자원 회복",
  skill_class_admiral_rotten_wine:"자원 회복"
};

function getOptionalSkillSummary(skill) {
  if (Object.hasOwn(OPTIONAL_SUMMARY_LABELS,skill.id)) return OPTIONAL_SUMMARY_LABELS[skill.id];
  const modifier=skill.selectionModifier;
  const targetIds=modifier?.targetSkillIds?.length ? modifier.targetSkillIds : [OPTIONAL_SUMMARY_TARGETS[skill.id]];
  const names=targetIds.map(getSkillById).filter(Boolean).map(getSkillShortName);
  if (names.length) return "대상: "+names.join(", ");
  if (modifier?.statEffects?.length || modifier?.mimicModifier?.healingPercent ||
      modifier?.companion?.attackAdd || modifier?.companion?.attackPercent>100 ||
      modifier?.summonModifiers?.some(row=>row.hpAdd || row.atkAdd || row.attackIntervalAdd || row.focusAttackPercent || row.movementBasePercent<100) ||
      ["skill_class_soul_reaper_battle_maniac","skill_class_fairy_hunter_absolute_value"].includes(skill.id)) return "능력치";
  return "";
}

function formatSkillValueSummary(skill) {
  if (skill?.slot === "optional") {
    const summary=getOptionalSkillSummary(skill);
    if (summary) return `<span class="skill-value-summary">${escapeHtml(summary)}</span>`;
  }
  if (skill.tuning) {
    const summary=Object.entries(skill.tuning).map(([key,value])=>SKILL_TUNING[skill.id][key][1]+": "+value);
    return '<span class="skill-value-summary">'+escapeHtml(summary.join(" · "))+'</span>';
  }
  if (skill?.lethalActivation) return `<span class="skill-value-summary">전투 ${ULTIMATE_UNLOCK_SECONDS}초 이후 치명 피해 시 자동 시전 / 전투당 1회</span>`;
  if (skill?.weaponControl) return `<span class="skill-value-summary">검 최대 ${skill.weaponControl.maxWeapons}자루 / 검마다 ${skill.weaponControl.basicPercent}% / 공격당 MP ${skill.weaponControl.attackMpCost}</span>`;
  if (skill?.weaponCommand) return `<span class="skill-value-summary">${escapeHtml(skill.description || "현재 사용 가능한 검으로 명령 수행")}</span>`;
  if (skill?.independentAttackSkillId) return `<span class="skill-value-summary">독립 발사: ${escapeHtml(getSkillById(skill.independentAttackSkillId)?.name ?? skill.independentAttackSkillId)}</span>`;
  if (skill?.basicAttackSkillId) return `<span class="skill-value-summary">기본 공격 교체: ${escapeHtml(getSkillById(skill.basicAttackSkillId)?.name ?? skill.basicAttackSkillId)}</span>`;
  if (skill?.barrageSkillId) return `<span class="skill-value-summary">모든 적에게 ${escapeHtml(getSkillById(skill.barrageSkillId)?.name ?? skill.barrageSkillId)} / 시전 ${skill.castTime}초 / 전투당 1회</span>`;
  if (skill?.singleTargetMark) return `<span class="skill-value-summary">시전자별 징벌대상 1체 / 실제 피해 ${skill.singleTargetMark.bonusPercent}% 추가 마법 피해</span>`;
  if (skill?.basicAttackCycle) return `<span class="skill-value-summary">일반 공격 ${skill.basicAttackCycle.every}회마다 공격력 ${skill.basicAttackCycle.coefficientPercent}%</span>`;
  if (skill?.instantCastHpPerTenth>0) return `<span class="skill-value-summary"><span><strong>광속시전</strong> 모든 시전 0초</span><span>보정 후 줄인 0.1초당 HP ${skill.instantCastHpPerTenth}</span></span>`;
  if (skill?.slot === "optional") {
    const targets=(skill.selectionModifier?.targetSkillIds ?? []).map(id=>getSkillById(id)).filter(Boolean).map(getSkillShortName);
    return `<span class="skill-value-summary"><span><strong>선택 스킬</strong> 캐릭터별 최대 3개</span><span><strong>대상</strong> ${escapeHtml(targets.join(", ") || "장착 스킬")}</span></span>`;
  }
  if (isChoiceSkill(skill)) {
    const choice = normalizeSkillChoice(skill.choice);
    const selected = getChoiceSkillOption(skill);
    return `<span class="skill-value-summary"><span><strong>선택지</strong> ${choice.options.length}개</span><span><strong>기본</strong> ${escapeHtml(selected?.label ?? "미설정")}</span></span>`;
  }
  const costs = formatResourceCostsSummary(skill.resourceCosts ?? normalizeSkillResourceCosts(skill)) || "소모 없음";
  const coefficients = (skill.actions ?? []).flatMap(action => action.coefficients ?? []).map(formatCoefficientSummary);
  const coefficientText = coefficients.length ? [...new Set(coefficients)].slice(0, 3).join(" + ") + (coefficients.length > 3 ? ` 외 ${coefficients.length - 3}개` : "") : "계수 없음";
  const castTime = skill.castTime == null ? "유닛 기준" : Number(skill.castTime) === 0 ? "즉시" : `${skill.castTime}초`;
  const combo=normalizeSkillCombo(skill.combo);
  const cooldownText=combo ? `연계 ${combo.stepCooldown}초 · 전체 ${skill.cooldown ?? 0}초` : `${skill.cooldown ?? 0}초`;
  return `<span class="skill-value-summary"><span><strong>소모</strong> ${escapeHtml(costs)}</span><span><strong>계수</strong> ${escapeHtml(coefficientText)}</span><span><strong>대기</strong> ${escapeHtml(cooldownText)} · <strong>시전</strong> ${escapeHtml(castTime)}</span></span>`;
}


// Skill management page, modal, and choice form UI.
function renderSkillPage() {
  if (!skillTableBodyEl) {
    return;
  }

  const classFilter = document.getElementById("skillClassFilter");
  const classOptions = ["all", ...getAssignableSkillClassNames()];
  const selectedClass = classOptions.includes(classFilter?.value) ? classFilter.value : "all";
  if (classFilter) {
    const options = classOptions;
    classFilter.innerHTML = options.map(value => `<option value="${escapeHtml(value)}" ${value === selectedClass ? "selected" : ""}>${value === "all" ? "전체 클래스" : escapeHtml(value)}</option>`).join("");
  }
  const query = String(document.getElementById("skillSearch")?.value ?? "").trim().toLocaleLowerCase("ko");
  const slotFilter = document.getElementById("skillSlotFilter")?.value ?? "all";
  const rows = skillsJson.map((skill, index) => ({ skill, index })).filter(({skill}) =>
    (selectedClass === "all" || inferSkillClassName(skill) === selectedClass)
    && (slotFilter === "all" || skill.slot === slotFilter)
    && (!query || `${skill.name} ${getSkillDescription(skill)}`.toLocaleLowerCase("ko").includes(query)));
  skillTableBodyEl.innerHTML = rows.map(({skill, index}) => `
    <tr class="skill-table-row" tabindex="0" role="button" aria-label="${escapeHtml(skill.name)} 수정" onclick="openSkillModal(${index})" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();openSkillModal(${index});}">
      <td>${renderRecordImageName(skill)}</td>
      <td>${renderSkillClassIdentity(skill)}</td>
      <td>${renderCategoryIcon("skill", skill.slot, getSkillSlotLabel(skill.slot))}</td>
      <td>${formatSkillValueSummary(skill)}</td>
      <td class="skill-description" title="${escapeHtml(getSkillDescription(skill))}">${escapeHtml(summarizeSkillDescription(skill))}
        ${!isSkillExecutable(skill) ? `<div class="skill-support-warning">전투 사용 불가 · ${skill.slot === "passive" && !isPassiveTriggerConfigured(skill) ? "패시브 조건 설정 필요" : `미지원: ${escapeHtml(getUnsupportedActionNames(skill).join(", "))}`}</div>` : ""}
      </td>
    </tr>
  `).join("") || '<tr><td colspan="5" class="empty-text">조건에 맞는 스킬이 없습니다.</td></tr>';
}

let skillFormInitialState = "";

function captureSkillFormState() {
  const fields = [...skillFormEl.querySelectorAll("input, select, textarea")].map((field, index) => ({
    key: field.id || field.name || `${field.tagName}:${index}`,
    type: field.type,
    value: field.value,
    checked: field.checked,
    selected: field instanceof HTMLSelectElement && field.multiple ? [...field.selectedOptions].map(option => option.value) : undefined
  }));
  return JSON.stringify({ fields, icon: skillModalEl.classList.contains("skill-number-only") ? "" : getRecordImageSelection("skills") });
}

function isSkillFormDirty() {
  return !skillModalEl.classList.contains("hidden") && Boolean(skillFormInitialState) && captureSkillFormState() !== skillFormInitialState;
}

let skillEditorReturn = null;

function openSkillModal(index = "", onClose = null) {
  const skill=skillsJson[index];
  if (!skill) return;
  skillEditorReturn = onClose;
  skillEditIndexEl.value=String(index);
  skillNameEl.value=skill.name;
  renderSkillNumberEditor(skill);
  skillModalEl.classList.remove("hidden");
  skillFormInitialState=captureSkillFormState();
}

function getChoiceTargetSkillOptions(selected = "") {
  const editingId = skillEditIndexEl.value !== "" ? skillsJson[Number(skillEditIndexEl.value)]?.id : "";
  return skillsJson.filter(skill => skill.id !== editingId && !isChoiceSkill(skill) && (isSkillExecutable(skill) || skill.selectionModifier))
    .map(skill => `<option value="${escapeHtml(skill.id)}" ${skill.id === selected ? "selected" : ""}>${escapeHtml(skill.name)} (${escapeHtml(getSkillSlotLabel(skill.slot))})</option>`).join("");
}

function renderSkillChoiceOptions(choice = {}) {
  const normalized = normalizeSkillChoice(choice);
  const rows = normalized.options.length ? normalized.options : [{id:"option_1",label:"선택지 1",skillId:""}];
  document.getElementById("skillChoiceOptions").innerHTML = rows.map((option, index) => `
    <div class="skill-choice-option-row" data-required-skill-id="${escapeHtml(option.requiredSkillId ?? '')}">
      <label><input type="radio" name="skillChoiceDefault" value="${escapeHtml(option.id)}" ${option.id === normalized.defaultOptionId || (!normalized.defaultOptionId && index === 0) ? "checked" : ""}> 기본</label>
      <input class="skill-choice-label" value="${escapeHtml(option.label)}" placeholder="선택지 이름">
      <select class="skill-choice-skill"><option value="">적용 스킬 선택</option>${getChoiceTargetSkillOptions(option.skillId)}</select>
      <label>해금에 필요한 선택 스킬<select class="skill-choice-required-skill"><option value="">조건 없음</option>${skillsJson.filter(skill=>skill.slot === "optional").map(skill=>`<option value="${escapeHtml(skill.id)}" ${option.requiredSkillId === skill.id ? "selected" : ""}>${escapeHtml(skill.name)}</option>`).join("")}</select></label>
      <button type="button" onclick="this.closest('.skill-choice-option-row').remove()">삭제</button>
      <input class="skill-choice-id" type="hidden" value="${escapeHtml(option.id)}">
    </div>`).join("");
  updateSkillTypeFields();
}

function addSkillChoiceOptionRow() {
  const current = readSkillChoiceForm(false);
  current.options.push({id:`option_${Date.now()}`,label:`선택지 ${current.options.length + 1}`,skillId:""});
  renderSkillChoiceOptions(current);
}

function readSkillChoiceForm(strict = true) {
  const rows = [...document.querySelectorAll("#skillChoiceOptions .skill-choice-option-row")];
  const options = rows.map((row, index) => ({
    requiredSkillId:row.querySelector('.skill-choice-required-skill')?.value ?? row.dataset.requiredSkillId ?? "",
    id: row.querySelector(".skill-choice-id").value || `option_${index + 1}`,
    label: row.querySelector(".skill-choice-label").value.trim(),
    skillId: row.querySelector(".skill-choice-skill").value
  }));
  if (strict && options.some(option => !option.label || !option.skillId)) throw new Error("모든 선택지의 이름과 적용 스킬을 선택하세요.");
  const checked = document.querySelector('input[name="skillChoiceDefault"]:checked')?.value;
  return normalizeSkillChoice({defaultOptionId:checked,options});
}

async function closeSkillModal(force = false) {
  if (!skillEditorReturn && document.getElementById('entityEditorModal')) closeEntityEditor();
  if (!force && isSkillFormDirty()) {
    if (confirm("수정된 내용이 있습니다. 저장하고 닫을까요?\n취소를 누르면 변경사항을 버리고 닫습니다.")) {
      await saveSkillFromForm();
      return;
    }
  }
  skillModalEl.classList.add("hidden");
  skillFormEl.reset();
  skillResourceCostsEl.innerHTML = "";
  skillActionsEl.innerHTML = "";
  skillFormInitialState = "";
  const onClose = skillEditorReturn;
  skillEditorReturn = null;
  onClose?.();
}

if (typeof skillModalEl !== "undefined") skillModalEl?.addEventListener("click", event => {
  if (event.target === skillModalEl) closeSkillModal();
});


// Skill action row rendering.
function renderSkillActionRows(actions) {
  skillActionsEl.innerHTML = actions.map((action, index) => renderSkillActionRow(normalizeSkillAction(action), index)).join("");
  skillActionsEl.querySelectorAll(".skill-action-row").forEach(updateSkillActionFieldVisibility);
  skillActionsEl.querySelectorAll(".skill-action-row").forEach(row => refreshEntityAction(row, true));
}

function renderSkillActionRow(action, index) {
  if (!isSkillActionSupported(action)) {
    const options = action.type === "move"
      ? `<option value="unsupported_move" selected disabled>${escapeHtml(getUnsupportedActionNames({actions:[action]})[0])} · 미지원 (잠금)</option>${renderActionTypeOptions("")}`
      : renderActionTypeOptions(action.type);
    return `<div class="skill-action-row skill-action-row-unsupported" data-action-index="${index}" data-counter-actions="${escapeHtml(JSON.stringify(action.effect?.counterActions ?? []))}" data-effect-rules="${escapeHtml(JSON.stringify(Object.fromEntries(['counterActions','stackTrigger','changeAllegiance','noDirectHealing','breakOnDirectDamage','damageSeed','dispelCostCategory','puppetLink','basicAttackBonusPercent'].filter(key=>action.effect?.[key]!=null).map(key=>[key,action.effect[key]]))))}" data-snapshot-current-stat="${action.effect?.snapshotCurrentStat === true}" data-active-skill-lock="${action.effect?.activeSkillLock === true}" data-basic-hit-state="${escapeHtml(JSON.stringify(action.effect?.basicHitState ?? null))}" data-heal-to-damage="${action.effect?.healToDamage === true}" data-polymorph-flee="${action.effect?.polymorphFlee !== false}" data-block-external-targeting="${action.effect?.blockExternalTargeting === true}" data-unsupported-action="${escapeHtml(JSON.stringify(action))}">
      <div class="skill-action-card-header"><div><span>ACTION ${index + 1}</span><strong>지원되지 않는 액션</strong></div><button type="button" onclick="removeSkillActionRow(this)">삭제</button></div>
      <label class="skill-action-field skill-action-type-field"><span>액션 종류</span><select class="skill-action-type" onchange="renderSkillActionRows(readSkillActionsFromForm())">${options}</select></label>
      <div class="skill-support-warning">미지원 액션이거나 효과 설정이 누락되었습니다. 원본 데이터는 보존되지만 이 스킬 전체는 전투에서 사용하지 않습니다. 저장하려면 지원 설정으로 바꾸거나 삭제하세요.</div>
      ${TIMED_EFFECT_ACTIONS.includes(action.type) ? '<button type="button" onclick="replaceMissingEffectAction(this)">기본 효과 설정으로 교체</button>' : ""}
    </div>`;
  }
  const targetOptions = getActionTargetsForType(action.type);
  return `
    <div class="skill-action-row" data-effect-rules="${escapeHtml(JSON.stringify(Object.fromEntries(['counterActions','stackTrigger','changeAllegiance','noDirectHealing','breakOnDirectDamage','damageSeed','dispelCostCategory','puppetLink','basicAttackBonusPercent'].filter(key=>action.effect?.[key]!=null).map(key=>[key,action.effect[key]]))))}" data-action-index="${index}" data-reflected="${action.reflected === true}" data-distance-source="${action.distanceSource ?? ''}" data-distance-add="${action.distanceAdd ?? 0}" data-trigger-event="${escapeHtml(action.triggerEvent ?? '')}" data-periodic-copies="${action.periodicCopies ?? 1}" data-barrier-received="${action.effect?.receivedDamagePercent ?? 100}" data-barrier-recreate="${action.effect?.breakRecreatePercent ?? 0}" data-refund-mp="${action.effect?.refundMpOnExpire === true}" data-required-prior-mark="${action.requiredPriorMark === true}" data-damage-type-filter="${action.effect?.damageTypeFilter ?? ''}" data-reflect-blocked-magic="${action.effect?.reflectBlockedMagic === true}" data-mark-healing-link="${action.effect?.markHealingLinkPercent ?? 0}" data-combat-rules="${escapeHtml(JSON.stringify(Object.fromEntries(['grantMount','fieldDamageStorePercent','fieldSplitStoredHealing','targetHpAtLeast','chainAll','chainExplosions','eachTargetExplosion','areaCountOverride','pullToCenter','fieldRecallOnce','interruptOnApply','distanceByArmor','fieldTickHpCost','fieldEntryActions','ownedDebuffDamagePercent','damageHealPercent','refreshOwnedDebuffs','targetStatAboveSource','exhaustionBonusPercent','clearBarriers','moveMeters','reflectMpSkills','requiredTargetState','requireExecutionHpHealing'].filter(key=>action[key]!=null).map(key=>[key,action[key]]))))}" data-settled-damage="${action.settledDamage === true}" data-source-caster-stat="${action.effect?.sourceCasterStat === true}" data-taunt-after-death="${action.effect?.tauntAfterDeath === true}" data-owner-damage="${action.ownerReceivedDamagePercent ?? 100}" data-inherit-owner-range="${action.inheritOwnerRange === true}" data-disappear-on-hit="${action.disappearOnHit === true}" data-summon-fields="${escapeHtml(action.initializeFieldsFromSkillId ?? '')}" data-field-self-cost="${action.fieldSelfHpCostPercent ?? 0}" data-field-required-effect="${escapeHtml(action.fieldRequiredEffectId ?? '')}" data-radial-knockback="${action.radialKnockback ?? 0}" data-bowling-percent="${action.bowlingPercent ?? 0}" data-reaction-once="${action.effect?.reactionOnce === true}" data-reaction-inherit="${action.effect?.reactionInheritRemaining === true}" data-interrupt-on-hit="${action.interruptOnHit === true}" data-required-weapon-count="${action.effect?.requiredWeaponCount ?? 0}" data-repeat-delay="${action.effect?.repeatDelay ?? 0}" data-repeat-duration="${action.effect?.repeatDuration ?? 0}" data-weapon-reserve-count="${action.effect?.weaponReserveCount ?? 0}" data-linked-effect-id="${escapeHtml(action.effect?.linkedEffectId ?? '')}" data-skill-modifiers="${escapeHtml(JSON.stringify(action.effect?.skillModifiers ?? []))}" data-contact-range="${action.contactRange === true}" data-unlimited-range="${action.unlimitedRange === true}" data-hp-strict="${action.targetHpStrict === true}" data-move-to-rear="${action.moveToRear === true}" data-trigger-damage-type="${action.triggerDamageType ?? ''}" data-temporary-revive="${action.temporaryReviveDuration ?? 0}" data-temporary-revive-attack="${action.temporaryReviveAttackRatePercent ?? 0}" data-temporary-revive-cast="${action.temporaryReviveCastTimePercent ?? 100}" data-defense-ignore="${action.defenseIgnoreFlat ?? 0}" data-guard-hits="${action.effect?.guardHits ?? 3}" data-count-choice="${escapeHtml(action.effect?.countChoiceSkillId ?? '')}" data-evade-direct="${action.effect?.evadeDirect === true}" data-hold-attacks="${action.effect?.holdAttacks === true}" data-target-previous-damage="${action.targetPreviousDamage === true}" data-transform-heal-percent="${action.transform?.periodicHealPercent ?? 0}" data-transform-damage-min-range="${action.transform?.distanceDamageMinRange ?? 0}" data-transform-damage-percent="${action.transform?.distanceDamagePercent ?? 0}">
      <label>무피해 유지 조건 (초)<input class="skill-action-undamaged" type="number" min="0" step="0.1" value="${action.noDamageSeconds ?? 0}"></label>
      ${action.type === "create_field" ? `<label>대상 1체·매회 최대 HP 축적 (%)<input class="skill-action-store-hp" type="number" min="0" step="0.1" value="${action.fieldStoreHpPercent ?? 0}"></label><label><input class="skill-action-follow-source" type="checkbox" ${action.fieldFollowSource ? "checked" : ""}>시전자 추적 · 만료 시 축적량 회복</label>` : ""}
      <div class="skill-action-card-header">
        <div><span>ACTION ${index + 1}</span><strong>액션 설정</strong></div>
        <button type="button" onclick="removeSkillActionRow(this)">삭제</button>
      </div>
      <div class="skill-action-field" data-action-field="damageType"><span>대상 방어구별 피해 배율 (빈칸: 1)</span>${Object.entries({plate:"판금",chain:"사슬",leather:"가죽",cloth:"천"}).map(([key,label])=>`<label>${label}<input class="skill-action-armor-factor" data-armor="${key}" type="number" min="0" step="0.01" value="${action.armorMultipliers?.[key] ?? ""}"></label>`).join("")}</div>
      <label class="skill-action-field skill-action-type-field">
        <span>액션 종류</span>
        <select class="skill-action-type" onchange="changeSkillActionType(this)">
          ${renderActionTypeOptions(action.type)}
        </select>
      </label>
      <label class="skill-action-field skill-action-target-field">
        <span>대상 (액션별 선택)</span>
        <select class="skill-action-target">
          ${targetOptions.map(target => `<option value="${target}" ${target === action.target ? "selected" : ""}>${ACTION_TARGET_LABELS[target] ?? target}</option>`).join("")}
        </select>
        <small>각 액션의 사거리 안에서 대상을 찾습니다. 회복은 해당 자원이 부족한 대상을 우선합니다.</small>
      </label>
      <div class="skill-action-condition-field">
        ${action.type === "advance_runes" ? `<label>앞당기는 시간 (초)<input class="skill-rune-advance-seconds" type="number" min="0" step="0.1" value="${action.runeAdvanceSeconds ?? 1}"></label>` : ""}
        <label>효과 기준 소환수<select class="skill-action-origin-entity"><option value="">시전자</option>${entitiesJson.map(entity=>`<option value="${escapeHtml(entity.entityId)}" ${action.originEntityId === entity.entityId ? "selected" : ""}>${escapeHtml(entity.name)} (내 소환수 각각)</option>`).join("")}</select></label>
        <label><input class="skill-action-battlefield-area" type="checkbox" ${action.battlefieldArea ? "checked" : ""}>전장 전체 광역</label>
        <label>거리 감쇠 간격 (m, 0: 없음)<input class="skill-action-falloff-step" type="number" min="0" step="0.1" value="${action.distanceFalloff?.step ?? 0}"></label>
        <label>간격당 피해 감소 (%p)<input class="skill-action-falloff-percent" type="number" min="0" step="1" value="${action.distanceFalloff?.percent ?? 0}"></label>
        <label>최소 피해 계수 (%)<input class="skill-action-falloff-minimum" type="number" min="0" max="100" step="1" value="${action.distanceFalloff?.minimum ?? 10}"></label>
        <label><input class="skill-action-transfer-drained" type="checkbox" ${action.transferDrainedResource ? "checked" : ""}>실제로 감소시킨 자원을 시전자가 흡수</label>
        <label>대상 최대 등급 (0: 제한 없음)<input class="skill-action-max-grade" type="number" min="0" max="10" step="1" value="${action.targetMaxGrade ?? 0}"></label>
        <label><input class="skill-action-require-damage" type="checkbox" ${action.requirePreviousDamage ? "checked" : ""}>직전 액션으로 실제 피해를 준 대상에게만 적용</label>
        <label class="skill-check-field"><input class="skill-action-allow-self" type="checkbox" ${action.allowSelfTarget !== false ? "checked" : ""}>시전자 자신도 대상 허용</label>
        <label class="skill-action-field"><span>필수 대상 효과 ID</span><input class="skill-action-required-target-effect-id" value="${escapeHtml(action.requiredTargetEffectId ?? "")}" placeholder="비우면 제한 없음"></label>
        <label class="skill-action-field"><span>필수 효과 시전자</span><select class="skill-action-required-target-effect-caster"><option value="any" ${action.requiredTargetEffectCaster !== "self" ? "selected" : ""}>누구나</option><option value="self" ${action.requiredTargetEffectCaster === "self" ? "selected" : ""}>이 스킬 시전자</option></select></label>
        <label class="skill-action-field"><span>대상 HP 이하 (%) · 100: 제한 없음</span><input class="skill-action-target-hp" type="number" min="0" max="100" step="1" value="${action.targetHpBelow ?? 100}"></label>
        <label class="skill-action-field"><span>대상별 쿨타임 (초) · 0: 제한 없음</span><input class="skill-action-target-cooldown" type="number" min="0" step="0.1" value="${action.targetCooldown ?? 0}"></label>
        <label class="skill-action-field"><span>대상 제한 범위</span><select class="skill-action-target-cooldown-scope"><option value="caster" ${action.targetCooldownScope !== "global" ? "selected" : ""}>같은 시전자·스킬·액션</option><option value="global" ${action.targetCooldownScope === "global" ? "selected" : ""}>모든 시전자 공유 효과</option></select></label>
        <label class="skill-action-field"><span>공유 효과 ID</span><input class="skill-action-target-cooldown-effect-id" value="${escapeHtml(action.targetCooldownEffectId ?? "")}" placeholder="예: overdose_lock"></label>
        <label class="skill-action-field"><span>공유 효과 이름</span><input class="skill-action-target-cooldown-effect-name" value="${escapeHtml(action.targetCooldownEffectName ?? "")}" placeholder="예: 과다투약 금지"></label>
        <small>시전자별은 같은 시전자의 같은 스킬·액션만 제한합니다. 전체 공유는 대상에게 표시되는 효과를 부여해 모든 시전자의 같은 효과 ID를 제한합니다.</small>
      </div>
      <div class="skill-action-condition-field">
        <label>효과 기준 소환수<select class="skill-action-origin-entity"><option value="">시전자</option>${entitiesJson.map(entity=>`<option value="${escapeHtml(entity.entityId)}" ${action.originEntityId === entity.entityId ? "selected" : ""}>${escapeHtml(entity.name)} (내 소환수 각각)</option>`).join("")}</select></label>
        <label><input class="skill-action-battlefield-area" type="checkbox" ${action.battlefieldArea ? "checked" : ""}>전장 전체 광역</label>
        <label>거리 감쇠 간격 (m, 0: 없음)<input class="skill-action-falloff-step" type="number" min="0" step="0.1" value="${action.distanceFalloff?.step ?? 0}"></label>
        <label>간격당 피해 감소 (%p)<input class="skill-action-falloff-percent" type="number" min="0" step="1" value="${action.distanceFalloff?.percent ?? 0}"></label>
        <label>최소 피해 계수 (%)<input class="skill-action-falloff-minimum" type="number" min="0" max="100" step="1" value="${action.distanceFalloff?.minimum ?? 10}"></label>
        <label><input class="skill-action-transfer-drained" type="checkbox" ${action.transferDrainedResource ? "checked" : ""}>실제로 감소시킨 자원을 시전자가 흡수</label>
        <label>대상 최대 등급 (0: 제한 없음)<input class="skill-action-max-grade" type="number" min="0" max="10" step="1" value="${action.targetMaxGrade ?? 0}"></label>
        <label><input class="skill-action-require-damage" type="checkbox" ${action.requirePreviousDamage ? "checked" : ""}>직전 액션으로 실제 피해를 준 대상에게만 적용</label>
        <label class="skill-action-field"><span>소유 소환수 조건</span><select class="skill-action-owned-summon-condition"><option value="any" ${action.ownedSummonCondition === "any" ? "selected" : ""}>제한 없음</option><option value="alive" ${action.ownedSummonCondition === "alive" ? "selected" : ""}>지정 Entity 생존</option><option value="absent" ${action.ownedSummonCondition === "absent" ? "selected" : ""}>지정 Entity 부재</option></select></label>
        <label class="skill-action-field"><span>조건 Entity</span><select class="skill-action-owned-summon-entity"><option value="">선택 없음</option>${entitiesJson.map(entity=>`<option value="${escapeHtml(entity.entityId)}" ${action.ownedSummonEntityId === entity.entityId ? "selected" : ""}>${escapeHtml(entity.name)}</option>`).join("")}</select></label>
        <label class="skill-action-field"><span>대상 소환수 Entity</span><select class="skill-action-target-summon-entity"><option value="">모든 내 소환수</option>${entitiesJson.map(entity=>`<option value="${escapeHtml(entity.entityId)}" ${action.targetSummonEntityId === entity.entityId ? "selected" : ""}>${escapeHtml(entity.name)}</option>`).join("")}</select></label>
      </div>
      <label class="skill-action-field" data-action-field="damageType">
        <span>피해 타입</span>
        <select class="skill-action-damage-type">
          ${ACTION_DAMAGE_TYPES.map(type => `<option value="${type}" ${type === action.damageType ? "selected" : ""}>${ACTION_DAMAGE_TYPE_LABELS[type] ?? type}</option>`).join("")}
        </select>
      </label>
      <label class="skill-action-field" data-action-field="moveType">
        <span>이동 방식</span>
        <select class="skill-action-move-type" onchange="updateSkillActionFieldVisibility(this)">
          ${MOVE_ACTION_TYPES.map(type => `<option value="${type}" ${type === action.moveType ? "selected" : ""}>${ACTION_MOVE_TYPE_LABELS[type] ?? type}</option>`).join("")}
        </select>
      </label>
      <label class="skill-action-field" data-action-field="movePlacement">
        <span>순간이동 도착 위치</span>
        <select class="skill-action-move-placement">
          <option value="target" ${action.movePlacement === "target" ? "selected" : ""}>대상 위치</option>
          <option value="behind" ${action.movePlacement === "behind" ? "selected" : ""}>대상 뒤</option>
        </select>
      </label>
      <label class="skill-action-field" data-action-field="moveSpeed">
        <span>이동속도</span>
        <input class="skill-action-move-speed" type="number" min="0" step="0.1" value="${action.moveSpeed}" placeholder="1">
      </label>
      <label class="skill-action-field" data-action-field="distance">
        <span>이동 거리</span>
        <input class="skill-action-distance" type="number" min="1" max="10" step="1" value="${action.distance}" placeholder="10">
      </label>
      <div class="skill-action-field" data-action-field="fieldSettings">
        <label>필드 적용 효과<select class="skill-action-field-effect" onchange="changeSkillFieldEffect(this)">
          <option value="none" ${action.fieldEffect === "none" ? "selected" : ""}>효과 없음 (오라 전용)</option>
          <option value="deal_damage" ${action.fieldEffect === "deal_damage" ? "selected" : ""}>피해</option>
          <option value="heal" ${action.fieldEffect === "heal" ? "selected" : ""}>회복</option>
          <option value="drain_resource" ${action.fieldEffect === "drain_resource" ? "selected" : ""}>자원 감소</option>
          <option value="move" ${action.fieldEffect === "move" ? "selected" : ""}>강제 이동</option>
          <option value="add_buff" ${action.fieldEffect === "add_buff" ? "selected" : ""}>버프 부여</option>
          <option value="add_state" ${action.fieldEffect === "add_state" ? "selected" : ""}>상태 부여</option>
        </select></label>
        <label>필드 형태<select class="skill-action-field-shape"><option value="circle" ${action.fieldShape !== "line" ? "selected" : ""}>원형</option><option value="line" ${action.fieldShape === "line" ? "selected" : ""}>선형</option></select></label>
        <label>강제 이동 방식<select class="skill-action-field-move-type"><option value="Push" ${action.fieldMoveType === "Push" ? "selected" : ""}>중심에서 밀치기</option><option value="Knockback" ${action.fieldMoveType === "Knockback" ? "selected" : ""}>중심에서 넉백</option><option value="Pull" ${action.fieldMoveType === "Pull" ? "selected" : ""}>중심으로 끌어오기</option></select></label>
        <label>강제 이동 거리<input class="skill-action-field-distance" type="number" min="1" max="10" step="0.1" value="${action.fieldDistance ?? 1}"></label>
        <label>설치 중심<select class="skill-action-field-center"><option value="target" ${action.fieldCenter === "target" ? "selected" : ""}>선택 대상 위치</option><option value="self" ${action.fieldCenter === "self" ? "selected" : ""}>시전자 위치</option></select></label>
        <label>필드 반경<input class="skill-action-field-radius" type="number" min="0.1" step="0.1" value="${action.fieldRadius}" placeholder="3"></label>
        <label>선형 필드 폭<input class="skill-action-field-width" type="number" min="0.1" step="0.1" value="${action.fieldWidth ?? 2}" placeholder="2"></label>
        <label>지속시간 (초, 0: 전투 종료까지)<input class="skill-action-field-duration" type="number" min="0" step="0.1" value="${action.duration}"></label>
        <label>적용 간격 (초)<input class="skill-action-field-interval" type="number" min="${1/60}" step="any" value="${action.fieldInterval}"></label>
        <label>중심 이동 ST 추가 비용/초<input class="skill-action-field-st-center" type="number" min="0" step="0.1" value="${action.fieldMovementStCostCenter ?? 0}"></label>
        <label>1m당 ST 비용 감소<input class="skill-action-field-st-falloff" type="number" min="0" step="0.1" value="${action.fieldMovementStCostFalloff ?? 0}"></label>
        <label>최소 이동 ST 추가 비용/초<input class="skill-action-field-st-minimum" type="number" min="0" step="0.1" value="${action.fieldMovementStCostMinimum ?? 0}"></label>
        <label>필드 오라 설정<input class="skill-action-field-auras" value="${escapeHtml((action.fieldAuras ?? []).map(aura=>`${aura.target}:${aura.stat}:${aura.mode}:${aura.value}`).join(", "))}" placeholder="ally:castSpeed:percent:-20, enemy:speed:percent:-20"></label>
        <small>오라는 대상:능력치:방식:값 형식으로 쉼표로 구분합니다. 대상은 ally/enemy, 방식은 percent/flat을 사용합니다.</small>
        <small>생성 순간의 위치에 고정됩니다. 각 간격마다 범위 안의 유효 대상을 다시 찾습니다. 강제 이동은 계수를 사용하지 않고 필드 중심을 기준으로 적용됩니다.</small>
      </div>
      <div class="skill-range-section" data-action-field="range">
        <div data-action-field="chain">
          <label>추가 연쇄 횟수 (0: 사용 안 함)<input class="skill-action-chain-count" type="number" min="0" max="20" step="1" value="${action.chainCount}" onchange="updateSkillActionFieldVisibility(this)"></label>
          <label>연쇄 거리<input class="skill-action-chain-range" type="number" min="0" step="0.1" value="${action.chainRange}"></label>
          <label>추가 대상 거리 기준<select class="skill-action-chain-origin"><option value="previous" ${action.chainOrigin !== "primary" ? "selected" : ""}>직전 대상</option><option value="primary" ${action.chainOrigin === "primary" ? "selected" : ""}>최초 주 대상</option></select></label>
          <small>연쇄 사용 시 원형 광역 대신 첫 대상부터 가까운 다음 대상으로 이어집니다. 같은 대상은 한 번만 적용하며, 횟수 2는 최대 3명입니다. 회복은 부족한 자원이 있는 대상만 이어집니다.</small>
        </div>
        <div data-action-field="area">
          <label>광역 반경 (0: 단일)<input class="skill-action-area" type="number" min="0" step="0.1" value="${action.area}"></label>
          <label>광역 중심<select class="skill-action-area-center"><option value="target" ${action.areaCenter === "target" ? "selected" : ""}>선택 대상</option><option value="self" ${action.areaCenter === "self" ? "selected" : ""}>자신</option></select></label>
        </div>
        <label data-action-field="maxTargets">최대 대상 수 (0: 별도 제한 없음)<input class="skill-action-max-targets" type="number" min="0" step="1" value="${action.maxTargets}"></label>
        <div class="skill-subsection-header">사거리</div>
        <label>최소 거리 (0: 제한 없음)<input class="skill-action-min-range" type="number" min="0" step="0.1" value="${action.minRange}"></label>
        <small>시전자와 지정 대상 사이 거리입니다. 자신·소환·자신 중심 광역에는 적용하지 않으며, 광역 피해의 내부 빈 공간을 만들지는 않습니다. 최대 사거리보다 크면 대상을 선택할 수 없습니다.</small>
        <div class="skill-range-options">
          <label><input type="radio" name="skillRangeMode_${index}" value="mainWeapon" class="skill-range-mode" onchange="updateSkillRangeValueVisibility(this)" ${action.rangeMode === "mainWeapon" ? "checked" : ""}> 주장비</label>
          <label><input type="radio" name="skillRangeMode_${index}" value="custom" class="skill-range-mode" onchange="updateSkillRangeValueVisibility(this)" ${action.rangeMode === "custom" ? "checked" : ""}> 특정값</label>
          <label class="skill-inline-field skill-range-custom-field${action.rangeMode === "mainWeapon" ? " hidden" : ""}">
            <span>특정 사거리</span>
            <input class="skill-range-value" type="number" step="0.1" value="${action.rangeValue}" placeholder="사정거리">
          </label>
        </div>
        <label class="skill-action-field"><span>주장비 사거리 배율 (%)</span><input class="skill-action-range-multiplier" type="number" min="0" step="1" value="${action.rangeMultiplier ?? 100}"></label>
      </div>
      <div class="skill-coefficients" data-action-field="coefficients">
        <div class="skill-coefficient-header">
          <span>계수</span>
          <button type="button" onclick="addSkillCoefficientRow(this)">계수 추가</button>
        </div>
        <label class="skill-inline-field skill-heal-resource-field" data-action-field="healResource">
          <span>회복대상값</span>
          <select class="skill-action-heal-resource">
            ${renderResourceOptions(action.healResource)}
          </select>
          <span>주 자원이 가득 찼을 때 대체 회복</span>
          <select class="skill-action-full-resource-alternative">
            <option value="">사용 안 함</option>
            ${renderResourceOptions(action.fullResourceAlternative)}
          </select>
        </label>
        <label class="skill-inline-field" data-action-field="drainResource">
          <span>감소 대상 자원</span>
          <select class="skill-action-drain-resource">
            ${renderResourceOptions(action.drainResource)}
          </select>
        </label>
        <div class="skill-coefficient-label-row">
          <span>계수 유형</span>
          <span>필드</span>
          <span>값계산</span>
          <span>값입력</span>
          <span></span>
        </div>
        <div class="skill-coefficient-list">
          ${action.coefficients.map(coefficient => renderSkillCoefficientRow(coefficient)).join("")}
        </div>
      </div>
      ${renderTransformActionArea(action)}
      ${renderCopySkillActionArea(action)}
      ${renderSummonCommandActionArea(action)}
      ${renderReserveSwapActionArea(action)}
      ${renderReviveAllyActionArea(action)}
      ${renderEquipmentSetSwapActionArea(action)}
      ${renderRuleOverrideActionArea(action)}
      ${renderTimedEffectFields(action.type === "create_field" ? {...action,type:action.fieldEffect,duration:action.fieldEffectDuration} : action)}
      ${renderEntityActionArea(action)}
    </div>
  `;
}


// Coefficient, resource-cost and action-row editor controls.
function renderSkillCoefficientRow(coefficient) {
  const normalized = normalizeCoefficient(coefficient);
  const effectIdField = normalized.type === "calculated" && ["sourceEffectIdStacks","targetEffectIdStacks","alliedEffectMagic"].includes(normalized.field)
    ? `<label class="skill-coefficient-effect-id">효과 ID<input class="skill-coefficient-effect-id-input" value="${escapeHtml(normalized.effectId)}" placeholder="예: bleed"></label>` : "";
  const effectTagField = normalized.type === "calculated" && normalized.field === "targetEffectTagStacks"
    ? `<label class="skill-coefficient-effect-id">효과 태그<input class="skill-coefficient-effect-tag-input" value="${escapeHtml(normalized.effectTag)}" placeholder="예: disease"></label>
       <label class="skill-coefficient-effect-id">중첩당 기준 능력치<select class="skill-coefficient-stack-source"><option value="magic" ${normalized.stackSourceField === "magic" ? "selected" : ""}>마력</option><option value="atk" ${normalized.stackSourceField === "atk" ? "selected" : ""}>공격력</option></select></label>` : "";
  const resourceIdField = normalized.type === "calculated" && normalized.field === "customResourceCurrent"
    ? `<label class="skill-coefficient-effect-id">커스텀 자원 ID<input class="skill-coefficient-resource-id-input" value="${escapeHtml(normalized.resourceId)}" placeholder="예: effort_magic"></label>` : "";
  const detailFields = normalized.type === "calculated" ? `
      <select class="skill-coefficient-field" onchange="refreshSkillCoefficientRow(this)">
        ${COEFFICIENT_FIELDS.map(field => `<option value="${field}" ${field === normalized.field ? "selected" : ""}>${COEFFICIENT_FIELD_LABELS[field] ?? field}</option>`).join("")}
      </select>
      <select class="skill-coefficient-calc">
        ${COEFFICIENT_CALCS.map(calc => `<option value="${calc}" ${calc === normalized.calc ? "selected" : ""}>${COEFFICIENT_CALC_LABELS[calc] ?? calc}</option>`).join("")}
      </select>
    ` : `
      <span class="skill-coefficient-empty"></span>
      <span class="skill-coefficient-empty"></span>
    `;
  return `
    <div class="skill-coefficient-row">
      <select class="skill-coefficient-type" onchange="refreshSkillCoefficientRow(this)">
        ${COEFFICIENT_TYPES.map(type => `<option value="${type}" ${type === normalized.type ? "selected" : ""}>${COEFFICIENT_TYPE_LABELS[type] ?? type}</option>`).join("")}
      </select>
      ${detailFields}
      <input class="skill-coefficient-value" type="number" step="0.1" value="${normalized.value}" placeholder="1">
      <button type="button" onclick="removeSkillCoefficientRow(this)">삭제</button>
      ${effectIdField}
      ${effectTagField}
      ${resourceIdField}
    </div>
  `;
}

function renderSkillResourceCosts(resourceCosts) {
  return normalizeResourceCosts({ resourceCosts }).map(renderSkillResourceCostRow).join("");
}

function renderSkillResourceCostsToForm(resourceCosts) {
  skillResourceCostsEl.innerHTML = renderSkillResourceCosts(resourceCosts);
}

function renderSkillResourceCostRow(resourceCost) {
  const normalized = normalizeResourceCost(resourceCost);
  return `
    <div class="skill-resource-cost-row">
      <label class="skill-inline-field">
        <span>자원 종류</span>
        <select class="skill-resource-cost-resource">
          ${renderResourceOptions(normalized.resource)}
        </select>
      </label>
      <label class="skill-inline-field">
        <span>소모 방식</span>
        <select class="skill-resource-cost-mode">
          ${RESOURCE_COST_MODES.map(mode => `<option value="${mode}" ${mode === normalized.mode ? "selected" : ""}>${RESOURCE_COST_MODE_LABELS[mode] ?? mode}</option>`).join("")}
        </select>
      </label>
      <label class="skill-inline-field">
        <span>소모치</span>
        <input class="skill-resource-cost-value" type="number" step="0.1" value="${normalized.value}" placeholder="0">
      </label>
      <button type="button" onclick="removeSkillResourceCostRow(this)">삭제</button>
    </div>
  `;
}

function addSkillActionRow() {
  const currentActions = readSkillActionsFromForm();
  currentActions.push(createDefaultAction());
  renderSkillActionRows(currentActions);
}

function removeSkillActionRow(button) {
  if (skillActionsEl.querySelectorAll(".skill-action-row").length <= 1) {
    alert("스킬에는 액션이 최소 1개 필요합니다.");
    return;
  }
  button.closest(".skill-action-row").remove();
}


// Action-field visibility and movement form controls.
function updateSkillActionFieldVisibility(selectOrRow) {
  const row = selectOrRow.closest?.(".skill-action-row") ?? selectOrRow;
  if (row.dataset.unsupportedAction) return;
  const type = row.querySelector(".skill-action-type")?.value ?? "deal_damage";
  const fieldEffect = row.querySelector(".skill-action-field-effect")?.value ?? "deal_damage";
  const fieldTimedEffect = type === "create_field" && ["add_buff","add_state"].includes(fieldEffect);
  updateSkillActionTargetOptions(row, type);
  normalizeMoveFields(row, type);
  const hiddenFieldsByType = {
    deal_damage: ["healResource", "drainResource", "moveType", "distance", "fieldSettings"],
    heal: ["damageType", "drainResource", "moveType", "distance", "fieldSettings", "moveSpeed"],
    drain_resource: ["damageType", "healResource", "moveType", "distance", "fieldSettings", "moveSpeed"],
    command_summon:["damageType","healResource","drainResource","moveType","distance","moveSpeed","coefficients","fieldSettings"],
    move: ["damageType", "healResource", "drainResource", "coefficients", "fieldSettings"],
    transform:["damageType","healResource","drainResource","moveType","distance","moveSpeed","coefficients","fieldSettings","range"],
    copy_skill:["damageType","healResource","drainResource","moveType","distance","moveSpeed","coefficients","fieldSettings","range"],
    swap_reserve:["damageType","healResource","drainResource","moveType","distance","moveSpeed","coefficients","fieldSettings","range"],
    deploy_reserve:["damageType","healResource","drainResource","moveType","distance","moveSpeed","coefficients","fieldSettings","range"],
    revive_ally:["damageType","healResource","drainResource","moveType","distance","moveSpeed","coefficients","fieldSettings"],
    swap_equipment_set:["damageType","healResource","drainResource","moveType","distance","moveSpeed","coefficients","fieldSettings","range"],
    override_rule:["damageType","healResource","drainResource","moveType","distance","moveSpeed","coefficients","fieldSettings","range"]
  };
  const hiddenFields = [...(hiddenFieldsByType[type] ?? [])];
  if (!TIMED_EFFECT_ACTIONS.includes(type) && !fieldTimedEffect) hiddenFields.push("timedEffect");
  else {
    hiddenFields.push("coefficients", "damageType", "healResource", "drainResource", "moveType", "distance", "moveSpeed");
    if (!fieldTimedEffect) hiddenFields.push("fieldSettings");
    if (type.startsWith("delete_")) hiddenFields.push("effectAdd");
    else hiddenFields.push("effectDelete");
    const effectType=fieldTimedEffect ? fieldEffect : type;
    if (effectType !== "add_buff") hiddenFields.push("effectBuff");
    if (effectType !== "add_state") hiddenFields.push("effectState");
  }
  if (!supportsActionArea(type) && type !== "create_field") hiddenFields.push("area", "chain", "maxTargets");
  else if (TIMED_EFFECT_ACTIONS.includes(type)) hiddenFields.push("chain");
  if (type === "create_field") hiddenFields.push("area","chain","moveType","distance","moveSpeed");
  else hiddenFields.push("fieldSettings");
  if (Number(row.querySelector(".skill-action-chain-count")?.value) > 0) hiddenFields.push("area");
  if (type !== "summon_entity") hiddenFields.push("summon");
  else hiddenFields.push("coefficients", "damageType", "healResource", "drainResource", "moveType", "distance", "fieldSettings");
  if(type !== "transform") hiddenFields.push("transform");
  if(type !== "copy_skill") hiddenFields.push("copySkill");
  if(type !== "command_summon") hiddenFields.push("summonCommand");
  if(!["swap_reserve","deploy_reserve"].includes(type)) hiddenFields.push("reserveSwap");
  if(type !== "revive_ally") hiddenFields.push("reviveAlly");
  if(type !== "swap_equipment_set") hiddenFields.push("equipmentSetSwap");
  if(type !== "override_rule") hiddenFields.push("ruleOverride");
  const moveType = row.querySelector(".skill-action-move-type")?.value ?? "Dash";
  if (type !== "move" || moveType !== "Dash") {
    hiddenFields.push("moveSpeed");
  }
  if (type !== "move" || moveType !== "Teleport") {
    hiddenFields.push("movePlacement");
  }

  if (type === "command_summon" && row.querySelector(".skill-summon-command")?.value === "relocate") {
    for (const key of ["coefficients","damageType"]) {const index=hiddenFields.indexOf(key);if(index>=0) hiddenFields.splice(index,1);}
  }
  row.querySelectorAll("[data-action-field]").forEach(field => {
    field.classList.toggle("hidden", hiddenFields.includes(field.dataset.actionField));
  });
}

function updateSkillActionTargetOptions(row, type) {
  const select = row.querySelector(".skill-action-target");
  const currentValue = select.value;
  const targets = getActionTargetsForType(type);
  const nextValue = targets.includes(currentValue) ? currentValue : targets[targets.length - 1];
  select.innerHTML = targets
    .map(target => `<option value="${target}" ${target === nextValue ? "selected" : ""}>${ACTION_TARGET_LABELS[target] ?? target}</option>`)
    .join("");
}

function normalizeMoveFields(row, type) {
  if (type !== "move") {
    return;
  }

  const moveTypeSelect = row.querySelector(".skill-action-move-type");
  if (!MOVE_ACTION_TYPES.includes(moveTypeSelect.value)) {
    moveTypeSelect.value = "Dash";
  }

  const distanceInput = row.querySelector(".skill-action-distance");
  const distanceValue = Number(distanceInput.value);
  if (!Number.isFinite(distanceValue) || distanceValue < 1) {
    distanceInput.value = 10;
  } else if (distanceValue > 10) {
    distanceInput.value = 10;
  }
}

function updateSkillRangeValueVisibility(radio) {
  const section = radio.closest(".skill-range-section");
  const checked = section.querySelector(".skill-range-mode:checked");
  const customField = section.querySelector(".skill-range-custom-field");
  customField.classList.toggle("hidden", checked?.value !== "custom");
}


// Action form manipulation and value readers.
function addSkillCoefficientRow(button) {
  const list = button.closest(".skill-coefficients").querySelector(".skill-coefficient-list");
  list.insertAdjacentHTML("beforeend", renderSkillCoefficientRow(createDefaultCoefficient()));
}

function refreshSkillCoefficientRow(select) {
  const row = select.closest(".skill-coefficient-row");
  row.outerHTML = renderSkillCoefficientRow({
    type: select.value,
    field: row.querySelector(".skill-coefficient-field")?.value,
    calc: row.querySelector(".skill-coefficient-calc")?.value,
    effectId: row.querySelector(".skill-coefficient-effect-id-input")?.value,
    effectTag: row.querySelector(".skill-coefficient-effect-tag-input")?.value,
    stackSourceField: row.querySelector(".skill-coefficient-stack-source")?.value,
    resourceId: row.querySelector(".skill-coefficient-resource-id-input")?.value,
    value: Number(row.querySelector(".skill-coefficient-value").value)
  });
}

function addSkillResourceCostRow(button) {
  const list = button.closest(".skill-resource-cost").querySelector(".skill-resource-cost-list");
  list.insertAdjacentHTML("beforeend", renderSkillResourceCostRow(createDefaultResourceCost()));
}

function removeSkillResourceCostRow(button) {
  const list = button.closest(".skill-resource-cost-list");
  if (list.querySelectorAll(".skill-resource-cost-row").length <= 1) {
    alert("자원 소모는 최소 1개 필요합니다.");
    return;
  }
  button.closest(".skill-resource-cost-row").remove();
}

function removeSkillCoefficientRow(button) {
  const list = button.closest(".skill-coefficient-list");
  if (list.querySelectorAll(".skill-coefficient-row").length <= 1) {
    alert("계수는 최소 1개 필요합니다.");
    return;
  }
  button.closest(".skill-coefficient-row").remove();
}

function readSkillCoefficientsFromRow(row) {
  const coefficients = [...row.querySelectorAll(".skill-coefficient-row")].map(coefficientRow => normalizeCoefficient({
    type: coefficientRow.querySelector(".skill-coefficient-type")?.value,
    field: coefficientRow.querySelector(".skill-coefficient-field")?.value,
    calc: coefficientRow.querySelector(".skill-coefficient-calc")?.value,
    effectId: coefficientRow.querySelector(".skill-coefficient-effect-id-input")?.value,
    effectTag: coefficientRow.querySelector(".skill-coefficient-effect-tag-input")?.value,
    stackSourceField: coefficientRow.querySelector(".skill-coefficient-stack-source")?.value,
    resourceId: coefficientRow.querySelector(".skill-coefficient-resource-id-input")?.value,
    value: Number(coefficientRow.querySelector(".skill-coefficient-value")?.value)
  }));
  return coefficients.length ? coefficients : [createDefaultCoefficient()];
}

function readSkillResourceCostsFromList(list) {
  const costs = [...(list?.querySelectorAll(".skill-resource-cost-row") ?? [])].map(costRow => normalizeResourceCost({
    resource: costRow.querySelector(".skill-resource-cost-resource")?.value,
    mode: costRow.querySelector(".skill-resource-cost-mode")?.value,
    value: Number(costRow.querySelector(".skill-resource-cost-value")?.value)
  }));
  return costs.length ? costs : createDefaultResourceCosts();
}

function readSkillResourceCostsFromForm() {
  return readSkillResourceCostsFromList(skillResourceCostsEl);
}

function readSkillRangeFromRow(row) {
  const checked = row.querySelector(".skill-range-mode:checked");
  const rangeValueInput = row.querySelector(".skill-range-value");
  return normalizeRange({
    rangeMode: checked?.value ?? "mainWeapon",
    rangeValue: Number(rangeValueInput?.value ?? 1)
  });
}

function readSkillActionsFromForm() {
  return [...skillActionsEl.querySelectorAll(".skill-action-row")].map(row => {
    const type = row.querySelector(".skill-action-type").value;
    if (row.dataset.unsupportedAction) {
      const original = JSON.parse(row.dataset.unsupportedAction);
      if (type === "unsupported_move" || (type === original.type && original.type !== "move")) return original;
      return normalizeSkillAction(createDefaultAction(type));
    }
    const range = readSkillRangeFromRow(row);
    return normalizeSkillAction({
      ...JSON.parse(row.dataset.combatRules || "{}"),
      settledDamage:row.dataset.settledDamage === "true",
      ownerReceivedDamagePercent:Number(row.dataset.ownerDamage ?? 100),inheritOwnerRange:row.dataset.inheritOwnerRange === "true",disappearOnHit:row.dataset.disappearOnHit === "true",
      initializeFieldsFromSkillId:row.dataset.summonFields ?? "",fieldSelfHpCostPercent:Number(row.dataset.fieldSelfCost) || 0,fieldRequiredEffectId:row.dataset.fieldRequiredEffect ?? "",
      radialKnockback:Number(row.dataset.radialKnockback) || 0,bowlingPercent:Number(row.dataset.bowlingPercent) || 0,
      interruptOnHit:row.dataset.interruptOnHit === "true",requiredPriorMark:row.dataset.requiredPriorMark === "true",
      contactRange:row.dataset.contactRange === "true",unlimitedRange:row.dataset.unlimitedRange === "true",targetHpStrict:row.dataset.hpStrict === "true",moveToRear:row.dataset.moveToRear === "true",
      triggerDamageType:row.dataset.triggerDamageType ?? "",temporaryReviveDuration:Number(row.dataset.temporaryRevive) || 0,temporaryReviveAttackRatePercent:Number(row.dataset.temporaryReviveAttack) || 0,temporaryReviveCastTimePercent:Number(row.dataset.temporaryReviveCast ?? 100),
      defenseIgnoreFlat:Number(row.dataset.defenseIgnore) || 0,
      reflected:row.dataset.reflected === "true",
      distanceSource:row.dataset.distanceSource ?? "",
      distanceAdd:Number(row.dataset.distanceAdd) || 0,
      periodicCopies:Number(row.dataset.periodicCopies) || 1,
      triggerEvent:row.dataset.triggerEvent ?? "",
      targetPreviousDamage:row.dataset.targetPreviousDamage === "true",
      noDamageSeconds:Number(row.querySelector(".skill-action-undamaged")?.value || 0),
      fieldStoreHpPercent:Number(row.querySelector(".skill-action-store-hp")?.value || 0),
      fieldFollowSource:row.querySelector(".skill-action-follow-source")?.checked === true,
      type,
      target: row.querySelector(".skill-action-target")?.value,
      rangeMode: range.rangeMode,
      rangeValue: range.rangeValue,
      minRange: Number(row.querySelector(".skill-action-min-range")?.value ?? 0),
      allowSelfTarget: row.querySelector(".skill-action-allow-self")?.checked ?? true,
      requiredTargetEffectId:row.querySelector(".skill-action-required-target-effect-id")?.value ?? "",
      requiredTargetEffectCaster:row.querySelector(".skill-action-required-target-effect-caster")?.value ?? "any",
      targetHpBelow: Number(row.querySelector(".skill-action-target-hp")?.value ?? 100),
      runeAdvanceSeconds:Number(row.querySelector(".skill-rune-advance-seconds")?.value ?? 1),
      commandHealRadius:Number(row.querySelector(".skill-command-heal-radius")?.value ?? 0),commandHealPercent:Number(row.querySelector(".skill-command-heal-percent")?.value ?? 0),
      entityChoiceSkillId:row.querySelector(".skill-action-entity-choice")?.value ?? "",limitScope:row.querySelector(".skill-action-limit-scope")?.value ?? "skill",
      originEntityId:row.querySelector(".skill-action-origin-entity")?.value ?? "",
      battlefieldArea:row.querySelector(".skill-action-battlefield-area")?.checked ?? false,
      distanceFalloff:{step:Number(row.querySelector(".skill-action-falloff-step")?.value ?? 0),percent:Number(row.querySelector(".skill-action-falloff-percent")?.value ?? 0),minimum:Number(row.querySelector(".skill-action-falloff-minimum")?.value ?? 10)},
      transferDrainedResource:row.querySelector(".skill-action-transfer-drained")?.checked ?? false,
      pathWidth:Number(row.querySelector(".skill-summon-path-width")?.value ?? 1),
      suspensionEffectId:row.querySelector(".skill-summon-suspension-effect")?.value ?? "",
      targetMaxGrade:Number(row.querySelector(".skill-action-max-grade")?.value ?? 0),
      requirePreviousDamage:row.querySelector(".skill-action-require-damage")?.checked ?? false,
      targetCooldown: Number(row.querySelector(".skill-action-target-cooldown")?.value ?? 0),
      targetCooldownScope: row.querySelector(".skill-action-target-cooldown-scope")?.value ?? "caster",
      targetCooldownEffectId: row.querySelector(".skill-action-target-cooldown-effect-id")?.value ?? "",
      targetCooldownEffectName: row.querySelector(".skill-action-target-cooldown-effect-name")?.value ?? "",
      ownedSummonCondition:row.querySelector(".skill-action-owned-summon-condition")?.value ?? "any",
      ownedSummonEntityId:row.querySelector(".skill-action-owned-summon-entity")?.value ?? "",
      targetSummonEntityId:row.querySelector(".skill-action-target-summon-entity")?.value ?? "",
      fullResourceAlternative:row.querySelector(".skill-action-full-resource-alternative")?.value ?? "",
      ...(TIMED_EFFECT_ACTIONS.includes(type) || (type === "create_field" && ["add_buff","add_state"].includes(row.querySelector('.skill-action-field-effect')?.value)) ? {effect:readSkillEffectFromRow(row)} : {}),
      ...(type === "transform" ? {transform:{
        ...JSON.parse(row.querySelector(".skill-transform-form-options")?.value || "{}"),id:row.querySelector('.skill-transform-id')?.value,name:row.querySelector('.skill-transform-name')?.value,
        mode:row.querySelector('.skill-transform-mode')?.value,modifiers:Object.fromEntries([...row.querySelectorAll('.skill-transform-stat')].map(input=>[input.dataset.stat,Number(input.value)])),
        skillIds:[...row.querySelectorAll('.skill-transform-skills option:checked')].map(option=>option.value),
        attackSkillId:row.querySelector('.skill-transform-attack-skill')?.value ?? "",
        receivedDamagePercent:Number(row.querySelector('.skill-transform-received-damage')?.value ?? 100),
        castTimeAdd:Number(row.querySelector('.skill-transform-cast-add')?.value || 0),
        periodicHealPercent:Number(row.dataset.transformHealPercent || 0),
        distanceDamageMinRange:Number(row.dataset.transformDamageMinRange || 0),
        distanceDamagePercent:Number(row.dataset.transformDamagePercent || 0),
        damageExitStun:Number(row.querySelector(".skill-transform-damage-exit-stun")?.value ?? 0),
        immobile:Boolean(row.querySelector('.skill-transform-immobile')?.checked),
        exitHpBelow:Number(row.querySelector('.skill-transform-exit-hp')?.value ?? 0),
        retreatHpBelow:Number(row.querySelector('.skill-transform-retreat-hp')?.value ?? 0)}} : {}),
      ...(type === "copy_skill" ? {
        copySourceIndex:Number(row.querySelector('.skill-copy-source-index')?.value ?? 1),
        copySlot:Number(row.querySelector('.skill-copy-slot')?.value ?? 1)
      } : {}),
      ...(["swap_reserve","deploy_reserve"].includes(type) ? {
        reserveIndex:Number(row.querySelector('.skill-reserve-index')?.value ?? 1)
      } : {}),
      ...(type === "revive_ally" ? {
        reviveHpPercent:Number(row.querySelector('.skill-revive-hp')?.value ?? 50),
        reviveMpPercent:Number(row.querySelector('.skill-revive-mp')?.value ?? 100),
        reviveStPercent:Number(row.querySelector('.skill-revive-st')?.value ?? 100),
        reviveInvulnerable:Number(row.querySelector('.skill-revive-invulnerable')?.value ?? 0),
        revivePosition:row.querySelector('.skill-revive-position')?.value ?? "death"
      } : {}),
      ...(type === "command_summon" ? {summonCommand:row.querySelector('.skill-summon-command')?.value ?? "hold"} : {}),
      ...(type === "swap_equipment_set" ? {
        equipmentSetIndex:Number(row.querySelector('.skill-equipment-set-index')?.value ?? 1)
      } : {}),
      ...(type === "override_rule" ? {ruleOverride:{
        id:row.querySelector('.skill-rule-id')?.value,
        disableTeamSynergies:Boolean(row.querySelector('.skill-rule-disable-synergies')?.checked),
        disableEquipmentEffects:Boolean(row.querySelector('.skill-rule-disable-equipment')?.checked),
        disableActiveSkills:Boolean(row.querySelector('.skill-rule-disable-active')?.checked),
        disableAllSkills:Boolean(row.querySelector('.skill-rule-disable-all')?.checked),
        disabledSkillIds:[...row.querySelectorAll('.skill-rule-disabled-skills option:checked')].map(option=>option.value),
        damagePercent:Number(row.querySelector('.skill-rule-damage')?.value ?? 100),
        receivedDamagePercent:Number(row.querySelector('.skill-rule-received-damage')?.value ?? 100),
        healingPercent:Number(row.querySelector('.skill-rule-healing')?.value ?? 100),
        receivedHealingPercent:Number(row.querySelector('.skill-rule-received-healing')?.value ?? 100),
        resourceCostPercent:Number(row.querySelector('.skill-rule-cost')?.value ?? 100),
        cooldownPercent:Number(row.querySelector('.skill-rule-cooldown')?.value ?? 100)
      }} : {}),
      chainCount: Number(row.querySelector(".skill-action-chain-count")?.value ?? 0),
      chainRange: Number(row.querySelector(".skill-action-chain-range")?.value ?? 3),
      chainOrigin:row.querySelector(".skill-action-chain-origin")?.value ?? "previous",
      rangeMultiplier:Number(row.querySelector(".skill-action-range-multiplier")?.value ?? 100),
      coefficients: type === "move" ? [] : readSkillCoefficientsFromRow(row),
      armorMultipliers:Object.fromEntries([...row.querySelectorAll(".skill-action-armor-factor")].filter(input=>input.value !== "").map(input=>[input.dataset.armor,Number(input.value)])),
      healResource: row.querySelector(".skill-action-heal-resource")?.value ?? "HP",
      drainResource: row.querySelector(".skill-action-drain-resource")?.value ?? "MP",
      damageType: row.querySelector(".skill-action-damage-type")?.value ?? "physical",
      moveType: row.querySelector(".skill-action-move-type")?.value ?? "Walk",
      movePlacement: row.querySelector(".skill-action-move-placement")?.value ?? "target",
      moveSpeed: Number(row.querySelector(".skill-action-move-speed")?.value ?? 1),
      distance: Number(row.querySelector(".skill-action-distance")?.value ?? 0),
      fieldRadius: Number(row.querySelector(".skill-action-field-radius")?.value ?? 0),
      fieldShape:row.querySelector(".skill-action-field-shape")?.value ?? "circle",
      fieldWidth:Number(row.querySelector(".skill-action-field-width")?.value ?? 2),
      fieldEffect: row.querySelector(".skill-action-field-effect")?.value,
      fieldEffectDuration:Number(row.querySelector('.skill-effect-duration')?.value ?? 5),
      fieldMoveType:row.querySelector(".skill-action-field-move-type")?.value,
      fieldDistance:Number(row.querySelector(".skill-action-field-distance")?.value ?? 1),
      fieldCenter: row.querySelector(".skill-action-field-center")?.value,
      fieldInterval: Number(row.querySelector(".skill-action-field-interval")?.value ?? 1),
      fieldMovementStCostCenter:Number(row.querySelector(".skill-action-field-st-center")?.value ?? 0),
      fieldMovementStCostFalloff:Number(row.querySelector(".skill-action-field-st-falloff")?.value ?? 0),
      fieldMovementStCostMinimum:Number(row.querySelector(".skill-action-field-st-minimum")?.value ?? 0),
      fieldAuras:String(row.querySelector(".skill-action-field-auras")?.value ?? "").split(",").map(value=>{
        const [target,stat,mode,amount]=value.trim().split(":");return {target,stat,mode,value:Number(amount)};
      }).filter(aura=>["ally","enemy"].includes(aura.target) && aura.stat && ["percent","flat","cast_time_percent","attack_rate_percent","received_damage_percent","received_healing_percent"].includes(aura.mode) && Number.isFinite(aura.value) && aura.value !== 0),
      area: Number(row.querySelector(".skill-action-area")?.value ?? 0),
      areaCenter: row.querySelector(".skill-action-area-center")?.value,
      maxTargets: Number(row.querySelector(".skill-action-max-targets")?.value ?? 0),
      entityId: row.querySelector('.skill-action-entity-id')?.value,
      copyAppearance:row.querySelector(".skill-action-copy-appearance")?.checked ?? false,
      retreatBehindSummons:row.querySelector(".skill-action-retreat-summons")?.checked ?? false,
      inheritMode:row.querySelector(".skill-action-inherit-mode")?.value ?? "add",
      summonCenter:row.querySelector('.skill-action-summon-center')?.value ?? "self",
      inheritStats:Object.fromEntries([...row.querySelectorAll('.skill-action-inherit-stat')].map(input=>[input.dataset.stat,Number(input.value)])),
      count: Number(row.querySelector('.skill-action-count')?.value ?? 1),
      limit: Number(row.querySelector('.skill-action-limit')?.value ?? 3),
      protectOwnerPercent: Number(row.querySelector('.skill-action-protect-percent')?.value ?? 0),
      protectOwnerScope: row.querySelector('.skill-action-protect-scope')?.value ?? "all",
      protectOwnerPriority: Number(row.querySelector('.skill-action-protect-priority')?.value ?? 0),
      transferStateScope: row.querySelector('.skill-action-transfer-state')?.value ?? "none",
      transferStatePriority: Number(row.querySelector('.skill-action-transfer-priority')?.value ?? 0),
      duration: Number(row.querySelector(type === "create_field" ? '.skill-action-field-duration' : type === "command_summon" ? '.skill-command-duration' : type === "transform" ? '.skill-transform-duration' : type === "override_rule" ? '.skill-rule-duration' : ["swap_reserve","deploy_reserve"].includes(type) ? '.skill-reserve-duration' : TIMED_EFFECT_ACTIONS.includes(type) ? '.skill-effect-duration' : '.skill-action-duration')?.value ?? (type === "create_field" ? 0 : 20))
    });
  });
}


// Custom-resource editor controls (browser only).
function renderCustomResourceEditor(container, resources = []) {
  if (!container) return;
  container.innerHTML = normalizeCustomResourceDefinitions(resources).map(renderCustomResourceRow).join("");
}

function renderCustomResourceRow(resource = {}) {
  const normalized = normalizeCustomResourceDefinitions([{ id: resource.id || "resource", name: resource.name, initial: resource.initial, max: resource.max }])[0];
  return `<div class="custom-resource-row">
    <label>ID<input class="custom-resource-id" value="${escapeHtml(resource.id ? normalized.id : "")}" placeholder="soul"></label>
    <label>이름<input class="custom-resource-name" value="${escapeHtml(resource.name ? normalized.name : "")}" placeholder="영혼 포인트"></label>
    <label>초기값<input class="custom-resource-initial" type="number" min="0" step="0.1" value="${Number(resource.initial) || 0}"></label>
    <label>최대값<input class="custom-resource-max" type="number" min="0" step="0.1" value="${Number(resource.max) || 100}"></label>
    <button type="button" onclick="this.closest('.custom-resource-row').remove()">삭제</button>
  </div>`;
}

function addCustomResourceRow(container) {
  if (!container) return;
  container.insertAdjacentHTML("beforeend", renderCustomResourceRow({ max: 100 }));
}

function readCustomResourcesFromEditor(container) {
  if (!container) return [];
  return normalizeCustomResourceDefinitions([...container.querySelectorAll(".custom-resource-row")].map(row => ({
    id: row.querySelector(".custom-resource-id")?.value,
    name: row.querySelector(".custom-resource-name")?.value,
    initial: row.querySelector(".custom-resource-initial")?.value,
    max: row.querySelector(".custom-resource-max")?.value
  })));
}


// Skill-specific editor form fragments.
function renderTransformActionArea(action) {
  const transform=normalizeTransformation(action.transform);
  const selectedSkills=new Set(transform.skillIds);
  return `<div class="skill-action-field" data-action-field="transform">
    <div class="skill-subsection-header">변신 설정</div>
    <label>형태 ID<input class="skill-transform-id" value="${escapeHtml(transform.id)}"></label>
    <label>표시 이름<input class="skill-transform-name" value="${escapeHtml(transform.name)}"></label>
    <label>능력치 계산<select class="skill-transform-mode"><option value="flat" ${transform.mode === "flat" ? "selected" : ""}>고정값 가산</option><option value="percent" ${transform.mode === "percent" ? "selected" : ""}>기본 능력치의 % 가산</option></select></label>
    <label>지속시간 (초, 0: 전투 종료까지)<input class="skill-transform-duration" type="number" min="0" step="0.1" value="${action.duration ?? 5}"></label>
    <label>형태 액티브 스킬<select class="skill-transform-skills" multiple size="5">${skillsJson.filter(skill=>skill.slot === "active" && isSkillExecutable(skill)).map(skill=>`<option value="${escapeHtml(skill.id)}" ${selectedSkills.has(skill.id) ? "selected" : ""}>${escapeHtml(skill.name)}</option>`).join("")}</select></label>
    <label>형태 기본 공격<select class="skill-transform-attack-skill">${getSkillOptionsHtml(transform.attackSkillId)}</select></label>
    <label>형태 행동·복귀·스킬 치환 설정 (JSON)<textarea class="skill-transform-form-options" rows="5">${escapeHtml(JSON.stringify(Object.fromEntries(["untargetable","damageImmune","blockHealing","basicAttackDisabled","countsForDefeat","movementTarget","returnHpPercent","skillReplacements"].filter(key=>transform[key] != null).map(key=>[key,transform[key]])),null,2))}</textarea></label>
    <label>받는 피해 (%)<input class="skill-transform-received-damage" type="number" min="0" step="1" value="${transform.receivedDamagePercent}"></label>
    <label class="skill-check-field"><input class="skill-transform-immobile" type="checkbox" ${transform.immobile ? "checked" : ""}>형태 유지 중 이동 불가</label>
    <label>피해 시 해제 후 기절 (초, 0: 미사용)<input class="skill-transform-damage-exit-stun" type="number" min="0" step="0.1" value="${transform.damageExitStun}"></label>
    <label>자동 해제 HP 이하 (%)<input class="skill-transform-exit-hp" type="number" min="0" max="100" step="1" value="${transform.exitHpBelow}"></label>
    <label>해제 후 후퇴 HP 이하 (%)<input class="skill-transform-retreat-hp" type="number" min="0" max="100" step="1" value="${transform.retreatHpBelow}"></label>
    <label>모든 시전시간 가산 (초)<input class="skill-transform-cast-add" type="number" step="0.1" value="${transform.castTimeAdd ?? 0}"></label>
    <div class="skill-transform-modifiers">${TRANSFORM_STATS.map(stat=>`<label>${BUFF_STAT_LABELS[stat] ?? stat}<input class="skill-transform-stat" data-stat="${stat}" type="number" step="0.1" value="${transform.modifiers[stat]}"></label>`).join("")}</div>
    <small>형태 스킬을 하나 이상 선택하면 변신 중 원래 액티브 목록을 교체합니다. 새 변신은 기존 변신을 교체하며 만료·사망·전투 종료 시 원래 능력치와 스킬로 복원합니다.</small>
  </div>`;
}

function renderCopySkillActionArea(action) {
  return `<div class="skill-action-field" data-action-field="copySkill">
    <div class="skill-subsection-header">스킬 복제 설정</div>
    <label>대상의 액티브 순번<select class="skill-copy-source-index">${[1,2,3,4].map(index=>`<option value="${index}" ${index === action.copySourceIndex ? "selected" : ""}>${index}번째 액티브</option>`).join("")}</select></label>
    <label>내 복제 슬롯<select class="skill-copy-slot">${[1,2,3,4].map(index=>`<option value="${index}" ${index === action.copySlot ? "selected" : ""}>복제 슬롯 ${index}</option>`).join("")}</select></label>
    <small>대기 중인 아군도 선택합니다. 패시브와 다른 복제 스킬은 복제 후보에서 제외하며 같은 복제 슬롯을 다시 사용하면 기존 복제본을 교체합니다.</small>
  </div>`;
}

function renderSummonCommandActionArea(action) {
  return `<div class="skill-action-field" data-action-field="summonCommand">
    <div class="skill-subsection-header">소환수 명령 설정</div>
    <label>공격 후 치유 반경 (m)<input class="skill-command-heal-radius" type="number" min="0" value="${action.commandHealRadius ?? 0}"></label><label>피해 대비 치유 (%)<input class="skill-command-heal-percent" type="number" min="0" value="${action.commandHealPercent ?? 0}"></label>
    <label>명령<select class="skill-summon-command" onchange="updateSkillActionFieldVisibility(this)"><option value="hold" ${action.summonCommand === "hold" ? "selected" : ""}>정지</option><option value="release" ${action.summonCommand === "release" ? "selected" : ""}>행동 재개</option><option value="recall" ${action.summonCommand === "recall" ? "selected" : ""}>소환자 위치로 복귀</option><option value="dismiss" ${action.summonCommand === "dismiss" ? "selected" : ""}>소환 해제</option><option value="relocate" ${action.summonCommand === "relocate" ? "selected" : ""}>대상 위치로 이동·경로 피해</option><option value="attack" ${action.summonCommand === "attack" ? "selected" : ""}>공격·주변 치유</option><option value="suspend" ${action.summonCommand === "suspend" ? "selected" : ""}>일시 숨김 후 복원</option></select></label>
    <label>이동 경로 폭 (m)<input class="skill-summon-path-width" type="number" min="0.1" step="0.1" value="${action.pathWidth ?? 1}"></label>
    <label>지속시간 (초, 합체·해방·숨김)<input class="skill-command-duration" type="number" min="0.1" step="0.1" value="${action.duration ?? 5}"></label>
    <label>숨김을 유지할 시전자 버프 ID (빈칸: 시간만 사용)<input class="skill-summon-suspension-effect" value="${escapeHtml(action.suspensionEffectId ?? "")}"></label>
    <small>정지는 이동과 자체 행동을 멈추고, 행동 재개는 Entity의 원래 AI와 이동속도를 복구합니다. 광역 반경과 최대 대상 수로 여러 소환수에게 동시에 명령할 수 있습니다.</small>
  </div>`;
}

function renderReserveSwapActionArea(action) {
  return `<div class="skill-action-field" data-action-field="reserveSwap">
    <div class="skill-subsection-header">예비대 ${action.type === "deploy_reserve" ? "증원" : "교대"} 설정</div>
    <label>투입할 예비대 순번<select class="skill-reserve-index">${Array.from({length:10},(_,offset)=>offset+1).map(index=>`<option value="${index}" ${index === action.reserveIndex ? "selected" : ""}>대기 중 예비대 ${index}순번</option>`).join("")}</select></label>
    <label>지속시간 (초, 0: 전투 종료까지)<input class="skill-reserve-duration" type="number" min="0" step="0.1" value="${action.duration ?? 0}"></label>
    <small>현재 대기 중인 예비대를 편성 순서대로 셉니다. 증원은 전장 인원 제한을 넘겨 추가 투입합니다. 시간제 교대는 만료되거나 투입 유닛이 먼저 쓰러지면 원래 유닛이 복귀합니다.</small>
  </div>`;
}

function renderReviveAllyActionArea(action) {
  return `<div class="skill-action-field" data-action-field="reviveAlly">
    <div class="skill-subsection-header">아군 부활 설정</div>
    <label>HP 회복 (%)<input class="skill-revive-hp" type="number" min="1" max="100" step="1" value="${action.reviveHpPercent ?? 50}"></label>
    <label>MP 회복 (%)<input class="skill-revive-mp" type="number" min="0" max="100" step="1" value="${action.reviveMpPercent ?? 100}"></label>
    <label>ST 회복 (%)<input class="skill-revive-st" type="number" min="0" max="100" step="1" value="${action.reviveStPercent ?? 100}"></label>
    <label>부활 무적 (초)<input class="skill-revive-invulnerable" type="number" min="0" step="0.1" value="${action.reviveInvulnerable ?? 0}"></label>
    <label>부활 위치<select class="skill-revive-position"><option value="death" ${action.revivePosition === "death" ? "selected" : ""}>사망 위치</option><option value="start" ${action.revivePosition === "start" ? "selected" : ""}>전투 시작 위치</option></select></label>
    <small>부활·진입 대기 중이 아닌 사망한 일반 아군만 선택합니다. 소환수와 예비대는 대상에서 제외합니다.</small>
  </div>`;
}

function renderEquipmentSetSwapActionArea(action) {
  return `<div class="skill-action-field" data-action-field="equipmentSetSwap">
    <div class="skill-subsection-header">장비 세트 교체 설정</div>
    <label>교체할 세트<select class="skill-equipment-set-index">${[1,2,3].map(index=>`<option value="${index}" ${index === action.equipmentSetIndex ? "selected" : ""}>세트 ${index}</option>`).join("")}</select></label>
    <small>대상에게 해당 세트가 없으면 실패합니다. 현재 HP·자원·효과·스킬 쿨타임은 유지하고 장비 능력치와 무기 공격만 교체합니다.</small>
  </div>`;
}


// Rule override editor fragment.
function renderRuleOverrideActionArea(action) {
  const rule=action.ruleOverride ?? {id:"skill_rule",damagePercent:100,receivedDamagePercent:100,healingPercent:100,receivedHealingPercent:100,resourceCostPercent:100,cooldownPercent:100,disableTeamSynergies:false,disableEquipmentEffects:false,disableAllSkills:false,disabledSkillIds:[]};
  const disabled=new Set(rule.disabledSkillIds ?? []);
  return `<div class="skill-action-field" data-action-field="ruleOverride">
    <div class="skill-subsection-header">규칙 변경 설정</div>
    <label>규칙 ID<input class="skill-rule-id" value="${escapeHtml(rule.id)}" placeholder="예: command_attack"></label>
    <label>주는 피해(%)<input class="skill-rule-damage" type="number" min="0" step="1" value="${rule.damagePercent}"></label>
    <label>받는 피해(%)<input class="skill-rule-received-damage" type="number" min="0" step="1" value="${rule.receivedDamagePercent}"></label>
    <label>주는 치유(%)<input class="skill-rule-healing" type="number" min="0" step="1" value="${rule.healingPercent}"></label>
    <label>받는 치유(%, 0: 치유 금지)<input class="skill-rule-received-healing" type="number" min="0" step="1" value="${rule.receivedHealingPercent}"></label>
    <label>스킬 자원 비용(%)<input class="skill-rule-cost" type="number" min="0" step="1" value="${rule.resourceCostPercent}"></label>
    <label>재사용 대기시간(%)<input class="skill-rule-cooldown" type="number" min="0" step="1" value="${rule.cooldownPercent}"></label>
    <label class="skill-inline-check"><input class="skill-rule-disable-synergies" type="checkbox" ${rule.disableTeamSynergies ? "checked" : ""}> 팀 편성 시너지 무효</label>
    <label class="skill-inline-check"><input class="skill-rule-disable-equipment" type="checkbox" ${rule.disableEquipmentEffects ? "checked" : ""}> 장비 능력치·무기 효과 무효</label>
    <label class="skill-inline-check"><input class="skill-rule-disable-active" type="checkbox" ${rule.disableActiveSkills ? "checked" : ""}> 액티브 사용 금지 (패시브 유지)</label>
    <label class="skill-inline-check"><input class="skill-rule-disable-all" type="checkbox" ${rule.disableAllSkills ? "checked" : ""}> 모든 스킬 금지</label>
    <label>금지할 스킬<select class="skill-rule-disabled-skills" multiple size="6">${skillsJson.map(skill=>`<option value="${escapeHtml(skill.id)}" ${disabled.has(skill.id) ? "selected" : ""}>${escapeHtml(skill.name)} (${getSkillSlotLabel(skill.slot)})</option>`).join("")}</select></label>
    <label>지속시간 (초, 0: 전투 종료까지)<input class="skill-rule-duration" type="number" min="0" step="0.1" value="${action.duration}"></label>
    <small>팀 배율에 곱해서 적용합니다. 모든 스킬 금지는 기본 공격·회복과 이후 복제되는 스킬도 차단합니다. 개별 선택은 액티브·패시브·장비 연결 여부와 관계없이 적용됩니다. 같은 규칙 ID를 다시 적용하면 값과 지속시간을 갱신합니다.</small>
  </div>`;
}

