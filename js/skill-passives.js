const PASSIVE_TRIGGER_LABELS = {combat_start:"교전 시작",alone:"주변에 다른 유닛이 없을 때",battle_entry:"전투 진입시",hit:"자신이 적중시",damaged:"자신이 피격시",cast_complete:"자신의 시전 완료시",heal:"자신이 회복시",dispel:"자신이 효과 해제시",kill:"자신이 적 처치시"};

function normalizePassiveTrigger(trigger) {
  if (!trigger || typeof trigger !== "object") return null;
  const mitigation=trigger.recentAttackerMitigation;
  const combatCycle=trigger.combatCycle ? {stMultiplier:Math.max(1,Number(trigger.combatCycle.stMultiplier) || 3)} : null;
  const damageType=["physical","magic","fixed"].includes(trigger.damageType) ? trigger.damageType : "";
  const events=[...new Set((Array.isArray(trigger.events) ? trigger.events : [trigger.event]).map(String).filter(event=>Object.hasOwn(PASSIVE_TRIGGER_LABELS,event)))];
  const event=events[0] ?? String(trigger.event ?? "");
  const requiredTargetEffectTags=[...new Set((Array.isArray(trigger.requiredTargetEffectTags) ? trigger.requiredTargetEffectTags : String(trigger.requiredTargetEffectTags ?? "").split(",")).map(tag=>String(tag).trim()).filter(Boolean))];
  const damageMultiplierPercent=Number(trigger.damageMultiplierPercent);
  const {allowMultiplePerTick:_allowMultiplePerTick,recentAttackerMitigation:_recentAttackerMitigation,damageType:_damageType,events:_events,requiredTargetEffectTags:_requiredTargetEffectTags,damageMultiplierPercent:_damageMultiplierPercent,...rest}=trigger;
  return {...rest,...(combatCycle ? {combatCycle} : {}),...(trigger.revival ? {revival:normalizeRevival(trigger.revival)} : {}),...(trigger.lethalTransformation ? {lethalTransformation:normalizeLethalTransformation(trigger.lethalTransformation)} : {}),event,...(event === "alone" ? {aloneRadius:Math.max(.1,Number(trigger.aloneRadius) || 5),aloneLossDuration:Math.max(0,Number(trigger.aloneLossDuration ?? 2)),aloneLossDamagePercent:Math.max(0,Number(trigger.aloneLossDamagePercent ?? 130))} : {}),chance:trigger.chance == null ? 100 : Number(trigger.chance),includePeriodic:trigger.includePeriodic === true,
    ...(trigger.meleeOnly === true ? {meleeOnly:true} : {}),
    ...(trigger.basicAttackOnly === true ? {basicAttackOnly:true} : {}),
    ...(events.length > 1 ? {events} : {}),
    ...(damageType ? {damageType} : {}),
    ...(requiredTargetEffectTags.length ? {requiredTargetEffectTags} : {}),
    ...(Number.isFinite(damageMultiplierPercent) && damageMultiplierPercent >= 0 ? {damageMultiplierPercent} : {}),
    ...(trigger.allowMultiplePerTick === true ? {allowMultiplePerTick:true} : {}),
    ...(mitigation?.enabled ? {recentAttackerMitigation:{enabled:true,window:Math.max(.1,Number(mitigation.window) || 3),threshold:Math.max(2,Math.floor(Number(mitigation.threshold) || 2)),initialReductionPercent:Math.max(0,Math.min(100,Number(mitigation.initialReductionPercent) || 0)),additionalReductionPercent:Math.max(0,Math.min(100,Number(mitigation.additionalReductionPercent) || 0)),maxReductionPercent:Math.max(0,Math.min(100,Number(mitigation.maxReductionPercent) || 0))}} : {})};
}

function isPassiveTriggerConfigured(skill) {
  const trigger = skill.passiveTrigger;
  return Boolean(trigger && (trigger.events ?? [trigger.event]).some(event=>Object.hasOwn(PASSIVE_TRIGGER_LABELS,event))
    && Number.isFinite(trigger.chance) && trigger.chance >= 0 && trigger.chance <= 100);
}

