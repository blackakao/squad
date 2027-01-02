function resetUnitForBattle(unit) {
  unit.robotState=null;
  unit.tortureMarks=new Map();unit.tortureInstantAttack=false;
  endCompanionFusion(unit,{reset:true});
  unit.fusedInto=null;
  unit.reloadCharges={};unit.reloadExtra={};
  unit.damageStorage=null;unit.directAttackers=new Map();unit.guardianRuntimeSignature="";
  unit.stConsumptionProgress={};
  unit.initialPassiveStacksApplied=new Set();
  unit.killChainWindows=new Map();unit.killChainMarks=new Map();
  unit.delayedSkillActions=[];
  unit.combatFocusTarget=null;unit.summonSynergySignature="";
  unit.volleyOrder=null;
  unit.proximityPassiveActive = {};
  unit.passiveRepeatTimers = {};
  unit.undamagedTicks=0;
  unit.revivalState=null;
  unit.battleDeathX=unit.battleDeathY=null;
  restorePassiveStatConversion(unit);
  restorePassiveResourceConversion(unit);
  clearBattleEffects(unit);
  clearBattleChannel(unit);
  Object.values(unit.customResources ?? {}).forEach(resource => {
    resource.current = Math.min(Math.max(0, Number(resource.max) || 0), Math.max(0, Number(resource.initial) || 0));
  });
  unit.hp = unit.maxHp;
  unit.maxMp = Math.max(0, Number(unit.maxMp ?? DEFAULT_RESOURCE_VALUE));
  unit.mp = unit.maxMp;
  unit.maxSt = Math.max(0, Number(unit.maxSt ?? DEFAULT_RESOURCE_VALUE));
  unit.st = unit.maxSt;
  applyPassiveResourceConversion(unit,{resetCurrent:true});
  unit.baseBp = Math.max(0, Number(unit.baseBp ?? unit.bp ?? 0));
  unit.maxBp = unit.baseBp;
  unit.bp = unit.baseBp;
  unit.exhausted = false;
  unit.specialRecoveryUsed = false;
  unit.specialCastUntil = 0;
  unit.isMoving = false;
  unit.didAct = false;
  unit.alive = true;
  unit.battleRules = normalizeBattleRules(unit.battleRules);
  unit.revivesRemaining = unit.isSummon ? 0 : unit.battleRules.reviveCount;
  unit.reviveTicks = 0;
  unit.reviveInvulnerableTicks = 0;
  unit.entryTicks = unit.isSummon ? 0 : Math.max(0, Math.ceil(unit.battleRules.entryDelay * BASE_ATTACK_COOLDOWN));
  unit.isReserve = !unit.isSummon && Boolean(unit.startsInReserve);
  unit.isWaiting = unit.isReserve || unit.entryTicks > 0;
  if (unit.isWaiting) unit.alive = false;
  unit.vx = 0;
  unit.vy = 0;
  unit.attackCooldown = 0;
  unit.weaponAttackStates = (unit.weaponAttacks ?? []).map(weapon=>({weapon,cooldown:0,castTimer:0,target:null}));
  unit.skillCooldowns = {};
  unit.skillCooldownTotals = {};
  unit.tabooBuffThanks=new Map();unit.tabooUltimateTicks={};unit.tabooRules=new Set();unit.tabooImmediateRevive=false;
  unit.spellbladeSpent={ST:0,MP:0};
  unit.skillUseCounts = {};
  unit.combatCycle = null;
  unit.weaponDeployment=null;unit.weaponFlower=null;
  unit.temporaryRevival = null;unit.temporaryReviveUsed = false;
  unit.basicAttackCounts = {};
  unit.skillComboStages = {};
  unit.skillConsecutiveUses = {};
  unit.runtimeCopiedSkills = [];
  unit.runtimeRuleOverrides = [];
  unit.temporaryReserveTicks = null;
  unit.temporaryReturnUnit = null;
  unit.reservedForTemporarySwap = false;
  actionTargetCooldowns.delete(unit);
  unit.passiveLastTriggerTick = {};
  unit.effectHitCounts = {};
  unit.suspendedTicks = 0;
  unit.passiveRecentAttackers = new Map();
  unit.castTimer = 0;
  unit.castDuration = 0;
  unit.pendingAction = null;
  unit.independentShot = null;
  unit.stats = createStats();
  unit.actualDamageTotal = 0;
  unit.moveDistanceTotal = 0;
  unit.effectType = null;
  unit.effectTimer = 0;
  unit.skillBubbleText = "";
  unit.skillBubbleIcon = "";
  unit.skillBubbleTimer = 0;
  unit.battleFieldAuraSignature = "";
  unit.retreatHpBelow = 0;
  recalculateBattleBuffs(unit);
  initializeRobotCycle(unit);
}

let nextSummonId = 1;
const pendingSummonDeaths = new Set();
let skillAreaImpacts = [];
let skillChainImpacts = [];
let battleFields = [];
const SKILL_AREA_IMPACT_MS = 400;
const MAX_ACTIVE_SUMMONS_PER_SIDE = 40;

function getSummonSquad(source) {
  return source.side === "enemy" ? enemySquad : playerSquad;
}

// Squads store runtime entities; roster and active views have separate meanings.
function getBattleCharacters(squad) {
  return squad.filter(unit => !unit.isSummon);
}

function getActiveBattleEntities(squad) {
  return squad.filter(unit => unit.alive && !unit.removed && isUnitBattleTargetable(unit) && !(unit.suspendedTicks>0));
}

function getSummonOwner(source) {
  const visited = new Set();
  while (source?.isSummon) {
    if (visited.has(source)) return null;
    visited.add(source);
    source = source.owner ?? source.summoner;
  }
  return source ?? null;
}

function clearSummonReferences(unit) {
  unit.pendingAction = null;
  unit.independentShot = null;
  unit.castTimer = 0; unit.castDuration = 0; unit.summonTicks = null;
  unit.vx = 0; unit.vy = 0; unit.isMoving = false;
  clearBattleChannel(unit);
  clearBattleEffects(unit);
  unit.weaponAttackStates = [];
  actionTargetCooldowns.delete(unit);
  for (const other of [...playerSquad, ...enemySquad]) {
    if (other.pendingAction?.target === unit) other.pendingAction.target = null;
    if (other.channelAction?.target === unit) other.channelAction.target = null;
    for (const state of other.weaponAttackStates ?? []) {
      if (state.target === unit) { state.target = null; state.castTimer = 0; }
    }
  }
  // Preserve continuation actions, but never retain the removed target object.
  projectiles = projectiles.filter(projectile => projectile.source !== unit);
  for (const projectile of projectiles) {
    if (projectile.target === unit) projectile.target = null;
    if (projectile.preferredTarget === unit) projectile.preferredTarget = null;
    if (projectile.channelAction?.target === unit) projectile.channelAction.target = null;
  }
  if (unit.removed) battleFields = battleFields.filter(field => field.source !== unit);
}

function removeSummonedBattleUnit(unit) {
  if (!unit?.isSummon || unit.removed) return;
  unit.alive = false;
  unit.removed = true;
  pendingSummonDeaths.delete(unit);
  clearSummonReferences(unit);
  for (const squad of [playerSquad, enemySquad, unit.owner?.summons ?? []]) {
    const index = squad.indexOf(unit);
    if (index >= 0) squad.splice(index, 1);
  }
  // Keep scalar attribution for saved events, never a removed runtime graph.
  refreshSummonCountBuffs(unit.owner ?? unit.summoner);
  unit.owner = null;
  unit.summoner = null;
}

function finalizeSummonDeaths() {
  for (const unit of pendingSummonDeaths) {
    pendingSummonDeaths.delete(unit);
    if (unit.isSummon && !unit.alive && !unit.isEntityPreview) {
      if (unit.summonType === "persistent") {
        if (!unit.summonDeathCleaned) {
          clearSummonReferences(unit);
          unit.summonDeathCleaned = true;
        }
      } else removeSummonedBattleUnit(unit);
    }
  }
}

// Extension point only: callers must provide the future resurrection rule's HP.
function reactivatePersistentSummon(unit, hp) {
  if (!unit?.isSummon || unit.summonType !== "persistent" || unit.alive || unit.removed
      || !unit.owner?.summons?.includes(unit) || !getSummonSquad(unit).includes(unit)
      || !Number.isFinite(hp) || hp <= 0) return false;
  unit.hp = Math.min(unit.maxHp, hp);
  unit.alive = true;
  unit.summonDeathCleaned = false;
  return true;
}

function clearBattleSummons() {
  for (const unit of [...playerSquad, ...enemySquad]) {
    if (unit.isSummon) removeSummonedBattleUnit(unit);
    else { unit.summons = []; clearBattleChannel(unit); unit.pendingAction = null; }
  }
  projectiles = [];
  pendingSummonDeaths.clear();
  battleFields = [];
  if (typeof resetBattleRunes === "function") resetBattleRunes();
  battleEntitySnapshot = null;
}

function canSummonBattleUnit(source, action, skill) {
  const squad = getSummonSquad(source);
  const config = getSummonConfiguration(source, action);
  if (!config) return false;
  const owner = getSummonOwner(source);
  if (!owner) return false;
  if (config.summonType === "persistent"
      && (owner.summons ?? []).filter(unit => unit.summonType === "persistent" && unit.entityId === config.entityId).length >= Math.min(config.count, config.limit)) return false;
  const living = squad.filter(unit => unit.alive && unit.isSummon);
  return living.length < MAX_ACTIVE_SUMMONS_PER_SIDE && living.filter(unit => unit.summoner === owner && (config.limitScope === "entity" ? unit.entityId === config.entityId : unit.summonSkillId === skill?.id)).length < config.limit;
}

function summonBattleUnits(source, action, skill, target = source) {
  if (!source.alive) return;
  const config = getSummonConfiguration(source, action);
  if (!config) return;
  const squad = getSummonSquad(source);
  const created=[];
  for (let i = 0; i < config.count && canSummonBattleUnit(source, action, skill); i++) {
    const unit = createSummonedBattleUnit(source, {...config,spawnCenter:config.summonCenter === "target" ? target : source},skill);
    unit.summonSkillId = skill?.id;
    const provider = action.summonCreditSkillId && getSkillById(action.summonCreditSkillId);
    unit.summonCreditSkillId = provider?.id ?? skill?.id;
    unit.summonSkillName = provider?.name ?? skill?.name;
    unit.ownerReceivedDamagePercent=action.ownerReceivedDamagePercent ?? 100;
    unit.disappearOnHit=action.disappearOnHit === true;
    unit.summonTicks = config.lifetime > 0 ? Math.max(1, Math.round(config.lifetime * BASE_ATTACK_COOLDOWN)) : null;
    const suspension=action.suspensionEffectId && source.activeEffects?.find(effect=>effect.id === action.suspensionEffectId);
    if (suspension) {unit.suspensionEffectId=action.suspensionEffectId;unit.suspendedTicks=Math.max(1,suspension.remainingTicks ?? 1);}
    (unit.owner.summons ??= []).push(unit);
    squad.push(unit);
    applyTabooRulesToUnit(unit);
    registerBattleContribution(unit);
    created.push(unit);
    if (action.initializeFieldsFromSkillId) {
      const passive=getSkillById(action.initializeFieldsFromSkillId);
      const runtime=passive && getRuntimeSelectionSkill(source,passive);
      for (const field of runtime?.actions ?? []) if (field.type === "create_field" && field.originEntityId === unit.entityId)
        applySkillAction(source,unit,{...field,_origin:unit},runtime);
    }
  }
  for (const unit of created) unit.summonPaidMp=Math.max(0,Number(action._resourceSpent?.MP) || 0)/created.length;
  if (created.length) refreshSummonCountBuffs(getSummonOwner(source));
  if (action.retreatBehindSummons && created.length) {
    // The opposing side defines the front; search a collision-free position behind every clone.
    const enemies=getActiveBattleEntities(source.side === "enemy" ? playerSquad : enemySquad);
    const nearest=enemies.sort((a,b)=>distance(source,a)-distance(source,b))[0];
    const dx=nearest ? nearest.x-source.x : source.side === "enemy" ? -1 : 1;
    const dy=nearest ? nearest.y-source.y : 0;
    const length=Math.hypot(dx,dy) || 1, nx=dx/length, ny=dy/length;
    const rear=Math.min(...created.map(unit=>(unit.x-source.x)*nx+(unit.y-source.y)*ny))-COLLISION_DISTANCE;
    for (let step=0;step<8;step++) {
      const offset=rear-step*COLLISION_DISTANCE;
      const moved=moveUnitWithCollision(source,source.x+nx*offset,source.y+ny*offset,{sweep:false});
      if (moved>0) {source.moveDistanceTotal=(source.moveDistanceTotal ?? 0)+moved/ATTACK_RANGE_UNIT;processMovementEffectTriggers(source);break;}
    }
  }
}

function createSummonedBattleUnit(source, config,skill=null) {
    const owner = getSummonOwner(source);
    let angle = (nextSummonId * 2.4) % (Math.PI * 2);
    const center=config.spawnCenter ?? source;
    if (isFixedArtillery(config) && !source.isEntityPreview) {
      const enemy=getPlacementEnemies(source)[0];
      // Keep the normal spread unless it would put the gun behind its firing line.
      if (enemy && Math.hypot(center.x+Math.cos(angle)*COLLISION_DISTANCE-enemy.x,
          center.y+Math.sin(angle)*COLLISION_DISTANCE-enemy.y)>getArtilleryRange(config)) {
        angle=Math.atan2(enemy.y-center.y,enemy.x-center.x)+(nextSummonId%2 ? 1 : -1)*Math.PI/3;
      }
    }
    const unit = {
      id: `summon_${nextSummonId++}`, side: source.side, isSummon: true,
      dungeonBossWave:source.dungeonBossWave,
      summoner: owner, owner, ownerId: owner?.id ?? null, ownerEventId: owner ? snapshotEventUnit(owner).id : null,
      summonType: config.summonType === "persistent" ? "persistent" : "temporary",
      entityId: config.entityId, summonTemplateName: config.name, role: config.role, ai: config.ai,
      entityGrade:config.entityGrade ?? 2,
      ownerDiesOnDeath:config.ownerDiesOnDeath === true,entityReceivedDamagePercent:config.receivedDamagePercent ?? 100,
      commandOnly:config.commandOnly === true,targetable:config.targetable !== false,collidable:config.collidable !== false,
      summonBaseAi:config.ai,summonBaseSpeed:config.speed,lockedMovementSpeed:config.lockedSpeed ?? null,summonFocusAttackPercent:config.focusAttackPercent ?? 0,
      isEntityPreview: Boolean(source.isEntityPreview),
      previewBounds: source.isEntityPreview ? source.previewBounds : undefined,
      name: `${config.name} (${source.name})`, faction: source.faction, portrait: config.copyAppearance ? source.portrait : safeEntityIcon(config.icon),
      maxHp: config.hp, maxMp: config.mp, maxSt: config.st, baseBp: 0,
      atk: config.atk, magic: config.magic, defense: config.defense, resistance: config.resistance,
      speed: config.speed, attackSpeed: config.attackSpeed, castSpeed: config.castTime,
      attackRange: config.attackRange, attackType: config.attackType === "magic" || config.ai === "healer" ? "magic" : "physical",
      protectOwnerPercent:config.protectOwnerPercent,protectOwnerScope:config.protectOwnerScope,protectOwnerPriority:config.protectOwnerPriority,
      transferStateScope:config.transferStateScope,transferStatePriority:config.transferStatePriority,
      attributes: {}, skillIds:config.skillIds ?? [],basicAttackDisabled:config.basicAttackDisabled === true, attackSkillId: config.attackSkillId ?? "",
      x: center.x + Math.cos(angle) * COLLISION_DISTANCE,
      y: center.y + Math.sin(angle) * COLLISION_DISTANCE
    };
    if (skill?.selfClone) {unit.role=source.role;unit.ai=source.ai || source.role;unit.skillIds=(source.skillIds ?? []).filter(id=>!isUltimateSkill(getSkillById(id)));unit.skillSelections=structuredClone(source.skillSelections ?? {});unit.portrait=source.portrait;unit.attackType=source.attackType;unit.attackRange=source.attackRange;unit.attackSpeed=source.attackSpeed;unit.castSpeed=source.castSpeed;}
    resetUnitForBattle(unit);
    if (unit.entityId === "puppet_doll") {const rule=getPuppetRule(owner);if(rule){unit.entityReceivedDamagePercent=rule.receivedDamagePercent;unit.attackRange=rule.range;}}
    clampPosition(unit);
    return unit;
}

function rewardExpiredSummon(unit) {
  const owner=unit.owner ?? unit.summoner;
  if (!owner?.alive || unit.expiryRewarded) return;
  unit.expiryRewarded=true;
  for (const skill of (owner.skillIds ?? []).map(getSkillById).filter(s=>s?.ownedSummonAura?.expiryBarrierMagicPercent>0 && !isUnitSkillDisabled(owner,s))) {
    if (skill.ownedSummonAura.entityIds.length && !skill.ownedSummonAura.entityIds.includes(unit.entityId)) continue;
    const amount=Math.max(0,unit.magic)*skill.ownedSummonAura.expiryBarrierMagicPercent/100;
    if (amount>0) applyTimedEffectAction(owner,owner,normalizeSkillAction({type:"add_buff",target:"self",duration:0,effect:{id:`summon_expiry_${unit.id}`,name:skill.name,mode:"barrier",barrierMode:"fixed",value:amount}}),skill);
    const percent=getSelectedSkillModifiers(owner,skill).reduce((sum,m)=>sum+m.summonExpiryRefundPercent,0);
    const refund=Math.min(owner.maxMp-owner.mp,(unit.summonPaidMp || 0)*percent/100);
    if (refund>0) {owner.mp+=refund;publishBattleEvents([{type:"resource_refund",source:owner,target:owner,skill,resource:"MP",amount:refund}]);}
  }
}

function updateSummonLifetimes() {
  for (const unit of [...playerSquad,...enemySquad]) {
    if (!unit.isSummon) continue;
    if (unit.commandOnly && !unit.owner?.alive) {removeSummonedBattleUnit(unit);continue;}
    if (unit.fusedInto) {unit.x=unit.fusedInto.x;unit.y=unit.fusedInto.y;continue;}
    if (unit.suspendedTicks>0) {
      if (unit.suspensionEffectId) {
        const effect=unit.owner?.activeEffects?.find(effect=>effect.kind === "buff" && effect.id === unit.suspensionEffectId);
        unit.suspendedTicks=effect ? Math.max(1,effect.remainingTicks ?? 1) : 0;
      } else unit.suspendedTicks--;
      if (unit.suspendedTicks === 0) refreshTrackedBattleFields();
    }
  }
  [...playerSquad, ...enemySquad].forEach(unit => {
    if (!unit.isSummon || !unit.alive || unit.summonTicks == null) return;
    unit.summonTicks--;
    if (unit.summonTicks <= 0) {
      rewardExpiredSummon(unit);
      unit.hp = 0;
      syncAliveState(unit,{reason:"소환 수명 종료"});
      unit.pendingAction = null;
      unit.castTimer = 0;
    }
  });
}

const ARMOR_MOVE_ST_MULTIPLIERS = new Map([
  ["cloth", 1], ["leather", 2], ["chain", 3], ["plate", 5]
]);
const DEFAULT_ST_RULES = Object.freeze({
  movePerSecond: 1, attackCost: 10, dualWieldPercent: 25, exhaustedAt: 0, idlePerTick: 10 / 60,
  exhaustedPerSecond: 25, exhaustedPercent: 5, releasePercent: 60
});
let stRules = DEFAULT_ST_RULES;

function normalizeStRules(rows) {
  const rules = {...DEFAULT_ST_RULES};
  for (const key of Object.keys(rules)) {
    const value = rows?.[0]?.[key];
    if (Number.isFinite(value) && value >= 0 && (!key.endsWith("Percent") || value <= 100)) rules[key] = value;
  }
  return rules;
}

