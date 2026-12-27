const BATTLE_EVENT_LABELS = {allegiance_change:"진영 전환",effect_repeat:"지연 효과 재적용",cast_start:"시전 시작",cast_complete:"시전 완료",cast_interrupt:"시전 중단",hit:"적중",damaged:"피격",heal:"치유",resource_drain:"자원 감소",dispel:"효과 해제",death:"사망",revive:"부활",battle_entry:"전투 진입",skill_copy:"스킬 복제",reserve_swap:"예비대 교대",rule_override:"규칙 변경",channel_start:"채널링 시작",channel_tick:"채널링 적용",channel_complete:"채널링 완료",channel_interrupt:"채널링 중단",field_create:"필드 생성",field_tick:"필드 적용",field_expire:"필드 만료",forced_move:"강제 이동",barrier_break:"보호막 파괴",damage_redirect:"피해 대리",transform_start:"변신 시작",transform_end:"변신 종료",summon_command:"소환수 명령"};
Object.assign(BATTLE_EVENT_LABELS,{rune_install:"룬 설치",rune_tick:"룬 발동"});
Object.assign(BATTLE_EVENT_LABELS,{resource_refund:"자원 반환",shield_block:"방패 방어 성공"});
Object.assign(BATTLE_EVENT_LABELS,{ultimate_rearm:"궁극기 재사용",attack_miss:"공격 빗나감"});
const battleEventSubscribers = new Map();
let combatEventHistory = [];
let combatEventQueue = [];
let combatEventDispatching = false;
let combatEventDepth = 0;
let combatEventSequence = 0;
let combatEventTick = 0;
let combatEventUnitIds = new WeakMap();
let combatEventNextUnitId = 1;
let battleContributions = new Map();
let contributionSummons = new WeakSet();
let barrierContributionSources = new WeakMap();
// Runtime-only provenance. Never put live units on serializable skills or events.
let effectCredits = new WeakMap();
let statCredits = new WeakMap();
let triggeredCredits = new WeakMap();
let periodicCredits = new WeakMap();

function rememberEffectCredit(effect,source,skill) {
  if (source && skill?.id) effectCredits.set(effect,{source,skillId:battleRecordSkillId(skill),skillName:skill.name});
  else effectCredits.delete(effect);
  return effect;
}

function effectCredit(effect) {
  const saved=effectCredits.get(effect);
  if (saved) return saved;
  if (effect?.casterId==null || !effect.skillId) return null;
  const source=[...playerSquad,...enemySquad].find(unit=>unit.effectCasterId===effect.casterId);
  return source && {source,skillId:effect.skillId,skillName:getSkillById(effect.skillId)?.name ?? effect.name};
}

function creditTriggeredSkill(skill,credits) {
  const valid=credits.filter(c=>c?.source && c.weight>0);
  if (valid.length) triggeredCredits.set(skill,valid);
  return skill;
}

function creditEffectReaction(skill,effect) {
  return creditTriggeredSkill(skill,[{...effectCredit(effect),weight:1}]);
}

function puppetCommandSkill(owner,actor,skill) {
  const command={...skill,triggered:true,summonCommandCredit:true};
  if (actor!==owner && actor.entityId!=="puppet_doll" && getPuppetOwner(actor)===owner)
    creditTriggeredSkill(command,[{source:owner,skillId:skill?.id,skillName:skill?.name,weight:1}]);
  return command;
}

function trackStatCredit(unit,effect,field,delta) {
  if (!delta || !Number.isFinite(delta)) return;
  const credit=effectCredit(effect);
  if (!credit || credit.source===unit) return;
  if (!statCredits.has(unit)) statCredits.set(unit,[]);
  statCredits.get(unit).push({...credit,field,delta});
}

function convertStatCredit(unit,from,to,factor,consume=false) {
  const stats=statCredits.get(unit);
  if (!stats) return;
  const converted=stats.filter(c=>c.field===from).map(c=>({...c,field:to,delta:c.delta*factor}));
  statCredits.set(unit,(consume?stats.filter(c=>c.field!==from):stats).concat(converted));
}