function renderPassiveTriggerForm(skill = null) {
  const trigger = normalizePassiveTrigger(skill?.passiveTrigger);
  const select = document.getElementById("skillPassiveEvent");
  select.innerHTML = Object.entries(PASSIVE_TRIGGER_LABELS)
    .map(([key,label]) => `<option value="${key}">${label}</option>`).join("");
  if (trigger?.event && !Object.hasOwn(PASSIVE_TRIGGER_LABELS,trigger.event)) {
    select.insertAdjacentHTML("beforeend",`<option value="${escapeHtml(trigger.event)}" disabled>미지원: ${escapeHtml(trigger.event)}</option>`);
  }
  const selectedEvents=trigger?.events ?? (trigger?.event ? [trigger.event] : []);
  [...select.options].forEach(option=>option.selected=selectedEvents.includes(option.value));
  document.getElementById("skillPassiveChance").value = trigger?.chance ?? 100;
  document.getElementById("skillPassiveDamageType").value = trigger?.damageType ?? "";
  document.getElementById("skillPassiveMeleeOnly").checked=trigger?.meleeOnly ?? false;
  document.getElementById("skillPassiveBasicAttackOnly").checked = trigger?.basicAttackOnly ?? false;
  document.getElementById("skillPassiveSkillOnly").checked = trigger?.skillOnly ?? false;
  document.getElementById("skillPassiveTargetState").checked=trigger?.requiredTargetState ?? false;
  document.getElementById("skillPassiveStateExtension").value=trigger?.stateDurationExtension ?? 0;
  document.getElementById("skillPassivePreserveSleep").checked=trigger?.preserveSleep ?? false;
  document.getElementById("skillPassivePeriodic").checked = trigger?.includePeriodic ?? false;
  document.getElementById("skillPassiveMultiplePerTick").checked = trigger?.allowMultiplePerTick ?? false;
  document.getElementById("skillPassiveRequiredTargetTags").value=(trigger?.requiredTargetEffectTags ?? []).join(", ");
  document.getElementById("skillPassiveDamageMultiplier").value=trigger?.damageMultiplierPercent ?? 100;
  const mitigation=trigger?.recentAttackerMitigation;
  document.getElementById("skillPassiveRecentAttackersEnabled").checked=Boolean(mitigation?.enabled);
  document.getElementById("skillPassiveRecentAttackersWindow").value=mitigation?.window ?? 3;
  document.getElementById("skillPassiveRecentAttackersThreshold").value=mitigation?.threshold ?? 2;
  document.getElementById("skillPassiveRecentAttackersInitial").value=mitigation?.initialReductionPercent ?? 10;
  document.getElementById("skillPassiveRecentAttackersAdditional").value=mitigation?.additionalReductionPercent ?? 3;
  document.getElementById("skillPassiveRecentAttackersMax").value=mitigation?.maxReductionPercent ?? 25;
  for (const [key,fallback] of [["aloneRadius",5],["aloneLossDuration",2],["aloneLossDamagePercent",130]]) document.getElementById(`skillPassive_${key}`).value=trigger?.[key] ?? fallback;
  document.getElementById("skillPassiveCombatCycle").value=trigger?.combatCycle ? JSON.stringify(trigger.combatCycle,null,2) : "";
  document.getElementById("skillPassiveRevival").value=trigger?.revival ? JSON.stringify(trigger.revival,null,2) : "";
  document.getElementById("skillPassiveLethalTransformation").value=trigger?.lethalTransformation ? JSON.stringify(trigger.lethalTransformation,null,2) : "";
  document.getElementById("skillPassiveRepeatInterval").value=trigger?.repeatInterval ?? 0;
  document.getElementById("skillPassiveRuneCount").value=trigger?.runeCount ?? 0;
  document.getElementById("skillPassiveDefaultRunes").value=(trigger?.defaultRuneIds ?? []).join(", ");
  document.getElementById("skillPassiveHealingCurseDuration").value=trigger?.healingCurseDuration ?? 0;
  updateSkillTypeFields();
}

function updatePassiveSkillFields() {
  const passive = document.getElementById("skillSlot").value === "passive";
  document.getElementById("skillPassiveFields").classList.toggle("hidden",!passive);
  document.getElementById("skillCastTime").disabled = passive;
  document.getElementById("skillChannelFields").classList.toggle("hidden",passive);
}

function updateSkillTypeFields() {
  updatePassiveSkillFields();
  const optional=document.getElementById("skillSlot").value === "optional";
  document.getElementById("skillOptionalFields").classList.toggle("hidden",!optional);
  const choice = optional || isChoiceSkill(document.getElementById("skillSlot").value) || (document.getElementById("skillSlot").value === "passive" && Boolean(document.getElementById("skillPassiveLethalTransformation").value.trim() || document.getElementById("skillPassiveRevival").value.trim()));
  document.getElementById("skillChoiceFields").classList.toggle("hidden", !choice);
  document.getElementById("skillActions").closest("section").classList.toggle("hidden", choice);
  document.getElementById("skillResourceCosts").closest("section").classList.toggle("hidden", choice);
}

