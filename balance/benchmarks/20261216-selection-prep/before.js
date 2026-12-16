function getRuntimeSelectionSkill(unit, skill) {
  if (skill?.robotMode) skill=applyRobotSkillModules(unit,skill);
  if(skill?.className === "요정 사냥꾼") skill=modifyFairySkill(unit,skill);
  if (skill?.id === "skill_class_taboo_attack" && hasTabooOption(unit,"void_land")) {skill=structuredClone(skill);for(const action of skill.actions ?? [])action.area=3;}
  if (skill?.copyChoice) return makeMimicSkill(unit,skill) ?? {...skill,actions:[]};
  if (skill?.id === "skill_class_spellblade_strike" && hasSpellbladeOption(unit,"guardian_deity")) {
    skill=structuredClone(skill);for (const action of skill.actions ?? []) if (action.type === "heal") {action.target="self";for(const coefficient of action.coefficients ?? []) coefficient.value*=2;}
  }
  const modifiers=getSelectedSkillModifiers(unit,skill);
  if (!modifiers.length && !skill?.killChain) return skill;
  const result=structuredClone(skill);
  if (result.robotCycle) for (const modifier of modifiers) Object.assign(result.robotCycle,modifier.robotModifier ?? {});
  if (result.puppetRule) for (const m of modifiers) Object.assign(result.puppetRule,m.puppetModifier ?? {});
  if (result.movingField) {result.movingField.speedPercent=Math.max(result.movingField.speedPercent,...modifiers.map(m=>m.movingFieldSpeedPercent));result.movingField.silence ||= modifiers.some(m=>m.movingFieldSilence);}
  if (result.areaTargetScaling) result.areaTargetScaling.mpPerTarget+=modifiers.reduce((sum,m)=>sum+m.recognizedTargetMp,0);
  if (result.channel?.duration>0) result.channel.interval=Math.max(.01,result.channel.interval+modifiers.reduce((sum,m)=>sum+m.channelIntervalAdd,0));
  for (const action of result.actions ?? []) if (action.type === "create_field" && modifiers.some(m=>m.fieldRecallOnce)) action.fieldRecallOnce=true;
  if (result.stConsumptionGrowth) result.stConsumptionGrowth.stRecover*=modifiers.reduce((value,m)=>value*(m.growthRecoveryPercent ?? 100)/100,1);
  if (result.channel?.duration>0) result.channel.auraActions=[...(result.channel.auraActions ?? []),...modifiers.flatMap(m=>m.channelAuraActions ?? [])];
  if (result.basicAttackDamagePercent || modifiers.some(m=>m.basicAttackDamagePercent>0)) result.basicAttackDamagePercent=Math.max(result.basicAttackDamagePercent || 100,...modifiers.map(m=>m.basicAttackDamagePercent || 100));
  for (const action of result.actions ?? []) if (action.type === "drain_resource" && modifiers.some(m=>(m.resourceDrainPercent ?? 100)!==100)) action.coefficients=action.coefficients.map(c=>({...c,value:Math.floor(c.value*modifiers.reduce((v,m)=>v*(m.resourceDrainPercent ?? 100)/100,1))}));
  if (result.killChain && isKillChainOpen(unit,skill)) result.actions=(result.actions ?? []).map(action=>({...action,targetHpBelow:100,targetHpStrict:false}));
  if (result.channel?.duration>0) result.channel.startActions=[...(result.channel.startActions ?? []),...modifiers.flatMap(m=>m.channelStartActions).map(action=>structuredClone(action))];
  result.markMagicDamagePercent=Math.max(result.markMagicDamagePercent || 100,...modifiers.map(m=>m.markMagicDamagePercent));
  result.basicAttackMpGain=Math.max(result.basicAttackMpGain || 0,...modifiers.map(m=>m.basicAttackMpGain));
  result.stationaryTargetBonusPercent=Math.max(result.stationaryTargetBonusPercent || 0,...modifiers.map(m=>m.stationaryTargetBonusPercent));
  result.consecutiveUses=Math.max(result.consecutiveUses || 1,...modifiers.map(m=>m.consecutiveUses));
  const multiply=(key)=>modifiers.reduce((value,modifier)=>value*modifier[key]/100,100);
  if (result.fixedAttackInterval>0) result.fixedAttackInterval=Math.max(0.1,result.fixedAttackInterval+modifiers.reduce((sum,m)=>sum+m.attackIntervalAdd,0));
  result.cooldown=Math.max(0,(result.cooldown || 0)+modifiers.reduce((sum,m)=>sum+m.cooldownAdd,0));
  if (isUltimateSkill(skill)) result.cooldown=Math.max(result.cooldown,...modifiers.map(m=>m.ultimateReuseSeconds));
  const castTimeAdd=modifiers.reduce((sum,m)=>sum+m.castTimeAdd,0);
  const castTimePercent=multiply("castTimePercent");
  if (result.castTime != null) result.castTime=Math.max(0,result.castTime*castTimePercent/100+castTimeAdd);
  result.resourceCosts=(result.resourceCosts ?? []).map(cost=>{
    const percent=modifiers.reduce((value,modifier)=>modifier.resourceTypes.length && !modifier.resourceTypes.includes(cost.resource)
      ? value : value*modifier.resourceCostPercent/100,100);
    return {...cost,value:Math.max(0,cost.value*percent/100+modifiers.reduce((sum,m)=>sum+(!m.resourceTypes.length || m.resourceTypes.includes(cost.resource) ? m.resourceCostAdd : 0),0))};
  });
  for (const modifier of modifiers) {
    if (modifier.basicAttackEvery>0 && result.basicAttackCycle) result.basicAttackCycle.every=modifier.basicAttackEvery;
    if (modifier.instantCastHpPerTenth>0 && result.instantCastHpPerTenth>0) result.instantCastHpPerTenth=modifier.instantCastHpPerTenth;
    if (modifier.channelReceivedDamagePercent != null && result.channel?.duration>0) result.channel.receivedDamagePercent=modifier.channelReceivedDamagePercent;
  }
  if (result.weaponCommand?.duration>0) result.weaponCommand.duration=Math.max(0,result.weaponCommand.duration+modifiers.reduce((sum,m)=>sum+m.effectDurationAdd,0));
  if (result.summonCost) result.summonCost.count=Math.max(1,result.summonCost.count+modifiers.reduce((sum,m)=>sum+m.summonCostAdd,0));
  if (result.passiveTrigger?.repeatInterval>0) result.passiveTrigger.repeatInterval=Math.max(1,result.passiveTrigger.repeatInterval+modifiers.reduce((sum,m)=>sum+m.repeatIntervalAdd,0));
  if (result.channel?.duration>0) result.channel.duration=Math.max(0,result.channel.duration+modifiers.reduce((sum,m)=>sum+m.channelDurationAdd,0));
  const reuseActionCopies=!hasSharedSkillData(result);
  result.actions=(result.actions ?? []).map(action=>{
    const next=reuseActionCopies ? action : structuredClone(action);
    if (next.rangeMode === "mainWeapon") next.rangeMultiplier=(next.rangeMultiplier ?? 100)*multiply("rangeMultiplierPercent")/100;
    if (next.distanceFalloff?.step>0) next.distanceFalloff.minimum=Math.max(next.distanceFalloff.minimum,...modifiers.map(m=>m.distanceFalloffMinimum));
    if (next.type === "create_field" && next.fieldEffect === "deal_damage") {next.duration*=multiply("fieldTimePercent")/100;next.fieldInterval*=multiply("fieldTimePercent")/100;}
    if (next.effect) next.effect.maxStacks=Math.min(1000,(next.effect.maxStacks || 1)+modifiers.reduce((sum,m)=>sum+(m.maxStacksAdd || 0),0));
    if (next.effect?.mode === "barrier" && modifiers.some(m=>m.barrierExpireReaction)) next.effect.expireSkillId=next.effect.breakSkillId;
    if (next.type === "create_field") {
      next.fieldEntryActions=[...(next.fieldEntryActions ?? []),...modifiers.flatMap(m=>m.fieldEntryActions ?? [])];
    }
    if (next.type === "deal_damage") next.damageHealPercent=Math.max(next.damageHealPercent || 0,...modifiers.map(m=>m.damageHealPercent || 0));
    if (next.effect && modifiers.some(m=>m.refreshOwnedDebuffs)) next.refreshOwnedDebuffs=true;
    if (next.effect?.damageSeed && modifiers.some(m=>m.seedGrowthOnly)) next.effect.damageSeed={heal:0,maxHp:80};
    if (next.effect?.periodic?.type === "damage") {
      const periodic=next.effect.periodic;
      periodic.coefficient={...periodic.coefficient,value:periodic.coefficient.value*modifiers.reduce((v,m)=>v*(m.periodicDamagePercent ?? 100)/100,1)};
      const transfer=modifiers.reduce((sum,m)=>sum+(m.periodicMpTransfer || 0),0);
      if (transfer>0) periodic.resourceDrains=[...(periodic.resourceDrains ?? []),{resource:"MP",value:transfer,transfer:true}];
    }
    if (next.effect?.state === "taunt" && modifiers.some(m=>m.tauntAfterDeath)) next.effect.tauntAfterDeath=true;
    if (next.type === "add_buff" && next.target === "ally" && modifiers.some(m=>m.copyAllyBuffToSelf)) next._copyAllyBuffToSelf=true;
    if (next.type === "deal_damage" && modifiers.some(m=>m.interruptOnHit)) next.interruptOnHit=true;
    if (next.effect && Number.isFinite(Number(next.effect.value))) next.effect.value=Number(next.effect.value)*multiply("effectValuePercent")/100;
    if (next.effect?.mode === "hp_floor") {
      next.effect.repeatDelay=Math.max(next.effect.repeatDelay || 0,...modifiers.map(m=>m.delayedRepeatDelay));
      next.effect.repeatDuration=Math.max(next.effect.repeatDuration || 0,...modifiers.map(m=>m.delayedRepeatDuration));
    }
    if (next.effect?.mode === "damage_immunity" && next.effect.uses>0) next.effect.uses=Math.max(1,next.effect.uses+modifiers.reduce((sum,m)=>sum+m.immunityUsesAdd,0));
    if (next.effect?.mode === "damage_immunity" && modifiers.some(m=>m.reflectBlockedMagic)) next.effect.reflectBlockedMagic=true;
    if (next.effect?.mode === "mark_damage_link") next.effect.markHealingLinkPercent=Math.max(next.effect.markHealingLinkPercent || 0,...modifiers.map(m=>m.markHealingLinkPercent));
    if (next.temporaryReviveDuration>0) {next.temporaryReviveAttackRatePercent=Math.max(next.temporaryReviveAttackRatePercent || 0,...modifiers.map(m=>m.temporaryReviveAttackRatePercent));next.temporaryReviveCastTimePercent=Math.min(next.temporaryReviveCastTimePercent ?? 100,...modifiers.map(m=>m.temporaryReviveCastTimePercent));}
    if (next.targetCooldown>0) next.targetCooldown=Math.max(0,next.targetCooldown+modifiers.reduce((sum,m)=>sum+m.targetCooldownAdd,0));
    if (next.type === "revive_ally") next.reviveInvulnerable=Math.max(next.reviveInvulnerable || 0,...modifiers.map(m=>m.reviveInvulnerable));
    if (next.effect?.mode === "barrier") next.effect.breakRecreatePercent=Math.max(next.effect.breakRecreatePercent || 0,...modifiers.map(m=>m.barrierBreakRecreatePercent));
    if (next.effect && modifiers.some(m=>m.effectRefundMpOnExpire)) next.effect.refundMpOnExpire=true;
    if (next.maxTargets>0) next.maxTargets=Math.max(1,next.maxTargets+modifiers.reduce((sum,m)=>sum+m.maxTargetsAdd,0));
    if (next.chainCount>0) next.chainCount=Math.max(1,next.chainCount+modifiers.reduce((sum,m)=>sum+m.maxTargetsAdd,0));
    if (next.type === "deal_damage") next.defenseIgnoreFlat=(next.defenseIgnoreFlat || 0)+modifiers.reduce((sum,m)=>sum+m.defenseIgnoreFlat,0);
    if (next.effect?.mode === "attached_guard") next.effect.value+=modifiers.reduce((sum,m)=>sum+m.guardHpAdd,0);
    if (next.type === "move") next.bowlingPercent=Math.max(next.bowlingPercent || 0,...modifiers.map(m=>m.bowlingPercent));
    if (next.type === "create_field") {
      const replacement=[...modifiers].reverse().find(m=>m.fieldAurasReplace !== null);
      if (replacement) next.fieldAuras=replacement.fieldAurasReplace;
      next.fieldAuras=[...(next.fieldAuras ?? []),...modifiers.flatMap(m=>m.fieldAurasAdd)];
    }
    if (next.type === "summon_entity") {
      const inherit=Math.max(0,...modifiers.map(m=>m.inheritStatPercent || 0));
      if (inherit>0) next.inheritStats=Object.fromEntries(Object.entries(next.inheritStats ?? {}).map(([key,value])=>[key,value>0 ? inherit : value]));
    }
    if(next.type === "summon_entity") next.limit=Math.max(1,next.limit+modifiers.reduce((sum,m)=>sum+m.summonLimitAdd,0));
    if (next.contactRange && modifiers.some(m=>m.castRangeAdd>0)) next.contactRange=false;
    if(next.rangeMode === "custom") next.rangeValue=Math.max(0,next.rangeValue+modifiers.reduce((sum,m)=>sum+m.castRangeAdd,0));
    if (TIMED_EFFECT_ACTIONS.includes(next.type)) next.duration=Math.max(0,next.duration+modifiers.reduce((sum,m)=>sum+m.effectDurationAdd,0));
    if (next.effect?.periodic?.type === "damage") next.periodicCopies=Math.max(next.periodicCopies || 1,...modifiers.map(m=>m.periodicCopies));
    if (next.type === "transform") {
      next.transform.periodicHealPercent=Math.max(next.transform.periodicHealPercent || 0,...modifiers.map(m=>m.transformHealPercent));
      for(const m of modifiers) if(m.transformDamagePercent>0) {
        next.transform.distanceDamagePercent=m.transformDamagePercent;
        next.transform.distanceDamageMinRange=m.transformDamageMinRange;
      }
    }
    const coefficientPercent=modifiers.filter(m=>(!m.coefficientSelfHpBelow || unit.hp/Math.max(1,unit.maxHp)*100<m.coefficientSelfHpBelow) && (!m.coefficientDamageType || (next.type === "deal_damage" && m.coefficientDamageType === next.damageType))).reduce((value,m)=>value*m.coefficientPercent/100,100);
    const alternatingPercent=next.type === "deal_damage" && (unit.skillUseCounts?.[skill.id] || 0)%2 === 1 ? 100+modifiers.reduce((sum,m)=>sum+m.alternatingDamagePercent,0) : 100;
    next.coefficients=(next.coefficients ?? []).map(coefficient=>({...coefficient,value:coefficient.value*coefficientPercent/100*alternatingPercent/100+(next.type === "heal" && coefficient.type === "calculated" && coefficient.field === "magic" ? modifiers.reduce((sum,m)=>sum+m.healCoefficientAdd,0) : 0)}));
    if (next.area > 0) next.area=next.area*multiply("areaPercent")/100+modifiers.reduce((sum,m)=>sum+m.areaAdd,0);
    if (next.type === "move" && next.moveType === "Knockback") next.distanceAdd=(next.distanceAdd || 0)+modifiers.reduce((sum,m)=>sum+m.knockbackDistanceAdd,0);
    if (next.type === "create_field") {
      const radiusAdd=modifiers.reduce((sum,m)=>sum+m.fieldRadiusAdd,0);
      next.fieldRadius=Math.max(0,next.fieldRadius+radiusAdd);
      if (next.rangeMode === "custom") next.rangeValue=Math.max(0,next.rangeValue+radiusAdd);
    }
    const splashPercent=modifiers.reduce((value,modifier)=>Math.max(value,modifier.splashPercent),0);
    const splashRadius=modifiers.reduce((value,modifier)=>Math.max(value,modifier.splashRadius),0);
    if (splashPercent > 0 && splashRadius > 0) { next.splashPercent=splashPercent;next.splashRadius=splashRadius; }
    return next;
  });
  if (result.combo) result.combo.stages=result.combo.stages.map(stage=>({...stage,actions:getRuntimeSelectionSkill(unit,{...skill,combo:null,actions:stage.actions}).actions}));
  if (result.passiveTrigger?.revival) {
    result.passiveTrigger.revival.delay=Math.max(0,result.passiveTrigger.revival.delay+modifiers.reduce((sum,m)=>sum+m.revivalDelayAdd,0));
    for (const m of modifiers) if(m.revivalPosition) result.passiveTrigger.revival.position=m.revivalPosition;
  }
  if (result.activation) for(const m of modifiers) if(m.selfHpAtMost != null) result.activation.selfHpAtMost=m.selfHpAtMost;
  const reductions=modifiers.flatMap(m=>m.cooldownReductions);
  if (reductions.length) result.cooldownReductions=[...(result.cooldownReductions ?? []),...reductions];
  result.triggerSkills=[...(result.triggerSkills ?? []),...modifiers.flatMap(m=>m.triggerSkills)];
  for (const modifier of modifiers) if (modifier.summonRequirement) result.summonRequirement=modifier.summonRequirement;
  result.delayedActions=[...(result.delayedActions ?? []),...modifiers.flatMap(m=>m.delayedActions)];
  for (const action of [...result.actions]) if (action.type === "add_buff" && action.effect?.mode === "damage_proxy") {
    const percent=Math.max(0,...modifiers.map(m=>m.shareCasterDefensePercent));
    if (percent>0) for (const stat of ["defense","resistance"]) result.actions.push({...structuredClone(action),effect:{id:`${action.effect.id}_${stat}`,name:action.effect.name,stat,sourceStat:stat,mode:"convert",sourceCasterStat:true,value:percent,linkedEffectId:action.effect.id,polarity:"beneficial"}});
  }
  result.actions.push(...modifiers.flatMap(modifier=>modifier.additionalActions).map(action=>structuredClone(action)));
  return result;
}