// Compute a no-support baseline without replaying combat or touching unit state.
// Additive modifiers share their layer proportionally; independent multipliers
// share theirs by log ratio, so reordering buffs cannot change their credit.
function supportPlan(source,target,action,skill,execution,healing=false,shielded=false) {
  const forced=triggeredCredits.get(skill);
  if (forced) return {base:0,shares:forced};
  const shares=[];
  let base=1;
  const snapshot=periodicCredits.get(action);
  const stats=snapshot ? snapshot.stats : statCredits.get(source);
  if (stats) {
    const value=action.priorityDamage ? source.atk : getActionCoefficientValue(action,source,target,execution);
    let sum=0;
    for (const credit of stats) {
      if (credit.delta<=0) continue;
      let extra=0;
      if (action.priorityDamage) extra=credit.field==='atk'?credit.delta:0;
      else for (const c of snapshot?.coefficients ?? action.coefficients) {
        if (c.type==='fixed' || c.field!==credit.field) continue;
        extra+=credit.delta*(c.calc==='percent'?Number(c.value)/100:1);
      }
      if (extra>0 && value>0) {shares.push({...credit,weight:extra/value});sum+=extra/value;}
    }
    base=Math.max(0,1-sum);
  }
  const multipliers=[];
  function boost(effect,percent) {
    if (!(percent>100)) return;
    const credit=effectCredit(effect);
    if (credit && credit.source!==source) multipliers.push({...credit,weight:Math.log(percent/100)});
  }
  if (healing || !action.settledDamage) {
    for (const rule of source.runtimeRuleOverrides ?? []) boost(rule,healing?rule.healingPercent:rule.damagePercent);
    for (const rule of target.runtimeRuleOverrides ?? []) boost(rule,healing?rule.receivedHealingPercent:rule.receivedDamagePercent);
    const mode=healing?'received_healing_percent':'received_damage_percent';
    for (const effect of target.activeEffects ?? []) if (effect.mode===mode) boost(effect,effect.value);
    if (typeof battleFields!=='undefined' && battleFields.length)
      for (const aura of getBattleFieldAuraEffects(target)) if (aura.mode===mode) boost(aura,aura.value);
  }
  if (!healing && !shielded && !action.priorityDamage && !action.unmitigatedFixed && action.damageType!=='fixed') {
    const magic=action.damageType==='magic',key=magic?'resistance':'defense';
    const debuffs=statCredits.get(target)?.filter(c=>c.field===key && c.delta<0 && c.source!==source);
    if (debuffs?.length) {
      const total=debuffs.reduce((n,c)=>n-c.delta,0);
      const defense=(Number(target[key])||0)-(magic?0:action.defenseIgnoreFlat||0);
      const factor=d=>1-Math.min(100,Math.max(magic && target.allowNegativeResistance?-Infinity:0,d))/100;
      const ratio=factor(defense)>0 ? factor(defense+total)/factor(defense) : 1;
      for (const c of debuffs) shares.push({...c,weight:base*(1-ratio)*(-c.delta)/total});
      base*=ratio;
    }
  }
  if (multipliers.length) {
    const sum=multipliers.reduce((n,c)=>n+c.weight,0),ratio=Math.exp(-sum);
    for (const c of multipliers) shares.push({...c,weight:base*(1-ratio)*c.weight/sum});
    base*=ratio;
  }
  return shares.length ? {base,shares} : null;
}

function earnedSupport(plan,actual,baseline) {
  if (!plan || !(actual>0)) return [];
  const extra=actual-baseline;
  if (!(extra>1e-9)) return [];
  const total=plan.shares.reduce((n,c)=>n+c.weight,0);
  return total>0 ? plan.shares.map(c=>({...c,amount:Math.min(extra,actual)*c.weight/total})) : [];
}