function readPassiveTriggerForm() {
  const mitigationEnabled=document.getElementById("skillPassiveRecentAttackersEnabled").checked;
  const events=[...document.getElementById("skillPassiveEvent").selectedOptions].map(option=>option.value);
  const requiredTargetEffectTags=String(document.getElementById("skillPassiveRequiredTargetTags").value ?? "").split(",").map(tag=>tag.trim()).filter(Boolean);
  const conditionalDamage=document.getElementById("skillPassiveTargetState").checked || requiredTargetEffectTags.length>0;
  const existing=typeof skillEditIndexEl !== "undefined" && skillEditIndexEl.value !== "" ? skillsJson[Number(skillEditIndexEl.value)]?.passiveTrigger : null;
  return normalizePassiveTrigger({...Object.fromEntries(["extensionBasicOnly","stateDamageIncludesPeriodic","allyHarmfulDispelOnly"].filter(key=>existing?.[key]!=null).map(key=>[key,existing[key]])),event:events[0] ?? "",events,
    ...(document.getElementById("skillPassiveCombatCycle").value.trim() ? {combatCycle:JSON.parse(document.getElementById("skillPassiveCombatCycle").value)} : {}),
    ...(document.getElementById("skillPassiveRevival").value.trim() ? {revival:normalizeRevival(JSON.parse(document.getElementById("skillPassiveRevival").value))} : {}),
    ...(document.getElementById("skillPassiveLethalTransformation").value.trim() ? {lethalTransformation:normalizeLethalTransformation(JSON.parse(document.getElementById("skillPassiveLethalTransformation").value))} : {}),
    ...Object.fromEntries(["aloneRadius","aloneLossDuration","aloneLossDamagePercent"].map(key=>[key,Number(document.getElementById(`skillPassive_${key}`).value)])),
    repeatInterval:Math.max(0,Number(document.getElementById("skillPassiveRepeatInterval").value) || 0),
    runeCount:Math.max(0,Math.min(10,Math.floor(Number(document.getElementById("skillPassiveRuneCount").value) || 0))),
    defaultRuneIds:String(document.getElementById("skillPassiveDefaultRunes").value).split(",").map(id=>id.trim()).filter(Boolean),
    healingCurseDuration:Math.max(0,Number(document.getElementById("skillPassiveHealingCurseDuration").value) || 0),
    skillOnly:document.getElementById("skillPassiveSkillOnly").checked,
    requiredTargetState:document.getElementById("skillPassiveTargetState").checked,
    stateDurationExtension:Number(document.getElementById("skillPassiveStateExtension").value),
    preserveSleep:document.getElementById("skillPassivePreserveSleep").checked,
    chance:Number(document.getElementById("skillPassiveChance").value),damageType:document.getElementById("skillPassiveDamageType").value,meleeOnly:document.getElementById("skillPassiveMeleeOnly").checked,basicAttackOnly:document.getElementById("skillPassiveBasicAttackOnly").checked,includePeriodic:document.getElementById("skillPassivePeriodic").checked,allowMultiplePerTick:document.getElementById("skillPassiveMultiplePerTick").checked,
    ...((typeof skillEditIndexEl !== "undefined" && skillEditIndexEl.value !== "" && skillsJson[Number(skillEditIndexEl.value)]?.passiveTrigger?.damageTypes) ? {damageTypes:skillsJson[Number(skillEditIndexEl.value)].passiveTrigger.damageTypes} : {}),
    requiredTargetEffectTags,...(conditionalDamage ? {damageMultiplierPercent:Number(document.getElementById("skillPassiveDamageMultiplier").value)} : {}),
    ...(mitigationEnabled ? {recentAttackerMitigation:{enabled:true,window:Number(document.getElementById("skillPassiveRecentAttackersWindow").value),threshold:Number(document.getElementById("skillPassiveRecentAttackersThreshold").value),initialReductionPercent:Number(document.getElementById("skillPassiveRecentAttackersInitial").value),additionalReductionPercent:Number(document.getElementById("skillPassiveRecentAttackersAdditional").value),maxReductionPercent:Number(document.getElementById("skillPassiveRecentAttackersMax").value)}} : {})});
}