function updateResources(stTicks = 1) {
  const now = Date.now();
  const elapsedSeconds = Math.max(0, (now - (lastResourceUpdateAt ?? now)) / 1000);
  lastResourceUpdateAt = now;

  [...playerSquad, ...enemySquad].forEach(unit => {
    if (!unit.alive || getUnitBattleForm(unit)?.blockHealing) {
      return;
    }

    const maxMp = Math.max(0, Number(unit.maxMp ?? DEFAULT_RESOURCE_VALUE));
    const maxSt = Math.max(0, Number(unit.maxSt ?? DEFAULT_RESOURCE_VALUE));
    unit.maxMp = maxMp;
    unit.maxSt = maxSt;
    applyNaturalMpRegeneration(unit,unit.dungeonBossWave == null ? elapsedSeconds : stTicks / 60);
    if (!unit.alive || !stTicks) return;

    // ST follows simulated time, including fast-forward and immediate battles.
    const seconds = stTicks / 60;
    if (unit.exhausted) {
      const regen = maxSt * stRules.exhaustedPercent / 100 + stRules.exhaustedPerSecond;
      unit.st = Math.min(maxSt, unit.st + regen * seconds);
    } else if (!unit.isMoving && !unit.didAct) {
      unit.st = Math.min(maxSt, unit.st + stRules.idlePerTick * stTicks);
    }
    if (unit.isMoving) {
      const beforeSt = unit.st;
      const armorMultiplier = ARMOR_MOVE_ST_MULTIPLIERS.get(unit.armorCategory) ?? 1;
      const cost = stRules.movePerSecond * armorMultiplier * getMovementStCostPercent(unit) / 100
        + getBattleFieldMovementStCostFlat(unit);
      unit.st = Math.max(0, beforeSt - Math.min(cost * getCombatStMultiplier(unit), getSpecialRule(unit)?.moveCap ?? Infinity) * seconds);
      recordStConsumption(unit, beforeSt - unit.st);
    }
    if (unit.exhausted && unit.st >= maxSt * stRules.releasePercent / 100
        && (unit.st > stRules.exhaustedAt || unit.st === maxSt)) {
      unit.exhausted = false;
    }

    unit.isMoving = false;
    unit.didAct = false;
  });
}

function hasEnoughMpForAction(unit) {
  return !isMagicAttackUnit(unit) || (Number(unit.mp) || 0) >= MP_ACTION_COST;
}

function spendMpForAction(unit) {
  if (!isMagicAttackUnit(unit)) {
    return;
  }

  unit.mp = Math.max(0, (Number(unit.mp) || 0) - MP_ACTION_COST);
}

function markAction(unit) {
  unit.didAct = true;
}

function getSpecialRule(unit) {
  if (!unit.specialSkillId || unit.runtimeRuleOverrides?.some(rule => rule.disableEquipmentEffects)) return null;
  return getSkillById(unit.specialSkillId)?.specialEquipment;
}

function getBasicAttackStCost(unit, weapon) {
  const multiplier = weapon?.dualHand ? 1 + stRules.dualWieldPercent / 100 : 1;
  return Math.max(0, stRules.attackCost * multiplier * getCombatStMultiplier(unit,true) - (getSpecialRule(unit)?.attackDiscount ?? 0));
}

function triggerSpecialCastBonus(unit,skill) {
  const rule = getSpecialRule(unit);
  if (rule?.duration && isUltimateSkill(skill)) unit.specialCastUntil = combatEventTick + rule.duration * BASE_ATTACK_COOLDOWN;
}

function getBattleCastMultiplier(unit) {
  const percent = unit.specialCastUntil > combatEventTick ? getSpecialRule(unit)?.castPercent : null;
  return (unit.effectCastTimeMultiplier ?? 1) * ((percent ?? 100) / 100);
}

function hasEnoughStForPhysicalAttack(unit) {
  if (!isPhysicalAttackUnit(unit)) {
    return true;
  }

  if ((Number(unit.st) || 0) >= getBasicAttackStCost(unit)) {
    return true;
  }

  unit.exhausted = true;
  return false;
}

