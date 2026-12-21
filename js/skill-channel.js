function normalizeSkillChannel(channel) {
  if (!channel || typeof channel !== "object") return {duration:0,interval:1,interruptOnDamage:true,lockTarget:false,receivedDamagePercent:100};
  const receivedDamagePercent=Number(channel.receivedDamagePercent);
  return {...(channel.auraActions?.length ? {auraActions:channel.auraActions.map(normalizeSkillAction)} : {}),...(Array.isArray(channel.startActions) && channel.startActions.length ? {startActions:channel.startActions.map(normalizeSkillAction)} : {}),...(Array.isArray(channel.pulseResourceCosts) && channel.pulseResourceCosts.length ? {pulseResourceCosts:channel.pulseResourceCosts.map(normalizeResourceCost)} : {}),duration:normalizeSkillCooldown(channel.duration),interval:channel.interval == null ? 1 : Number(channel.interval),
    interruptOnDamage:channel.interruptOnDamage !== false,lockTarget:channel.lockTarget === true,
    receivedDamagePercent:Number.isFinite(receivedDamagePercent) ? Math.max(0,receivedDamagePercent) : 100};
}

function isSkillChannelConfigured(skill) {
  const channel = normalizeSkillChannel(skill?.channel);
  return [...(channel.startActions ?? []),...(channel.auraActions ?? [])].every(isSkillActionSupported) && (skill?.slot === "passive" || channel.duration === 0 || (Number.isFinite(channel.interval) && channel.interval > 0));
}

function renderSkillChannelForm(skill) {
  const channel = normalizeSkillChannel(skill?.channel);
  document.getElementById("skillChannelPulseCosts").value=JSON.stringify(channel.pulseResourceCosts ?? []);
  document.getElementById("skillChannelStartActions").value=JSON.stringify(channel.startActions ?? [],null,2);
  document.getElementById("skillChannelDuration").value = channel.duration;
  document.getElementById("skillChannelInterval").value = channel.interval;
  document.getElementById("skillChannelDamage").checked = channel.interruptOnDamage;
  document.getElementById("skillChannelLockTarget").checked = channel.lockTarget;
  document.getElementById("skillChannelReceivedDamagePercent").value = channel.receivedDamagePercent;
}

function readSkillChannelForm() {
  return normalizeSkillChannel({...(typeof skillEditIndexEl !== "undefined" && skillEditIndexEl.value !== "" ? {auraActions:skillsJson[Number(skillEditIndexEl.value)]?.channel?.auraActions} : {}),startActions:JSON.parse(document.getElementById("skillChannelStartActions").value || "[]"),pulseResourceCosts:JSON.parse(document.getElementById("skillChannelPulseCosts").value || "[]"),duration:document.getElementById("skillChannelDuration").value,
    interval:document.getElementById("skillChannelInterval").value,interruptOnDamage:document.getElementById("skillChannelDamage").checked,
    lockTarget:document.getElementById("skillChannelLockTarget").checked,
    receivedDamagePercent:document.getElementById("skillChannelReceivedDamagePercent").value});
}

function clearBattleChannel(unit) {
  const action=unit.channelAction;
  // Detach before cleanup: releasing isolation can recalculate buffs and interrupt casting again.
  unit.channelAction=null;unit.channelTimer=0;unit.channelDuration=0;unit.channelPulseTimer=0;
  if (action?.skill?.runeChannel?.resetOnEnd) resetOwnedRuneTimers(unit);
  if (action?.skill?.torture?.isolation) releaseBattleIsolation(unit);
  const ids=new Set([...(action?.skill?.channel?.startActions ?? []),...(action?.skill?.channel?.auraActions ?? [])].map(a=>a.effect?.id).filter(Boolean));
  if (ids.size) for (const target of [...playerSquad,...enemySquad]) {
    const previous=target.activeEffects?.length;
    target.activeEffects=(target.activeEffects ?? []).filter(effect=>!(effect.skillId === action.skill.id && effect.casterId === unit.effectCasterId && ids.has(effect.id)));
    if (previous !== target.activeEffects.length) recalculateBattleBuffs(target);
  }
}