function updateRepeatingPassives(unit) {
  if (!unit.alive || unit.isWaiting || unit.isReserve || unit.isEntityPreview) return;
  unit.passiveRepeatTimers ??= {};
  for (const option of limitOptionalSkillIds(unit.skillIds).map(getSkillById).filter(skill=>skill?.slot === "optional" && skill.repeatResourceExchange && !isUnitSkillDisabled(unit,skill))) {
    const rule=option.repeatResourceExchange;
    const key=`exchange:${option.id}`;
    unit.passiveRepeatTimers[key] ??= BASE_ATTACK_COOLDOWN;
    if (--unit.passiveRepeatTimers[key]>0) continue;
    unit.passiveRepeatTimers[key]=BASE_ATTACK_COOLDOWN;
    if (getUnitResourceCurrent(unit,rule.to)>=getUnitResourceMax(unit,rule.to) || getUnitResourceCurrent(unit,rule.from)<rule.cost) continue;
    applyActionResourceDrain(unit,unit,{drainResource:rule.from,coefficients:[{type:"fixed",value:rule.cost}]},option);
    applyActionHeal(unit,unit,{healResource:rule.to,coefficients:[{type:"fixed",value:rule.gain}]},option);
  }
  for (const base of resolveSelectedSkillIds(unit.skillIds,unit.skillSelections).map(getSkillById)) {
    // Selection modifiers only adjust an existing positive repeat interval.
    // Copy slots can replace the entire skill, so retain their runtime path.
    // Do not cache transformed objects across ticks or passive applications:
    // the preceding passive may change resources, effects or equipment.
    if (base?.slot !== "passive" || (!base.copyChoice && !(Number(base.passiveTrigger?.repeatInterval)>0))) continue;
    const passive=base?.slot === "passive" ? getRuntimeSelectionSkill(unit,base) : base;
    const seconds=Number(passive?.passiveTrigger?.repeatInterval) || 0;
    if (passive?.slot !== "passive" || !(seconds>0) || !isSkillExecutable(passive) || isUnitSkillDisabled(unit,passive)) continue;
    unit.passiveRepeatTimers[passive.id] ??= Math.max(1,Math.ceil(seconds*BASE_ATTACK_COOLDOWN));
    if (--unit.passiveRepeatTimers[passive.id]>0) continue;
    unit.passiveRepeatTimers[passive.id]=Math.max(1,Math.ceil(seconds*BASE_ATTACK_COOLDOWN));
    if (canPaySkillResourceCosts(unit,passive)) {
      const spent=spendSkillResourceCosts(unit,passive);
      syncAliveState(unit,{source:unit,skill:passive,reason:"반복 패시브 자원 소모"});
      if (unit.alive) applySkill(unit,unit,{...passive,triggered:true},createSkillExecutionContext(spent));
    }
  }
}

function getPassiveAttackStateModifiers(source,attackingSkill=null) {
  const passives=resolveSelectedSkillIds(source.skillIds,source.skillSelections).map(getSkillById)
    .filter(skill=>skill?.slot === "passive" && isSkillExecutable(skill) && !isUnitSkillDisabled(source,skill));
  return {extension:passives.reduce((sum,skill)=>sum+(skill.passiveTrigger?.extensionBasicOnly && (attackingSkill?.slot !== "basic" || attackingSkill.triggered) ? 0 : Math.max(0,Number(skill.passiveTrigger?.stateDurationExtension) || 0)),0),
    preserveSleep:passives.some(skill=>skill.passiveTrigger?.preserveSleep === true)};
}

function getPassiveTargetDamageMultiplierPercent(source,target,action=null,attackingSkill=null) {
  if (!source?.alive || !target?.alive) return 100;
  return resolveSelectedSkillIds(source.skillIds,source.skillSelections).map(getSkillById)
    .filter(skill=>skill?.slot === "passive" && !isUnitSkillDisabled(source,skill))
    .reduce((percent,skill)=>{
      if (attackingSkill?.slot === "basic" && !attackingSkill.triggered && !action?.periodic && !action?.reflected) percent*=getRuntimeSelectionSkill(source,skill).basicAttackDamagePercent/100 || 1;
      const trigger=normalizePassiveTrigger(skill.passiveTrigger);
      if (!(trigger?.damageMultiplierPercent >= 0)) return percent;
      if (trigger.requiredTargetState) return (trigger.stateDamageIncludesPeriodic || !action?.periodic) && !action?.reflected
        && (target.activeEffects ?? []).some(effect=>effect.kind === "state" && effect.polarity === "harmful") ? percent*trigger.damageMultiplierPercent/100 : percent;
      if (!trigger.requiredTargetEffectTags?.length) return percent;
      const harmfulTags=new Set((target.activeEffects ?? []).filter(effect=>effect.polarity === "harmful").flatMap(effect=>effect.tags ?? []));
      return trigger.requiredTargetEffectTags.every(tag=>harmfulTags.has(tag)) ? percent*trigger.damageMultiplierPercent/100 : percent;
    },100);
}