function accountBattleEvent(event,source,target,credits,command) {
  if (!credits?.length) return accumulateBattleContribution(event,source,target,command);
  let remaining=event.amount;
  const key=event.type==='hit'?'damage':'heal';
  for (const c of credits) {
    const amount=Math.min(remaining,c.amount);
    if (!(amount>0)) continue;
    remaining-=amount;
    if (source!==c.source && source.stats && c.source.stats) {
      source.stats[key]-=amount;
      c.source.stats[key]+=amount;
    }
    accumulateBattleContribution({...event,amount,skillId:c.skillId,skillName:c.skillName},c.source,target,true);
  }
  if (remaining>1e-9) accumulateBattleContribution({...event,amount:remaining},source,target,command);
}

function emptyBattleContribution() {
  return {damageDealt:0,healingDone:0,damageBlocked:0,barrierAbsorbed:0,kills:0,resourceRecovery:{},skillUsage:{},skillNames:{},damageBySkill:{},healingBySkill:{},blockedBySkill:{},barrierBySkill:{}};
}

// Accounting only: BP absorption must not fire HP-heal reactions or change combat.
function recordBarrierAbsorption(target, effect, amount) {
  if (!(amount > 0)) return;
  const credit = effect && barrierContributionSources.get(effect);
  const source = credit?.source ?? target;
  if (source.isEntityPreview || target.isEntityPreview) return;
  if (source.stats) source.stats.heal += amount;
  accumulateBattleContribution({type:'barrier_absorb',amount,skillId:credit?.skillId ?? effect?.skillId ?? '(bp)',skillName:credit?.skillName ?? '기본 BP'},source,target);
}

// Credit mitigation without publishing a hit, heal or extra skill use.
function recordBlockedDamage(target, effect, amount) {
  if (!(amount > 0) || target.isEntityPreview) return;
  const credit = effectCredit(effect);
  const skillId = credit?.skillId ?? effect?.skillId ?? effect?.id ?? '(guard)';
  const skillName = credit?.skillName ?? getSkillById(skillId)?.name ?? effect?.name ?? '방어 효과';
  accumulateBattleContribution({type:'blocked',amount,skillId,skillName},credit?.source ?? target,target);
}

// Soul forms share cooldown slots, not contribution or event identities.
function battleRecordSkillId(skill) {
  return skill?.formVariantId?.startsWith("skill_class_soul_reaper_") ? skill.formVariantId : skill?.id;
}

function recordBattleActionUse(source, skill) {
  // A transferred reaction is part of the originating buff, not another cast.
  if (triggeredCredits.get(skill)?.some(c=>c.source!==source)) return;
  accumulateBattleContribution({type:'action_use',skillId:battleRecordSkillId(skill) ?? '(basic)',skillName:skill?.name ?? '기본공격'},source,null);
}

function registerBattleContribution(unit) {
  if (!unit || unit.isEntityPreview) return null;
  const owner = unit.isSummon ? (unit.owner ?? unit.summoner) : unit;
  const ownerId = unit.isSummon ? (owner ? snapshotEventUnit(owner).id : unit.ownerEventId) : snapshotEventUnit(unit).id;
  if (ownerId == null) return null;
  if (!battleContributions.has(ownerId)) battleContributions.set(ownerId,{direct:emptyBattleContribution(),summon:emptyBattleContribution(),groups:[]});
  const row = battleContributions.get(ownerId);
  if (!unit.isSummon) return {row,part:row.direct};
  row.summonOrigins ??= {skillNames:{},damageBySkill:{},healingBySkill:{},blockedBySkill:{},barrierBySkill:{}};
  let group = row.groups.find(g=>g.entityId === (unit.entityId ?? null) && g.summonType === (unit.summonType || 'temporary'));
  if (!group) {
    group = {entityId:unit.entityId ?? null,name:unit.summonTemplateName || unit.name,summonType:unit.summonType || 'temporary',count:0,...emptyBattleContribution()};
    row.groups.push(group);
  }
  if (!contributionSummons.has(unit)) { contributionSummons.add(unit); group.count++; }
  return {row,part:row.summon,group};
}