function spendStForPhysicalAttack(unit) {
  if (!isPhysicalAttackUnit(unit)) {
    return;
  }

  const beforeSt=Number(unit.st) || 0;
  unit.st = Math.max(0, (Number(unit.st) || 0) - getBasicAttackStCost(unit));
  recordStConsumption(unit,beforeSt-unit.st);
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function getUnitBodySize(unit) {return Math.max(.1,Number(unit?.bodySizeMultiplier) || 1);}
function getUnitCollisionDistance(a,b) {return COLLISION_DISTANCE*(getUnitBodySize(a)+getUnitBodySize(b))/2;}
function getUnitSizeRangeBonus(a,b) {return Math.max(0,getUnitCollisionDistance(a,b)-COLLISION_DISTANCE);}

function clampPosition(unit) {
  const margin = UNIT_RADIUS*getUnitBodySize(unit);
  const bounds = unit.isEntityPreview ? unit.previewBounds ?? canvas : canvas;
  unit.x = Math.max(margin, Math.min(bounds.width - margin, unit.x));
  unit.y = Math.max(margin, Math.min(bounds.height - margin, unit.y));
}

function getRepeatingRevivalPassive(unit) {
  const base=resolveSelectedSkillIds(unit?.skillIds,unit?.skillSelections).map(getSkillById)
    .find(skill=>skill?.slot === "passive" && skill.passiveTrigger?.revival && !isUnitSkillDisabled(unit,skill));
  return base ? getRuntimeSelectionSkill(unit,getRuntimeItemSkill(unit,base)) : null;
}

function isBattleDefeatState(unit) {
  return getUnitBattleForm(unit)?.countsForDefeat === false || (!unit.alive && unit.isWaiting && unit.revivalState?.countsWhileWaiting === false);
}

function queueRepeatingRevival(unit) {
  const passive=getRepeatingRevivalPassive(unit);
  if (!passive || unit.isSummon) return false;
  unit.revivalState={...passive.passiveTrigger.revival};
  unit.isWaiting=true;
  unit.reviveTicks=Math.max(1,Math.ceil(unit.revivalState.delay*BASE_ATTACK_COOLDOWN));
  const squad=unit.side === "enemy" ? enemySquad : playerSquad;
  if (canSquadContinueBattle(squad)) {
    const rapid=resolveSelectedSkillIds(unit.skillIds,unit.skillSelections).map(getSkillById)
      .filter(skill=>skill?.revivalOnly && isSkillExecutable(skill) && !isUnitSkillDisabled(unit,skill))
      .map(skill=>getRuntimeSelectionSkill(unit,getRuntimeItemSkill(unit,skill)))
      .find(skill=>(unit.skillCooldowns?.[skill.id] ?? 0)<=0);
    if (rapid) {
      unit.skillCooldowns ??= {};unit.skillCooldownTotals ??= {};
      unit.skillCooldowns[rapid.id]=getSkillCooldownTicks(rapid,unit);unit.skillCooldownTotals[rapid.id]=unit.skillCooldowns[rapid.id];
      unit.reviveTicks=1;unit.revivalState.instantSkillId=rapid.id;
    }
  }
  return true;
}

function tryPreventLethalDamage(unit,context={}) {
  if (!unit.alive) return false;
  const active=(unit.activeEffects ?? []).find(effect=>effect.mode === "hp_floor");
  if (active) {unit.hp=Math.max(1,active.value || 1);return true;}
  if (!context.damageTaken) return false;
  const base=(unit.skillIds ?? []).map(getSkillById).find(skill=>skill?.lethalActivation && !isUnitSkillDisabled(unit,skill) && canActivateSkill(unit,skill));
  if (!base) return false;
  const skill=getRuntimeSelectionSkill(unit,getRuntimeItemSkill(unit,base));
  if (!canPaySkillResourceCosts(unit,skill)) return false;
  const spent=spendSkillResourceCosts(unit,skill);
  unit.hp=1;
  triggerSpecialCastBonus(unit,skill);
  unit.skillUseCounts ??= {};unit.skillUseCounts[skill.id]=(unit.skillUseCounts[skill.id] || 0)+1;
  applySkill(unit,unit,skill,createSkillExecutionContext(spent));
  showSkillBubble(unit,skill.name,skill.icon);
  publishBattleEvents([{type:"cast_start",source:unit,target:unit,skill,reason:"치명 피해 조건 충족"},{type:"cast_complete",source:unit,target:unit,skill,resourceSpent:spent}]);
  return true;
}

function syncAliveState(unit, context = {}) {
  const events = [];
  if (unit.hp <= 0) {
    if (!context.forceDeath && (tryPreventLethalDamage(unit,context) || tryEnterLethalTransformation(unit,context))) return events;
    if (unit.companionFusion) endCompanionFusion(unit,{dead:true});
    const wasAlive = unit.alive;
    unit.hp = 0;
    unit.alive = false;
    syncTemporaryAllegiance(unit);
    if (wasAlive) {
      unit.killChainWindows?.clear();unit.killChainMarks?.clear();
      unit.temporaryRevival=null;
      unit.battleDeathX=unit.x;unit.battleDeathY=unit.y;
      if (unit.pendingAction) events.push({type:"cast_interrupt",source:unit,target:unit.pendingAction.target,skill:unit.pendingAction.skill,reason:"사망"});
      if (unit.channelAction) events.push(...finishBattleChannel(unit,"사망",{deferEvents:true}));
      unit.pendingAction=null;unit.castTimer=0;unit.castDuration=0;
      unit.isWaiting = false;
      const tabooRevive=!context.preventRevival && !unit.isSummon && unit.tabooRules?.has("reuse") && !tabooRevivedSides.has(unit.side);
      if (tabooRevive) {tabooRevivedSides.add(unit.side);unit.tabooImmediateRevive=true;}
      if (!tabooRevive && !context.preventRevival && !queueRepeatingRevival(unit) && !unit.isSummon && unit.revivesRemaining > 0) {
        unit.revivesRemaining--;
        unit.reviveTicks = Math.max(1, Math.ceil(normalizeBattleRules(unit.battleRules).reviveDelay * BASE_ATTACK_COOLDOWN));
        unit.isWaiting = true;
      }
      events.push({type:"death",source:context.source ?? null,target:unit,skill:context.skill,periodic:context.periodic,reason:context.reason ?? "HP 소진"});
      if (unit.isSummon && !unit.isEntityPreview) {pendingSummonDeaths.add(unit);refreshSummonCountBuffs(unit.owner ?? unit.summoner);}
      if (unit.isSummon && unit.ownerDiesOnDeath && unit.owner?.alive) {
        unit.owner.hp=0;
        events.push(...syncAliveState(unit.owner,{...context,deferEvents:true,reason:"소환수 사망 연동"}));
      }
    }
  }
  if (!context.deferEvents) publishBattleEvents(events);
  return events;
}

function activateWaitingUnit(unit, type) {
  const revival=type === "revive" ? unit.revivalState : null;
  if (revival) clearBattleEffects(unit);
  const rules = {...normalizeBattleRules(unit.battleRules),...(revival ? {reviveHpPercent:revival.hpPercent,reviveMpPercent:revival.mpPercent,reviveStPercent:revival.stPercent,revivePosition:revival.position} : {})};
  const preserveState = type === "reserve" || type === "swap";
  unit.alive = true;
  unit.isWaiting = false;
  unit.isReserve = false;
  unit.entryTicks = 0;
  unit.reviveTicks = 0;
  if (type !== "entry" || unit.dungeonMemberId == null) {
    unit.hp = type === "revive" ? Math.max(1, unit.maxHp * rules.reviveHpPercent / 100) : preserveState ? Math.max(1, unit.hp) : unit.maxHp;
  }
  if (type === "revive") {
    unit.mp = unit.maxMp * rules.reviveMpPercent / 100;
    unit.st = unit.maxSt * rules.reviveStPercent / 100;
    unit.exhausted = unit.st <= 0;
    unit.reviveInvulnerableTicks = Math.max(0, Math.ceil(rules.reviveInvulnerable * BASE_ATTACK_COOLDOWN));
    if (rules.revivePosition === "start" && Number.isFinite(unit.battleStartX) && Number.isFinite(unit.battleStartY)) {
      unit.x = unit.battleStartX;
      unit.y = unit.battleStartY;
      clampPosition(unit);
    } else if (revival && rules.revivePosition === "death" && Number.isFinite(unit.battleDeathX) && Number.isFinite(unit.battleDeathY)) {
      unit.x=unit.battleDeathX;unit.y=unit.battleDeathY;clampPosition(unit);
    }
  }
  unit.revivalState=null;
  unit.bp = type === "revive" ? (revival?.restoreBaseBp ? unit.baseBp : 0) : preserveState ? unit.bp : unit.baseBp;
  if (revival) unit.maxBp=unit.baseBp;
  unit.vx = 0;
  unit.vy = 0;
  if (!preserveState) unit.attackCooldown = 0;
  unit.pendingAction = null;
  unit.independentShot = null;
  unit.skillBubbleText = "";
  unit.skillBubbleIcon = "";
  if (revival?.instantSkillId) publishBattleEvents([{type:"cast_complete",source:unit,target:unit,skill:getSkillById(revival.instantSkillId)}]);
  publishBattleEvents([{type:type === "revive" ? "revive" : "battle_entry",source:unit,target:unit}]);
}

function getReserveCandidates(source) {
  const squad = source.side === "enemy" ? enemySquad : playerSquad;
  return squad.filter(unit => !unit.isSummon && unit.isReserve && unit.isWaiting && !unit.reservedForTemporarySwap)
    .sort((a,b) => (a.reserveOrder ?? 0) - (b.reserveOrder ?? 0));
}

function swapBattleUnitWithReserve(source, target, action) {
  if (!source?.alive || !target?.alive || target.isSummon || source.side !== target.side) return null;
  const reserve = getReserveCandidates(source)[Math.max(1, Number(action.reserveIndex) || 1) - 1];
  if (!reserve) return null;
  const position = {x:target.x,y:target.y};
  clearBattleEffects(target);
  clearBattleChannel(target);
  target.pendingAction = null;
  target.independentShot = null;
  target.castTimer = 0;
  target.castDuration = 0;
  target.alive = false;
  target.isReserve = true;
  target.isWaiting = true;
  target.entryTicks = 0;
  target.reviveTicks = 0;
  reserve.x = position.x;
  reserve.y = position.y;
  activateWaitingUnit(reserve,"swap");
  if (Number(action.duration) > 0) {
    target.reservedForTemporarySwap=true;
    reserve.temporaryReturnUnit=target;
    reserve.temporaryReserveTicks=Math.max(1,Math.ceil(action.duration*BASE_ATTACK_COOLDOWN));
  }
  publishBattleEvents([{type:"reserve_swap",source,target,reserve}]);
  return reserve;
}

function reviveBattleUnitWithSkill(source,target,action,skill) {
  if (!source?.alive || !target || target.alive || target.isSummon || target.isWaiting || target.isReserve || target.side !== source.side || target.hp > 0 || (action.temporaryReviveDuration>0 && target.temporaryReviveUsed)) return false;
  clearBattleEffects(target);clearBattleChannel(target);
  target.alive=true;target.isWaiting=false;target.isReserve=false;target.entryTicks=0;target.reviveTicks=0;
  target.hp=Math.max(1,target.maxHp*Math.max(1,Math.min(100,Number(action.reviveHpPercent)||50))/100);
  target.mp=target.maxMp*Math.max(0,Math.min(100,Number(action.reviveMpPercent ?? 100)))/100;
  target.st=target.maxSt*Math.max(0,Math.min(100,Number(action.reviveStPercent ?? 100)))/100;
  target.bp=0;target.exhausted=target.st<=0;target.vx=0;target.vy=0;target.pendingAction=null;target.castTimer=0;target.castDuration=0;
  target.reviveInvulnerableTicks=Math.max(0,Math.ceil((Number(action.reviveInvulnerable)||0)*BASE_ATTACK_COOLDOWN));
  if (action.revivePosition === "start" && Number.isFinite(target.battleStartX) && Number.isFinite(target.battleStartY)) {
    target.x=target.battleStartX;target.y=target.battleStartY;clampPosition(target);
  }
  if (action.temporaryReviveDuration>0) {
    target.temporaryReviveUsed=true;target.temporaryRevival={remainingTicks:Math.ceil(action.temporaryReviveDuration*BASE_ATTACK_COOLDOWN),skillId:skill?.id};
    const effects=[{id:"medic_stimulant",name:"각성제",stat:"atk",mode:"flat",value:0}];
    if (action.temporaryReviveAttackRatePercent>0) effects.push({id:"medic_zombie_attack",name:"좀비",stat:"attackSpeed",mode:"attack_rate_percent",value:action.temporaryReviveAttackRatePercent});
    if (action.temporaryReviveCastTimePercent<100) effects.push({id:"medic_zombie_cast",name:"좀비",stat:"castSpeed",mode:"cast_time_percent",value:action.temporaryReviveCastTimePercent-100});
    for(const effect of effects) applyTimedEffectAction(source,target,{type:"add_buff",duration:action.temporaryReviveDuration,effect:{...effect,polarity:"beneficial",dispellable:false}},skill);
  }
  publishBattleEvents([{type:"revive",source,target,skill}]);
  return true;
}

function deployReserveWithSkill(source,action,skill) {
  if (!source?.alive) return null;
  const reserve=getReserveCandidates(source)[Math.max(1,Number(action.reserveIndex)||1)-1];
  if (!reserve) return null;
  reserve.x=source.x;reserve.y=source.y;activateWaitingUnit(reserve,"swap");
  if (Number(action.duration) > 0) reserve.temporaryReserveTicks=Math.max(1,Math.ceil(action.duration*BASE_ATTACK_COOLDOWN));
  publishBattleEvents([{type:"reserve_deploy",source,target:reserve,skill}]);
  return reserve;
}

function returnTemporaryReserveUnit(unit) {
  const returning=unit.temporaryReturnUnit;
  unit.temporaryReserveTicks=null;unit.temporaryReturnUnit=null;
  if (unit.alive) {
    clearBattleEffects(unit);clearBattleChannel(unit);unit.pendingAction=null;unit.castTimer=0;unit.castDuration=0;
    unit.alive=false;unit.isReserve=true;unit.isWaiting=true;unit.entryTicks=0;unit.reviveTicks=0;
  }
  if (returning?.reservedForTemporarySwap) {
    returning.reservedForTemporarySwap=false;
    if (returning.isReserve && returning.isWaiting && returning.hp > 0) {
      returning.x=unit.x;returning.y=unit.y;activateWaitingUnit(returning,"swap");
    }
  }
}

function updateTemporaryReserveDeployments() {
  [...playerSquad,...enemySquad].forEach(unit=>{
    if (unit.temporaryReserveTicks == null) return;
    if (!unit.alive || --unit.temporaryReserveTicks <= 0) returnTemporaryReserveUnit(unit);
  });
}

function deployReserveReinforcements(squad) {
  const regularUnits = squad.filter(unit => !unit.isSummon);
  const activeLimit = Math.max(1, Number(regularUnits[0]?.squadActiveLimit) || regularUnits.length || 1);
  const occupied = regularUnits.filter(unit => !unit.isReserve
    && (unit.alive || (unit.isWaiting && (unit.entryTicks > 0 || unit.reviveTicks > 0)))).length;
  let vacancies = Math.max(0, activeLimit - occupied);
  const reserves = regularUnits.filter(unit => unit.isReserve && unit.isWaiting)
    .sort((a,b) => (a.reserveOrder ?? 0) - (b.reserveOrder ?? 0));
  while (vacancies > 0 && reserves.length) {
    const reserve = reserves.shift();
    activateWaitingUnit(reserve, "reserve");
    vacancies--;
  }
}

function updateTemporaryRevivals() {
  for (const unit of [...playerSquad,...enemySquad]) {
    if (!unit.temporaryRevival) continue;
    if (!unit.alive) {unit.temporaryRevival=null;continue;}
    if (--unit.temporaryRevival.remainingTicks>0) continue;
    const skill=getSkillById(unit.temporaryRevival.skillId);unit.temporaryRevival=null;
    unit.hp=0;syncAliveState(unit,{source:unit,skill,forceDeath:true,preventRevival:true,reason:"각성제 종료"});
  }
}

function updateBattleReentries() {
  updateTemporaryRevivals();
  updateTemporaryReserveDeployments();
  [...playerSquad, ...enemySquad].forEach(unit => {
    if (unit.reviveInvulnerableTicks > 0) unit.reviveInvulnerableTicks--;
  });
  [...playerSquad, ...enemySquad].forEach(unit => {
    if (unit.alive || !unit.isWaiting) return;
    if (unit.revivalState) {
      tickSkillCooldowns(unit);
      // A queued revival must not rescue a side consisting only of defeat states.
      if (!canSquadContinueBattle(unit.side === "enemy" ? enemySquad : playerSquad)) return;
    }
    if (unit.entryTicks > 0 && --unit.entryTicks <= 0) activateWaitingUnit(unit, "entry");
    else if (unit.reviveTicks > 0 && --unit.reviveTicks <= 0) activateWaitingUnit(unit, "revive");
  });
  deployReserveReinforcements(playerSquad);
  deployReserveReinforcements(enemySquad);
}

function updateRuntimeRuleOverrides() {
  [...playerSquad,...enemySquad].forEach(unit => {
    const equipmentWasDisabled=getRuntimeModifierSuppression(unit);
    if (!unit.alive) {
      const hadOverrides=(unit.runtimeRuleOverrides ?? []).length > 0;
      unit.runtimeRuleOverrides=[];
      if (hadOverrides) refreshBattleEquipmentRuleState(unit);
      return;
    }
    unit.runtimeRuleOverrides=(unit.runtimeRuleOverrides ?? []).filter(rule=>rule.remainingTicks === null || --rule.remainingTicks > 0);
    const equipmentIsDisabled=getRuntimeModifierSuppression(unit);
    if (equipmentWasDisabled !== equipmentIsDisabled) refreshBattleEquipmentRuleState(unit);
  });
}

function getOriginalBattleSquad(side) {
  return [...playerSquad,...enemySquad].filter(unit=>(unit.temporaryAllegiance?.side ?? unit.side)===side);
}

function canSquadContinueBattle(squad) {
  const members=squad === playerSquad ? getOriginalBattleSquad("player") : squad === enemySquad ? getOriginalBattleSquad("enemy") : squad;
  return members.some(unit => !isBattleDefeatState(unit) && ((unit.alive && (isUnitBattleTargetable(unit) || (unit.activeEffects ?? []).some(effect=>effect.blockExternalTargeting))) || (!unit.isSummon && unit.isWaiting
    && (unit.isReserve || unit.entryTicks > 0 || unit.reviveTicks > 0))));
}

function triggerEffect(unit, effectType) {
  unit.effectType = effectType;
  unit.effectTimer = EFFECT_DURATION;
}

function placeSquadForBattle(units, side) {
  const fieldWidth = canvas.width || 400;
  const fieldHeight = canvas.height || 300;

  units.forEach(unit => {
    unit.x = side === "enemy"
      ? fieldWidth * (0.7 + Math.random() * 0.25)
      : fieldWidth * (0.05 + Math.random() * 0.25);
    unit.y = fieldHeight * (0.08 + Math.random() * 0.84);
    clampPosition(unit);
    unit.battleStartX = unit.x;
    unit.battleStartY = unit.y;
  });
}

let isImmediateBattleResolving = false;
let lastResolvedBattleResult = "";
// Optional headless result sink. Combat and victory checks stay shared with the UI.
let battleResultSink = null;

async function finishBattle(result) {
  updateResources(0);
  lastBattleDurationMs = battleStartedAt ? Date.now() - battleStartedAt : lastBattleDurationMs;
  lastResolvedBattleResult = result;
  isBattleRunning = false;
  resetBattlePlayback();
  if (battleResultSink) {
    battleResultSink(result);
    clearBattleSummons();
    return;
  }
  updateBattleButton();

  const record = createBattleRecord(result);
  [...playerSquad, ...enemySquad].forEach(clearBattleEffects);
  clearBattleSummons();
  battleFields = [];
  if (typeof resetBattleRunes === "function") resetBattleRunes();
  battleRecordsJson.unshift(record);
  recordPage = 1;
  try {
    await saveBattleRecordsJson();
    renderBattleRecords();
  } catch (error) {
    logError("battle", "전투 종료 기록 저장 처리 중 실패했습니다.", error);
    alert("전투 기록을 저장하지 못했습니다.");
  }
  log(result);

  battleStartedAt = null;
  battleStartedAtText = "";
  lastResourceUpdateAt = null;
  renderBattleEventLogs();
}

function prepareBattleSession({ openScreen = true, hunt = null } = {}) {
  clearBattleSummons();
  resetBattleEvents();
  skillAreaImpacts = [];
  skillChainImpacts = [];
  battleFields = [];
  if (typeof resetBattleRunes === "function") resetBattleRunes();
  playerSquad = playerSquad.filter(unit => !unit.isSummon);
  enemySquad = enemySquad.filter(unit => !unit.isSummon);
  projectiles = [];
  if (hunt) {
    playerSquad = createSquadFromCharacterIds(hunt.ids);
    enemySquad = hunt.opponents ? createSquadFromCharacterIds(hunt.opponents, "enemy") : [];
    if(hunt.allyIndex!=null){
      const ally=createEnemy(hunt.allyIndex);
      playerSquad.push({...ally,side:'player',id:hunt.allyId,name:monsterJson[hunt.allyIndex].label,
        faction:playerSquad[0]?.faction,isDungeonAlly:true});
    }
    for (const index of hunt.enemies) enemySquad.push(createEnemy(index));
  } else rebuildPlayerSquadFromSelection();
  if (!hunt && battleMode === 'duel') {
    enemySquad = createDuelSquad('enemy');
    if (playerSquad.length < 1 || enemySquad.length < 1 || playerSquad.length > 10 || enemySquad.length > 10) {
      alert('양쪽 진영에 캐릭터와 몬스터를 합쳐 각각 1~10명을 선택해주세요.');
      return false;
    }
  }
  if (playerSquad.length < 1) {
    alert("최소 1명 필요");
    return false;
  }

  if (enemySquad.length < 1) {
    alert("적을 1명 이상 추가해주세요");
    return false;
  }

  if (typeof snapshotBattleSynergies === "function") snapshotBattleSynergies();

  const missingEntity = [...playerSquad, ...enemySquad].flatMap(unit => getEquippedSkills(unit))
    .flatMap(skill => skill.actions).find(action => action.type === 'summon_entity' && !getEntityById(action.entityId));
  if (missingEntity) { alert(`소환 Entity를 찾을 수 없습니다: ${missingEntity.entityId}`); return false; }
  battleEntitySnapshot = structuredClone(entitiesJson);

  if (openScreen) {
    openBattleScreenModal();
    showBattleScreenTab("status");
  }

  clearBattleEventLogs();
  playerSquad.forEach(resetUnitForBattle);
  enemySquad.forEach(resetUnitForBattle);
  placeSquadForBattle(playerSquad, "player");
  placeSquadForBattle(enemySquad, "enemy");
  if (hunt) hunt.initialize(playerSquad);

  initializeTabooRules();
  lastBattleDurationMs = 0;
  battleStartedAt = Date.now();
  battleStartedAtText = new Date(battleStartedAt).toISOString();
  lastResourceUpdateAt = battleStartedAt;
  isBattleRunning = true;
  resetBattlePlayback();
  [...playerSquad, ...enemySquad].filter(unit => unit.alive).forEach(unit => {
    publishBattleEvents([{type:"battle_entry",source:unit,target:unit}]);
  });
  updateBattleButton();
  return true;
}

function startBattle() {
  if (isBattleRunning) {
    return;
  }

  if (!prepareBattleSession({ openScreen: true })) {
    return;
  }

  log("전투 시작!");
}

function abortBattle() {
  [...playerSquad, ...enemySquad].forEach(clearBattleEffects);
  clearBattleSummons();
  skillAreaImpacts = [];
  skillChainImpacts = [];
  battleFields = [];
  if (typeof resetBattleRunes === "function") resetBattleRunes();
  if (!isBattleRunning) {
    return;
  }

  lastBattleDurationMs = battleStartedAt ? Date.now() - battleStartedAt : lastBattleDurationMs;
  isBattleRunning = false;
  battleStartedAt = null;
  resetBattlePlayback();
  battleStartedAtText = "";
  lastResourceUpdateAt = null;
  updateBattleButton();
  renderBattleEventLogs();
  log("전투 중단");
  battleResultSink?.onAbort?.();
}

function toggleBattle() {
  if (isBattleRunning) {
    abortBattle();
  } else {
    startBattle();
  }
}

function setSpeed(speed) {
  accrueBattleTicks(performance.now());
  gameSpeed = speed;
  updateBattleSpeedButtons();
  log(`배속 x${speed}`);
}

function updateBattleSpeedButtons() {
  if (typeof document === 'undefined' || !document.querySelectorAll) return;
  document.querySelectorAll('[data-battle-speed]').forEach(button => {
    button.setAttribute('aria-pressed', String(Number(button.dataset.battleSpeed) === gameSpeed));
  });
}

function updateBattleButton() {
  battleBtnEl.innerText = "전투 시작";
  battleBtnEl.disabled = isBattleRunning || isImmediateBattleResolving;
  if (abortBattleBtnEl) {
    abortBattleBtnEl.disabled = !isBattleRunning || isImmediateBattleResolving;
  }
  if (quickBattleResultBtnEl) {
    quickBattleResultBtnEl.disabled = isImmediateBattleResolving;
  }
}

async function showImmediateBattleResult() {
  if (isImmediateBattleResolving) {
    return;
  }

  if (!isBattleRunning && !prepareBattleSession({ openScreen: false })) {
    return;
  }

  isImmediateBattleResolving = true;
  updateBattleButton();
  const maxTicks = 60 * 60 * 10;
  let ticks = 0;
  log("전투 결과를 바로 계산합니다.");

  try {
    while (isBattleRunning && ticks < maxTicks) {
      runBattleTick();
      ticks++;

      if (ticks % 1000 === 0) {
        await new Promise(resolve => setTimeout(resolve, 0));
      }
    }

    draw();
    updateStatusUI();

    if (isBattleRunning) {
      isImmediateBattleResolving = false;
      abortBattle();
      alert("제한 시간 안에 승패가 나지 않아 전투를 중단했습니다.");
      return;
    }

    log(`전투 결과 계산 완료 (${ticks}틱)`);
    alert(`전투 결과: ${lastResolvedBattleResult}`);
  } finally {
    isImmediateBattleResolving = false;
    updateBattleButton();
  }
}

window.startBattle = startBattle;
window.abortBattle = abortBattle;
window.showImmediateBattleResult = showImmediateBattleResult;

function updateMovement() {
  playerSquad.forEach(unit => moveUnit(unit, enemySquad));
  enemySquad.forEach(unit => moveUnit(unit, playerSquad));
  updateSummonSynergies();
}

function getContactSupportApproach(unit, skills = getEquippedSkills(unit)) {
  for (const skill of skills) {
    if ((unit.skillCooldowns?.[skill.id] || 0)>0 || !canPaySkillResourceCosts(unit,skill)) continue;
    for (const action of skill.actions.filter(a=>a.contactRange && a.target === "ally")) {
      const target=resolveSkillActionTarget(unit,{...action,contactRange:false,unlimitedRange:true},null,skill);
      if (target && target!==unit) return {target,action};
    }
  }
  return null;
}

function isFixedArtillery(config) {
  return config?.ai === "stationary" && config.entityId.startsWith("engineer_");
}

function getArtilleryRange(config) {
  const attack=getUnitSkill(config)?.actions.find(action=>action.type === "deal_damage");
  return attack ? getActionRangePixels(config,attack) : getUnitRange(config);
}

function getPlacementEnemies(unit) {
  return getActiveBattleEntities(unit.side === "enemy" ? playerSquad : enemySquad)
    .filter(enemy=>canDirectlyTarget(unit,enemy)).sort((a,b)=>distance(unit,a)-distance(unit,b));
}

// Movement and cast selection must agree even when the weapon outranges the installation.
function getPlacementPlan(unit,skill) {
  const domain=skill.id === "skill_class_spellblade_ranged";
  if (!domain && !skill.id?.startsWith("skill_class_engineer_")) return null;
  let range=Infinity;
  if (domain) {
    for (const action of skill.actions) if (action.type === "create_field")
      range=Math.min(range,action.fieldRadius*ATTACK_RANGE_UNIT);
  } else {
    for (const action of skill.actions) {
      if (action.type !== "summon_entity") continue;
      const config=getSummonConfiguration(unit,action);
      if (isFixedArtillery(config) && canSummonBattleUnit(unit,action,skill))
        range=Math.min(range,getArtilleryRange(config));
    }
  }
  if (!Number.isFinite(range)) return null;
  const enemies=getPlacementEnemies(unit);
  if (!domain) return {target:enemies[0],range};
  const injured=getActiveBattleEntities(getSummonSquad(unit)).filter(ally=>ally!==unit && ally.hp<ally.maxHp);
  // Compare the first point on each approach where the enemy enters both circles.
  let best=null,bestScore=-Infinity;
  for (const target of enemies) {
    const dist=distance(unit,target),travel=Math.max(0,dist-range);
    const ratio=travel/(dist || 1);
    const point={x:unit.x+(target.x-unit.x)*ratio,y:unit.y+(target.y-unit.y)*ratio};
    const heals=injured.filter(ally=>distance(point,ally)<=range).length;
    const score=heals*range-travel;
    if (score>bestScore) {bestScore=score;best=target;}
  }
  // When no enemy can be targeted, allow healing only for an actual wound.
  if (!best && (unit.hp<unit.maxHp || injured.some(ally=>distance(unit,ally)<=range))) return null;
  return {target:best,range};
}

// The watch captain orders a five-second focus volley. Taunts, concealment,
// range and loss of the target still take precedence over the order.
subscribeBattleEvent('cast_complete',(event,{source,target})=>{
  if(event.skillId!=='skill_jushin_cheonghaejin_watch_chief' || !target?.alive || source.side===target.side)return;
  for(const ally of getOriginalBattleSquad(source.side)){
    if(ally.alive && !ally.isSummon && ally.side===source.side)
      ally.volleyOrder={target,until:combatEventTick+5*BASE_ATTACK_COOLDOWN};
  }
});

function volleyTarget(unit){
  const order=unit.volleyOrder;
  if(!order || combatEventTick>=order.until || !order.target.alive || order.target.side===unit.side)return null;
  return canDirectlyTarget(unit,order.target) ? order.target : null;
}

function moveUnit(unit, targets) {
  if(unit.combatRules?.locked){unit.vx=unit.vy=0;unit.isMoving=false;return;}
  if(isRobotTransition(unit)){unit.vx=unit.vy=0;unit.isMoving=false;return;}
  if (unit.commandOnly || unit.suspendedTicks>0) {unit.vx=unit.vy=0;unit.isMoving=false;return;}
  if (!unit.alive) {
    return;
  }

  const hpPercent=unit.maxHp > 0 ? unit.hp/unit.maxHp*100 : 0;
  if (unit.retreatHpBelow > 0 && hpPercent > unit.retreatHpBelow) unit.retreatHpBelow=0;
  const transform=(unit.activeEffects ?? []).find(effect=>effect.kind === "transform");
  if (unit.castTimer > 0 || unit.channelAction || transform?.immobile || hasBattleState(unit,"stun") || hasBattleState(unit,"root")) {
    unit.vx = 0;
    unit.vy = 0;
    unit.isMoving = false;
    return;
  }

  const charm=(unit.activeEffects ?? []).find(effect=>effect.kind === "state" && effect.state === "charm");
  if (charm) targets=[...playerSquad,...enemySquad].filter(candidate=>candidate.alive && candidate.effectCasterId === charm.casterId);
  else targets=targets.filter(target=>canDirectlyTarget(unit,target));
  const taunt=getTauntTarget(unit);
  if (taunt && !charm) targets=[taunt];
  else if(!charm && unit.volleyOrder){
    const focus=volleyTarget(unit);
    if(focus && targets.includes(focus))targets=[focus];
  }
  if (hasBattleState(unit,"flee")) targets=getActiveBattleEntities(unit.side === "enemy" ? playerSquad : enemySquad).sort((a,b)=>distance(unit,a)-distance(unit,b));
  const supportForm=(transform?.movementTarget === "injured_ally" || unit.robotState?.mode === "support") && !(taunt && !taunt.alive);
  if (!charm && !hasBattleState(unit,"flee") && supportForm) {
    targets=(unit.side === "enemy" ? enemySquad : playerSquad).filter(candidate=>candidate !== unit && candidate.alive && candidate.hp>0 && candidate.hp<candidate.maxHp && !getUnitBattleForm(candidate)?.blockHealing)
      .sort((a,b)=>a.hp/a.maxHp-b.hp/b.maxHp || distance(unit,a)-distance(unit,b));
  }
  if (!charm && !hasBattleState(unit,"flee") && !(taunt && !taunt.alive) && unit.isSummon && unit.ai === "healer") {
    targets = getSummonSquad(unit).filter(candidate => candidate !== unit && candidate.alive && candidate.hp < candidate.maxHp);
  }
  // Reuse runtime skill construction only within this movement decision.
  // No state/effect processing occurs until the decision has finished.
  let movementSkills;
  const getMovementSkills = () => movementSkills ??= getEquippedSkills(unit);
  const contactSupport=!charm && !hasBattleState(unit,"flee") && !supportForm && !(taunt && !taunt.alive) ? getContactSupportApproach(unit,getMovementSkills()) : null;
  if (contactSupport) targets=[contactSupport.target];
  const marked=!charm && !taunt && !hasBattleState(unit,"flee") ? getPendingTortureTarget(unit) : null;
  if (marked) targets=[marked];
  let placement;
  if (!marked && !taunt && !charm && !contactSupport && !supportForm && !hasBattleState(unit,"flee") && !hasBattleState(unit,"silence")) {
    for (const skill of getMovementSkills()) {
      if (unit.skillCooldowns?.[skill.id]>0) continue;
      const plan=getPlacementPlan(unit,skill);
      if (!plan?.target || !canActivateSkill(unit,skill) || !canPaySkillResourceCosts(unit,skill,getNextSkillModifier(unit).resourceCostPercent)) continue;
      placement=plan;targets=[plan.target];break;
    }
  }
  const target = targets.find(candidate => candidate.alive || candidate === contactSupport?.target || candidate === taunt);
  if (unit.isSummon) unit.combatFocusTarget=target ?? null;
  if (!target) {
    unit.vx=unit.vy=0;unit.isMoving=false;
    return;
  }

  const dx = target.x - unit.x;
  const dy = target.y - unit.y;
  const dist = Math.hypot(dx, dy);

  if (dist === 0) {
    return;
  }

  const speed = (unit.speed ?? ROLE_STATS[unit.role]?.speedMultiplier ?? 1) * (unit.exhausted ? EXHAUSTED_MOVE_MULTIPLIER : 1);
  let readySkill;
  for (const base of getMovementSkills()) {
    if ((Number(unit.skillCooldowns?.[base.id]) || 0) > 0) continue;
    const skill=getRuntimeComboSkill(unit,base);
    if (canPaySkillResourceCosts(unit,skill,getNextSkillModifier(unit).resourceCostPercent)
        && skill.actions.some(action=>action.target === "enemy")) {
      readySkill=skill;
      break;
    }
  }
  const weaponRanges=(unit.weaponAttackStates ?? []).filter(state=>!isShieldGuard(state.weapon.attackSkillId)).map(state=>getIndependentWeaponRange(unit,state.weapon)*ATTACK_RANGE_UNIT).filter(range=>range>0);
  const basicRange=!getBasicAttackReplacement(unit) && weaponRanges.length>1 ? Math.min(getUnitRange(unit),...weaponRanges) : getUnitRange(unit);
  const supportAction=supportForm ? getMovementSkills().flatMap(skill=>skill.actions).find(action=>action.type === "heal" && action.target === "ally") : null;
  const desiredRange=placement?.range ?? (contactSupport ? COLLISION_DISTANCE : charm ? COLLISION_DISTANCE : supportAction ? getActionRangePixels(unit,supportAction) : readySkill
    ? Math.min(getUnitRange(unit),...readySkill.actions.filter(action=>action.target === "enemy").map(action=>getActionRangePixels(unit,action)))
    : basicRange)+getUnitSizeRangeBonus(unit,target);

  if ((unit.activeEffects ?? []).some(effect=>effect.mode === "stealth" && effect.holdAttacks) || hasBattleState(unit,"flee") || (unit.retreatHpBelow > 0 && hpPercent <= unit.retreatHpBelow)) {
    unit.vx = -(dx / dist) * speed;
    unit.vy = -(dy / dist) * speed;
  } else if (dist > desiredRange) {
    const charging=unit.combatRules?.charge && dist<=3*ATTACK_RANGE_UNIT;
    const step=charging ? Math.min(speed*4,dist-desiredRange+.001) : placement ? Math.min(speed,dist-desiredRange+0.001) : speed;
    unit.vx = (dx / dist) * step;
    unit.vy = (dy / dist) * step;
  } else if (!placement && !charm && dist < desiredRange - 5 && ["ranged", "healer"].includes(unit.ai ?? unit.role)) {
    unit.vx = -(dx / dist) * speed;
    unit.vy = -(dy / dist) * speed;
  } else {
    unit.vx = 0;
    unit.vy = 0;
  }

  unit.isMoving = Math.hypot(unit.vx, unit.vy) > 0;

  const startX = unit.x, startY = unit.y;
  unit.x += unit.vx;
  unit.y += unit.vy;
  clampPosition(unit);
  unit.moveDistanceTotal = (unit.moveDistanceTotal ?? 0) + Math.hypot(unit.x-startX, unit.y-startY) / ATTACK_RANGE_UNIT;
  processMovementEffectTriggers(unit);
}

function resolveCollision() {
  const units = [...playerSquad, ...enemySquad];

  for (let i = 0; i < units.length; i++) {
    for (let j = i + 1; j < units.length; j++) {
      const a = units[i];
      const b = units[j];

      if (!a.alive || !b.alive || a.collidable === false || b.collidable === false || a.suspendedTicks>0 || b.suspendedTicks>0) {
        continue;
      }

      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);

      const separation=getUnitCollisionDistance(a,b);
      if (dist >= separation || dist === 0) {
        continue;
      }

      const overlap = (separation - dist) / 2;
      const nx = dx / dist;
      const ny = dy / dist;

      a.x -= nx * overlap;
      a.y -= ny * overlap;
      b.x += nx * overlap;
      b.y += ny * overlap;

      clampPosition(a);
      clampPosition(b);
    }
  }
}