function getRecentAttackerDamageReductionPercent(target,source,incoming=0) {
  if (!target?.alive || !source || target === source) return 0;
  const passives=resolveSelectedSkillIds(target.skillIds,target.skillSelections).map(getSkillById)
    .filter(skill=>skill?.slot === "passive" && skill.passiveTrigger?.recentAttackerMitigation?.enabled && isSkillExecutable(skill) && !isUnitSkillDisabled(target,skill));
  let strongest=0, provider=null;
  target.passiveRecentAttackers ??= new Map();
  for (const skill of passives) {
    const config=normalizePassiveTrigger(skill.passiveTrigger).recentAttackerMitigation;
    let attackers=target.passiveRecentAttackers.get(skill.id);
    if (!attackers) { attackers=new Map();target.passiveRecentAttackers.set(skill.id,attackers); }
    const windowTicks=Math.max(1,Math.ceil(config.window*BASE_ATTACK_COOLDOWN));
    for (const [attacker,lastTick] of attackers) if (combatEventTick-lastTick>windowTicks) attackers.delete(attacker);
    attackers.set(source,combatEventTick);
    if (attackers.size < config.threshold) continue;
    const reduction=config.initialReductionPercent+(attackers.size-config.threshold)*config.additionalReductionPercent;
    const capped=Math.min(config.maxReductionPercent,reduction);
    if (capped>strongest) { strongest=capped; provider=skill; }
  }
  if (provider && incoming>0) recordBlockedDamage(target,provider,incoming*Math.min(100,strongest)/100);
  return Math.max(0,Math.min(100,strongest));
}

function handlePassiveBattleEvent(event, context) {
  // Proc effects (including delayed periodic effects) never trigger more passives.
  if (event.triggered || event.depth > 0) return;
  const triggerType = event.type === "death" ? "kill" : event.type;
  if (!Object.hasOwn(PASSIVE_TRIGGER_LABELS,triggerType)) return;
  if (["hit","damaged","heal"].includes(event.type) && event.amount <= 0) return;
  const owner = event.type === "damaged" ? context.target : context.source;
  if (!owner?.alive || owner.isEntityPreview) return;
  if (triggerType === "kill" && (!context.target || context.target.side === owner.side || event.reason !== "HP 소진")) return;
  if (event.type === "battle_entry") {
    owner.initialPassiveStacksApplied ??= new Set();
    for (const base of resolveSelectedSkillIds(owner.skillIds,owner.skillSelections).map(getSkillById).filter(skill=>skill?.slot === "passive" && !isUnitSkillDisabled(owner,skill))) {
      if (owner.initialPassiveStacksApplied.has(base.id)) continue;
      const amount=getSelectedSkillModifiers(owner,base).reduce((sum,m)=>sum+(m.initialStacks || 0),0);
      if (!(amount>0)) continue;
      const runtime=getRuntimeSelectionSkill(owner,base);
      for (const action of runtime.actions.filter(action=>action.target === "self" && action.effect?.stackMode === "stack")) applyTimedEffectAction(owner,owner,{...action,effect:{...action.effect,stackAmount:amount}},runtime);
      owner.initialPassiveStacksApplied.add(base.id);
    }
  }
  const preferred = event.type === "battle_entry" ? owner : event.type === "damaged" ? context.source : context.target;
  const skills = resolveSelectedSkillIds(owner.skillIds, owner.skillSelections).map(getSkillById).filter(skill => skill?.slot === "passive" && isSkillExecutable(skill) && !isUnitSkillDisabled(owner,skill)).map(skill => getRuntimeSelectionSkill(owner,getRuntimeItemSkill(owner,skill)));
  for (const configuredSkill of skills) {
    const skill={...configuredSkill,actions:configuredSkill.actions.filter(action=>(!action.triggerEvent || action.triggerEvent === triggerType) && (!action.triggerDamageType || action.triggerDamageType === event.damageType))};
    if (!owner.alive) break;
    const trigger = skill.passiveTrigger;
    if (!trigger || trigger.combatCycle) continue;
    if (trigger.revival || trigger.lethalTransformation || trigger.damageMultiplierPercent != null || skill.actions.some(action=>action.effect?.mode === "damage_pool")) continue;
    if (trigger.allyHarmfulDispelOnly && (context.target?.side !== owner.side || event.effectPolarity !== "harmful")) continue;
    if (trigger.skillOnly && getSkillById(event.skillId)?.slot !== "active") continue;
    if (!(trigger.events ?? [trigger.event]).includes(triggerType) || (event.periodic && !trigger.includePeriodic)) continue;
    if (trigger.meleeOnly && !event.melee) continue;
    if (trigger.damageType && event.damageType !== trigger.damageType) continue;
    if (trigger.damageTypes?.length && !trigger.damageTypes.includes(event.damageType)) continue;
    if (trigger.basicAttackOnly && getSkillById(event.skillId)?.slot !== "basic") continue;
    owner.passiveLastTriggerTick ??= {};
    owner.skillCooldowns ??= {};
    if ((!trigger.allowMultiplePerTick && owner.passiveLastTriggerTick[skill.id] === event.tick) || (owner.skillCooldowns[skill.id] ?? 0) > 0) continue;
    if (!canPaySkillResourceCosts(owner,skill) || !skill.actions.some(action => resolveSkillActionTarget(owner,action,preferred,skill,skill.lockExecutionTarget === true))) continue;
    if (trigger.chance <= 0 || (trigger.chance < 100 && Math.random()*100 >= trigger.chance)) continue;
    owner.passiveLastTriggerTick[skill.id] = event.tick;
    owner.skillCooldowns[skill.id] = getSkillCooldownTicks(skill,owner);
    owner.skillCooldownTotals ??= {};
    owner.skillCooldownTotals[skill.id] = owner.skillCooldowns[skill.id];
    const resourceSpent=spendSkillResourceCosts(owner,skill);
    syncAliveState(owner,{source:owner,skill:{...skill,triggered:true},reason:"패시브 자원 소모"});
    if (!owner.alive) continue;
    applySkill(owner,preferred,{...skill,triggered:true},createSkillExecutionContext(resourceSpent,event));
  }
}