function accumulateBattleContribution(event, source, target, keepSkill = false) {
  const entry = registerBattleContribution(source);
  if (!entry) return;
  const skill = event.skillId ?? '(basic)';
  // A parallel view only: never feed origin amounts back into the battle ledger.
  if (entry.group && event.amount > 0 && (event.type === 'hit' || event.type === 'blocked' || event.type === 'barrier_absorb'
      || (event.type === 'heal' && event.resource === 'HP'))) {
    const origin = entry.row.summonOrigins;
    const autonomous = !keepSkill && (source.summonCreditSkillId ?? source.summonSkillId);
    const id = autonomous || skill;
    origin.skillNames[id] = (autonomous ? source.summonSkillName : event.skillName) || origin.skillNames[id] || id;
    const amounts = event.type === 'hit' ? origin.damageBySkill : event.type === 'blocked' ? origin.blockedBySkill : origin.healingBySkill;
    amounts[id] = (amounts[id] ?? 0) + event.amount;
    if (event.type === 'barrier_absorb') origin.barrierBySkill[id] = (origin.barrierBySkill[id] ?? 0) + event.amount;
  }
  for (const part of [entry.part,entry.group].filter(Boolean)) {
    const add = (map,key,value) => { map[key] = (map[key] || 0) + value; };
    part.skillNames[skill] = event.skillName || part.skillNames[skill] || (skill === '(basic)' ? '기본공격' : String(skill));
    if (event.type === 'blocked') {
      part.damageBlocked += event.amount;
      add(part.blockedBySkill,skill,event.amount);
    }
    if (event.type === 'barrier_absorb') {
      part.healingDone += event.amount; part.barrierAbsorbed += event.amount;
      add(part.healingBySkill,skill,event.amount); add(part.barrierBySkill,skill,event.amount);
    }
    if (event.type === 'hit' && event.amount>0) { part.damageDealt += event.amount; add(part.damageBySkill,skill,event.amount); }
    if (event.type === 'heal') {
      if (event.resource === 'HP') { part.healingDone += event.amount; add(part.healingBySkill,skill,event.amount); }
      else add(part.resourceRecovery,event.resource,event.amount);
    }
    if (event.type === 'resource_refund') add(part.resourceRecovery,event.resource,event.amount);
    if (event.type === 'death' && target && !target.isSummon && target.side !== source.side) part.kills++;
    if (['cast_complete','channel_start','action_use','shield_block'].includes(event.type) && !event.actionUsageCounted) add(part.skillUsage,skill,1);
  }
}

function getBattleContribution(unit, duration = 0) {
  const entry = registerBattleContribution(unit);
  const row = structuredClone(entry?.row || {direct:emptyBattleContribution(),summon:emptyBattleContribution(),groups:[]});
  const total = emptyBattleContribution();
  for (const part of [row.direct,row.summon]) {
    Object.assign(total.skillNames,part.skillNames);
    for (const key of ['damageDealt','healingDone','barrierAbsorbed','damageBlocked','kills']) total[key] += part[key];
    for (const key of ['resourceRecovery','skillUsage','damageBySkill','healingBySkill','blockedBySkill','barrierBySkill']) {
      for (const [id,value] of Object.entries(part[key])) total[key][id] = (total[key][id] || 0) + value;
    }
  }
  for (const part of [row.direct,row.summon,total,...row.groups]) {
    part.dps = duration > 0 ? part.damageDealt / duration : 0;
    part.hps = duration > 0 ? part.healingDone / duration : 0;
  }
  return {...row,total};
}

function subscribeBattleEvent(type, listener) {
  if (type !== "*" && !Object.hasOwn(BATTLE_EVENT_LABELS,type)) throw new Error("Unknown battle event");
  if (typeof listener !== "function") throw new Error("Battle event listener must be a function");
  if (!battleEventSubscribers.has(type)) battleEventSubscribers.set(type,new Set());
  battleEventSubscribers.get(type).add(listener);
  return () => battleEventSubscribers.get(type)?.delete(listener);
}