function resolveBattleDefeat() {
  const playersContinue = canSquadContinueBattle(playerSquad);
  const enemiesContinue = canSquadContinueBattle(enemySquad);
  if (!playersContinue || !enemiesContinue) {
    finishBattle(playersContinue === enemiesContinue ? "무승부" : playersContinue ? "승리" : "패배");
    return true;
  }
  return false;
}

function updateCombat() {
  if (resolveBattleDefeat()) return;
  // Snapshot actors once, but resolve teams at each action: a previous actor may convert a target.
  const actors=[...playerSquad,...enemySquad].filter(unit=>unit.alive && !unit.removed && unit.targetable !== false && !(unit.suspendedTicks>0));
  for (const unit of actors) {
    const allies=getActiveBattleEntities(unit.side === "enemy" ? enemySquad : playerSquad);
    const enemies=getActiveBattleEntities(unit.side === "enemy" ? playerSquad : enemySquad);
    takeAction(unit,allies,enemies);
  }
}

function getBasicBattleSkill(unit) {
  if (!getLifeCycleForm(unit) && getLethalTransformationPassive(unit)?.passiveTrigger.lethalTransformation.bodyBasicAttack)
    return getUnitSkill(unit,DEFAULT_ATTACK_SKILL_ID);
  // Equipped weapons choose the action; role AI is only the unarmed fallback.
  const unarmedHealer = !(unit.weaponAttacks?.length) && (unit.ai ?? unit.role) === "healer";
  return getUnitSkill(unit, unarmedHealer ? DEFAULT_HEAL_SKILL_ID : DEFAULT_ATTACK_SKILL_ID);
}

// A passive shot has its own wind-up; it never occupies the main cast or weapon timers.
function updateIndependentShot(unit, allies, enemies) {
  const passiveId = unit.skillIds?.find(id => getSkillById(id)?.independentAttackSkillId);
  const passive = passiveId && getSkillById(passiveId);
  const base = passive && getSkillById(passive.independentAttackSkillId);
  if (!base || isUnitSkillDisabled(unit,passive) || isUnitSkillDisabled(unit,base)
      || hasBattleState(unit,"disarm") || hasBattleState(unit,"stun")
      || hasBattleState(unit,"flee") || hasBattleState(unit,"charm")) {
    unit.independentShot = null;
    return;
  }
  if (unit.independentShot?.skill.id !== base.id) unit.independentShot = null;
  if (!unit.independentShot) {
    if (unit.skillCooldowns[passive.id] > 0) return;
    const skill = getRuntimeSelectionSkill(unit,getRuntimeItemSkill(unit,base));
    const target = resolveSkillTarget(unit,skill,allies,enemies);
    if (!target) return;
    const interval = Math.max(1,Math.round(skill.fixedAttackInterval * BASE_ATTACK_COOLDOWN));
    unit.skillCooldowns[passive.id] = unit.skillCooldownTotals[passive.id] = interval;
    unit.independentShot = {skill,target,ticks:Math.round(skill.castTime * BASE_ATTACK_COOLDOWN)};
    if (unit.independentShot.ticks > 0) return;
  }
  if (--unit.independentShot.ticks > 0) return;
  const {skill,target} = unit.independentShot;
  unit.independentShot = null;
  if (!target.alive || !canDirectlyTarget(unit,target)) return;
  recordBattleActionUse(unit,skill);
  showSkillBubble(unit,skill.name,skill.icon);
  breakAttackConcealment(unit,skill);
  dispatchSkillActions(unit,target,skill,true,true);
}

function takeAction(unit, allies, enemies) {
  if (!unit.alive) return;
  if (unit.commandOnly || unit.suspendedTicks>0) return;
  tickSkillCooldowns(unit);
  updateIndependentShot(unit,allies,enemies);
  if (isRobotTransition(unit)) return;
  if (unit.weaponFlower) {updateWeaponFlower(unit);return;}
  if (unit.retreatHpBelow > 0 && unit.maxHp > 0 && unit.hp/unit.maxHp*100 <= unit.retreatHpBelow) return;
  if (hasBattleState(unit,"stun")) return;
  if (hasBattleState(unit,"flee") || hasBattleState(unit,"charm")) return;
  const hasIndependentWeapons=!unit.companionFusion && !getBasicAttackReplacement(unit) && (getWeaponControlPassive(unit) || (unit.weaponAttackStates?.length ?? 0)>1);
  if (getWeaponControlPassive(unit)) getControlledWeaponStates(unit);
  if (unit.attackCooldown > 0) unit.attackCooldown--;
  for (const state of unit.weaponAttackStates ?? []) {
    if (state.cooldown > 0) state.cooldown--;
  }
  const corpse=getTauntTarget(unit);
  if (corpse && !corpse.alive) {
    if (unit.channelAction) finishBattleChannel(unit,"도발 대상 사망");
    if (unit.pendingAction && unit.pendingAction.target !== corpse) interruptBattleCast(unit,"시체 도발");
    for (const state of unit.weaponAttackStates ?? []) {state.castTimer=0;state.target=null;}
    if (updateCast(unit)) return;
    if (!isShieldGuard(unit.attackSkillId) && !hasBattleState(unit,"disarm") && unit.attackCooldown<=0 && distance(unit,corpse)<=Math.max(COLLISION_DISTANCE,getUnitRange(unit))) {
      if (getUnitAttackType(unit) === "physical") spendStForPhysicalAttack(unit);
      startCast(unit,{type:"attack",target:corpse,skill:getUnitSkill(unit,DEFAULT_ATTACK_SKILL_ID),corpseTaunt:true});
    }
    return;
  }
  if (updateBattleChannel(unit)) return;
  if (updateCast(unit)) {
    return;
  }

  // Finish an already committed weapon cast before selecting the next action.
  if (hasBattleState(unit,"disarm")) {
    for (const state of unit.weaponAttackStates ?? []) {state.castTimer=0;state.target=null;}
    if (unit.pendingAction?.type === "attack") interruptBattleCast(unit,"기본 공격 금지");
  }
  if (!hasBattleState(unit,"disarm") && hasIndependentWeapons && unit.weaponAttackStates.some(state=>state.castTimer>0)) {
    updateIndependentWeaponAttacks(unit,enemies,false);
    return;
  }

  if ((unit.activeEffects ?? []).some(effect=>effect.mode === "stealth" && effect.holdAttacks)) return;
  if (tryUseReadySkill(unit, allies, enemies)) {
    return;
  }
  if (hasBattleState(unit,"disarm")) return;

  if (unit.basicAttackDisabled || getUnitBattleForm(unit)?.basicAttackDisabled) return;
  if (hasIndependentWeapons) {
    updateIndependentWeaponAttacks(unit,enemies);
    return;
  }

  if (unit.attackCooldown > 0) {
    return;
  }

  const basicSkill = getBasicBattleSkill(unit);
  if (isShieldGuard(basicSkill?.id)) return;
  const target = resolveSkillTarget(unit, basicSkill, allies, enemies);
  if (!target) {
    return;
  }

  if (unit.hp<getInstantCastHpCost(unit,basicSkill)) return;
  if (getBasicAttackReplacement(unit)) {startCast(unit,{type:"attack",target,skill:basicSkill,ranged:true});return;}
  if (isMagicAttackUnit(unit)) {
    if (!hasEnoughMpForAction(unit)) {
      return;
    }

    spendMpForAction(unit);
    startCast(unit, { type: "attack", target, skill:basicSkill, ranged: getUnitRange(unit) > ATTACK_RANGE_UNIT });
  } else {
    if (!hasEnoughStForPhysicalAttack(unit)) {
      return;
    }

    spendStForPhysicalAttack(unit);
    startCast(unit, { type: "attack", target, skill:basicSkill, ranged: getUnitRange(unit) > ATTACK_RANGE_UNIT });
  }
}

function tickSkillCooldowns(unit) {
  Object.keys(unit.skillCooldowns ?? {}).forEach(skillId => {
    unit.skillCooldowns[skillId] = Math.max(0, (Number(unit.skillCooldowns[skillId]) || 0) - 1);
  });
  syncCompanionSkillCooldowns(unit);
}

function tryUseReadySkill(unit, allies, enemies) {
  if (getPendingTortureTarget(unit)) return false;
  if ((unit.activeEffects ?? []).some(effect=>effect.mode === "stealth" && effect.holdAttacks)) return false;
  if (hasBattleState(unit,"flee") || hasBattleState(unit,"charm")) return false;
  if (hasBattleState(unit,"stun") || hasBattleState(unit,"silence")) return false;
  const nextSkillModifier=getNextSkillModifier(unit);
  const skill = getEquippedSkills(unit).map(candidate => getRuntimeComboSkill(unit,candidate)).find(candidate => {
    const cooldownLeft = Number(unit.skillCooldowns?.[candidate.id]) || 0;
    return cooldownLeft <= 0 && canPaySkillResourceCosts(unit, candidate, nextSkillModifier.resourceCostPercent) && unit.hp>=getInstantCastHpCost(unit,candidate,nextSkillModifier)+getSkillResourceCosts(candidate).filter(c=>c.resource === "HP").reduce((sum,c)=>sum+getResourceCostAmount(unit,c,nextSkillModifier.resourceCostPercent,candidate),0) && resolveSkillTarget(unit, candidate, allies, enemies);
  });

  if (!skill) {
    return false;
  }

  const target = resolveSkillTarget(unit, skill, allies, enemies);
  beginOffensiveAction(unit,skill);
  const reloadInfo=getReloadCastInfo(unit,skill,nextSkillModifier);
  const resourceSpent=spendSkillResourceCosts(unit, skill, nextSkillModifier.resourceCostPercent);
  consumeNextSkillModifier(unit,nextSkillModifier);
  showSkillBubble(unit, skill.runtimeCombo ? `${skill.name} · ${skill.runtimeCombo.stageName}` : skill.name, skill.icon);
  startCast(unit, { type: "skill", target, skill, reloadInfo, resourceSpent, skillModifier:nextSkillModifier, ranged: distance(unit, target) > ATTACK_RANGE_UNIT });
  return true;
}

function showSkillBubble(unit, text, icon = "") {
  unit.skillBubbleText = String(text ?? "");
  unit.skillBubbleIcon = typeof recordImagePath === "function" ? recordImagePath(icon) : String(icon ?? "");
  unit.skillBubbleTimer = 90;
}

function resolveSkillTarget(unit, skill, allies, enemies) {
  if (!isSkillExecutable(skill) || !canActivateSkill(unit,skill)) return null;
  const placement=getPlacementPlan(unit,skill);
  if (placement && (!placement.target || distance(unit,placement.target)>placement.range)) return null;
  if (skill.runeChannel) return getOwnedBattleRunes(unit).length ? unit : null;
  if (skill.torture) {
    const range=skill.torture.isolation ? skill.tuning.range*ATTACK_RANGE_UNIT : COLLISION_DISTANCE;
    return (unit.side === "enemy" ? playerSquad : enemySquad).filter(target=>target.alive && canDirectlyTarget(unit,target) && !target.isolationPartner && distance(unit,target)<=range).sort((a,b)=>distance(unit,a)-distance(unit,b))[0] ?? null;
  }
  if (skill.slot === "basic") {
    const marked=getPendingTortureTarget(unit);
    if (marked) return skill.actions.some(action=>distance(unit,marked)<=getActionRangePixels(unit,action)) ? marked : null;
  }
  if(skill.hpCeilingPercent>0) return enemies.filter(target=>target.alive && canDirectlyTarget(unit,target) && distance(unit,target)<=getActionRangePixels(unit,skill.actions[0])).sort((a,b)=>distance(unit,a)-distance(unit,b))[0] ?? null;
  if(skill.settleOwnedDots) return getOwnedFairyDots(unit).length ? unit : null;
  if (skill.tabooRole === "combine") return allies.filter(ally=>ally!==unit && ally.alive && canDirectlyTarget(unit,ally) && distance(unit,ally)<=getUnitRange(unit))[0] ?? null;
  if (skill.soulRole === "ascend" || skill.soulRole === "separate") return unit;
  if (skill.soulRole === "share") return allies.filter(ally=>ally!==unit && ally.alive && canDirectlyTarget(unit,ally) && distance(unit,ally)<=skill.tuning.range*ATTACK_RANGE_UNIT)[0] ?? null;
  const independentActions=skill.actions.filter(action=>!skillActionUsesExecutionResults(action));
  const targetActions=independentActions.length ? independentActions : skill.actions.length ? skill.actions : normalizeSkillChannel(skill.channel).auraActions ?? [];
  for (const action of targetActions) {
    const preferred=action.target==='enemy' && unit.volleyOrder ? volleyTarget(unit) : null;
    const target = resolveSkillActionTarget(unit, action, preferred, skill);
    if (target) return target;
  }
  return null;
}

function getReloadPassive(unit) {
  return resolveSelectedSkillIds(unit?.skillIds,unit?.skillSelections).map(getSkillById).find(skill=>skill?.reload && !isUnitSkillDisabled(unit,skill));
}

function getReloadCastInfo(unit,skill,modifier=null) {
  const passive=getReloadPassive(unit);
  if (!passive || !skill || skill.slot !== "active" || skill.internal || skill.triggered || isUltimateSkill(skill)) return null;
  const bonus=unit.reloadExtra?.[skill.id] === true;
  const stored=unit.reloadCharges?.[skill.id] ?? 0;
  const seconds=bonus ? 0 : Math.max(0,getPreInstantCastSeconds(unit,skill,modifier)-stored);
  return {seconds,free:!bonus && stored>0 && seconds<=1e-8,bonus,step:passive.reload.step,passiveId:passive.id};
}

function completeReloadCast(unit,skill,info) {
  if (!info) return;
  unit.reloadCharges ??= {};unit.reloadExtra ??= {};
  if (info.free || info.bonus) {
    unit.reloadCharges[skill.id]=0;
    unit.reloadExtra[skill.id]=info.free && getSelectedSkillModifiers(unit,getSkillById(info.passiveId)).some(modifier=>modifier.reloadExtraUse);
  } else unit.reloadCharges[skill.id]=(unit.reloadCharges[skill.id] ?? 0)+info.step;
}

function applyNaturalMpRegeneration(unit,elapsedSeconds) {
  const modifiers=limitOptionalSkillIds(unit.skillIds).map(getSkillById).filter(skill=>skill?.slot === "optional" && !isUnitSkillDisabled(unit,skill))
    .map(skill=>skill.selectionModifier?.naturalMpRegen).filter(Boolean);
  const multiplier=modifiers.reduce((value,modifier)=>value*modifier.multiplier,1);
  const rate=MP_REGEN_PER_SECOND*multiplier;
  const recovered=Math.min(Math.max(0,unit.maxMp-unit.mp),Math.max(0,elapsedSeconds*rate));
  unit.mp+=recovered;
  const cost=rate>0 ? recovered/rate*modifiers.reduce((sum,modifier)=>sum+modifier.hpPerSecond,0) : 0;
  if (cost>0) applyActionResourceDrain(unit,unit,{drainResource:"HP",coefficients:[{type:"fixed",value:cost}]},{id:"natural_mp_regen",name:"썩어가는 포도주",triggered:true});
}

function getInstantCastPassive(unit) {
  const base=resolveSelectedSkillIds(unit?.skillIds,unit?.skillSelections).map(getSkillById)
    .find(skill=>skill?.slot === "passive" && skill.instantCastHpPerTenth>0 && !isUnitSkillDisabled(unit,skill));
  return base ? getRuntimeSelectionSkill(unit,getRuntimeItemSkill(unit,base)) : null;
}

function getPreInstantCastSeconds(unit,skill,modifier=null,weapon=null) {
  const explicit=normalizeSkillCastTime(skill?.castTime);
  let seconds=weapon ? weapon.castSpeed : explicit == null ? getCastDuration(unit)/BASE_ATTACK_COOLDOWN : explicit;
  if (!weapon && explicit != null && getInstantCastPassive(unit)) {
    seconds+=(getStatAbilityBonus(unit.attributes ?? {}).castSpeed || 0);
    const base=unit.effectBaseStats?.castSpeed;
    if (base) seconds+=(Number(unit.castSpeed)||0)-base.value;
  }
  return Math.max(0,seconds+(unit.effectCastTimeAdd || 0))*(modifier?.castTimePercent ?? 100)/100*getBattleCastMultiplier(unit);
}

function getInstantCastHpCost(unit,skill,modifier=null,weapon=null) {
  const passive=getInstantCastPassive(unit);
  return passive ? Math.max(0,Number((getPreInstantCastSeconds(unit,skill,modifier,weapon)*10*passive.instantCastHpPerTenth).toFixed(8))) : 0;
}

function payInstantCastHp(unit,amount,action) {
  if (!(amount>0)) return true;
  if (unit.hp<amount) return false;
  unit.hp-=amount;
  const spent=action.resourceSpent ??= {total:0,HP:0,MP:0,ST:0,BP:0};
  spent.HP=(spent.HP || 0)+amount;spent.total=(spent.total || 0)+amount;
  syncAliveState(unit,{source:unit,skill:action.skill,reason:"광속시전 HP 소모"});
  return unit.alive;
}