subscribeBattleEvent("*",handlePassiveBattleEvent);

// Count actual expenditure only; a threshold proc resets rather than carrying excess.
function recordStConsumption(unit,amount) {
  if (!unit?.alive || !(unit.hp>0) || !(amount>0)) return;
  if (!unit.exhausted && unit.st <= stRules.exhaustedAt) {
    unit.exhausted = true;
    const percent = getSpecialRule(unit)?.firstExhaustionPercent;
    if (percent && !unit.specialRecoveryUsed) {
      unit.specialRecoveryUsed = true;
      applyActionHeal(unit,unit,{healResource:"ST",coefficients:[{type:"fixed",value:unit.maxSt*percent/100}]},
        {...getSkillById(unit.specialSkillId),triggered:true});
      if (unit.st >= unit.maxSt*stRules.releasePercent/100 && unit.st > stRules.exhaustedAt) unit.exhausted = false;
    }
  }
  recoverSpellbladeResources(unit,{ST:amount});
  unit.stConsumptionProgress ??= {};
  for (const base of resolveSelectedSkillIds(unit.skillIds,unit.skillSelections).map(getSkillById).filter(skill=>skill?.slot === "passive" && skill.stConsumptionGrowth && !isUnitSkillDisabled(unit,skill))) {
    const passive=getRuntimeSelectionSkill(unit,base),rule=passive.stConsumptionGrowth;
    const progress=(unit.stConsumptionProgress[base.id] || 0)+amount;
    if (progress+1e-8<rule.threshold) {unit.stConsumptionProgress[base.id]=progress;continue;}
    unit.stConsumptionProgress[base.id]=0;
    for (const action of passive.actions.filter(action=>action.target === "self" && action.effect?.stackMode === "stack")) applyTimedEffectAction(unit,unit,action,{...passive,triggered:true});
    applyActionHeal(unit,unit,{healResource:"ST",coefficients:[{type:"fixed",value:rule.stRecover}]},{...passive,triggered:true});
    applyActionHeal(unit,unit,{healResource:"HP",coefficients:[{type:"fixed",value:unit.maxHp*rule.hpRecoverPercent/100}]},{...passive,triggered:true});
    unit.exhausted=unit.st<=stRules.exhaustedAt;
  }
}