function startBattleChannel(unit,action,skill) {
  triggerSpecialCastBonus(unit,skill);
  if (isUltimateSkill(skill)) {unit.skillUseCounts ??= {};unit.skillUseCounts[skill.id]=(unit.skillUseCounts[skill.id] || 0)+1;}
  if (skill.torture) {
    skill=structuredClone(skill);
    for (const entry of skill.channel.startActions ?? []) entry.duration=skill.channel.duration;
    if (skill.torture.isolation) {unit.isolationPartner=action.target;action.target.isolationPartner=unit;recalculateBattleBuffs(unit);recalculateBattleBuffs(action.target);}
  }
  const channel=normalizeSkillChannel(skill.channel);
  unit.channelAction={...action,skill};
  unit.channelTimer=Math.max(1,Math.ceil(channel.duration*BASE_ATTACK_COOLDOWN));
  unit.channelDuration=unit.channelTimer;
  unit.channelPulseTimer=Math.max(1,Math.ceil(channel.interval*BASE_ATTACK_COOLDOWN));
  unit.vx=0;unit.vy=0;unit.isMoving=false;
  if (channel.startActions?.length) applySkill(unit,action.target,{...skill,channel:null,actions:channel.startActions,triggered:true},{...createSkillExecutionContext(),skipActionUsage:true});
  refreshBattleChannelAura(unit);
  publishBattleEvents([{type:"channel_start",source:unit,target:action.target,skill}]);
}

function finishBattleChannel(unit,reason=null,options={}) {
  const action=unit.channelAction;
  if (!action) return [];
  clearBattleChannel(unit);
  if (!reason && action.skill.torture) completeTortureChannel(unit,action);
  if (action.type === "skill") {
    unit.skillCooldowns ??= {};
    unit.skillCooldowns[action.skill.id]=getModifiedSkillCooldownTicks(action.skill,unit,action.skillModifier);
  } else unit.attackCooldown=getAttackCooldown(unit);
  const events=[{type:reason ? "channel_interrupt" : "channel_complete",source:unit,target:action.target,skill:action.skill,reason}];
  if (reason) events.push({type:"cast_interrupt",source:unit,target:action.target,skill:action.skill,reason});
  else events.push({type:"cast_complete",source:unit,target:action.target,skill:action.skill,resourceSpent:action.resourceSpent,actionUsageCounted:true});
  if (!options.deferEvents) publishBattleEvents(events);
  return events;
}

function updateBattleChannel(unit) {
  const action=unit.channelAction;
  if (!action) return false;
  if (!unit.alive || hasBattleState(unit,"stun") || (action.type === "skill" && hasBattleState(unit,"silence"))) {
    finishBattleChannel(unit,!unit.alive ? "사망" : "상태 효과");return true;
  }
  if (action.skill.torture && (!action.target?.alive || !isUnitBattleTargetable(action.target))) {finishBattleChannel(unit,"대상 소멸");return true;}
  if (action.skill.runeChannel?.advancePerSecond>0) advanceOwnedRunes(unit,action.skill.runeChannel.advancePerSecond/BASE_ATTACK_COOLDOWN);
  refreshBattleChannelAura(unit);
  markAction(unit);
  unit.channelTimer--;unit.channelPulseTimer--;
  if (unit.channelPulseTimer <= 0) {
    unit.channelPulseTimer=Math.max(1,Math.ceil(normalizeSkillChannel(action.skill.channel).interval*BASE_ATTACK_COOLDOWN));
    publishBattleEvents([{type:"channel_tick",source:unit,target:action.target,skill:action.skill}]);
    if (unit.channelAction !== action || !unit.alive) return true;
    const costs=normalizeSkillChannel(action.skill.channel).pulseResourceCosts ?? [];
    const pulseSkill={resourceCosts:costs};
    if (costs.length && !canPaySkillResourceCosts(unit,pulseSkill)) {finishBattleChannel(unit,"자원 부족");return true;}
    const spent=costs.length ? spendSkillResourceCosts(unit,pulseSkill) : action.resourceSpent;
    if (costs.length) {
      syncAliveState(unit,{source:unit,skill:action.skill,reason:"채널링 자원 소모"});
      if (!unit.alive) {finishBattleChannel(unit,"사망");return true;}
    }
    if (action.skill.torture) {
      for (const entry of action.skill.actions) applySkillAction(unit,action.target,entry,action.skill,createSkillExecutionContext(spent));
    } else dispatchSkillActions(unit,action.target,action.skill,true,false,action,spent);
  }
  if (unit.channelAction === action && action.skill.torture?.isolation) {
    const elapsed=unit.channelDuration-unit.channelTimer;
    while ((action.torturePulseCount || 0)<4 && elapsed>=unit.channelDuration*((action.torturePulseCount || 0)+1)/4) {
      const index=action.torturePulseCount || 0;action.torturePulseCount=index+1;
      dealTortureAftershock(unit,action.target,action.skill,index===3);
      if (!action.target.alive || unit.channelAction !== action) break;
    }
  }
  if (unit.channelAction === action && unit.channelTimer <= 0) finishBattleChannel(unit);
  return true;
}