function startCast(unit, action) {
  if (action.type === "attack" && getUnitBattleForm(unit)?.basicAttackDisabled) return;
  if (hasBattleState(unit,"flee") || (action.type === "attack" && hasBattleState(unit,"disarm"))) return;
  if (unit.channelAction) return;
  if (hasBattleState(unit,"stun") || (action.type === "skill" && hasBattleState(unit,"silence"))) return;
  let skill = action.skill ?? getUnitSkill(unit, action.type === "heal" ? DEFAULT_HEAL_SKILL_ID : DEFAULT_ATTACK_SKILL_ID);
  if (!isSkillExecutable(skill)) return;
  if (action.type === "skill" && !canActivateSkill(unit,skill)) return;
  const castTime = normalizeSkillCastTime(unit.isSummon && action.type !== "skill" ? unit.castSpeed : skill?.castTime);
  const tortureInstant=action.type === "attack" && unit.tortureInstantAttack;
  if (tortureInstant) unit.tortureInstantAttack=false;
  const instant=getInstantCastPassive(unit);
  const reloadInfo=action.reloadInfo ?? getReloadCastInfo(unit,skill,action.skillModifier);
  action={...action,reloadInfo};
  const castDuration = instant || tortureInstant ? 0 : reloadInfo ? Math.round(reloadInfo.seconds*BASE_ATTACK_COOLDOWN) : Math.round(Math.max(0,(castTime == null ? getCastDuration(unit)/BASE_ATTACK_COOLDOWN : castTime)+(unit.effectCastTimeAdd || 0)) * BASE_ATTACK_COOLDOWN * (action.skillModifier?.castTimePercent ?? 100) / 100 * getBattleCastMultiplier(unit));
  if (instant && !payInstantCastHp(unit,getInstantCastHpCost(unit,skill,action.skillModifier),action)) return;

  if (action.type === "attack" && getBasicAttackReplacement(unit)?.id === skill.id) showSkillBubble(unit,skill.name,skill.icon);
  skill=prepareAttackOutcome(unit,action.target,skill);
  if (skill.killChain && isKillChainOpen(unit,skill)) skill={...skill,_killChainAuthorized:true};
  markAction(unit);
  if (skill.stationaryTargetBonusPercent>0 && action.target) action.target.effectCasterId ??= nextEffectCasterId++;
  beginOffensiveAction(unit,skill);
  const pendingAction = { ...action, skill,
    ...(skill.stationaryTargetBonusPercent>0 && action.target ? {castTargetPosition:{targetId:action.target.effectCasterId,x:action.target.x,y:action.target.y}} : {}) };
  unit.pendingAction = pendingAction;
  if (unit.isSummon && action.target?.side !== unit.side) {unit.combatFocusTarget=action.target;updateSummonSynergies();}
  unit.castTimer = castDuration;
  unit.castDuration = castDuration;
  publishBattleEvents([{type:"cast_start",source:unit,target:action.target,skill}]);
  if (!unit.alive || unit.pendingAction !== pendingAction) return;
  if (castDuration <= 0) {
    unit.pendingAction = null;
    resolveCastAction(unit, pendingAction);
    if (action.type !== "skill" && !unit.channelAction) {
      setCooldownAfterCast(unit, castDuration);
    }
    return;
  }

}

function updateCast(unit) {
  if (unit.castTimer <= 0) {
    return false;
  }

  markAction(unit);
  unit.castTimer--;
  if (unit.castTimer <= 0) {
    const action = unit.pendingAction;
    const completedCastDuration=unit.castDuration;

    unit.pendingAction = null;
    unit.castDuration = 0;
    resolveCastAction(unit, action);
    if (action.type !== "skill" && !unit.channelAction) {
      setCooldownAfterCast(unit, completedCastDuration);
    }
  }

  return true;
}

function setCooldownAfterCast(unit, castDuration) {
  unit.attackCooldown = Math.max(0, getAttackCooldown(unit) - castDuration);
}

function resolveCastAction(unit, action) {
  if (!unit.alive || !action) {
    return;
  }
  if (hasBattleState(unit,"flee") || (action.type === "attack" && hasBattleState(unit,"disarm"))) return;

  const completedSkill = action.skill ?? getUnitSkill(unit,action.type === "heal" ? DEFAULT_HEAL_SKILL_ID : DEFAULT_ATTACK_SKILL_ID);
  if (action.corpseTaunt) {
    if (!action.target.alive && getTauntTarget(unit) === action.target) publishBattleEvents([{type:"hit",source:unit,target:action.target,skill:completedSkill,amount:0,reason:"시체 도발 헛공격"}]);
    return;
  }
  if (hasBattleState(unit,"stun") || (action.type === "skill" && hasBattleState(unit,"silence"))) return;
  if (action.type === "skill" && !canActivateSkill(unit,completedSkill)) {publishBattleEvents([{type:"cast_interrupt",source:unit,target:action.target,skill:completedSkill,reason:"사용 조건 미충족"}]);return;}
  if (action.type === "skill" && hasEvasiveConcealment(action.target) && isDirectHostileSkill(unit,action.target,completedSkill)) {unit.skillCooldowns[completedSkill.id]=getModifiedSkillCooldownTicks(completedSkill,unit,action.skillModifier);publishBattleEvents([{type:"cast_interrupt",source:unit,target:action.target,skill:completedSkill,reason:"대상 은신"}]);return;}
  if (action.type === "attack" && hasEvasiveConcealment(action.target)) return;
  if (completedSkill.slot !== "passive" && normalizeSkillChannel(completedSkill.channel).duration > 0) {
    startBattleChannel(unit,action,completedSkill);return;
  }
  if (action.type === "skill" && completedSkill.summonCost && !paySkillSummonCost(unit,completedSkill)) {
    publishBattleEvents([{type:"cast_interrupt",source:unit,target:action.target,skill:completedSkill,reason:"소환 재료 부족"}]);return;
  }
  const position=action.castTargetPosition;
  if (position) action.castTargetStationary=position.targetId === action.target?.effectCasterId && Math.hypot(action.target.x-position.x,action.target.y-position.y)<=1e-6;
  breakAttackConcealment(unit,completedSkill);
  publishBattleEvents([{type:"cast_complete",source:unit,target:action.target,skill:completedSkill,resourceSpent:action.resourceSpent}]);
  if (!unit.alive || hasBattleState(unit,"stun") || (action.type === "skill" && hasBattleState(unit,"silence"))) return;

  if (action.type === "skill") {
    resolveSkillCast(unit, action);
  } else if (action.type === "heal") {
    spawnProjectile(unit, action.target, "heal", completedSkill);
  } else if (action.ranged) {
    spawnProjectile(unit, action.target, "attack", completedSkill);
  } else {
    doAttack(unit, action.target, completedSkill);
  }
}

function resolveSkillCast(unit, action) {
  let skill = action.skill;
  if (skill && action.castTargetStationary) skill={...skill,_stationaryTargetBonus:{targetId:action.castTargetPosition.targetId,percent:skill.stationaryTargetBonusPercent}};
  if (!skill) {
    return;
  }

  const mirrored=getMagicMirrorReturn(unit,action.target,skill);
  if (mirrored) {skill=mirrored;action={...action,target:unit};}
  completeReloadCast(unit,skill,action.reloadInfo);
  if (skill.killChain) unit.killChainWindows?.delete(skill.id);
  triggerSpecialCastBonus(unit,skill);
  unit.skillUseCounts ??= {};unit.skillUseCounts[skill.id]=(unit.skillUseCounts[skill.id] || 0)+1;
  if (skill.resetCombat) resetCombatCycle(unit);
  const uses=Math.max(1,skill.consecutiveUses || 1);
  unit.skillConsecutiveUses ??= {};
  const used=(unit.skillConsecutiveUses[skill.id] || 0)+1;
  unit.skillConsecutiveUses[skill.id]=used<uses ? used : 0;
  unit.skillCooldowns[skill.id] = used<uses ? 0 : getResolvedSkillCooldownTicks(skill,unit,action.skillModifier);
  unit.skillCooldownTotals[skill.id] = unit.skillCooldowns[skill.id];
  if (skill.damageStorage) {
    unit.damageStorage={skillId:skill.id,phase:"storing",remainingTicks:Math.ceil(skill.damageStorage.duration*BASE_ATTACK_COOLDOWN),amount:0,receivedDamagePercent:skill.damageStorage.receivedDamagePercent};
    unit.skillCooldowns[skill.id]=0;unit.skillCooldownTotals[skill.id]=0;
  }
  dispatchSkillActions(unit, action.target, skill, !skill.selfDestruct && unit.hp>0, false, null, action.resourceSpent);
  if (skill.damageStorageFollowup) unit.damageStorage=null;
  if (skill.resetSkillCooldowns && unit.skillUseCounts[skill.id] === 1) {
    unit.skillCooldowns={};unit.skillCooldownTotals={};unit.skillComboStages={};unit.skillConsecutiveUses={};
  }
  for (const row of skill.delayedActions ?? []) (unit.delayedSkillActions ??= []).push({remainingTicks:Math.max(1,Math.ceil(row.delay*BASE_ATTACK_COOLDOWN)),actions:structuredClone(row.actions),skill});
  for (const row of skill.triggerSkills ?? []) {
    const definition=getSkillById(row.skillId);
    if (!definition || !unit.alive) continue;
    const triggered={...getRuntimeSelectionSkill(unit,definition),triggered:true};
    const previous=new Map([...playerSquad,...enemySquad].map(target=>[target,(target.activeEffects ?? []).map(effect=>({id:effect.id,casterId:effect.casterId,ticks:effect.remainingTicks}))]));
    dispatchSkillActions(unit,unit,triggered,false);
    if (row.extendDuration) for (const [target,effects] of previous) for (const effect of target.activeEffects ?? []) {
      const old=effects.find(e=>e.id === effect.id && e.casterId === effect.casterId);
      if (effect.casterId === unit.effectCasterId && old?.ticks>0 && triggered.actions.some(action=>action.effect?.id === effect.id)) effect.remainingTicks+=old.ticks;
    }
  }
  for(const reduction of skill.cooldownReductions ?? []) unit.skillCooldowns[reduction.skillId]=Math.max(0,(unit.skillCooldowns[reduction.skillId] ?? 0)-Math.round(reduction.seconds*BASE_ATTACK_COOLDOWN));
  syncCompanionSkillCooldowns(unit);
  advanceSkillCombo(unit,skill);
  if (skill.selfDestruct || unit.hp<=0) {unit.hp=0;syncAliveState(unit,{source:unit,skill,forceDeath:skill.selfDestruct === true,reason:skill.selfDestruct ? "자폭" : "HP 자원 소진"});}
}

function getWeaponControlPassive(unit) {
  return (unit?.skillIds ?? []).map(getSkillById).find(skill=>skill?.slot === "passive" && skill.weaponControl && !isUnitSkillDisabled(unit,skill)) ?? null;
}

function getControlledWeaponBonus(unit,key) {
  const passive=getWeaponControlPassive(unit);
  return passive ? getSelectedSkillModifiers(unit,passive).reduce((sum,modifier)=>sum+(Number(modifier[key]) || 0),0) : 0;
}

function getControlledWeaponStates(unit) {
  const control=getWeaponControlPassive(unit)?.weaponControl;
  if (!control) return [];
  unit.weaponAttackStates ??= [];
  const physical=unit.weaponAttackStates.filter(state=>!state.weapon.virtual && state.weapon.weaponCategory === control.category).slice(0,control.maxWeapons);
  let ghost=unit.weaponAttackStates.find(state=>state.weapon.virtual);
  const ghostCount=physical.length && getControlledWeaponBonus(unit,"extraControlledWeapons")>0 ? 1 : 0;
  if (ghostCount && !ghost) {
    const average=key=>physical.reduce((sum,state)=>sum+(Number(state.weapon[key]) || 0),0)/physical.length;
    ghost={weapon:{...physical[0].weapon,slot:"virtualSword",name:"유령검",virtual:true,atk:average("atk"),attackSpeed:average("attackSpeed"),castSpeed:average("castSpeed")},cooldown:0,castTimer:0,target:null};
  }
  unit.weaponAttackStates=[...physical,...(ghostCount ? [ghost] : [])];
  return unit.weaponAttackStates;
}

function getAvailableControlledWeapons(unit) {
  const states=getControlledWeaponStates(unit);
  if (unit.weaponFlower) return [];
  const reserved=new Set((unit.activeEffects ?? []).filter(effect=>!effect.weaponsReleased).flatMap(effect=>effect.reservedWeaponSlots ?? []));
  for (const entry of unit.weaponDeployment?.entries ?? []) reserved.add(entry.state.weapon.slot);
  return states.filter(state=>!reserved.has(state.weapon.slot));
}

function getControlledWeaponAttackPower(unit,weapon) {
  const physical=getControlledWeaponStates(unit).filter(state=>!state.weapon.virtual);
  const total=physical.reduce((sum,state)=>sum+(Number(state.weapon.atk) || 0),0);
  const base=Number(unit.effectBaseStats?.atk?.value ?? unit.atk) || 0;
  const factor=base>0 ? (Number(unit.atk) || 0)/base : 1;
  return Math.max(0,base-total+(Number(weapon.atk) || 0))*factor;
}

function createControlledWeaponAttack(unit,weapon,percent=getWeaponControlPassive(unit)?.weaponControl.basicPercent ?? 25,skill=null) {
  const basic=createDefaultAttackSkillForUnit({...unit,attackType:"physical",attackSkillId:""});
  return {...basic,...(skill ? {id:skill.id,name:skill.name,slot:skill.slot,_attackOutcomeChecked:true} : {}),controlledWeaponAttack:true,actions:[normalizeSkillAction({type:"deal_damage",target:"enemy",rangeMode:"custom",rangeValue:skill ? 100000 : getIndependentWeaponRange(unit,weapon),damageType:"physical",coefficients:[{type:"fixed",value:getControlledWeaponAttackPower(unit,weapon)*percent/100}]})]};
}

function applyControlledWeaponHitExtras(source,target,skill) {
  if (!source.alive) return;
  const heal=getControlledWeaponBonus(source,"weaponHitHeal");
  if (heal>0) applyActionHeal(source,source,{healResource:"HP",coefficients:[{type:"fixed",value:heal}]},{...skill,triggered:true});
  const fixed=getControlledWeaponBonus(source,"weaponHitFixedDamage");
  if (fixed>0 && target.alive) applyActionDamage(source,target,{damageType:"fixed",unmitigatedFixed:true,settledDamage:true,coefficients:[{type:"fixed",value:fixed}]},{id:skill.id,name:`${skill.name} · 날카로운 검`,triggered:true});
}

function cancelControlledWeaponCast(state) {
  state.castTimer=0;state.target=null;state.preparedAttackSkill=null;
}

function executeWeaponCommand(source,target,skill) {
  if (!getWeaponControlPassive(source)) return;
  const command=skill.weaponCommand;
  const enemies=(source.side === "enemy" ? playerSquad : enemySquad).filter(enemy=>enemy.alive && canDirectlyTarget(source,enemy)).sort((a,b)=>distance(source,a)-distance(source,b));
  if (command.mode === "flower") {
    const states=getControlledWeaponStates(source),range=getActionRangePixels(source,skill.actions[0]);
    const targets=enemies.filter(enemy=>distance(source,enemy)<=range);
    if (!states.length || !targets.length) return;
    for (const effect of source.activeEffects ?? []) if (effect.reservedWeaponSlots?.length) effect.weaponsReleased=true;
    source.weaponDeployment=null;
    for (const candidate of (source.skillIds ?? []).map(getSkillById)) if (candidate?.weaponCommand?.mode === "scatter") source.skillComboStages[candidate.id]=0;
    states.forEach(cancelControlledWeaponCast);
    source.weaponFlower={remainingTicks:Math.ceil(command.duration*BASE_ATTACK_COOLDOWN),range,skill,entries:states.map((state,index)=>({state,target:targets[index%targets.length],cooldown:0}))};
    return;
  }
  const recalling=command.mode === "scatter" && (skill.runtimeCombo?.stageIndex ?? source.skillComboStages?.[skill.id]) === 1;
  if (recalling) {
    const entries=source.weaponDeployment?.entries ?? [];
    source.weaponDeployment=null;
    const radius=(skill.actions[0].area || 4)*ATTACK_RANGE_UNIT;
    const targets=enemies.filter(enemy=>distance(source,enemy)<=radius);
    entries.forEach((entry,index)=>{
      const enemy=targets[index];
      if (enemy && source.alive) applySkill(source,enemy,createControlledWeaponAttack(source,entry.state.weapon,command.percent,skill));
    });
    return;
  }
  const available=getAvailableControlledWeapons(source);
  if (command.mode === "focus") {
    const range=getActionRangePixels(source,skill.actions[0]);
    if (!target?.alive || distance(source,target)>range) return;
    for (const state of available) {
      cancelControlledWeaponCast(state);
      if (!source.alive || !target.alive) break;
      applySkill(source,target,createControlledWeaponAttack(source,state.weapon,command.percent,skill));
    }
  } else if (command.mode === "scatter") {
    const targets=enemies.filter(enemy=>distance(source,enemy)<=(skill.actions[0].area || 4)*ATTACK_RANGE_UNIT).slice(0,available.length);
    const entries=targets.map((enemy,index)=>({state:available[index],target:enemy}));
    source.weaponDeployment={entries};
    for (const entry of entries) {
      cancelControlledWeaponCast(entry.state);
      if (source.alive && entry.target.alive) applySkill(source,entry.target,createControlledWeaponAttack(source,entry.state.weapon,command.percent,skill));
    }
  }
}

function updateWeaponFlower(unit) {
  const flower=unit.weaponFlower;
  if (!flower) return;
  if (!unit.alive || --flower.remainingTicks<=0) {unit.weaponFlower=null;return;}
  const candidates=(unit.side === "enemy" ? playerSquad : enemySquad).filter(enemy=>enemy.alive && canDirectlyTarget(unit,enemy) && distance(unit,enemy)<=flower.range).sort((a,b)=>distance(unit,a)-distance(unit,b));
  for (const entry of flower.entries) {
    if (!unit.alive) break;
    if (!entry.target?.alive || !canDirectlyTarget(unit,entry.target)) {
      entry.target=[...candidates].sort((a,b)=>flower.entries.filter(other=>other.target===a).length-flower.entries.filter(other=>other.target===b).length || distance(unit,a)-distance(unit,b))[0];
    }
    if (entry.cooldown>0) entry.cooldown--;
    if (entry.cooldown>0 || !entry.target) continue;
    entry.cooldown=Math.max(1,Math.round(entry.state.weapon.attackSpeed*BASE_ATTACK_COOLDOWN));
    applySkill(unit,entry.target,createControlledWeaponAttack(unit,entry.state.weapon,100,flower.skill));
  }
}

function getIndependentWeaponRange(unit,weapon) {
  const addition=(unit.activeEffects ?? []).filter(effect=>effect.kind === "transform" && effect.mode === "flat")
    .reduce((sum,effect)=>sum+(Number(effect.modifiers?.attackRange) || 0),0);
  return Math.max(1,(Number(weapon.attackRange) || 1)+addition);
}

function getIndependentWeaponSkill(unit,weapon,target) {
  if (getWeaponControlPassive(unit)) return createControlledWeaponAttack(unit,weapon);
  const assigned=getSkillById(getEffectiveWeaponAttack(unit,weapon).attackSkillId);
  const base=isSkillExecutable(assigned) && assigned.slot !== "passive"
    ? assigned : createDefaultAttackSkillForUnit({...unit,attackType:weapon.attackType,attackSkillId:""});
  const skill=structuredClone(getRuntimeItemSkill(unit,base));
  skill._weaponSlot=weapon.slot;
  const focusedCount=(unit.weaponAttackStates ?? []).filter(state=>state.focusTarget===target).length;
  skill.weaponDamagePercent=Math.max(0,100-(Number(unit.sameTargetWeaponPenaltyPercent)||0)*Math.max(0,focusedCount-1));
  skill.actions=skill.actions.map(action=>action.rangeMode === "mainWeapon"
    ? {...action,rangeMode:"custom",rangeValue:getIndependentWeaponRange(unit,weapon)} : action);
  return skill;
}