function snapshotEventUnit(unit) {
  if (!unit) return null;
  if (!combatEventUnitIds.has(unit)) combatEventUnitIds.set(unit,combatEventNextUnitId++);
  return Object.freeze({id:combatEventUnitIds.get(unit),name:String(unit.name ?? ""),side:unit.side ?? "",isSummon:Boolean(unit.isSummon),
    ...(unit.isSummon ? {summonType:unit.summonType ?? "temporary",ownerId:unit.ownerId ?? null,ownerEventId:unit.ownerEventId ?? null,entityId:unit.entityId ?? null} : {})});
}

function publishBattleEvents(events) {
  if (combatEventDepth >= 8) return;
  for (const event of events) {
    if (!Object.hasOwn(BATTLE_EVENT_LABELS,event.type) || event.source?.isEntityPreview || event.target?.isEntityPreview) continue;
    if (combatEventQueue.length >= 128) break;
    const snapshot = Object.freeze({id:++combatEventSequence,tick:combatEventTick,type:event.type,
      source:snapshotEventUnit(event.source),target:snapshotEventUnit(event.target),
      skillId:battleRecordSkillId(event.skill) ?? null,skillName:event.skill?.name ?? "",
      actionUsageCounted:event.actionUsageCounted === true,
      amount:Number(event.amount) || 0,hpDamage:Number(event.hpDamage) || 0,barrierDamage:Number(event.barrierDamage) || 0,
      damageType:event.damageType ?? null,resource:event.resource ?? null,moveType:event.moveType ?? null,
      resourceSpent:Object.freeze({...event.resourceSpent}),
      effectPolarity:event.effectPolarity ?? null,melee:event.melee === true,
      direct:event.direct === true,periodic:Boolean(event.periodic),triggered:Boolean(event.triggered || event.skill?.triggered),reason:event.reason ?? null,depth:combatEventDepth});
    combatEventQueue.push({snapshot,source:event.source,target:event.target,depth:combatEventDepth,command:event.skill?.summonCommandCredit,credits:event.credits});
  }
  if (combatEventDispatching) return;
  combatEventDispatching = true;
  let delivered = 0;
  try {
    while (combatEventQueue.length && delivered++ < 128) {
      const current = combatEventQueue.shift();
      accountBattleEvent(current.snapshot,current.source,current.target,current.credits,current.command);
      combatEventHistory.push(current.snapshot);
      if (typeof recordBattleActionLog === 'function') recordBattleActionLog(current.snapshot);
      if (combatEventHistory.length > 1000) combatEventHistory.shift();
      combatEventDepth = current.depth + 1;
      const callbacks = new Set([...(battleEventSubscribers.get(current.snapshot.type) ?? []),...(battleEventSubscribers.get("*") ?? [])]);
      for (const callback of callbacks) {
        try { callback(current.snapshot,Object.freeze({source:current.source,target:current.target})); }
        catch(error) { if (typeof logError === "function") logError("battle-event","전투 이벤트 처리 실패",error); }
      }
    }
  } finally {
    combatEventQueue = [];combatEventDepth = 0;combatEventDispatching = false;
    if (typeof finalizeSummonDeaths === "function") finalizeSummonDeaths();
  }
  renderBattleEngineEvents();
}

function getBattleEvents(type = "all") {
  return combatEventHistory.filter(event => type === "all" || event.type === type);
}

function resetBattleEvents() {
  if (typeof battleFloatingNumbers !== "undefined") battleFloatingNumbers=[];
  if (typeof battleEffectDisplayTimes !== "undefined") battleEffectDisplayTimes=new WeakMap();
  if (typeof clearBattleEventLogs === 'function') clearBattleEventLogs();
  combatEventHistory = [];combatEventQueue = [];combatEventSequence = 0;combatEventTick = 0;
  combatEventUnitIds = new WeakMap();combatEventNextUnitId = 1;
  battleContributions = new Map();contributionSummons = new WeakSet();
  barrierContributionSources = new WeakMap();
  effectCredits=new WeakMap();statCredits=new WeakMap();triggeredCredits=new WeakMap();periodicCredits=new WeakMap();
  renderBattleEngineEvents();
}

function renderBattleEngineEvents() {
  if (typeof renderBattleEventLogs === 'function') renderBattleEventLogs();
}