function refreshBattleChannelAura(source) {
  const skill=source.channelAction?.skill;
  if (!skill || !source.alive) return;
  for (const action of normalizeSkillChannel(skill.channel).auraActions ?? []) {
    const targets=new Set(getSkillActionTargets(source,skill.soulRole === "extort" ? source.channelAction.target : source,action,skill).filter(target=>target.alive));
    for (const target of [...playerSquad,...enemySquad]) {
      const matches=effect=>effect.id===action.effect.id && effect.skillId===skill.id && effect.casterId===source.effectCasterId;
      const has=(target.activeEffects ?? []).some(matches);
      if (!targets.has(target) && has) {target.activeEffects=target.activeEffects.filter(effect=>!matches(effect));recalculateBattleBuffs(target);}
      if (targets.has(target) && !has) applyTimedEffectAction(source,target,{...action,area:0,duration:0},skill);
    }
  }
}


function canInteractIsolatedUnits(source,target) {
  if (!source || !target || source===target) return true;
  const a=source.isolationPartner,b=target.isolationPartner;
  // Dead partners immediately cease to isolate, even inside a death-event callback.
  return (!(a?.alive) || a===target) && (!(b?.alive) || b===source);
}

function releaseBattleIsolation(unit) {
  const partner=unit.isolationPartner;
  unit.isolationPartner=null;
  if (partner?.isolationPartner===unit) partner.isolationPartner=null;
  for (const member of [unit,partner].filter(Boolean)) recalculateBattleBuffs(member);
}

function getPendingTortureTarget(unit) {
  if (!getTortureAftershockPassive(unit)) return null;
  for (const [target,marks] of unit.tortureMarks ?? []) {
    if (!target.alive || target.removed || !isUnitBattleTargetable(target)) {unit.tortureMarks.delete(target);continue;}
    if (marks.length && canDirectlyTarget(unit,target)) return target;
  }
  return null;
}

function getTortureAftershockPassive(unit) {
  return resolveSelectedSkillIds(unit.skillIds,unit.skillSelections).map(getSkillById)
    .find(skill=>skill?.tortureAftershock && !isUnitSkillDisabled(unit,skill));
}

function dealTortureAftershock(source,target,skill,food=false) {
  const passive=getTortureAftershockPassive(source);
  if (!passive || !target.alive) return 0;
  const factor=food ? getSelectedSkillModifiers(source,skill).reduce((value,m)=>value*m.tortureFoodDamagePercent/100,1) : 1;
  return applyActionDamage(source,target,{type:"deal_damage",target:"enemy",damageType:"fixed",settledDamage:true,unmitigatedFixed:true,
    coefficients:[{type:"fixed",value:source.atk*passive.tortureAftershock.percent/100*factor}]},
    {id:passive.id,name:passive.name,triggered:true});
}

function completeTortureChannel(source,action) {
  const {skill,target}=action;
  if (!source.alive || !target?.alive) return;
  const duration=skill.channel.duration;
  if (skill.torture.isolation) {
    for (const entry of skill.channel.startActions ?? []) applyTimedEffectAction(source,target,{...entry,duration},skill);
  } else if (getTortureAftershockPassive(source)) {
    source.tortureMarks ??= new Map();
    const marks=source.tortureMarks.get(target) ?? [];
    const previous=marks.findIndex(mark=>mark.skill.torture.kind===skill.torture.kind);
    const mark={skill,duration};if (previous>=0) marks[previous]=mark;else marks.push(mark);
    source.tortureMarks.set(target,marks);
  }
  const modifiers=getSelectedSkillModifiers(source,skill);
  if (modifiers.some(m=>m.tortureInstantAttack)) source.tortureInstantAttack=true;
  const growth=modifiers.reduce((sum,m)=>sum+m.tortureAttackGrowth,0);
  if (growth) applyTimedEffectAction(source,source,{type:"add_buff",duration:0,effect:{id:"torture_attack_growth",name:"마조히즘",stat:"atk",mode:"flat",value:growth,stackMode:"stack",maxStacks:1000,dispellable:false}},skill);
}

function applyTortureAftershock(source,target,action,skill) {
  if (!source.alive || skill?.slot!=="basic" || skill.triggered || action.periodic || action.reflected || action.countered || source.isSummon || !target.alive) return;
  const marks=source.tortureMarks?.get(target);
  if (!marks?.length || !getTortureAftershockPassive(source)) return;
  source.tortureMarks.delete(target);
  for (const mark of marks) {
    dealTortureAftershock(source,target,mark.skill,mark.skill.torture.kind==="food");
    if (!target.alive) break;
    for (const entry of mark.skill.channel.startActions ?? []) applyTimedEffectAction(source,target,{...entry,duration:mark.duration},mark.skill);
  }
}

subscribeBattleEvent("death",(event,context)=>{
  const dead=context.target;
  const partner=dead?.isolationPartner;
  if (partner?.channelAction?.skill.torture?.isolation) finishBattleChannel(partner,"대상 사망");
  if (dead?.isolationPartner) releaseBattleIsolation(dead);
});