function canPayIndependentWeaponCost(unit,weapon) {
  const control=getWeaponControlPassive(unit)?.weaponControl;if (control) return (Number(unit.mp)||0)>=control.attackMpCost;
  return getEffectiveWeaponAttack(unit,weapon).attackType === "magic" ? (Number(unit.mp)||0)>=MP_ACTION_COST : (Number(unit.st)||0)>=getBasicAttackStCost(unit,weapon);
}

function spendIndependentWeaponCost(unit,weapon) {
  const control=getWeaponControlPassive(unit)?.weaponControl;if (control) {unit.mp=Math.max(0,(Number(unit.mp)||0)-control.attackMpCost);return;}
  if (getEffectiveWeaponAttack(unit,weapon).attackType === "magic") unit.mp=Math.max(0,(Number(unit.mp)||0)-MP_ACTION_COST);
  else {
    const beforeSt=Number(unit.st) || 0;
    unit.st=Math.max(0,(Number(unit.st)||0)-getBasicAttackStCost(unit,weapon));
    recordStConsumption(unit,beforeSt-unit.st);
  }
}

function resolveIndependentWeaponAttack(unit,state) {
  const target=state.target;
  state.target=null;
  if (!unit.alive || !target?.alive || hasBattleState(unit,"disarm") || hasBattleState(unit,"flee")) return;
  const skill=getIndependentWeaponSkill(unit,state.weapon,target),outcome=state.preparedAttackSkill;state.preparedAttackSkill=null;
  if (outcome?._attackOutcomeChecked) skill._attackOutcomeChecked=true;
  if (outcome?._attackMissed) skill._attackMissed=true;
  recordBattleActionUse(unit,skill);
  if (getIndependentWeaponRange(unit,state.weapon)>1) spawnProjectile(unit,target,"attack",skill);
  else doAttack(unit,target,skill);
}

function updateIndependentWeaponAttacks(unit,enemies,startNew=true) {
  if (hasBattleState(unit,"disarm") || hasBattleState(unit,"flee")) return;
  const resolving=[];
  const main = unit.weaponAttackStates.find(state => state.weapon.dualHand && state.weapon.slot === "mainWeapon");
  unit.weaponAttackStates.forEach(state=>{
    if (isShieldGuard(state.weapon.attackSkillId)) return;
    if (getWeaponControlPassive(unit) && !getAvailableControlledWeapons(unit).includes(state)) return;
    if (state.castTimer>0) {
      state.castTimer--;
      if (state.castTimer<=0) resolving.push(state);
      return;
    }
    if (main && state.weapon.dualHand && (main.cooldown > 0 || state.weapon.slot !== (main.subTurn ? "subWeapon" : "mainWeapon"))) return;
    if (!startNew || state.cooldown>0 || !canPayIndependentWeaponCost(unit,state.weapon)) return;
    const range=getIndependentWeaponRange(unit,state.weapon)*ATTACK_RANGE_UNIT;
    const skill=getIndependentWeaponSkill(unit,state.weapon,null);
    const target=resolveSkillTarget(unit,skill,getSummonSquad(unit),enemies);
    if (!target || distance(unit,target)>range+getUnitSizeRangeBonus(unit,target)) return;
    const instantCost=getInstantCastHpCost(unit,skill,null,state.weapon);
    if (unit.hp<instantCost) return;
    if (!payInstantCastHp(unit,instantCost,{skill})) return;
    spendIndependentWeaponCost(unit,state.weapon);
    beginOffensiveAction(unit,skill);
    markAction(unit);
    state.target=target;
    state.focusTarget=target;
    state.preparedAttackSkill=prepareAttackOutcome(unit,target,skill);
    if (main && state.weapon.dualHand) {
      // Both hands share the main state's timer; a new equipment set starts right-handed.
      main.subTurn = state === main;
      main.cooldown = BASE_ATTACK_COOLDOWN;
    } else {
      state.cooldown=Math.max(1,Math.round(BASE_ATTACK_COOLDOWN*state.weapon.attackSpeed/(unit.effectAttackRateMultiplier ?? 1)));
    }
    const tortureInstant=unit.tortureInstantAttack;if (tortureInstant) unit.tortureInstantAttack=false;
    state.castTimer=getInstantCastPassive(unit) || tortureInstant ? 0 : Math.max(0,Math.round(BASE_ATTACK_COOLDOWN*Math.max(0,state.weapon.castSpeed+(unit.effectCastTimeAdd || 0))*getBattleCastMultiplier(unit)));
    if (state.castTimer<=0) resolving.push(state);
  });
  resolving.forEach(state=>resolveIndependentWeaponAttack(unit,state));
}

function moveBattleUnitToRear(source,target) {
  if (!target?.alive) return 0;
  const bounds=target.isEntityPreview ? target.previewBounds ?? canvas : canvas;
  const ys=[Math.max(UNIT_RADIUS,Math.min(bounds.height-UNIT_RADIUS,target.y))];
  for(let y=UNIT_RADIUS;y<=bounds.height-UNIT_RADIUS;y+=COLLISION_DISTANCE) ys.push(y);
  const ordered=[...new Set(ys)].sort((a,b)=>Math.abs(a-target.y)-Math.abs(b-target.y));
  for(let column=UNIT_RADIUS;column<=bounds.width/2;column+=COLLISION_DISTANCE) for(const y of ordered) {
    const x=target.side === "enemy" ? bounds.width-column : column;
    if (Math.hypot(target.x-x,target.y-y)<1e-6) return 0;
    const moved=moveUnitWithCollision(target,x,y,{sweep:false});
    if (moved>0) {
      target.moveDistanceTotal=(target.moveDistanceTotal ?? 0)+moved/ATTACK_RANGE_UNIT;
      processMovementEffectTriggers(target);
      publishBattleEvents([{type:"forced_move",source,target,moveType:"Teleport",amount:moved/ATTACK_RANGE_UNIT}]);
      return moved;
    }
  }
  return 0;
}

function getClampedPosition(unit,x,y) {
  const margin=UNIT_RADIUS*getUnitBodySize(unit);
  const bounds=unit.isEntityPreview ? unit.previewBounds ?? canvas : canvas;
  return {x:Math.max(margin,Math.min(bounds.width-margin,x)),y:Math.max(margin,Math.min(bounds.height-margin,y))};
}

function moveUnitWithCollision(unit,desiredX,desiredY,{sweep=true}={}) {
  const startX=unit.x,startY=unit.y;
  const desired=getClampedPosition(unit,desiredX,desiredY);
  const vx=desired.x-startX,vy=desired.y-startY;
  if (!(Math.hypot(vx,vy)>0)) return 0;
  const units=unit.isEntityPreview ? [] : [...playerSquad,...enemySquad].filter(other=>other!==unit && other.alive && other.collidable !== false && !(other.suspendedTicks>0));
  if (!sweep) {
    if (units.some(other=>Math.hypot(desired.x-other.x,desired.y-other.y)<getUnitCollisionDistance(unit,other))) return 0;
    unit.x=desired.x;unit.y=desired.y;
    return Math.hypot(vx,vy);
  }

  let maxT=1;
  for (const other of units) {
    const px=startX-other.x,py=startY-other.y;
    const startDistance=Math.hypot(px,py);
    const endDistance=Math.hypot(desired.x-other.x,desired.y-other.y);
    const separation=getUnitCollisionDistance(unit,other);
    if (startDistance<separation) {
      if (endDistance>=startDistance) continue;
      maxT=0;break;
    }
    const a=vx*vx+vy*vy,b=2*(px*vx+py*vy),c=px*px+py*py-separation*separation;
    const discriminant=b*b-4*a*c;
    if (discriminant<0) continue;
    const hit=(-b-Math.sqrt(discriminant))/(2*a);
    if (hit>=0 && hit<=maxT) maxT=Math.max(0,hit);
  }
  unit.x=startX+vx*maxT;unit.y=startY+vy*maxT;
  return Math.hypot(unit.x-startX,unit.y-startY);
}

function createBattleField(source,target,action,skill) {
  if (skill?.maintainedField && battleFields.some(field=>field.source===source && field.skill?.id===skill.id)) return;
  if (source?.isEntityPreview) return;
  const center=action.fieldCenter === "self" || action.target === "self" ? source : target;
  if (!center || !(action.fieldInterval > 0) || (action.fieldShape === "line" ? !(action.fieldWidth > 0) : !(action.fieldRadius > 0))) return;
  const {_origin,...definition}=action;
  const snapshot=structuredClone(definition);snapshot._actionIndex=skill?.actions?.indexOf(action) ?? -1;
  const line=action.fieldShape === "line";
  const startX=source.x,startY=source.y,endX=center.x,endY=center.y;
  const field={source,skill,action:snapshot,anchor:action.fieldFollowSource ? source : _origin ?? null,storedHp:0,x:line ? (startX+endX)/2 : center.x,y:line ? (startY+endY)/2 : center.y,
    ...(line ? {startX,startY,endX,endY} : {}),
    remainingTicks:action.duration > 0 ? Math.max(1,Math.ceil(action.duration*BASE_ATTACK_COOLDOWN)) : null,
    nextTick:Math.max(1,Math.ceil(action.fieldInterval*BASE_ATTACK_COOLDOWN))};
  if (skill?.movingField) {field.contactTargets=new Set();field.baseMoveSpeed=Math.max(0,Number(source.effectBaseStats?.speed?.value ?? source.speed ?? 1));}
  if (action.fieldRecallOnce) {
    const enemies=source.side === "enemy" ? playerSquad : enemySquad;
    field.recallTargets=new Set(enemies.filter(unit=>unit.alive && isUnitBattleTargetable(unit) && isUnitInsideBattleField(unit,field)));
  }
  battleFields.push(field);
  refreshTrackedBattleFields();
  publishBattleEvents([{type:"field_create",source,target,skill}]);
}

function refreshBattleFieldGeometry(field) {
  if (!field.anchor) return true;
  const origin=field.anchor;
  if (origin.removed || !origin.alive || !field.source.alive || origin.suspendedTicks>0) return false;
  if (field.action.fieldShape === "line") {
    field.startX=field.source.x;field.startY=field.source.y;field.endX=origin.x;field.endY=origin.y;
    field.x=(field.startX+field.endX)/2;field.y=(field.startY+field.endY)/2;
  } else {field.x=origin.x;field.y=origin.y;}
  return true;
}

function refreshTrackedBattleFields() {
  for (const field of battleFields) refreshBattleFieldGeometry(field);
  for (const unit of [...playerSquad,...enemySquad]) {
    const signature=getBattleFieldAuraEffects(unit).map(effect=>`${effect.name}:${effect.stat}:${effect.value}`).join("|");
    if (unit.battleFieldAuraSignature !== signature) {unit.battleFieldAuraSignature=signature;recalculateBattleBuffs(unit);}
  }
}

function getPointToSegmentDistance(x,y,startX,startY,endX,endY) {
  const dx=endX-startX,dy=endY-startY,lengthSquared=dx*dx+dy*dy;
  if (!lengthSquared) return Math.hypot(x-startX,y-startY);
  const t=Math.max(0,Math.min(1,((x-startX)*dx+(y-startY)*dy)/lengthSquared));
  return Math.hypot(x-(startX+t*dx),y-(startY+t*dy));
}

function isUnitInsideBattleField(unit,field) {
  if (!unit || !field) return false;
  if (!refreshBattleFieldGeometry(field)) return false;
  return field.action.fieldShape === "line"
    ? getPointToSegmentDistance(unit.x,unit.y,field.startX,field.startY,field.endX,field.endY) <= field.action.fieldWidth*ATTACK_RANGE_UNIT/2
    : distance(unit,field) <= field.action.fieldRadius*ATTACK_RANGE_UNIT;
}

// A moving area is a field, not a targetable summon or a primary summon.
function updateMovingContactField(field) {
  const {source,skill,action}=field;
  const enemies=(source.side === "enemy" ? playerSquad : enemySquad).filter(unit=>unit.alive && isUnitBattleTargetable(unit) && !(unit.suspendedTicks>0) && canInteractIsolatedUnits(source,unit));
  const target=enemies.slice().sort((a,b)=>distance(a,field)-distance(b,field))[0];
  const start={x:field.x,y:field.y};
  if (target) {
    const dist=distance(target,field),step=Math.min(dist,field.baseMoveSpeed*skill.movingField.speedPercent/100*ATTACK_RANGE_UNIT/BASE_ATTACK_COOLDOWN);
    if (dist>0) {field.x+=(target.x-field.x)*step/dist;field.y+=(target.y-field.y)*step/dist;}
  }
  for (const enemy of enemies) {
    const touched=getPointToSegmentDistance(enemy.x,enemy.y,start.x,start.y,field.x,field.y)<=action.fieldRadius*ATTACK_RANGE_UNIT;
    if (touched && !field.contactTargets.has(enemy)) {
      field.contactTargets.add(enemy);
      const execution=createSkillExecutionContext();
      for (const entry of action.fieldEntryActions ?? []) if (enemy.alive) applySkillAction(source,enemy,{...entry,_areaContact:true},skill,execution);
    }
    if (skill.movingField.silence && enemy.alive && isUnitInsideBattleField(enemy,field)) {
      applyTimedEffectAction(source,enemy,{type:"add_state",duration:2/BASE_ATTACK_COOLDOWN,effect:{id:`moving_field_silence_${skill.id}`,name:"침묵의 구름",state:"silence",category:"magic",polarity:"harmful"}},skill);
    }
  }
}

function getBattleFieldAuraEffects(unit) {
  if (!unit?.alive) return [];
  return battleFields.flatMap((field,index)=>{
    if (field.source.removed || !canInteractIsolatedUnits(field.source,unit) || !isUnitInsideBattleField(unit,field)) return [];
    const relation=unit.side === field.source.side ? "ally" : "enemy";
    return (field.action.fieldAuras ?? []).filter(aura=>aura.target === relation).map((aura,auraIndex)=>rememberEffectCredit({
      id:`battle_field_${index}_${auraIndex}`,name:field.skill?.name ?? "필드",kind:"buff",stat:aura.stat,
      mode:aura.mode,value:aura.value,stacks:1,fieldAura:true
    },field.source,field.skill));
  });
}

function getBattleFieldMovementStCostFlat(unit) {
  return battleFields.reduce((total,field)=>{
    const center=Number(field.action.fieldMovementStCostCenter) || 0;
    if (!center || !canInteractIsolatedUnits(field.source,unit) || unit.side === field.source.side || !isUnitInsideBattleField(unit,field)) return total;
    const meters=field.action.fieldShape === "line" ? 0 : distance(unit,field)/ATTACK_RANGE_UNIT;
    const falloff=Math.max(0,Number(field.action.fieldMovementStCostFalloff) || 0);
    const minimum=Math.max(0,Number(field.action.fieldMovementStCostMinimum) || 0);
    return total+Math.max(minimum,center-falloff*meters);
  },0);
}

function updateBattleFields() {
  for (const source of [...playerSquad,...enemySquad]) {
    if (!source.alive || source.removed) {source.delayedSkillActions=[];continue;}
    const ready=[];
    source.delayedSkillActions=(source.delayedSkillActions ?? []).filter(row=>{if (--row.remainingTicks<=0) {ready.push(row);return false;}return true;});
    for (const row of ready) dispatchSkillActions(source,source,{...row.skill,actions:row.actions},false);
  }
  if (typeof updateBattleRunes === "function") updateBattleRunes();
  battleFields=battleFields.filter(field => {
    const {source,skill,action}=field;
    if (source.removed) return false;
    if (action.fieldRequiredEffectId && !source.activeEffects?.some(effect=>effect.id === action.fieldRequiredEffectId)) return false;
    if (field.anchor && (field.anchor.removed || !field.anchor.alive || !source.alive)) return false;
    if (field.anchor && !refreshBattleFieldGeometry(field)) {
      if (--field.nextTick<=0) field.nextTick=Math.max(1,Math.ceil(action.fieldInterval*BASE_ATTACK_COOLDOWN));
      return field.remainingTicks === null || --field.remainingTicks>0;
    }
    if (field.recallTargets) for (const target of [...field.recallTargets]) {
      if (!target.alive || target.removed) {field.recallTargets.delete(target);continue;}
      if (distance(target,field)>action.fieldRadius*ATTACK_RANGE_UNIT) {
        field.recallTargets.delete(target);
        applyActionMove(source,target,{type:"move",moveType:"Pull",pullToCenter:true,_moveOrigin:{x:field.x,y:field.y}});
      }
    }
    if (skill?.movingField) updateMovingContactField(field);
    if (action.fieldEntryActions?.length && !skill?.movingField) {
      const enemies=source.side === "enemy" ? playerSquad : enemySquad;
      const inside=new Set(enemies.filter(unit=>unit.alive && isUnitBattleTargetable(unit) && isUnitInsideBattleField(unit,field)));
      for (const target of inside) if (!field.insideTargets?.has(target)) for (const entry of action.fieldEntryActions) applySkillAction(source,target,entry,skill);
      field.insideTargets=inside;
    }
    if (--field.nextTick <= 0) {
      field.nextTick=Math.max(1,Math.ceil(action.fieldInterval*BASE_ATTACK_COOLDOWN));
      if (action.fieldTickHpCost>0) {
        if (!source.alive || source.hp<action.fieldTickHpCost) return false;
        applyActionResourceDrain(source,source,{drainResource:"HP",coefficients:[{type:"fixed",value:action.fieldTickHpCost}],periodic:true},skill);
        if (!source.alive) return false;
      }
      const own=source.side === "enemy" ? enemySquad : playerSquad;
      const other=source.side === "enemy" ? playerSquad : enemySquad;
      const resource=action.fieldEffect === "heal" ? getResourceField(action.healResource) : null;
      const drained=action.fieldEffect === "drain_resource" ? getResourceField(action.drainResource) : null;
      const targetPool=action.target === "enemy" ? other : action.target === "summon" ? own.filter(unit=>unit.isSummon && unit.summoner===source) : own;
      let targets=targetPool.filter(unit => unit.alive
        && isUnitInsideBattleField(unit,field)
        && (!resource || normalizeResourceReference(action.healResource) === "BP" || (getUnitResourceState(unit,action.healResource) && getUnitResourceCurrent(unit,action.healResource) < getUnitResourceMax(unit,action.healResource)))
        && (!drained || getUnitResourceCurrent(unit,action.drainResource)>0));
      targets.sort((a,b)=>resource && normalizeResourceReference(action.healResource) !== "BP"
        ? getUnitResourceCurrent(a,action.healResource)/Math.max(1,getUnitResourceMax(a,action.healResource))-getUnitResourceCurrent(b,action.healResource)/Math.max(1,getUnitResourceMax(b,action.healResource)) || distance(a,field)-distance(b,field)
        : distance(a,field)-distance(b,field));
      if (action.target === "self") targets=targets.filter(unit=>unit===source);
      if (action.maxTargets > 0) targets=targets.slice(0,action.maxTargets);
      const applied={...action,type:action.fieldEffect,area:0,chainCount:0,_areaTargetCount:targets.filter(target=>isActionTargetEligible(source,target,{...action,type:action.fieldEffect},skill)).length,periodic:true,originEntityId:"",_origin:field.anchor ?? undefined,
        ...(["add_buff","add_state"].includes(action.fieldEffect) ? {duration:action.fieldEffectDuration} : {}),
        ...(action.fieldEffect === "move" ? {moveType:action.fieldMoveType,distance:action.fieldDistance,_moveOrigin:{x:field.x,y:field.y}} : {})};
      if (action.fieldStoreHpPercent>0) field.storedHp+=targets.filter(unit=>isUnitBattleTargetable(unit) && !(unit.suspendedTicks>0)).length*source.maxHp*action.fieldStoreHpPercent/100;
      const execution=createSkillExecutionContext();
      if (action.fieldEffect !== "none") {
        let recovered=false;
        for(const target of targets) {
          if (!source.alive && action.fieldSelfHpCostPercent>0) break;
          const eligible=isActionTargetEligible(source,target,applied,skill);
          applySkillAction(source,target,{...applied,_skipAreaRecovery:recovered},skill,action.fieldSelfHpCostPercent>0 ? execution : createSkillExecutionContext());
          if (eligible) recovered=true;
        }
      }
      if (source.alive && action.fieldSelfHpCostPercent>0 && execution.actualDamage>0) {
        const cost=Math.min(source.hp,execution.actualDamage*action.fieldSelfHpCostPercent/100);
        source.hp-=cost;
        publishBattleEvents([{type:"resource_drain",source,target:source,skill,resource:"HP",amount:cost,reason:"필드 피해 비례 HP 소모"}]);
        syncAliveState(source,{source,skill,reason:"필드 피해 HP 소모"});
      }
      publishBattleEvents([{type:"field_tick",source,skill}]);
    }
    if (source.removed) return false;
    if (field.remainingTicks === null || --field.remainingTicks > 0) return true;
    if (action.fieldSplitStoredHealing && field.storedHp>0) {
      const allies=[...playerSquad,...enemySquad].filter(unit=>unit.alive && !unit.isWaiting && !unit.isReserve && unit.side===source.side && isUnitInsideBattleField(unit,field));
      const share=field.storedHp/Math.max(1,allies.length);
      for (const ally of allies) applySkillAction(source,ally,normalizeSkillAction({type:"heal",target:"ally",healResource:"HP",coefficients:[{type:"fixed",value:share}]}),skill,createSkillExecutionContext());
    }
    if (!action.fieldSplitStoredHealing && source.alive && field.storedHp>0) applySkillAction(source,source,normalizeSkillAction({type:"heal",target:"self",healResource:"HP",coefficients:[{type:"fixed",value:field.storedHp}]}),skill,createSkillExecutionContext());
    publishBattleEvents([{type:"field_expire",source,skill}]);
    return false;
  }).filter(field => !field.source.removed);
  for (const unit of [...playerSquad,...enemySquad]) {
    const after=getBattleFieldAuraEffects(unit).map(effect=>`${effect.name}:${effect.stat}:${effect.value}`).join("|");
    if (unit.battleFieldAuraSignature !== after) {
      unit.battleFieldAuraSignature=after;
      recalculateBattleBuffs(unit);
    }
  }
}

function dispatchSkillActions(source, preferredTarget, skill, allowProjectiles, forceProjectile = false, channelAction = null, resourceSpent = null) {
  if(skill?.settleOwnedDots || skill?.hpCeilingPercent>0) {if(source?.alive)executeFinalSkillExtensions(source,preferredTarget,skill);return;}
  if (skill?.tabooRole === "combine") {if(source?.alive)executeTabooCombine(source,preferredTarget,skill);return;}
  if (["share","ascend","separate"].includes(skill?.soulRole)) {if(source?.alive) executeSoulSkill(source,preferredTarget,skill);return;}
  if (skill?.puppetDance) {executePuppetDance(source,skill);return;}
  if (skill?.weaponCommand) {applySkill(source,preferredTarget,skill,createSkillExecutionContext(resourceSpent));return;}
  if (skill?.barrageSkillId) {applySkill(source,preferredTarget,skill,{...createSkillExecutionContext(resourceSpent),barrageProjectiles:allowProjectiles});return;}
  if (!source?.alive || !isSkillExecutable(skill)) return;
  skill=prepareAttackOutcome(source,preferredTarget,skill);
  if (skill._attackMissed) return;
  if (skillUsesExecutionResults(skill) || (getSingleTargetMarkPassive(source) && isOffensiveSkill(skill))) {
    dispatchSkillActionSequence(source,preferredTarget,skill,allowProjectiles,forceProjectile,channelAction,0,createSkillExecutionContext(resourceSpent));
    return;
  }
  const ownedEntityIds = new Set(getLivingOwnedSummons(source).map(unit=>unit.entityId));
  const hasMovement = skill.actions.some(action => action.type === "move");
  skill.actions.forEach(action => {
    if (!source.alive || (channelAction && source.channelAction !== channelAction)) return;
    if (!meetsOwnedSummonCondition(source,action,ownedEntityIds)) return;
    const lockTarget=Boolean(channelAction && normalizeSkillChannel(skill.channel).lockTarget && action.target !== "self");
    const target = resolveSkillActionTarget(source, action, preferredTarget, skill, lockTarget);
    if (!target) return;
    const ranged = allowProjectiles && !hasMovement && !action.eachTargetExplosion && !action.contactRange && ["deal_damage", "heal", "drain_resource"].includes(action.type)
      && target !== source && (forceProjectile || distance(source, target) > ATTACK_RANGE_UNIT)
      && !(!isChainAction(action) && action.area > 0 && (action.areaCenter === "self" || action.target === "self"));
    if (ranged) {
      projectiles.push({source, target, type: action.type === "heal" ? "heal" : "skill", skill,
        skillAction: action, x: source.x, y: source.y});
    } else {
      applySkillAction(source, target, action, skill);
    }
  });
}

function dispatchSkillActionSequence(source, preferredTarget, skill, allowProjectiles, forceProjectile, channelAction, startIndex, execution) {
  initializeMarkExecution(source,preferredTarget,execution);
  execution.ownedSummonEntityIds ??= new Set(getLivingOwnedSummons(source).map(unit=>unit.entityId));
  const hasMovement = skill.actions.some(action => action.type === "move");
  for (let index=startIndex; index<skill.actions.length; index++) {
    if (!source.alive || (channelAction && source.channelAction !== channelAction)) return;
    const action=skill.actions[index];
    if (!meetsOwnedSummonCondition(source,action,execution.ownedSummonEntityIds)) {
      execution.previousActualDamage=0;
      execution.previousActualHealing=0;
      execution.previousResourceDrained=0;
      continue;
    }
    const lockTarget=Boolean(channelAction && normalizeSkillChannel(skill.channel).lockTarget && action.target !== "self");
    const target=resolveSkillActionTarget(source,action,preferredTarget,skill,lockTarget);
    if (!target) {
      execution.previousActualDamage=0;
      execution.previousActualHealing=0;
      execution.previousResourceDrained=0;
      continue;
    }
    const ranged=allowProjectiles && !hasMovement && !action.eachTargetExplosion && !action.contactRange && ["deal_damage","heal","drain_resource"].includes(action.type)
      && target !== source && (forceProjectile || distance(source,target)>ATTACK_RANGE_UNIT)
      && !(!isChainAction(action) && action.area>0 && (action.areaCenter === "self" || action.target === "self"));
    if (ranged) {
      projectiles.push({source,target,type:action.type === "heal" ? "heal" : "skill",skill,skillAction:action,
        execution,resumeActionIndex:index+1,preferredTarget,allowProjectiles,forceProjectile,channelAction,x:source.x,y:source.y});
      return;
    }
    applySkillAction(source,target,action,skill,execution);
  }
}

function findTarget(unit, enemies) {
  const attackRange = getUnitRange(unit);
  return enemies.find(enemy => enemy.alive && canDirectlyTarget(unit,enemy) && distance(unit, enemy) <= attackRange+getUnitSizeRangeBonus(unit,enemy));
}

function findHealTarget(healer, team) {
  const healRange = getUnitRange(healer);
  return team.find(unit => unit.alive && unit.hp < unit.maxHp && distance(healer, unit) <= healRange+getUnitSizeRangeBonus(healer,unit));
}

function applyHeal(healer, target, skill = getUnitSkill(healer, DEFAULT_HEAL_SKILL_ID)) {
  if (!target?.alive || target.hp <= 0) {
    return;
  }

  applySkill(healer, target, skill);
}

const WEAPON_HIT_STATES = {
  skill_basic_oneHandMace:"stun", skill_basic_twoHandMace:"stun",
  skill_basic_oneHandAxe:"periodic", skill_basic_twoHandAxe:"periodic", skill_basic_whip:"root"
};

function prepareWeaponCycle(unit,skill) {
  const cycle=skill.tuning;
  if (!cycle?.every || isShieldGuard(skill.id) || skill._weaponCyclePrepared) return skill;
  const key=skill.id+":"+(skill._weaponSlot ?? "single");
  unit.basicAttackCounts ??= {};
  const count=unit.basicAttackCounts[key]=((unit.basicAttackCounts[key] ?? 0)+1)%cycle.every;
  const result={...skill,_weaponCyclePrepared:true};
  if (count===0) {
    if (WEAPON_HIT_STATES[skill.id] || cycle.knockback) result._weaponHitEffect={...cycle,state:WEAPON_HIT_STATES[skill.id]};
    else result.weaponDamagePercent=(skill.weaponDamagePercent ?? 100)*(1+cycle.bonus/100);
  }
  return result;
}

function prepareCountedBasicAttack(unit,skill) {
  if (skill?.slot !== "basic" || skill.triggered || skill._basicCyclePrepared) return skill;
  skill=prepareWeaponCycle(unit,skill);
  const base=resolveSelectedSkillIds(unit.skillIds,unit.skillSelections).map(getSkillById)
    .find(passive=>passive?.slot === "passive" && passive.basicAttackCycle && !isUnitSkillDisabled(unit,passive));
  if (!base) return skill;
  const passive=getRuntimeSelectionSkill(unit,getRuntimeItemSkill(unit,base)),config=passive.basicAttackCycle;
  unit.basicAttackCounts ??= {};
  const count=(unit.basicAttackCounts[base.id] || 0)+1;
  unit.basicAttackCounts[base.id]=count%config.every;
  const result=structuredClone(skill);result._basicCyclePrepared=true;
  if (count%config.every) return result;
  result.actions=result.actions.map(action=>action.type === "deal_damage" ? {...action,damageType:"physical",coefficients:[{type:"calculated",field:"atk",calc:"percent",value:config.coefficientPercent}]} : action);
  const repeats=Math.max(1,...(unit.activeEffects ?? []).filter(effect=>effect.mode === "basic_cycle_repeat").map(effect=>Math.floor(effect.value)));
  const extra=result.actions.filter(action=>action.type === "deal_damage").map(action=>({...action,requirePreviousDamage:true,targetPreviousDamage:true}));
  for(let i=1;i<repeats;i++) result.actions.push(...structuredClone(extra));
  return result;
}

function doAttack(attacker, target, skill = getUnitSkill(attacker, DEFAULT_ATTACK_SKILL_ID)) {
  skill=prepareCountedBasicAttack(attacker,skill);
  breakAttackConcealment(attacker,skill);
  applySkill(attacker, target, skill);
}

function spawnProjectile(source, target, type, skill) {
  if (type === "attack") skill=prepareCountedBasicAttack(source,skill);
  breakAttackConcealment(source,skill);
  dispatchSkillActions(source, target, skill, true, true);
}

function updateProjectiles() {
  const activeProjectiles = [];

  projectiles.forEach(projectile => {
    if (projectile.cancelled) return;
    const { source, target, type, skill } = projectile;

    if (!source.alive) {
      return;
    }
    if (!target?.alive) {
      if (projectile.resumeActionIndex != null) {
        projectile.execution.previousActualDamage=0;
        projectile.execution.previousActualHealing=0;
        projectile.execution.previousResourceDrained=0;
        dispatchSkillActionSequence(source,projectile.preferredTarget,skill,projectile.allowProjectiles,
          projectile.forceProjectile,projectile.channelAction,projectile.resumeActionIndex,projectile.execution);
      }
      return;
    }

    if (hasEvasiveConcealment(target) && isDirectHostileSkill(source,target,projectile.skillAction ? {actions:[projectile.skillAction]} : skill)) return;
    const dx = target.x - projectile.x;
    const dy = target.y - projectile.y;
    const dist = Math.hypot(dx, dy);

    if (dist <= PROJECTILE_SPEED || dist === 0) {
      if (projectile.skillAction) {
        applySkillAction(source, target, projectile.skillAction, skill, projectile.execution);
        if (projectile.resumeActionIndex != null) dispatchSkillActionSequence(source,projectile.preferredTarget,skill,
          projectile.allowProjectiles,projectile.forceProjectile,projectile.channelAction,projectile.resumeActionIndex,projectile.execution);
      } else if (type === "heal") {
        applyHeal(source, target, skill);
      } else if (type === "skill") {
        applySkill(source, target, skill);
      } else {
        doAttack(source, target, skill);
      }
      return;
    }

    projectile.x += (dx / dist) * PROJECTILE_SPEED;
    projectile.y += (dy / dist) * PROJECTILE_SPEED;
    activeProjectiles.push(projectile);
  });

  projectiles = activeProjectiles.filter(projectile => !projectile.cancelled && !projectile.source.removed);
}

let battleFloatingNumbers = [];
let battleEffectDisplayTimes = new WeakMap();

function isMountedCompanion(unit) {
  return unit?.isSummon && unit.entityId === "knight_magic_horse";
}

function collectBattleFloatingNumber(event, {source,target}) {
  if (typeof battlePresentationEnabled !== "undefined" && !battlePresentationEnabled) return;
  if (isMountedCompanion(target)) return;
  if (!target || target.isEntityPreview || !(event.amount > 0)) return;
  if (event.type !== "damaged" && !(event.type === "heal" && event.resource === "HP")) return;
  const healing=event.type === "heal";
  battleFloatingNumbers.push({x:target.x,y:target.y,tick:combatEventTick,
    lane:battleFloatingNumbers.filter(item=>item.x===target.x && item.y===target.y && combatEventTick-item.tick<12).length%4,
    text:`${healing ? "+" : "−"}${Number(event.amount.toFixed(1))}`,
    color:healing ? "#22c55e" : source?.isSummon ? "#f97316" : "#ef4444"});
  if (battleFloatingNumbers.length>160) battleFloatingNumbers.shift();
}
subscribeBattleEvent("damaged",collectBattleFloatingNumber);
subscribeBattleEvent("heal",collectBattleFloatingNumber);

function drawBattleFloatingNumbers() {
  ctx.save();ctx.textAlign="center";ctx.textBaseline="middle";
  ctx.font=`bold ${14*scale}px Arial`;ctx.lineWidth=3*scale;ctx.strokeStyle="#111827";
  for (const item of battleFloatingNumbers) {
    const age=combatEventTick-item.tick;
    if(age<0 || age>=60) continue;
    ctx.globalAlpha=Math.min(1,(60-age)/20);
    const x=item.x+(item.lane-1.5)*10*scale,y=item.y-(25+age*.55+item.lane*12)*scale;
    ctx.fillStyle=item.color;ctx.strokeText(item.text,x,y);ctx.fillText(item.text,x,y);
  }
  ctx.restore();
}

function getBattleEffectIconEntries(unit) {
  const groups=new Map();
  for (const effect of unit.activeEffects ?? []) {
    if (effect.remainingTicks !== null && !(effect.remainingTicks>0)) continue;
    const key=JSON.stringify([effect.skillId || effect.id,effect.casterId,effect.polarity ?? (effect.kind === "state" ? "harmful" : "beneficial"),effect.remainingTicks,effect.stacks]);
    if (!groups.has(key)) groups.set(key,effect);
  }
  const entries=[...groups.values()];
  for (const skill of limitOptionalSkillIds(unit.skillIds).map(getSkillById)) {
    if (!skill?.summonCounterChoiceId || isUnitSkillDisabled(unit,skill)) continue;
    const option=getChoiceSkillOption(getSkillById(skill.summonCounterChoiceId),unit.skillSelections?.[skill.summonCounterChoiceId],unit.skillIds);
    entries.push({id:skill.id,skillId:skill.id,iconSkillId:option?.skillId,name:skill.name,kind:"buff",polarity:"beneficial",remainingTicks:null,
      summonCount:getSelectedSummonCount(unit,skill.summonCounterChoiceId)});
  }
  return entries;
}

function drawBattleEffectIcons(unit,statusOffset) {
  const effects=getBattleEffectIconEntries(unit);
  const size=20*scale,gap=3*scale,columns=6;
  effects.forEach((effect,index)=>{
    const row=Math.floor(index/columns),count=Math.min(columns,effects.length-row*columns);
    const x=unit.x-(count*(size+gap)-gap)/2+(index%columns)*(size+gap);
    const y=unit.y-statusOffset-(38+row*25)*scale;
    const remaining=effect.remainingTicks;
    let timing=battleEffectDisplayTimes.get(effect);
    if(!timing || remaining>timing.last) timing={total:remaining,last:remaining};
    timing.last=remaining;battleEffectDisplayTimes.set(effect,timing);
    const skill=getSkillById(effect.iconSkillId || effect.skillId);
    const icon=skill?.icon && typeof getCachedRecordImage === "function" ? getCachedRecordImage(skill.icon) : null;
    const harmful=(effect.polarity ?? (effect.kind === "state" ? "harmful" : "beneficial")) === "harmful";
    ctx.save();ctx.fillStyle="#172033";ctx.fillRect(x,y,size,size);
    if(icon?.complete && icon.naturalWidth>0) ctx.drawImage(icon,x,y,size,size);
    else {ctx.fillStyle="#fff";ctx.font=`bold ${11*scale}px Arial`;ctx.textAlign="center";ctx.fillText((effect.name || skill?.name || "효과").slice(0,1),x+size/2,y+size*.65);}
    if(remaining!==null && timing.total>0) {
      ctx.save();ctx.beginPath();ctx.rect(x,y,size,size);ctx.clip();
      ctx.fillStyle="rgba(0,0,0,.58)";ctx.beginPath();ctx.moveTo(x+size/2,y+size/2);
      ctx.arc(x+size/2,y+size/2,size,-Math.PI/2,-Math.PI/2+2*Math.PI*Math.min(1,remaining/timing.total));ctx.closePath();ctx.fill();ctx.restore();
    }
    ctx.strokeStyle=harmful ? "#ef4444" : "#22c55e";ctx.lineWidth=2*scale;ctx.strokeRect(x,y,size,size);
    ctx.font=`bold ${9*scale}px Arial`;ctx.textAlign="center";ctx.lineWidth=2*scale;ctx.strokeStyle="#111827";ctx.fillStyle="#fff";
    const label=effect.summonCount != null ? "" : remaining===null ? "∞" : `${Math.ceil(remaining/BASE_ATTACK_COOLDOWN)}s`;
    ctx.strokeText(label,x+size/2,y+size-2*scale);ctx.fillText(label,x+size/2,y+size-2*scale);
    const weaponLabel=effect.id==="weapon_shield_guard" ? "가드" :
      effect.id==="skill_basic_oneHandAxe_hit" || effect.id==="skill_basic_twoHandAxe_hit" ? "출혈" : "";
    if (weaponLabel) {
      ctx.fillStyle=harmful ? "#fecaca" : "#bbf7d0";
      ctx.strokeText(weaponLabel,x+size/2,y+9*scale);
      ctx.fillText(weaponLabel,x+size/2,y+9*scale);
    }
    if(effect.summonCount != null) {ctx.textAlign="right";ctx.strokeText(String(effect.summonCount),x+size-1*scale,y+size-2*scale);ctx.fillText(String(effect.summonCount),x+size-1*scale,y+size-2*scale);}
    if(effect.stacks>1 || effect.showStackCount) {ctx.textAlign="right";ctx.fillText(`×${effect.stacks}`,x+size,y+8*scale);}
    ctx.restore();
  });
  return Math.ceil(effects.length/columns)*25*scale;
}

function updateEffects() {
  battleFloatingNumbers=battleFloatingNumbers.filter(item=>combatEventTick-item.tick<60 && combatEventTick>=item.tick);
  [...playerSquad, ...enemySquad].forEach(unit => {
    if (unit.effectTimer > 0) {
      unit.effectTimer--;
      if (unit.effectTimer === 0) {
        unit.effectType = null;
      }
    }
    if (unit.skillBubbleTimer > 0) {
      unit.skillBubbleTimer--;
      if (unit.skillBubbleTimer === 0) {
        unit.skillBubbleText = "";
        unit.skillBubbleIcon = "";
      }
    }
  });
}

function drawSkillBubble(unit, statusOffset) {
  if (!unit.skillBubbleText || unit.skillBubbleTimer <= 0) {
    return;
  }

  const text = unit.skillBubbleText;
  const iconImage = unit.skillBubbleIcon && typeof getCachedRecordImage === "function" ? getCachedRecordImage(unit.skillBubbleIcon) : null;
  const hasIcon = Boolean(iconImage?.complete && iconImage.naturalWidth > 0);
  ctx.save();
  ctx.font = `${11 * scale}px Arial`;
  const paddingX = 8 * scale;
  const iconSize = 16 * scale;
  const iconGap = 5 * scale;
  const iconWidth = hasIcon ? iconSize + iconGap : 0;
  const width = Math.max(42 * scale, ctx.measureText(text).width + paddingX * 2 + iconWidth);
  const height = 22 * scale;
  const x = unit.x - width / 2;
  const y = unit.y - statusOffset - 34 * scale;
  const radius = 8 * scale;

  ctx.fillStyle = "rgba(255, 255, 255, 0.94)";
  ctx.strokeStyle = "#0d6efd";
  ctx.lineWidth = Math.max(1, 1.5 * scale);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(unit.x + 5 * scale, y + height);
  ctx.lineTo(unit.x, y + height + 6 * scale);
  ctx.lineTo(unit.x - 5 * scale, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#111827";
  if (hasIcon) {
    const contentWidth = ctx.measureText(text).width + iconWidth;
    const iconX = unit.x - contentWidth / 2;
    ctx.drawImage(iconImage, iconX, y + (height - iconSize) / 2, iconSize, iconSize);
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(text, iconX + iconWidth, y + height / 2);
    ctx.restore();
    return;
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, unit.x, y + height / 2);
  ctx.restore();
}

function drawUnit(unit, isEnemy) {
  if (!unit.alive || unit.suspendedTicks>0 || isMountedCompanion(unit)) {
    return;
  }

  const isBlinkFrame = unit.effectTimer > 0 && Math.floor(unit.effectTimer / 3) % 2 === 0;
  const baseColor = isEnemy ? "red" : getRoleColor(unit.role);
  const sheep=hasBattleState(unit,"polymorph");
  const disguise=(unit.activeEffects ?? []).find(effect=>effect.kind === "buff" && effect.mode === "disguise");
  const portraitImage = sheep ? null : getCachedPortraitImage(disguise ? disguise.disguisePortrait : unit.portrait);
  const portraitRadius = UNIT_RADIUS * 2.6 * scale * getUnitBodySize(unit);

  if (isEnemy && monsterJson[unit.sourceMonsterIndex]?.id==='monster_jushin_bamboo_little_boss') {
    ctx.save();
    ctx.fillStyle='rgba(51,30,86,.55)';
    const radius=portraitRadius*(1+1.6*unit.hp/unit.maxHp);
    ctx.beginPath();ctx.arc(unit.x,unit.y-radius*.4,radius,0,Math.PI*2);ctx.fill();
    ctx.restore();
  }
  if (portraitImage?.complete && portraitImage.naturalWidth > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(unit.x, unit.y, portraitRadius, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(
      portraitImage,
      unit.x - portraitRadius,
      unit.y - portraitRadius,
      portraitRadius * 2,
      portraitRadius * 2
    );
    ctx.restore();

    ctx.strokeStyle = isBlinkFrame ? EFFECT_COLORS[unit.effectType] ?? baseColor : baseColor;
    ctx.lineWidth = Math.max(1, 2 * scale);
    ctx.beginPath();
    ctx.arc(unit.x, unit.y, portraitRadius, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.fillStyle = isBlinkFrame ? EFFECT_COLORS[unit.effectType] ?? baseColor : baseColor;
    ctx.beginPath();
    ctx.arc(unit.x, unit.y, UNIT_RADIUS * scale * getUnitBodySize(unit), 0, Math.PI * 2);
    ctx.fill();
    if (unit.commandOnly) {ctx.save();ctx.fillStyle="#fbbf24";ctx.font=`${24*scale}px Arial`;ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText("✦",unit.x,unit.y);ctx.restore();}
    if (sheep) {ctx.save();ctx.font=`${26*scale}px Arial`;ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText("🐑",unit.x,unit.y);ctx.restore();}
  }

  const hpRatio = unit.hp / unit.maxHp;
  const statusOffset = portraitImage?.complete && portraitImage.naturalWidth > 0 ? portraitRadius + 7 * scale : 12 * scale;

  ctx.fillStyle = "red";
  ctx.fillRect(unit.x - 10 * scale, unit.y - statusOffset, 20 * scale, 3 * scale);

  ctx.fillStyle = "green";
  ctx.fillRect(unit.x - 10 * scale, unit.y - statusOffset, 20 * scale * hpRatio, 3 * scale);

  ctx.fillStyle = "black";
  ctx.font = `${10 * scale}px Arial`;
  ctx.fillText(`${unit.name}${getLifeCycleFormLabel(unit) ? ` · ${getLifeCycleFormLabel(unit)}` : ""}`, unit.x - 12 * scale, unit.y - statusOffset - 4 * scale);

  const guard=getAttachedGuardEffect(unit);
  if (guard) {
    ctx.save();ctx.strokeStyle="#60a5fa";ctx.fillStyle="rgba(37,99,235,.35)";ctx.lineWidth=2*scale;
    ctx.fillRect(unit.x+13*scale,unit.y-10*scale,6*scale,20*scale);ctx.strokeRect(unit.x+13*scale,unit.y-10*scale,6*scale,20*scale);
    ctx.fillStyle="#2563eb";ctx.fillRect(unit.x-15*scale,unit.y-statusOffset+5*scale,30*scale*guard.guardRemaining/guard.guardInitial,3*scale);
    ctx.fillStyle="#111827";ctx.font=`${9*scale}px Arial`;ctx.textAlign="center";ctx.fillText(`${Math.ceil(guard.guardRemaining)} · ${guard.guardRemainingHits}회`,unit.x,unit.y-statusOffset+17*scale);ctx.restore();
  }
  const effectHeight=drawBattleEffectIcons(unit,statusOffset);
  drawSkillBubble(unit, statusOffset+effectHeight);
}

function drawProjectiles() {
  projectiles.forEach(projectile => {
    ctx.fillStyle = projectile.type === "heal" ? "#4fd88b" : "#ff9b54";
    ctx.beginPath();
    ctx.arc(projectile.x, projectile.y, 3 * scale, 0, Math.PI * 2);
    ctx.fill();
  });
}

function createSkillAreaIndicator(source, target, action, skill, phase, progress = 0) {
  if (isChainAction(action)) return null;
  if (source.isEntityPreview || !supportsActionArea(action.type) || !(action.area > 0)) return null;
  const center = getSkillAreaCenter(source, target, action);
  if (!center) return null;
  return {
    x: center.x, y: center.y, radius: action.area * ATTACK_RANGE_UNIT,
    color: source.side === "enemy" ? "#ef4444" : action.type === "heal" || action.type === "add_buff" || action.type.startsWith("delete_") ? "#16a34a" : action.type === "add_state" ? "#9333ea" : "#2563eb",
    label: `${source.side === "enemy" ? "적군" : "아군"} · ${skill?.name ?? "광역"}`,
    phase, progress
  };
}

function showSkillAreaImpact(source, target, action, skill) {
  const indicator = createSkillAreaIndicator(source, target, action, skill, "impact", 1);
  if (!indicator) return;
  skillAreaImpacts.push({ ...indicator, expiresAt: performance.now() + SKILL_AREA_IMPACT_MS });
  if (skillAreaImpacts.length > 128) skillAreaImpacts.shift();
}

function getSkillAreaIndicators(now = performance.now()) {
  skillAreaImpacts = skillAreaImpacts.filter(effect => effect.expiresAt > now);
  const indicators = skillAreaImpacts.map(effect => ({ ...effect, alpha: (effect.expiresAt - now) / SKILL_AREA_IMPACT_MS }));
  if (!isBattleRunning) return indicators;
  const append = (source, target, skill, phase, progress, skillAction = null) => {
    if (!source?.alive) return;
    (skillAction ? [skillAction] : skill?.actions ?? []).forEach(action => {
      const resolved = skillAction ? (target?.alive ? target : null) : resolveSkillActionTarget(source, action, target, skill);
      if (!resolved) return;
      const indicator = createSkillAreaIndicator(source, resolved, action, skill, phase, progress);
      if (indicator) indicators.push(indicator);
    });
  };
  [...playerSquad, ...enemySquad].forEach(unit => {
    if (unit.channelAction) {
      append(unit,unit.channelAction.target,unit.channelAction.skill,"cast",1-unit.channelTimer/Math.max(1,unit.channelDuration));
    }
    if (unit.castTimer > 0 && unit.pendingAction) {
      append(unit, unit.pendingAction.target, unit.pendingAction.skill, "cast", 1 - unit.castTimer / Math.max(1, unit.castDuration));
    }
  });
  projectiles.forEach(projectile => append(projectile.source, projectile.target, projectile.skill, "flight", 1, projectile.skillAction));
  return indicators;
}

function drawSkillAreas() {
  getSkillAreaIndicators().forEach(area => {
    ctx.save();
    ctx.fillStyle = area.color;
    ctx.strokeStyle = area.color;
    ctx.globalAlpha = area.phase === "impact" ? 0.28 * area.alpha : 0.12;
    ctx.beginPath();
    ctx.arc(area.x, area.y, area.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = area.alpha ?? 0.85;
    ctx.lineWidth = 2;
    ctx.setLineDash(area.phase === "cast" ? [6, 4] : []);
    ctx.stroke();
    ctx.setLineDash([]);
    if (area.phase === "cast") {
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(area.x, area.y, area.radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * area.progress);
      ctx.stroke();
    }
    ctx.font = "11px sans-serif";
    ctx.textAlign = "center";
    const phase = area.phase === "cast" ? "시전 중" : area.phase === "flight" ? "도달 중" : "발동";
    ctx.fillText(`${area.label} · ${phase}`, area.x, Math.max(12, area.y - area.radius - 7));
    ctx.restore();
  });
}

function showSkillChainImpact(source, targets, action) {
  if (source.isEntityPreview || targets.length < 2) return;
  skillChainImpacts.push({points: targets.map(unit => ({x:unit.x, y:unit.y})),
    color: source.side === "enemy" ? "#ef4444" : action.type === "heal" ? "#16a34a" : "#2563eb",
    expiresAt: performance.now() + 400});
  if (skillChainImpacts.length > 128) skillChainImpacts.shift();
}

function drawSkillChains() {
  const now = performance.now();
  skillChainImpacts = skillChainImpacts.filter(effect => effect.expiresAt > now);
  skillChainImpacts.forEach(effect => {
    ctx.save();ctx.strokeStyle=effect.color;ctx.fillStyle=effect.color;
    ctx.globalAlpha=(effect.expiresAt-now)/400;ctx.lineWidth=3;
    ctx.beginPath();
    effect.points.forEach((point,index) => {
      if (index === 0) ctx.moveTo(point.x,point.y);
      else ctx.lineTo(point.x,point.y);
    });
    ctx.stroke();
    effect.points.forEach(point => {ctx.beginPath();ctx.arc(point.x,point.y,5,0,Math.PI*2);ctx.fill();});
    ctx.restore();
  });
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawBattleFields();
  drawSkillAreas();
  playerSquad.forEach(unit => drawUnit(unit, false));
  enemySquad.forEach(unit => drawUnit(unit, true));
  drawProjectiles();
  drawSkillChains();
  drawBattleFloatingNumbers();
}

function drawBattleFields() {
  if (typeof drawBattleRunes === "function") drawBattleRunes();
  battleFields.forEach(field=>{
    if (!refreshBattleFieldGeometry(field)) return;
    const color=field.source.side === "enemy" ? "#ef4444" : ["heal","add_buff"].includes(field.action.fieldEffect) ? "#16a34a" : field.action.fieldEffect === "move" ? "#0891b2" : "#7c3aed";
    ctx.save();ctx.strokeStyle=color;ctx.fillStyle=color;ctx.globalAlpha=.16;
    if (field.action.fieldShape === "line") {
      ctx.lineCap="round";ctx.lineWidth=field.action.fieldWidth*ATTACK_RANGE_UNIT;
      ctx.beginPath();ctx.moveTo(field.startX,field.startY);ctx.lineTo(field.endX,field.endY);ctx.stroke();
      ctx.globalAlpha=.8;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(field.startX,field.startY);ctx.lineTo(field.endX,field.endY);ctx.stroke();
    } else {
      ctx.lineWidth=2;ctx.beginPath();ctx.arc(field.x,field.y,field.action.fieldRadius*ATTACK_RANGE_UNIT,0,Math.PI*2);ctx.fill();
      ctx.globalAlpha=.8;ctx.stroke();
    }
    ctx.globalAlpha=.8;ctx.font="11px sans-serif";ctx.textAlign="center";
    const time=field.remainingTicks === null ? "∞" : `${(field.remainingTicks/BASE_ATTACK_COOLDOWN).toFixed(1)}초`;
    const labelY=field.action.fieldShape === "line" ? field.y-field.action.fieldWidth*ATTACK_RANGE_UNIT/2-7 : field.y-field.action.fieldRadius*ATTACK_RANGE_UNIT-7;
    ctx.fillText(`${field.skill?.name ?? "필드"} · ${time}`,field.x,Math.max(12,labelY));ctx.restore();
  });
}

function resetGame() {
  clearBattleSummons();
  resetBattleEvents();
  skillAreaImpacts = [];
  skillChainImpacts = [];
  battleFields = [];
  if (typeof resetBattleRunes === "function") resetBattleRunes();
  isBattleRunning = false;
  gameSpeed = 1;
  updateBattleSpeedButtons();
  resetBattlePlayback();
  playerSquad = [];
  enemySquad = [];
  clearBattleEventLogs();
  selectedBattleCharacterIds.clear();
  duelRoleFilters.player = duelRoleFilters.enemy = '';
  duelCharacterIds = {player:[],enemy:[]};
  duelMonsterIds = {player:[],enemy:[]};
  duelSkillChoices = {player:{},enemy:{}};
  projectiles = [];
  battleStartedAt = null;
  battleStartedAtText = "";
  lastResourceUpdateAt = null;
  lastBattleDurationMs = 0;

  initCharacters();
  renderBattleEnemyControls();
  renderBattleSelectionSummary();
  updateBattleButton();
  updateStatusUI();
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  log("게임 초기화 완료");
}

let lastGameLoopAt = performance.now();
const BATTLE_TICK_BUDGET_MS = 8;
let pendingBattleTicks = 0;
let battleTickFraction = 0;
let battleLoopTimer = null;
let battleLoopGeneration = 0;

function scheduleBattlePlayback(delay = BATTLE_FRAME_MS) {
  // Headless simulations drive ticks directly and provide no browser timers.
  if (typeof window.setTimeout !== "function") return;
  if (battleLoopTimer !== null) window.clearTimeout(battleLoopTimer);
  const generation = battleLoopGeneration;
  battleLoopTimer = window.setTimeout(() => {
    if (generation !== battleLoopGeneration) return;
    battleLoopTimer = null;
    gameLoop();
  }, delay);
}

function resetBattlePlayback() {
  battleLoopGeneration++;
  pendingBattleTicks = 0;
  battleTickFraction = 0;
  lastGameLoopAt = performance.now();
  scheduleBattlePlayback();
}

function accrueBattleTicks(now) {
  const elapsed = Math.max(0, now - lastGameLoopAt);
  lastGameLoopAt = now;
  if (!isBattleRunning || isImmediateBattleResolving) {
    pendingBattleTicks = 0;
    battleTickFraction = 0;
    return;
  }
  const due = battleTickFraction + elapsed / BATTLE_FRAME_MS * gameSpeed;
  const whole = Math.floor(due + 1e-9);
  pendingBattleTicks += whole;
  battleTickFraction = Math.max(0, due - whole);
}

function runBattleTick(tickCount = gameSpeed) {
  if (isBattleRunning) {
    for (let i = 0; i < tickCount; i++) {
      if (!isBattleRunning) {
        break;
      }

      updateResources(1);
      combatEventTick++;
      if (resolveBattleDefeat()) break;
      updateBattleEffects();
      updateRuntimeRuleOverrides();
      updateBattleReentries();
      updateBattleFields();
      updateSummonLifetimes();
      updateMovement();
      resolveCollision();
      updateCombat();
      if (!isBattleRunning) break;
      updateProjectiles();
      updateEffects();
    }
  } else {
    updateEffects();
  }
}

function gameLoop() {
  accrueBattleTicks(performance.now());
  const started = performance.now();
  while (isBattleRunning && !isImmediateBattleResolving && pendingBattleTicks > 0) {
    pendingBattleTicks--;
    runBattleTick(1);
    if (performance.now() - started >= BATTLE_TICK_BUDGET_MS) break;
  }
  if (!isBattleRunning) updateEffects();
  draw();
  updateStatusUI(false);
  scheduleBattlePlayback(pendingBattleTicks > 0 ? 0 : BATTLE_FRAME_MS);
}



// A mirror redirects a paid MP skill once; it preserves the original caster's stats and costs.
function getMagicMirrorReturn(source,target,skill) {
  if (!source?.alive || source===target || skill._mirrorReturned || skill.triggered || skill.slot === "basic"
    || !getSkillResourceCosts(skill).some(cost=>cost.resource === "MP" && cost.value>0)) return null;
  const mirror=battleFields.find(field=>field.source.alive && field.source.side!==source.side && field.action.reflectMpSkills
    && (field.remainingTicks===null || field.remainingTicks>0) && Math.hypot(source.x-field.x,source.y-field.y)<=field.action.fieldRadius*ATTACK_RANGE_UNIT);
  if (!mirror) return null;
  const redirect=action=>({...action,target:"self",allowSelfTarget:true,rangeMode:"custom",rangeValue:100000,area:0,chainCount:0,splashPercent:0,battlefieldArea:false,fieldCenter:"self",reflected:true});
  return {...skill,_mirrorReturned:true,actions:skill.actions.map(redirect),channel:skill.channel ? {...skill.channel,startActions:(skill.channel.startActions ?? []).map(redirect),endActions:(skill.channel.endActions ?? []).map(redirect)} : skill.channel};
}


// Damage storage observes final victim damage, including redirected and shield damage.
subscribeBattleEvent("damaged",(event,context)=>{
  if (!(event.amount>0) || !context.target) return;
  for (const field of battleFields) if (field.action.fieldDamageStorePercent>0
    && !field.source.removed && isUnitInsideBattleField(context.target,field))
    field.storedHp+=event.amount*field.action.fieldDamageStorePercent/100;
});

function grantBattleMounts(source,action,skill) {
  const allies=[...playerSquad,...enemySquad].filter(unit=>unit.alive && !unit.isSummon && !unit.isWaiting && !unit.isReserve && unit.side===source.side);
  for (const ally of allies) {
    if (ally===source || distance(source,ally)>action.area*ATTACK_RANGE_UNIT || getLivingOwnedSummons(ally,action.entityId).length) continue;
    // Recipient owns the mount. Caster/recipient optional modifiers must not alter the gift.
    summonBattleUnits(ally,{...action,grantMount:false,area:0,_ignoreSummonModifiers:true},skill,ally);
    applyTimedEffectAction(ally,ally,normalizeSkillAction({type:"add_buff",target:"self",duration:action.duration,
      effect:{requiredOwnedSummonEntityId:action.entityId,id:"knight_magic_horse_speed",name:"마법말 탑승",stat:"speed",mode:"percent",value:skill.tuning.speed}}),skill);
  }
  const haste=getSkillById("skill_class_knight_haste_horse");
  for (const ally of allies) if (getLivingOwnedSummons(ally,action.entityId).length)
    for (const buff of haste?.actions ?? []) applyTimedEffectAction(source,ally,normalizeSkillAction(buff),skill);
}
