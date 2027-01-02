const SKILL_STORAGE_KEY = "squad-auto-battle-skills";
const DEFAULT_ATTACK_SKILL_ID = "skill_basic_weapon_attack";
const DEFAULT_MAGIC_ATTACK_SKILL_ID = "skill_basic_magic_attack";
const DEFAULT_HEAL_SKILL_ID = "skill_basic_heal";
const ULTIMATE_UNLOCK_SECONDS = 30;
const ACTIVE_ACTION_TYPES = ["deal_damage", "heal", "drain_resource", "move", "summon_entity", "command_summon", "create_field", "transform", "copy_skill", "revive_ally", "deploy_reserve", "swap_reserve", "swap_equipment_set", "override_rule", "install_runes", "advance_runes", "pulse_runes", "interrupt", ...TIMED_EFFECT_ACTIONS];
const LOCKED_ACTION_TYPES = [];
const REMOVED_ACTION_TYPES = ["cast_skill"];
const ACTION_TYPES = [...ACTIVE_ACTION_TYPES, ...LOCKED_ACTION_TYPES, ...REMOVED_ACTION_TYPES];
const ACTION_TARGETS = ["self", "ally", "enemy", "summon"];
const ACTION_DAMAGE_TYPES = ["physical", "magic", "fixed"];
const ACTION_RESOURCES = ["HP", "MP", "ST", "BP"];
const HEAL_RESOURCES = ["HP", "MP", "ST", "BP"];
const CUSTOM_RESOURCE_PREFIX = "custom:";
const ACTION_MOVE_TYPES = ["Walk", "Dash", "Teleport", "Knockback", "Pull", "Push"];
const MOVE_ACTION_TYPES = ["Dash", "Teleport", "Knockback", "Pull", "Push"];
const MOVE_PLACEMENTS = ["target", "behind"];
const RANGE_MODES = ["mainWeapon", "custom"];
const COEFFICIENT_TYPES = ["fixed", "calculated"];
const COEFFICIENT_FIELDS = ["missingHp","storedDamage","shieldDefense", "alliedEffectMagic", "sourceEffectIdStacks", "maxHp", "ownerMagic", "missingMp", "str", "vit", "agi", "focus", "int", "wis", "hp", "targetMaxHp", "mp", "st", "bp", "atk", "magic", "defense", "resistance", "actualDamageTotal", "moveDistanceTotal", "targetEffectStacks", "targetEffectIdStacks", "targetEffectTagStacks", "ownedSummonCount", "triggerActualDamage", "triggerActualAmount", "triggerMpSpent", "previousBarrierCreated", "previousMoveDistance", "magicPerMovedMeter", "customResourceCurrent", "previousActualDamage", "executionActualDamage", "previousActualHealing", "executionActualHealing", "previousResourceDrained", "executionResourceDrained", "resourceSpentTotal", "hpResourceSpent", "mpResourceSpent", "stResourceSpent", "bpResourceSpent"];
const COEFFICIENT_CALCS = ["flat", "percent"];
const RESOURCE_COST_MODES = ["fixed", "maxPercent", "currentPercent"];
const TRANSFORM_STATS = ["atk","magic","defense","resistance","speed","attackRange","attackSpeed","castSpeed"];
const SUMMON_INHERIT_STATS = ["hp","mp","st","atk","magic","defense","resistance","speed"];
const SKILL_SLOT_OPTIONS = [
  { key: "basic", label: "베이직" },
  { key: "active", label: "액티브" },
  { key: "ultimate", label: "궁극기" },
  { key: "passive", label: "패시브" },
  { key: "optional", label: "선택 스킬" },
  { key: "choice_team", label: "팀편성 선택" },
  { key: "choice_prebattle", label: "전투 직전 선택" }
];
const ACTION_TYPE_LABELS = {
  deal_damage: "피해",
  heal: "회복",
  drain_resource: "자원 감소",
  move: "이동",
  transform: "변신",
  add_state: "상태 추가",
  delete_state: "상태 제거",
  add_buff: "버프 추가",
  delete_buff: "버프 제거",
  summon_entity: "개체 소환",
  command_summon:"소환수 명령",
  install_runes:"선택 룬 설치",advance_runes:"내 룬 발동 앞당기기",pulse_runes:"내 룬 즉시 발동",interrupt:"시전 차단",
  create_field: "필드 생성",
  override_rule: "규칙 변경",
  copy_skill: "스킬 복제",
  swap_reserve: "예비대 교대",
  deploy_reserve: "예비대 증원",
  revive_ally: "아군 부활",
  swap_equipment_set: "장비 세트 교체",
  cast_skill: "스킬 시전"
};
const ACTION_TARGET_LABELS = {
  self: "자신",
  ally: "아군",
  enemy: "적군",
  summon: "내 소환수"
};
const ACTION_DAMAGE_TYPE_LABELS = {
  physical: "물리",
  magic: "마법",
  fixed: "고정"
};
const ACTION_MOVE_TYPE_LABELS = {
  Walk: "걷기",
  Dash: "돌진",
  Teleport: "순간이동",
  Knockback: "넉백",
  Pull: "끌어오기",
  Push: "밀치기"
};
const RANGE_MODE_LABELS = {
  mainWeapon: "주장비",
  custom: "특정값"
};
const COEFFICIENT_TYPE_LABELS = {
  fixed: "고정계수",
  calculated: "계산계수"
};
const COEFFICIENT_FIELD_LABELS = {missingHp:"현재 잃은 HP",storedDamage:"저장한 실제 피해",shieldDefense:"방패 방어력",
  sourceEffectIdStacks:"자신의 특정 효과 ID 중첩 합계",
  maxHp: "자신의 최대 HP",
  targetMaxHp: "대상의 최대 HP",
  actualDamageTotal: "전투 누적 실제 피해량 (HP+BP)",
  moveDistanceTotal: "전투 누적 이동 거리 (사거리 단위)",
  targetEffectStacks: "대상의 전체 효과 중첩 합계",
  targetEffectIdStacks: "대상의 특정 효과 ID 중첩 합계",
  targetEffectTagStacks: "대상의 특정 태그 해로운 효과 중첩 합계",
  ownedSummonCount: "살아 있는 자기 소환수 수",
  triggerActualDamage: "발동 이벤트의 실제 피해량",
  alliedEffectMagic: "자신이 축복한 아군 수 × 마력",
  triggerActualAmount: "발동 이벤트의 실제 피해·회복량",
  triggerMpSpent: "발동 시전의 실제 MP 소모량",
  missingMp: "현재 부족한 MP",
  ownerMagic:"소환자 현재 마력",
  previousBarrierCreated:"직전 액션에서 생성한 보호막 수치",
  previousMoveDistance:"직전 이동 액션의 실제 이동 거리(m)",
  magicPerMovedMeter: "마력 × 직전 이동 액션의 실제 이동 거리(m)",
  customResourceCurrent: "지정 커스텀 자원의 현재값",
  previousActualDamage: "직전 액션의 실제 피해량",
  executionActualDamage: "현재 스킬 실행의 누적 실제 피해량",
  previousActualHealing: "직전 액션의 실제 치유량",
  executionActualHealing: "현재 스킬 실행의 누적 실제 치유량",
  previousResourceDrained: "직전 액션의 실제 대상 자원 감소량",
  executionResourceDrained: "현재 스킬 실행의 누적 대상 자원 감소량",
  resourceSpentTotal: "이번 시전의 전체 실제 자원 소모량",
  hpResourceSpent: "이번 시전의 실제 HP 소모량",
  mpResourceSpent: "이번 시전의 실제 MP 소모량",
  stResourceSpent: "이번 시전의 실제 ST 소모량",
  bpResourceSpent: "이번 시전의 실제 BP 소모량",
  str: "힘",
  vit: "체력",
  agi: "민첩",
  focus: "집중",
  int: "지능",
  wis: "지혜",
  hp: "HP",
  mp: "MP",
  st: "ST",
  bp: "BP",
  atk: "공격력",
  magic: "마력",
  defense: "방어력",
  resistance: "저항력"
};
const COEFFICIENT_CALC_LABELS = {
  flat: "고정",
  percent: "%"
};
const RESOURCE_COST_MODE_LABELS = {
  fixed: "고정값",
  maxPercent: "전체의 %",
  currentPercent: "현재의 %"
};

function createDefaultCoefficient(type = "fixed") {
  return {
    type,
    field: "atk",
    calc: "percent",
    value: type === "fixed" ? 1 : 100,
    effectId: ""
  };
}

function createDefaultResourceCost(resource = "MP") {
  return {
    resource,
    mode: "fixed",
    value: 0
  };
}

function createDefaultResourceCosts() {
  return [createDefaultResourceCost()];
}

function createDefaultAction(type = "deal_damage") {
  const coefficient = type === "heal"
    ? { ...createDefaultCoefficient("calculated"), field: "magic" }
    : { ...createDefaultCoefficient(type === "deal_damage" ? "calculated" : "fixed"), field: "atk" };

  return {
    type,
    target: type === "command_summon" ? "summon" : type === "transform" || type === "deploy_reserve" ? "self" : ["heal", "add_buff", "delete_state", "copy_skill", "revive_ally", "swap_reserve", "swap_equipment_set", "override_rule"].includes(type) ? "ally" : "enemy",
    rangeMode: "mainWeapon",
    rangeValue: 1,
    minRange: 0,
    allowSelfTarget: true,
    requiredTargetEffectId: "",
    requiredTargetEffectCaster: "any",
    chainCount: 0,
    chainRange: 3,
    coefficients: [coefficient],
    healResource: "HP",
    fullResourceAlternative: "",
    drainResource: "MP",
    damageType: type === "heal" ? "magic" : "physical",
    area: 0,
    critical: 0,
    penetration: 0,
    moveType: type === "move" ? "Dash" : "Walk",
    movePlacement: "target",
    moveSpeed: 1,
    distance: type === "move" ? 10 : 0,
    duration: TIMED_EFFECT_ACTIONS.includes(type) || ["create_field","transform","override_rule","deploy_reserve"].includes(type) ? 5 : 0,
    ...(TIMED_EFFECT_ACTIONS.includes(type) ? {effect:createDefaultSkillEffect(type)} : {}),
    fieldShape: "circle",
    fieldRadius: type === "create_field" ? 3 : 0,
    fieldWidth: 2,
    fieldEffect: "deal_damage",
    fieldEffectDuration: 5,
    fieldMoveType: "Push",
    fieldDistance: 1,
    fieldCenter: "target",
    fieldInterval: 1,
    fieldMovementStCostCenter: 0,
    fieldMovementStCostFalloff: 0,
    fieldMovementStCostMinimum: 0,
    fieldAuras: [],
    ...(type === "copy_skill" ? {copySourceIndex:1,copySlot:1} : {}),
    ...(["swap_reserve","deploy_reserve"].includes(type) ? {reserveIndex:1} : {}),
    ...(type === "revive_ally" ? {reviveHpPercent:50,reviveMpPercent:100,reviveStPercent:100,reviveInvulnerable:0,revivePosition:"death"} : {}),
    ...(type === "command_summon" ? {summonCommand:"hold"} : {}),
    ...(type === "swap_equipment_set" ? {equipmentSetIndex:1} : {}),
    ...(type === "override_rule" ? {ruleOverride:{id:"skill_rule",damagePercent:100,receivedDamagePercent:100,healingPercent:100,receivedHealingPercent:100,resourceCostPercent:100,cooldownPercent:100,disableTeamSynergies:false,disableEquipmentEffects:false,disableAllSkills:false,disabledSkillIds:[]}} : {}),
    ...(type === "transform" ? {transform:{id:"battle_form",name:"전투 형태",mode:"flat",modifiers:{atk:10,magic:0,defense:0,resistance:0,speed:0,attackRange:0,attackSpeed:0,castSpeed:0},skillIds:[],attackSkillId:""}} : {})
  };
}

function createDefaultSkillJson() {
  return [
    { id: DEFAULT_ATTACK_SKILL_ID, name: "물리공격", className:"공용/아이템", slot: "basic", cooldown: 0, resourceCosts: [{ resource: "ST", mode: "fixed", value: 5 }], actions: [createDefaultAction("deal_damage")] },
    { id:DEFAULT_MAGIC_ATTACK_SKILL_ID,name:"마법공격",className:"공용/아이템",slot:"basic",cooldown:0,resourceCosts:[{resource:"MP",mode:"fixed",value:5}],actions:[{...createDefaultAction("deal_damage"),damageType:"magic",coefficients:[{type:"calculated",field:"magic",calc:"percent",value:100}]}]},
    { id: DEFAULT_HEAL_SKILL_ID, name: "기본회복", className:"공용/아이템", slot: "basic", cooldown: 0, resourceCosts: [{ resource: "MP", mode: "fixed", value: 5 }], actions: [createDefaultAction("heal")] }
  ];
}

function normalizeSkillCooldown(value) {
  const cooldown = Number(value);
  return Number.isFinite(cooldown) && cooldown >= 0 ? cooldown : 0;
}

function normalizeSkillCastTime(value) {
  if (value === "" || value == null) return null;
  return normalizeSkillCooldown(value);
}

function normalizeTransformation(transform = {}) {
  const modifiers={};
  for(const stat of TRANSFORM_STATS) {
    const value=Number(transform.modifiers?.[stat]);
    modifiers[stat]=Number.isFinite(value) ? value : 0;
  }
  return {id:String(transform.id ?? "battle_form").trim(),name:String(transform.name ?? "전투 형태").trim(),
    mode:transform.mode === "percent" ? "percent" : "flat",modifiers,
    skillIds:[...new Set(Array.isArray(transform.skillIds) ? transform.skillIds.map(String).filter(Boolean) : [])].slice(0,10),
    attackSkillId:String(transform.attackSkillId ?? ""),
    receivedDamagePercent:Math.max(0,Number(transform.receivedDamagePercent ?? 100) || 0),
    ...(transform.untargetable === true ? {untargetable:true} : {}),
    ...(transform.damageImmune === true ? {damageImmune:true} : {}),
    ...(transform.blockHealing === true ? {blockHealing:true} : {}),
    ...(transform.basicAttackDisabled === true ? {basicAttackDisabled:true} : {}),
    ...(transform.countsForDefeat === false ? {countsForDefeat:false} : {}),
    ...(transform.movementTarget === "injured_ally" ? {movementTarget:"injured_ally"} : {}),
    ...(Number(transform.returnHpPercent)>0 ? {returnHpPercent:Math.max(0,Math.min(100,Number(transform.returnHpPercent)))} : {}),
    ...(Array.isArray(transform.skillReplacements) && transform.skillReplacements.length ? {skillReplacements:transform.skillReplacements
      .filter(row=>row?.skillId && row?.replacementSkillId).map(row=>({skillId:String(row.skillId),replacementSkillId:String(row.replacementSkillId)}))} : {}),
    castTimeAdd:Number(transform.castTimeAdd) || 0,
    periodicHealPercent:Math.max(0,Number(transform.periodicHealPercent) || 0),
    distanceDamageMinRange:Math.max(0,Number(transform.distanceDamageMinRange) || 0),
    distanceDamagePercent:Math.max(0,Number(transform.distanceDamagePercent) || 0),
    immobile:transform.immobile === true,
    damageExitStun:Math.max(0,Number(transform.damageExitStun) || 0),
    exitHpBelow:Math.max(0,Math.min(100,Number(transform.exitHpBelow) || 0)),
    retreatHpBelow:Math.max(0,Math.min(100,Number(transform.retreatHpBelow) || 0))};
}

function normalizeLethalTransformation(value={}) {
  return {duration:Math.max(1,Number(value.duration) || 10),bodyName:String(value.bodyName || "육신상태"),
    ...(value.bodyBasicAttack === true ? {bodyBasicAttack:true} : {}),
    bodyReceivedDamagePercent:Math.max(0,Number(value.bodyReceivedDamagePercent ?? 100)),transform:normalizeTransformation(value.transform)};
}

function isTransformationConfigured(transform) {
  const normalized=normalizeTransformation(transform);
  return Boolean(normalized.id && normalized.name) && TRANSFORM_STATS.every(stat=>Number.isFinite(normalized.modifiers[stat]));
}

function normalizeSkillSlot(slot) {
  return SKILL_SLOT_OPTIONS.some(option => option.key === slot) ? slot : "active";
}

function getSkillSlotLabel(slot) {
  return SKILL_SLOT_OPTIONS.find(option => option.key === slot)?.label ?? slot;
}

function getSkillChoiceScope(skill) {
  if(skill?.choiceScope) return skill.choiceScope;
  if(skill?.copyChoice || skill?.tabooChoice || skill?.robotCycle) return "character";
  return ["마법사","조련사","룬술사"].includes(skill?.className) ? "battle" : "character";
}

function isChoiceSkill(skillOrSlot) {
  if (skillOrSlot?.robotCycle) return true;
  const slot = typeof skillOrSlot === "string" ? skillOrSlot : skillOrSlot?.slot;
  return slot === "choice_team" || slot === "choice_prebattle";
}

const COMPANION_COMMAND_LABELS = {companion_spawn:"선택 야수 동반",companion_attack:"살상명령",companion_revive:"야수 부활",companion_fuse:"합체",companion_heal:"야수 치유",companion_reset:"야수 스킬 초기화",companion_unleash:"야수 해방"};

function normalizeCompanionModifiers(value={}) {
  return {all:value.all === true,permanentFusion:value.permanentFusion === true,entityId:String(value.entityId ?? ""),
    attackAdd:Number(value.attackAdd) || 0,attackPercent:Math.max(0,Number(value.attackPercent ?? 100)),finalAttackPercent:Math.max(0,Number(value.finalAttackPercent ?? 100))};
}

function normalizeSummonModifier(value={}) {
  return {entityIds:[...new Set((Array.isArray(value.entityIds) ? value.entityIds : []).map(String))],hpAdd:Number(value.hpAdd) || 0,atkAdd:Number(value.atkAdd) || 0,
    attackIntervalAdd:Number(value.attackIntervalAdd) || 0,limitAdd:Math.floor(Number(value.limitAdd) || 0),
    countAdd:Math.max(0,Math.floor(Number(value.countAdd) || 0)),magicPercent:Math.max(0,Number(value.magicPercent ?? 100)),durationOverride:value.durationOverride == null ? null : Math.max(0,Number(value.durationOverride) || 0),
    mobile:value.mobile === true,movementLocked:value.movementLocked === true,movementBasePercent:Math.max(0,Number(value.movementBasePercent ?? 100) || 0),
    focusAttackPercent:Math.max(0,Number(value.focusAttackPercent) || 0)};
}

function normalizeSkillExecutionRules(skill={}) {
  // Older marine data stored the cannon as a main-hand replacement.
  if (skill.basicAttackSkillId === "skill_class_marine_cannon") {
    skill = {...skill, independentAttackSkillId:skill.basicAttackSkillId, basicAttackSkillId:""};
  }
  const areaTargetScaling=skill.areaTargetScaling ? {areaTargetScaling:{damagePercent:Math.max(0,Number(skill.areaTargetScaling.damagePercent) || 0),mpPerTarget:Math.max(0,Number(skill.areaTargetScaling.mpPerTarget) || 0)}} : {};
  return {...(skill.independentAttackSkillId ? {independentAttackSkillId:String(skill.independentAttackSkillId)} : {}),...(skill.robotCycle ? {robotCycle:structuredClone(skill.robotCycle)} : {}),...(skill.robotMode ? {robotMode:String(skill.robotMode)} : {}),...(skill.copyChoice ? {copyChoice:true} : {}),...(skill.mimicRule ? {mimicRule:structuredClone(skill.mimicRule)} : {}),...(skill.selfClone ? {selfClone:true} : {}),...(skill.puppetRule ? {puppetRule:structuredClone(skill.puppetRule)} : {}),...(skill.puppetDance ? {puppetDance:true} : {}),...(skill.movingField ? {movingField:{speedPercent:Math.max(0,Number(skill.movingField.speedPercent) || 0),silence:skill.movingField.silence === true}} : {}),...(skill.battleTraits ? {battleTraits:{bodySizePercent:Math.max(10,Math.min(500,Number(skill.battleTraits.bodySizePercent) || 100)),allowNegativeResistance:skill.battleTraits.allowNegativeResistance === true,twoHandSingleSlot:skill.battleTraits.twoHandSingleSlot === true}} : {}),...(skill.runeChannel ? {runeChannel:{advancePerSecond:Math.max(0,Number(skill.runeChannel.advancePerSecond) || 0),suspendTimers:skill.runeChannel.suspendTimers === true,resetOnEnd:skill.runeChannel.resetOnEnd === true}} : {}),...(skill.torture ? {torture:{kind:String(skill.torture.kind),isolation:skill.torture.isolation === true}} : {}),...(skill.tortureAftershock ? {tortureAftershock:{percent:Math.max(0,Number(skill.tortureAftershock.percent) || 200)}} : {}),...areaTargetScaling,...(skill.stConsumptionGrowth ? {stConsumptionGrowth:{threshold:Math.max(1,Number(skill.stConsumptionGrowth.threshold) || 100),stRecover:Math.max(0,Number(skill.stConsumptionGrowth.stRecover) || 0),hpRecoverPercent:Math.max(0,Number(skill.stConsumptionGrowth.hpRecoverPercent) || 0)}} : {}),...(skill.passiveStatEffects?.length ? {passiveStatEffects:skill.passiveStatEffects.map(effect=>normalizeSkillEffect(effect,"add_buff"))} : {}),...(skill.basicAttackDamagePercent>0 ? {basicAttackDamagePercent:Number(skill.basicAttackDamagePercent)} : {}),...(skill.maintainedField === true ? {maintainedField:true} : {}),...(skill.lockExecutionTarget === true ? {lockExecutionTarget:true} : {}),...(skill.repeatResourceExchange ? {repeatResourceExchange:structuredClone(skill.repeatResourceExchange)} : {}),...(skill.killChain ? {killChain:{window:Math.max(.1,Number(skill.killChain.window) || 5),initialTargetHpBelow:Math.max(0,Math.min(100,Number(skill.killChain.initialTargetHpBelow) || 20))}} : {}),...(skill.directAttackerDefense ? {directAttackerDefense:{window:Math.max(.1,Number(skill.directAttackerDefense.window) || 3),threshold:Math.max(1,Number(skill.directAttackerDefense.threshold) || 2),defense:Number(skill.directAttackerDefense.defense) || 0}} : {}),...(skill.damageStorage ? {damageStorage:{duration:Math.max(.1,Number(skill.damageStorage.duration) || 5),receivedDamagePercent:Math.max(0,Number(skill.damageStorage.receivedDamagePercent ?? 90)),followupSkillId:String(skill.damageStorage.followupSkillId)}} : {}),...(skill.triggerSkills?.length ? {triggerSkills:skill.triggerSkills.map(row=>({skillId:String(row.skillId),extendDuration:row.extendDuration === true}))} : {}),...(skill.resetSkillCooldowns === true ? {resetSkillCooldowns:true} : {}),...(skill.delayedActions?.length ? {delayedActions:skill.delayedActions.map(row=>({delay:Math.max(0,Number(row.delay) || 0),actions:(row.actions ?? []).map(normalizeSkillAction)}))} : {}),...(skill.reload ? {reload:{step:Math.max(.01,Number(skill.reload.step) || .5)}} : {}),...(skill.ownedSummonAura ? {ownedSummonAura:{entityIds:[...new Set((Array.isArray(skill.ownedSummonAura.entityIds) ? skill.ownedSummonAura.entityIds : []).map(String))],radius:Math.max(0,Number(skill.ownedSummonAura.radius) || 0),attackPercent:Number(skill.ownedSummonAura.attackPercent) || 0,magicPercent:Number(skill.ownedSummonAura.magicPercent) || 0,damageReduction:Math.max(0,Number(skill.ownedSummonAura.damageReduction) || 0),expiryBarrierMagicPercent:Math.max(0,Number(skill.ownedSummonAura.expiryBarrierMagicPercent) || 0),defense:Number(skill.ownedSummonAura.defense) || 0,resistance:Number(skill.ownedSummonAura.resistance) || 0}} : {}),...(skill.companion ? {companion:{choiceSkillId:String(skill.companion.choiceSkillId ?? ""),entityIds:[...new Set((skill.companion.entityIds ?? []).map(String))]}} : {}),...(Array.isArray(skill.exclusiveSkillIds) ? {exclusiveSkillIds:skill.exclusiveSkillIds.map(String)} : {}),...(skill.lethalActivation === true ? {lethalActivation:true} : {}),...(skill.weaponControl ? {weaponControl:{maxWeapons:Math.max(1,Math.min(6,Number(skill.weaponControl.maxWeapons) || 6)),category:String(skill.weaponControl.category || "oneHandSword"),basicPercent:Math.max(0,Number(skill.weaponControl.basicPercent ?? 25)),attackMpCost:Math.max(0,Number(skill.weaponControl.attackMpCost ?? 1))}} : {}),...(skill.weaponCommand ? {weaponCommand:{mode:String(skill.weaponCommand.mode || "focus"),percent:Math.max(0,Number(skill.weaponCommand.percent ?? 100)),duration:Math.max(0,Number(skill.weaponCommand.duration) || 0)}} : {}),...(skill.basicAttackSkillId ? {basicAttackSkillId:String(skill.basicAttackSkillId)} : {}),...(skill.fixedAttackInterval>0 ? {fixedAttackInterval:Number(skill.fixedAttackInterval)} : {}),...(skill.barrageSkillId ? {barrageSkillId:String(skill.barrageSkillId)} : {}),...(skill.singleTargetMark ? {singleTargetMark:{effectId:String(skill.singleTargetMark.effectId || "single_mark"),bonusPercent:Math.max(0,Number(skill.singleTargetMark.bonusPercent) || 0)}} : {}),...(skill.basicAttackCycle ? {basicAttackCycle:{every:Math.max(1,Math.floor(Number(skill.basicAttackCycle.every) || 5)),coefficientPercent:Math.max(0,Number(skill.basicAttackCycle.coefficientPercent) || 200)}} : {}),...(Number(skill.instantCastHpPerTenth)>0 ? {instantCastHpPerTenth:Number(skill.instantCastHpPerTenth)} : {}),...(skill.summonCounterChoiceId ? {summonCounterChoiceId:String(skill.summonCounterChoiceId)} : {}),...(skill.combatActiveOnly === true ? {combatActiveOnly:true} : {}),...(skill.resetCombat === true ? {resetCombat:true} : {}),...(skill.combatSpentOnly === true ? {combatSpentOnly:true} : {}),
    ...(Number(skill.maxUses)>0 ? {maxUses:Math.max(1,Math.floor(Number(skill.maxUses)))} : {}),...(Number(skill.stationaryTargetBonusPercent)>0 ? {stationaryTargetBonusPercent:Math.max(0,Number(skill.stationaryTargetBonusPercent))} : {}),
    ...(Number(skill.consecutiveUses)>1 ? {consecutiveUses:Math.min(10,Math.floor(Number(skill.consecutiveUses)))} : {}),...(skill.summonVariant ? {summonVariant:{entityId:String(skill.summonVariant.entityId),absentSkillId:String(skill.summonVariant.absentSkillId),...(skill.summonVariant.companion ? {companion:true} : {})}} : {}),...(skill.activation ? {activation:{selfHpAtMost:Math.max(0,Math.min(100,Number(skill.activation.selfHpAtMost ?? 100))),nearbyEnemyRadius:Math.max(0,Number(skill.activation.nearbyEnemyRadius) || 0)}} : {}),
    ...(skill.summonRequirement ? {summonRequirement:{ownedSummonEntityId:String(skill.summonRequirement.ownedSummonEntityId),ownedSummonCondition:skill.summonRequirement.ownedSummonCondition === "alive" ? "alive" : "absent"}} : {}),
    ...(skill.selfDestruct === true ? {selfDestruct:true} : {}),...(skill.revivalOnly === true ? {revivalOnly:true} : {}),
    ...(Array.isArray(skill.cooldownReductions) && skill.cooldownReductions.length ? {cooldownReductions:skill.cooldownReductions.filter(row=>row?.skillId).map(row=>({skillId:String(row.skillId),seconds:Math.max(0,Number(row.seconds) || 0)}))} : {})};
}

function normalizeRevival(config={}) {
  return {delay:Math.max(0,Number(config.delay ?? 10)),position:config.position === "death" ? "death" : "start",countsWhileWaiting:config.countsWhileWaiting !== false,
    hpPercent:Math.max(1,Math.min(100,Number(config.hpPercent ?? 100))),mpPercent:Math.max(0,Math.min(100,Number(config.mpPercent ?? 100))),stPercent:Math.max(0,Math.min(100,Number(config.stPercent ?? 100))),restoreBaseBp:config.restoreBaseBp === true};
}

function isUltimateSkill(skill) {
  return skill?.slot === "ultimate" || /궁극|ultimate/i.test(`${skill?.name || ""} ${skill?.id || ""}`);
}

function isKillChainOpen(unit,skill) {
  return Boolean(skill?.killChain && unit?.alive && (unit.killChainWindows?.get(skill.id) ?? -1)>combatEventTick);
}

function recordKillChainHit(source,target,skill) {
  source.killChainMarks ??= new Map();
  if (!source.killChainMarks.has(target)) source.killChainMarks.set(target,new Map());
  source.killChainMarks.get(target).set(skill.id,{skill,untilTick:combatEventTick+Math.ceil(skill.killChain.window*BASE_ATTACK_COOLDOWN),assist:getSelectedSkillModifiers(source,skill).some(m=>m.killChainAssist)});
}

subscribeBattleEvent("death",(event,{source,target})=>{
  for (const owner of [...playerSquad,...enemySquad]) {
    const marks=owner.killChainMarks?.get(target);
    if (!marks) continue;
    owner.killChainMarks.delete(target);
    if (!owner.alive || owner.side === target.side) continue;
    for (const [id,mark] of marks) if (mark.untilTick>combatEventTick && (owner.skillUseCounts?.[id] || 0)>0
      && (mark.assist || (source === owner && event.skillId === id))) {
      owner.killChainWindows ??= new Map();
      owner.killChainWindows.set(id,combatEventTick+Math.ceil(mark.skill.killChain.window*BASE_ATTACK_COOLDOWN));
      owner.skillCooldowns[id]=0;
      publishBattleEvents([{type:"ultimate_rearm",source:owner,target:owner,skill:mark.skill,reason:"처형 연쇄 5초"}]);
    }
  }
});

function getUltimateUseLimit(unit,skill) {
  return 1+(unit?.tabooRules?.has("feast") ? classTuning("forbidden_rule_feast").uses : 0)+getSelectedSkillModifiers(unit,skill).reduce((sum,m)=>sum+m.ultimateUsesAdd,0);
}

function canActivateSkill(unit,skill) {
  if (unit?.dungeonBossWave === false && isUltimateSkill(skill)) return false;
  if (isUltimateSkill(skill) && (unit?.tabooRules?.has("seal") || unit?.tabooRules?.has("feast") && (unit.skillUseCounts?.[skill.id] || 0)>0 && combatEventTick-(unit.tabooUltimateTicks?.[skill.id] ?? -Infinity)<BASE_ATTACK_COOLDOWN*classTuning("forbidden_rule_feast").seconds)) return false;
  if (isNewSoulReaper(unit) && getLifeCycleForm(unit) && unit.hp>=unit.maxHp && !isUltimateSkill(skill) && skill?.soulRole!=="ascend") return false;
  if (skill?.soulRole === "share" && unit.activeEffects?.some(effect=>effect.id==="soul_share_self_defense")) return false;
  if (skill?.soulRole === "ascend" && (!getLifeCycleForm(unit) || unit.hp<unit.maxHp)) return false;
  if (skill?.maintainedField && (battleFields.some(field=>field.source===unit && field.skill?.id===skill.id)
    || (skill.actions ?? []).some(action=>action.fieldTickHpCost>0 && unit.hp<action.fieldTickHpCost))) return false;
  if (skill?.damageStorage && unit.damageStorage?.skillId === skill.id) return false;
  if (skill?.damageStorageFollowup && unit.damageStorage?.phase !== "ready") return false;
  if (skill?.lethalActivation && !(unit?.alive && unit.hp<=0)) return false;
  if (unit?.weaponFlower) return false;
  if (getWeaponControlPassive(unit)) {
    const available=getAvailableControlledWeapons(unit).length;
    if (skill?.weaponCommand && skill.weaponCommand.mode !== "flower" && !(skill.weaponCommand.mode === "scatter" && (skill.runtimeCombo?.stageIndex ?? unit.skillComboStages?.[skill.id]) === 1) && !available) return false;
    if ((skill?.actions ?? []).some(action=>action.effect?.weaponReserveCount>0 && (available<action.effect.weaponReserveCount || (unit.activeEffects ?? []).some(effect=>effect.id === action.effect.id)))) return false;
  }
  if (skill?.revivalOnly) return false;
  if (isUltimateSkill(skill) && (combatEventTick < ULTIMATE_UNLOCK_SECONDS * BASE_ATTACK_COOLDOWN || ((unit?.skillUseCounts?.[skill.id] || 0) >= getUltimateUseLimit(unit,skill) && !(skill.killChain && (skill._killChainAuthorized || isKillChainOpen(unit,skill)))) || (unit?.skillCooldowns?.[skill.id] || 0)>0)) return false;
  if (skill?.maxUses>0 && (unit?.skillUseCounts?.[skill.id] || 0)>=skill.maxUses) return false;
  if (skill?.combatActiveOnly && getCombatCyclePhase(unit)!=="active") return false;
  if (skill?.combatSpentOnly && getCombatCyclePhase(unit)!=="spent") return false;
  if (skill?.summonRequirement && !meetsOwnedSummonCondition(unit,skill.summonRequirement)) return false;
  const condition=skill?.activation;
  if (!condition) return true;
  if (!unit.alive || !(unit.maxHp>0) || unit.hp/unit.maxHp*100>condition.selfHpAtMost) return false;
  return !(condition.nearbyEnemyRadius>0) || (unit.side === "enemy" ? playerSquad : enemySquad).some(target=>target.alive && !target.removed && isUnitBattleTargetable(target) && !(target.suspendedTicks>0) && distance(unit,target)<=condition.nearbyEnemyRadius*ATTACK_RANGE_UNIT);
}

function normalizeSelectionModifier(modifier = {}) {
  const percent = (key, fallback = 100) => {
    const value = Number(modifier?.[key]);
    return Number.isFinite(value) ? Math.max(0, value) : fallback;
  };
  return {
    ...(modifier.puppetModifier ? {puppetModifier:structuredClone(modifier.puppetModifier)} : {}),...(modifier.robotModifier ? {robotModifier:structuredClone(modifier.robotModifier)} : {}),...(modifier.mimicModifier ? {mimicModifier:structuredClone(modifier.mimicModifier)} : {}),seedGrowthOnly:modifier.seedGrowthOnly === true,backShieldSlot:modifier.backShieldSlot === true,movingFieldSpeedPercent:Math.max(0,Number(modifier.movingFieldSpeedPercent) || 0),movingFieldSilence:modifier.movingFieldSilence === true,
    runeCountAdd:Math.max(0,Math.floor(Number(modifier.runeCountAdd) || 0)),
    unifiedRuneIntervalReduction:Math.max(0,Number(modifier.unifiedRuneIntervalReduction) || 0),
    requiredMeleeWeapon:modifier.requiredMeleeWeapon === true,
    tortureInstantAttack:modifier.tortureInstantAttack === true,
    tortureAttackGrowth:Math.max(0,Number(modifier.tortureAttackGrowth) || 0),
    tortureFoodDamagePercent:Math.max(0,Number(modifier.tortureFoodDamagePercent) || 100),
    recognizedTargetMp:Math.max(0,Number(modifier.recognizedTargetMp) || 0),
    channelIntervalAdd:Number(modifier.channelIntervalAdd) || 0,
    fieldRecallOnce:modifier.fieldRecallOnce === true,
    copyAllyBuffToSelf:modifier.copyAllyBuffToSelf === true,
    ultimateUsesAdd:Math.max(0,Math.floor(Number(modifier.ultimateUsesAdd) || 0)),
    ultimateReuseSeconds:Math.max(0,Number(modifier.ultimateReuseSeconds) || 0),
    alternatingDamagePercent:Math.max(0,Number(modifier.alternatingDamagePercent) || 0),
    rangeMultiplierPercent:percent("rangeMultiplierPercent"),
    distanceFalloffMinimum:Math.max(0,Math.min(100,Number(modifier.distanceFalloffMinimum) || 0)),
    fieldTimePercent:percent("fieldTimePercent"),
    delayedActions:normalizeSkillExecutionRules(modifier).delayedActions ?? [],
    growthRecoveryPercent:Math.max(0,Number(modifier.growthRecoveryPercent ?? 100)),channelAuraActions:(modifier.channelAuraActions ?? []).map(normalizeSkillAction),
    inheritStatPercent:Math.max(0,Number(modifier.inheritStatPercent) || 0),basicAttackDamagePercent:Math.max(0,Number(modifier.basicAttackDamagePercent) || 0),
    maxStacksAdd:Math.max(0,Number(modifier.maxStacksAdd) || 0),initialStacks:Math.max(0,Math.floor(Number(modifier.initialStacks) || 0)),
    barrierExpireReaction:modifier.barrierExpireReaction === true,fieldEntryActions:(modifier.fieldEntryActions ?? []).map(normalizeSkillAction),
    periodicDamagePercent:Math.max(0,Number(modifier.periodicDamagePercent ?? 100)),
    periodicMpTransfer:Math.max(0,Number(modifier.periodicMpTransfer) || 0),damageHealPercent:Math.max(0,Number(modifier.damageHealPercent) || 0),refreshOwnedDebuffs:modifier.refreshOwnedDebuffs === true,
    resourceDrainPercent:Math.max(0,Number(modifier.resourceDrainPercent ?? 100)),
    killChainAssist:modifier.killChainAssist === true,
    channelStartActions:(modifier.channelStartActions ?? []).map(normalizeSkillAction),
    coefficientSelfHpBelow:Math.max(0,Math.min(100,Number(modifier.coefficientSelfHpBelow) || 0)),
    attackerResistanceAdd:Number(modifier.attackerResistanceAdd) || 0,
    storedDamagePercent:Math.max(0,Number(modifier.storedDamagePercent) || 0),
    shareCasterDefensePercent:Math.max(0,Number(modifier.shareCasterDefensePercent) || 0),
    tauntAfterDeath:modifier.tauntAfterDeath === true,
    summonExpiryRefundPercent:Math.max(0,Number(modifier.summonExpiryRefundPercent) || 0),
    triggerSkills:normalizeSkillExecutionRules(modifier).triggerSkills ?? [],
    ...(modifier.summonRequirement ? {summonRequirement:normalizeSkillExecutionRules(modifier).summonRequirement} : {}),
    reloadExtraUse:modifier.reloadExtraUse === true,
    ...(modifier.naturalMpRegen ? {naturalMpRegen:{multiplier:Math.max(0,Number(modifier.naturalMpRegen.multiplier) || 0),hpPerSecond:Math.max(0,Number(modifier.naturalMpRegen.hpPerSecond) || 0)}} : {}),
    fieldAurasReplace:Array.isArray(modifier.fieldAurasReplace) ? normalizeFieldAuras(modifier.fieldAurasReplace) : null,
    fieldAurasAdd:normalizeFieldAuras(modifier.fieldAurasAdd),
    bowlingPercent:Math.max(0,Number(modifier.bowlingPercent) || 0),
    summonModifiers:(Array.isArray(modifier.summonModifiers) ? modifier.summonModifiers : []).map(normalizeSummonModifier),
    ...(modifier.companion ? {companion:normalizeCompanionModifiers(modifier.companion)} : {}),
    statEffects:(Array.isArray(modifier.statEffects) ? modifier.statEffects : []).map(effect=>normalizeSkillEffect(effect,"add_buff")),
    stationaryTargetBonusPercent:Math.max(0,Number(modifier.stationaryTargetBonusPercent) || 0),
    consecutiveUses:Math.max(1,Math.min(10,Math.floor(Number(modifier.consecutiveUses) || 1))),
    transformHealPercent:Math.max(0,Number(modifier.transformHealPercent) || 0),
    transformDamageMinRange:Math.max(0,Number(modifier.transformDamageMinRange) || 0),
    transformDamagePercent:Math.max(0,Number(modifier.transformDamagePercent) || 0),
    requiredChoiceSkillId:String(modifier.requiredChoiceSkillId ?? ""),
    requiredChoiceOptionId:String(modifier.requiredChoiceOptionId ?? ""),
    skillModifiers:(Array.isArray(modifier.skillModifiers) ? modifier.skillModifiers : []).map(normalizeSelectionModifier),
    targetSkillIds:[...new Set((Array.isArray(modifier?.targetSkillIds) ? modifier.targetSkillIds : []).map(String).filter(Boolean))],
    resourceTypes:[...new Set((Array.isArray(modifier?.resourceTypes) ? modifier.resourceTypes : []).map(value=>normalizeResourceReference(value)).filter(Boolean))],
    resourceCostAdd:Number(modifier.resourceCostAdd) || 0,
    revivalDelayAdd:Number(modifier.revivalDelayAdd) || 0,
    revivalPosition:["start","death"].includes(modifier.revivalPosition) ? modifier.revivalPosition : "",
    selfHpAtMost:modifier.selfHpAtMost == null ? null : Math.max(0,Math.min(100,Number(modifier.selfHpAtMost))),
    cooldownReductions:normalizeSkillExecutionRules(modifier).cooldownReductions ?? [],
    markMagicDamagePercent:Math.max(100,Number(modifier.markMagicDamagePercent) || 100),
    coefficientDamageType:["physical","magic","fixed"].includes(modifier.coefficientDamageType) ? modifier.coefficientDamageType : "",
    effectValuePercent:percent("effectValuePercent"),
    interruptOnHit:modifier.interruptOnHit === true,
    delayedRepeatDelay:Math.max(0,Number(modifier.delayedRepeatDelay) || 0),
    delayedRepeatDuration:Math.max(0,Number(modifier.delayedRepeatDuration) || 0),
    extraControlledWeapons:Math.max(0,Math.min(1,Math.floor(Number(modifier.extraControlledWeapons) || 0))),
    weaponHitHeal:Math.max(0,Number(modifier.weaponHitHeal) || 0),
    weaponHitFixedDamage:Math.max(0,Number(modifier.weaponHitFixedDamage) || 0),
    attackIntervalAdd:Number(modifier.attackIntervalAdd) || 0,
    immunityUsesAdd:Math.floor(Number(modifier.immunityUsesAdd) || 0),
    basicAttackMpGain:Math.max(0,Number(modifier.basicAttackMpGain) || 0),
    markHealingLinkPercent:Math.max(0,Number(modifier.markHealingLinkPercent) || 0),
    reflectBlockedMagic:modifier.reflectBlockedMagic === true,
    temporaryReviveAttackRatePercent:Math.max(0,Number(modifier.temporaryReviveAttackRatePercent) || 0),
    temporaryReviveCastTimePercent:modifier.temporaryReviveCastTimePercent == null ? 100 : Math.max(0,Number(modifier.temporaryReviveCastTimePercent)),
    targetCooldownAdd:Number(modifier.targetCooldownAdd) || 0,
    barrierBreakRecreatePercent:Math.max(0,Number(modifier.barrierBreakRecreatePercent) || 0),
    effectRefundMpOnExpire:modifier.effectRefundMpOnExpire === true,
    reviveInvulnerable:Math.max(0,Number(modifier.reviveInvulnerable) || 0),
    basicAttackEvery:Math.max(0,Math.floor(Number(modifier.basicAttackEvery) || 0)),
    maxTargetsAdd:Math.floor(Number(modifier.maxTargetsAdd) || 0),
    guardHpAdd:Number(modifier.guardHpAdd) || 0,
    defenseIgnoreFlat:Math.max(0,Number(modifier.defenseIgnoreFlat) || 0),
    healCoefficientAdd:Number(modifier.healCoefficientAdd) || 0,
    instantCastHpPerTenth:Math.max(0,Number(modifier.instantCastHpPerTenth) || 0),
    channelReceivedDamagePercent:modifier.channelReceivedDamagePercent == null ? null : Math.max(0,Number(modifier.channelReceivedDamagePercent)),
    summonLimitAdd:Number(modifier.summonLimitAdd) || 0,
    summonCostAdd:Number(modifier.summonCostAdd) || 0,
    repeatIntervalAdd:Number(modifier.repeatIntervalAdd) || 0,
    castRangeAdd:Number(modifier.castRangeAdd) || 0,
    castTimeAdd:Number(modifier.castTimeAdd) || 0,
    cooldownAdd:Number(modifier.cooldownAdd) || 0,
    effectDurationAdd:Number(modifier.effectDurationAdd) || 0,
    channelDurationAdd:Number(modifier.channelDurationAdd) || 0,
    periodicCopies:Math.max(1,Math.min(10,Math.floor(Number(modifier.periodicCopies) || 1))),
    fieldRadiusAdd:Number(modifier.fieldRadiusAdd) || 0,
    areaAdd:Number(modifier.areaAdd) || 0,
    knockbackDistanceAdd:Number(modifier.knockbackDistanceAdd) || 0,
    additionalActions:(Array.isArray(modifier.additionalActions) ? modifier.additionalActions : []).map(normalizeSkillAction),
    castTimePercent:percent("castTimePercent"),
    resourceCostPercent:percent("resourceCostPercent"),
    coefficientPercent:percent("coefficientPercent"),
    areaPercent:percent("areaPercent"),
    splashPercent:percent("splashPercent",0),
    splashRadius:Math.max(0,Number(modifier?.splashRadius) || 0)
  };
}

function normalizeSkillChoice(choice = {}) {
  const options = (Array.isArray(choice.options) ? choice.options : []).map((option, index) => ({
    id: String(option?.id ?? `option_${index + 1}`),
    label: String(option?.label ?? "").trim(),
    requiredSkillId:String(option?.requiredSkillId ?? "").trim(),
    skillId: String(option?.skillId ?? "").trim()
  })).filter(option => option.label && option.skillId);
  const requested = String(choice.defaultOptionId ?? "");
  return { defaultOptionId: options.some(option => option.id === requested) ? requested : (options[0]?.id ?? ""), options };
}

function getAvailableSkillChoice(skill, skillIds = []) {
  if (skill?.robotCycle) return {defaultOptionId:"knight",options:skill.robotCycle.modes.map(mode=>({id:mode.id,label:mode.name,skillId:skill.id}))};
  if (skill?.copyChoice) return {defaultOptionId:"",options:getMimicCandidates().map(s=>({id:s.id,skillId:s.id,label:s.name}))};
  const choice=normalizeSkillChoice(skill?.choice);
  const selected=new Set(limitOptionalSkillIds(skillIds));
  return {...choice,options:choice.options.filter(option=>!option.requiredSkillId || selected.has(option.requiredSkillId))};
}

function getChoiceSkillOption(skill, optionId = "", skillIds = []) {
  if (skill?.copyChoice) {
    const candidate=getMimicCandidateById(optionId);
    return candidate ? {id:candidate.id,skillId:candidate.id,label:candidate.name} : null;
  }
  const choice = getAvailableSkillChoice(skill,skillIds);
  return choice.options.find(option => option.id === optionId)
    ?? choice.options.find(option => option.id === choice.defaultOptionId)
    ?? choice.options[0] ?? null;
}

// Optional enhancements share the existing per-character skillIds storage contract.
function limitOptionalSkillIds(skillIds) {
  let count=0;
  const accepted=[];
  for (const id of new Set(Array.isArray(skillIds) ? skillIds : [])) {
    const skill=getSkillById(id);
    if (skill?.slot === "optional") {
      if (count>=3 || accepted.some(other=>(skill.exclusiveSkillIds ?? []).includes(other) || (getSkillById(other)?.exclusiveSkillIds ?? []).includes(id))) continue;
      count++;
    }
    accepted.push(id);
  }
  return accepted;
}

function resolveSelectedSkillIds(skillIds, selections = {}) {
  const resolved = [];
  const visit = (skillId, seen = new Set()) => {
    if (!skillId || seen.has(skillId)) return;
    const skill = getSkillById(skillId);
    if (!skill) return;
    if (!isChoiceSkill(skill) || skill.copyChoice || skill.robotCycle) { resolved.push(skillId); return; }
    const nextSeen = new Set(seen); nextSeen.add(skillId);
    const option = getChoiceSkillOption(skill, selections?.[skillId],skillIds);
    if (option) visit(option.skillId, nextSeen);
  };
  limitOptionalSkillIds(skillIds).forEach(id => visit(String(id)));
  return filterTabooSkillIds([...new Set(resolved)]);
}

function getActionTargetsForType(type) {
  if (["install_runes","advance_runes","pulse_runes"].includes(type)) return ["self"];
  if (type === "command_summon") return ["summon","enemy","self"];
  if (["transform","deploy_reserve"].includes(type)) return ["self"];
  if (type === "copy_skill") return ["ally"];
  if (["revive_ally","swap_reserve","swap_equipment_set"].includes(type)) return ["self", "ally"];
  if (type === "override_rule") return ["self", "ally", "enemy"];
  return type === "move" ? ["ally", "enemy", "summon"] : ACTION_TARGETS;
}

function normalizeActionType(type) {
  return typeof type === "string" && type ? type : "deal_damage";
}

function isSkillActionSupported(action) {
  if (!ACTIVE_ACTION_TYPES.includes(action?.type)) return false;
  if (action.targetCooldownScope === "global" && Number(action.targetCooldown) > 0 && !String(action.targetCooldownEffectId ?? "").trim()) return false;
  if (TIMED_EFFECT_ACTIONS.includes(action.type)) return isEffectActionConfigured(action);
  if (action.type === "create_field") return ["none","deal_damage","heal","drain_resource","move","add_buff","add_state"].includes(action.fieldEffect ?? "deal_damage")
    && (action.fieldShape === "line" ? Number(action.fieldWidth) > 0 : Number(action.fieldRadius) > 0) && Number(action.fieldInterval) > 0
    && ((action.fieldEffect ?? "deal_damage") !== "move" || ["Knockback","Push","Pull"].includes(action.fieldMoveType ?? "Push"))
    && (!["add_buff","add_state"].includes(action.fieldEffect) || isEffectActionConfigured({...action,type:action.fieldEffect}));
  if (action.type === "transform") return isTransformationConfigured(action.transform);
  const moveType = action.moveType ?? action.move_type;
  return action.type !== "move" || !moveType || MOVE_ACTION_TYPES.includes(moveType);
}

function getUnsupportedActionNames(skill) {
  return [...new Set((skill?.actions ?? []).filter(action => !isSkillActionSupported(action)).map(action =>
    action.type === "move" ? `이동: ${ACTION_MOVE_TYPE_LABELS[action.moveType ?? action.move_type] ?? action.moveType ?? action.move_type}` : ACTION_TYPE_LABELS[action.type] ?? action.type
  ))];
}

// Shield guard is triggered by incoming hits, never by the weapon attack timer.
function isShieldGuard(skillId) {
  return skillId === "skill_basic_shield";
}

function isSkillExecutable(skill) {
  if (isShieldGuard(skill?.id)) return true;
  if (skill?.specialEquipment) return true;
  if (skill?.settleOwnedDots || skill?.hpCeilingPercent>0) return true;
  if (skill?.tabooRule || skill?.tabooRole) return true;
  if (skill?.soulRole) return true;
  if (skill?.spellbladeHarmony) return true;
  if (skill?.robotCycle) return true;
  if (skill?.copyChoice) return true;
  if (skill?.slot === "passive" && skill.directAttackerDefense) return true;
  if (skill?.revivalOnly || (skill?.slot === "passive" && (skill.reload || skill.ownedSummonAura || skill.instantCastHpPerTenth>0 || skill.weaponControl || skill.independentAttackSkillId || skill.basicAttackSkillId || skill.basicAttackCycle || skill.singleTargetMark))) return true;
  if (skill?.slot === "passive" && skill.selectionModifier && !skill.actions?.length) return true;
  if (skill?.slot === "passive" && skill.passiveTrigger?.revival) return isPassiveTriggerConfigured(skill);
  if (skill?.slot === "optional") return Boolean(skill.selectionModifier || skill.repeatResourceExchange);
  if (isChoiceSkill(skill)) return Boolean(getChoiceSkillOption(skill));
  if (skill?.slot === "passive" && skill.passiveTrigger?.lethalTransformation) return isPassiveTriggerConfigured(skill) && isTransformationConfigured(skill.passiveTrigger.lethalTransformation.transform);
  const conditionalDamagePassive=skill?.slot === "passive" && normalizePassiveTrigger(skill.passiveTrigger)?.damageMultiplierPercent != null;
  return (conditionalDamagePassive || Boolean(skill?.actions?.length) || Boolean(skill?.channel?.auraActions?.length) || Boolean(skill?.torture) || Boolean(skill?.runeChannel)) && skill.actions.every(isSkillActionSupported)
    && (skill.slot !== "passive" || isPassiveTriggerConfigured(skill)) && isSkillChannelConfigured(skill);
}

function renderActionTypeOptions(selectedType) {
  const locked = [...LOCKED_ACTION_TYPES];
  if (selectedType && !ACTIVE_ACTION_TYPES.includes(selectedType) && !locked.includes(selectedType)) locked.push(selectedType);
  return ACTIVE_ACTION_TYPES.map(type => `<option value="${type}" ${type === selectedType ? "selected" : ""}>${ACTION_TYPE_LABELS[type]} · 지원</option>`).join("")
    + locked.map(type => `<option value="${escapeHtml(type)}" disabled ${type === selectedType ? "selected" : ""}>${escapeHtml(ACTION_TYPE_LABELS[type] ?? type)} · 미지원 (잠금)</option>`).join("");
}

function normalizeActionTarget(target, type = "deal_damage") {
  if (type === "command_summon") return ["summon","enemy","self"].includes(target) ? target : "summon";
  if (type === "summon_entity") return ACTION_TARGETS.includes(target) ? target : "self";
  if (type === "transform") return "self";
  if (type === "copy_skill") return "ally";
  if (type === "deploy_reserve") return "self";
  if (["revive_ally","swap_reserve","swap_equipment_set"].includes(type)) return ["self", "ally"].includes(target) ? target : "ally";
  if (type === "override_rule") return ["self", "ally", "enemy"].includes(target) ? target : "ally";
  if (type === "move") {
    return ["ally", "enemy"].includes(target) ? target : "enemy";
  }
  if (ACTION_TARGETS.includes(target)) {
    return target;
  }
  return ["heal", "add_buff", "delete_state"].includes(type) ? "ally" : "enemy";
}

function normalizeRange(action = {}) {
  const legacyRange = String(action.range ?? "");
  const rangeMode = RANGE_MODES.includes(action.rangeMode) ? action.rangeMode : legacyRange === "custom" ? "custom" : "mainWeapon";
  const rangeValue = Number(action.rangeValue ?? action.range_value ?? action.range);
  return {
    rangeMode,
    rangeValue: Number.isFinite(rangeValue) ? rangeValue : 1
  };
}

function normalizeCoefficient(coefficient = {}) {
  if (COEFFICIENT_TYPES.includes(coefficient.type)) {
    const type = coefficient.type;
    const field = COEFFICIENT_FIELDS.includes(coefficient.field) ? coefficient.field : "atk";
    const calc = COEFFICIENT_CALCS.includes(coefficient.calc) ? coefficient.calc : "percent";
    const value = Number(coefficient.value);
    return {
      type,
      field,
      calc,
      value: Number.isFinite(value) ? value : type === "fixed" ? 1 : 100,
      effectId: String(coefficient.effectId ?? coefficient.effect_id ?? "").trim(),
      ...(field === "targetEffectTagStacks" ? {effectTag:String(coefficient.effectTag ?? coefficient.effect_tag ?? "").trim(),stackSourceField:["atk","magic"].includes(coefficient.stackSourceField ?? coefficient.stack_source_field) ? (coefficient.stackSourceField ?? coefficient.stack_source_field) : "magic"} : {}),
      ...(field === "customResourceCurrent" ? {resourceId:normalizeCustomResourceId(coefficient.resourceId ?? coefficient.resource_id)} : {})
    };
  }

  const source = coefficient.source;
  const oldMode = coefficient.mode;
  const oldValue = Number(coefficient.value);
  if (source === "fixed" || !source) {
    return {
      type: "fixed",
      field: "atk",
      calc: "percent",
      value: Number.isFinite(oldValue) ? oldValue : 1,
      effectId: ""
    };
  }

  const field = COEFFICIENT_FIELDS.includes(source) ? source : source === "stat" ? coefficient.stat ?? "str" : "atk";
  return {
    type: "calculated",
    field,
    calc: oldMode === "percent" ? "percent" : "percent",
    value: oldMode === "percent" ? Number.isFinite(oldValue) ? oldValue : 100 : Number.isFinite(oldValue) ? oldValue * 100 : 100,
    effectId: String(coefficient.effectId ?? coefficient.effect_id ?? "").trim(),
    ...(field === "targetEffectTagStacks" ? {effectTag:String(coefficient.effectTag ?? coefficient.effect_tag ?? "").trim(),stackSourceField:["atk","magic"].includes(coefficient.stackSourceField ?? coefficient.stack_source_field) ? (coefficient.stackSourceField ?? coefficient.stack_source_field) : "magic"} : {}),
    ...(field === "customResourceCurrent" ? {resourceId:normalizeCustomResourceId(coefficient.resourceId ?? coefficient.resource_id)} : {})
  };
}

function normalizeActionCoefficients(action = {}) {
  if (action.type === "move") {
    return [];
  }
  if (Array.isArray(action.coefficients) && action.coefficients.length) {
    return action.coefficients.map(normalizeCoefficient);
  }

  if (String(action.value ?? "").trim() === "auto") {
    return [action.type === "heal" ? { ...createDefaultCoefficient("calculated"), field: "magic" } : createDefaultCoefficient("calculated")];
  }

  const migratedValue = Number(action.value);
  return [{ ...createDefaultCoefficient("fixed"), value: Number.isFinite(migratedValue) ? migratedValue : 1 }];
}

function normalizeCustomResourceId(value) {
  return String(value ?? "").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "");
}

function normalizeCustomResourceDefinitions(resources = []) {
  const seen = new Set();
  return (Array.isArray(resources) ? resources : []).flatMap(resource => {
    const id = normalizeCustomResourceId(resource?.id);
    if (!id || seen.has(id)) return [];
    seen.add(id);
    const max = Math.max(0, Number(resource?.max) || 0);
    return [{ id, name: String(resource?.name ?? id).trim() || id,
      initial: Math.min(max, Math.max(0, Number(resource?.initial) || 0)), max }];
  });
}

function createBattleCustomResources(resources = []) {
  return Object.fromEntries(normalizeCustomResourceDefinitions(resources).map(resource => [resource.id, {
    id: resource.id, name: resource.name, initial: resource.initial, current: resource.initial, max: resource.max
  }]));
}

function normalizeResourceReference(resource, fallback = "MP") {
  const raw = String(resource ?? "").trim();
  const builtin = raw.toUpperCase();
  if (ACTION_RESOURCES.includes(builtin)) return builtin;
  if (raw.toLowerCase().startsWith(CUSTOM_RESOURCE_PREFIX)) {
    const id = normalizeCustomResourceId(raw.slice(CUSTOM_RESOURCE_PREFIX.length));
    if (id) return `${CUSTOM_RESOURCE_PREFIX}${id}`;
  }
  return fallback;
}

function getCustomResourceDefinitions() {
  const sources = [
    ...(typeof characterJson !== "undefined" && Array.isArray(characterJson) ? characterJson : []),
    ...(typeof monsterJson !== "undefined" && Array.isArray(monsterJson) ? monsterJson : [])
  ];
  return normalizeCustomResourceDefinitions(sources.flatMap(source => source?.customResources ?? []));
}

function getResourceLabel(resource) {
  const normalized = normalizeResourceReference(resource, String(resource ?? ""));
  if (!normalized.startsWith(CUSTOM_RESOURCE_PREFIX)) return normalized;
  const id = normalized.slice(CUSTOM_RESOURCE_PREFIX.length);
  return getCustomResourceDefinitions().find(item => item.id === id)?.name ?? id;
}

function renderResourceOptions(selectedResource) {
  const selected = normalizeResourceReference(selectedResource, String(selectedResource ?? ""));
  const custom = getCustomResourceDefinitions();
  if (selected.startsWith(CUSTOM_RESOURCE_PREFIX) && !custom.some(item => `${CUSTOM_RESOURCE_PREFIX}${item.id}` === selected)) {
    const id = selected.slice(CUSTOM_RESOURCE_PREFIX.length);
    custom.push({ id, name: `${id} (정의 없음)` });
  }
  return [
    ...ACTION_RESOURCES.map(resource => ({ value: resource, label: resource })),
    ...custom.map(resource => ({ value: `${CUSTOM_RESOURCE_PREFIX}${resource.id}`, label: resource.name }))
  ].map(option => `<option value="${escapeHtml(option.value)}" ${option.value === selected ? "selected" : ""}>${escapeHtml(option.label)}</option>`).join("");
}

function normalizeResourceCost(cost = {}) {
  const raw = cost.resourceCost ?? cost.resource_cost ?? cost;
  const resource = normalizeResourceReference(raw.resource, "MP");
  const mode = RESOURCE_COST_MODES.includes(raw.mode) ? raw.mode : "fixed";
  const value = Number(raw.value);
  return {
    resource,
    mode,
    value: Number.isFinite(value) ? value : 0
  };
}

function normalizeResourceCosts(action = {}) {
  const rawCosts = action.resourceCosts ?? action.resource_costs;
  if (Array.isArray(rawCosts)) {
    const costs = rawCosts.map(normalizeResourceCost);
    return costs.length ? costs : createDefaultResourceCosts();
  }
  return [normalizeResourceCost(action.resourceCost ?? action.resource_cost ?? { resource: action.resource })];
}

function normalizeSkillResourceCosts(skill = {}) {
  const rawCosts = skill.resourceCosts ?? skill.resource_costs;
  if (Array.isArray(rawCosts) && rawCosts.length) {
    return rawCosts.map(normalizeResourceCost);
  }

  const legacyCosts = Array.isArray(skill.actions)
    ? skill.actions.flatMap(action => {
      const actionCosts = action?.resourceCosts ?? action?.resource_costs;
      return Array.isArray(actionCosts) ? actionCosts : [];
    })
    : [];

  if (legacyCosts.length) {
    const seen = new Set();
    return legacyCosts
      .map(normalizeResourceCost)
      .filter(cost => {
        const key = `${cost.resource}:${cost.mode}:${cost.value}`;
        if (seen.has(key)) {
          return false;
        }
        seen.add(key);
        return true;
      });
  }

  return createDefaultResourceCosts();
}

function normalizeSkillAction(action = {}) {
  const type = normalizeActionType(action.type);
  if (!isSkillActionSupported({ ...action, type })) return { ...action, type };
  const damageTypeValue = action.damageType ?? action.damage_type;
  const moveTypeValue = action.moveType ?? action.move_type;
  const distanceValue = Number(action.distance);
  const moveSpeedValue = Number(action.moveSpeed ?? action.move_speed);
  const healResourceValue = action.healResource ?? action.heal_resource ?? action.effectResource ?? action.effect_resource ?? "HP";
  const range = normalizeRange(action);

  return {
    type,
    interruptOnHit:action.interruptOnHit === true,
    target: normalizeActionTarget(action.target, type),
    rangeMode: range.rangeMode,
    rangeValue: range.rangeValue,
    rangeMultiplier:Math.max(0,Number(action.rangeMultiplier ?? 100) || 0),
    minRange: normalizeSkillCooldown(action.minRange),
    requiredTargetState:String(action.requiredTargetState ?? ""),
    allowSelfTarget: action.allowSelfTarget !== false,
    requiredTargetEffectId:String(action.requiredTargetEffectId ?? action.required_target_effect_id ?? "").trim(),
    requiredTargetEffectCaster:action.requiredTargetEffectCaster === "self" || action.required_target_effect_caster === "self" ? "self" : "any",
    requiredPriorMark:action.requiredPriorMark === true,
    contactRange:action.contactRange === true,unlimitedRange:action.unlimitedRange === true,targetHpStrict:action.targetHpStrict === true,moveToRear:action.moveToRear === true,
    triggerDamageType:["physical","magic","fixed"].includes(action.triggerDamageType) ? action.triggerDamageType : "",
    temporaryReviveAttackRatePercent:Math.max(0,Number(action.temporaryReviveAttackRatePercent) || 0),temporaryReviveCastTimePercent:Math.max(0,Number(action.temporaryReviveCastTimePercent ?? 100)),
    temporaryReviveDuration:Math.max(0,Number(action.temporaryReviveDuration) || 0),
    targetHpBelow: Math.min(100, normalizeSkillCooldown(action.targetHpBelow ?? 100)),
    targetHpAtLeast:Math.min(100,Math.max(0,Number(action.targetHpAtLeast) || 0)),
    grantMount:action.grantMount === true,
    fieldDamageStorePercent:Math.max(0,Number(action.fieldDamageStorePercent) || 0),
    fieldSplitStoredHealing:action.fieldSplitStoredHealing === true,
    targetMaxGrade:Math.max(0,Math.floor(Number(action.targetMaxGrade) || 0)),
    runeAdvanceSeconds:Math.max(0,Number(action.runeAdvanceSeconds ?? 1)),
    commandHealRadius:Math.max(0,Number(action.commandHealRadius) || 0),commandHealPercent:Math.max(0,Number(action.commandHealPercent) || 0),
    originEntityId:String(action.originEntityId ?? "").trim(),
    battlefieldArea:action.battlefieldArea === true,
    distanceFalloff:{step:Math.max(0,Number(action.distanceFalloff?.step) || 0),percent:Math.max(0,Number(action.distanceFalloff?.percent) || 0),minimum:Math.max(0,Math.min(100,Number(action.distanceFalloff?.minimum ?? 10) || 0))},
    transferDrainedResource:action.transferDrainedResource === true,
    pathWidth:Math.max(.1,Number(action.pathWidth) || 1),
    suspensionEffectId:String(action.suspensionEffectId ?? "").trim(),
    periodicCopies:Math.max(1,Math.min(10,Math.floor(Number(action.periodicCopies) || 1))),
    triggerEvent:String(action.triggerEvent ?? ""),
    settledDamage:action.settledDamage === true,
    requireExecutionHpHealing:action.requireExecutionHpHealing === true,requirePreviousDamage:action.requirePreviousDamage === true,
    targetPreviousDamage:action.targetPreviousDamage === true,
    targetCooldown: normalizeSkillCooldown(action.targetCooldown),
    targetCooldownScope: action.targetCooldownScope === "global" ? "global" : "caster",
    targetCooldownEffectId: String(action.targetCooldownEffectId ?? "").trim(),
    targetCooldownEffectName: String(action.targetCooldownEffectName ?? "").trim(),
    ownerReceivedDamagePercent:Math.max(0,Number(action.ownerReceivedDamagePercent ?? 100)),
    inheritOwnerRange:action.inheritOwnerRange === true,
    disappearOnHit:action.disappearOnHit === true,
    initializeFieldsFromSkillId:String(action.initializeFieldsFromSkillId ?? ""),
    fieldSelfHpCostPercent:Math.max(0,Number(action.fieldSelfHpCostPercent) || 0),
    fieldRequiredEffectId:String(action.fieldRequiredEffectId ?? ""),
    radialKnockback:Math.max(0,Number(action.radialKnockback) || 0),bowlingPercent:Math.max(0,Number(action.bowlingPercent) || 0),
    ownedSummonCondition:["alive","absent"].includes(action.ownedSummonCondition) ? action.ownedSummonCondition : "any",
    ownedSummonEntityId:String(action.ownedSummonEntityId ?? "").trim(),
    targetSummonEntityId:String(action.targetSummonEntityId ?? "").trim(),
    ...(TIMED_EFFECT_ACTIONS.includes(type) ? {effect:normalizeSkillEffect(action.effect,type)} : {}),
    chainAll:action.chainAll === true,
    chainExplosions:action.chainExplosions === true,
    eachTargetExplosion:action.eachTargetExplosion === true,
    areaCountOverride:Math.max(0,Number(action.areaCountOverride) || 0),
    pullToCenter:action.pullToCenter === true,
    fieldRecallOnce:action.fieldRecallOnce === true,
    chainCount: Math.min(20, Math.floor(normalizeSkillCooldown(action.chainCount))),
    chainRange: normalizeSkillCooldown(action.chainRange ?? 3),
    chainOrigin:action.chainOrigin === "primary" ? "primary" : "previous",
    coefficients: normalizeActionCoefficients({ ...action, type }),
    armorMultipliers:Object.fromEntries(Object.entries(action.armorMultipliers ?? {}).filter(([key,value])=>["plate","chain","leather","cloth"].includes(key) && Number.isFinite(Number(value)) && Number(value)>=0).map(([key,value])=>[key,Number(value)])),
    healResource: normalizeResourceReference(healResourceValue, "HP"),
    fullResourceAlternative: action.fullResourceAlternative ? normalizeResourceReference(action.fullResourceAlternative, "") : "",
    drainResource: normalizeResourceReference(action.drainResource ?? action.drain_resource, "MP"),
    damageType: ACTION_DAMAGE_TYPES.includes(damageTypeValue) ? damageTypeValue : "physical",
    area: normalizeSkillCooldown(action.area),
    areaCenter: action.areaCenter === "self" ? "self" : "target",
    maxTargets: Math.floor(normalizeSkillCooldown(action.maxTargets)),
    ...(type === "summon_entity" ? {
      entityId: String(action.entityId ?? ""),entityChoiceSkillId:String(action.entityChoiceSkillId ?? ""),limitScope:action.limitScope === "entity" ? "entity" : "skill",
      summonCenter:action.summonCenter === "target" ? "target" : "self",
      copyAppearance:action.copyAppearance === true,
      inheritMode:action.inheritMode === "replace" ? "replace" : "add",
      retreatBehindSummons:action.retreatBehindSummons === true,
      inheritStats:Object.fromEntries(SUMMON_INHERIT_STATS.map(stat=>{
        const value=Number(action.inheritStats?.[stat] ?? action.inherit_stats?.[stat]);
        return [stat,Number.isFinite(value) ? Math.max(0,Math.min(1000,value)) : 0];
      })),
      count: Math.max(1, Math.min(10, Math.floor(Number(action.count) || 1))),
      limit: Math.max(1, Math.min(20, Math.floor(Number(action.limit) || 3))),
      protectOwnerPercent: Math.max(0,Math.min(100,Number(action.protectOwnerPercent) || 0)),
      protectOwnerScope: ["all","basic","skill"].includes(action.protectOwnerScope) ? action.protectOwnerScope : "all",
      protectOwnerPriority: Math.max(0,Math.min(999,Math.floor(Number(action.protectOwnerPriority) || 0))),
      transferStateScope: ["all","general","physical","magic"].includes(action.transferStateScope) ? action.transferStateScope : "none",
      transferStatePriority: Math.max(0,Math.min(999,Math.floor(Number(action.transferStatePriority) || 0)))
    } : {}),
    ...(type === "transform" ? {transform:normalizeTransformation(action.transform)} : {}),
    ...(type === "copy_skill" ? {
      copySourceIndex: Math.max(1, Math.min(4, Math.floor(Number(action.copySourceIndex ?? action.copy_source_index) || 1))),
      copySlot: Math.max(1, Math.min(4, Math.floor(Number(action.copySlot ?? action.copy_slot) || 1)))
    } : {}),
    ...(["swap_reserve","deploy_reserve"].includes(type) ? {
      reserveIndex: Math.max(1, Math.min(10, Math.floor(Number(action.reserveIndex ?? action.reserve_index) || 1)))
    } : {}),
    ...(type === "revive_ally" ? {
      reviveHpPercent:Math.max(1,Math.min(100,Number(action.reviveHpPercent) || 50)),
      reviveMpPercent:Math.max(0,Math.min(100,Number(action.reviveMpPercent ?? 100))),
      reviveStPercent:Math.max(0,Math.min(100,Number(action.reviveStPercent ?? 100))),
      reviveInvulnerable:normalizeSkillCooldown(action.reviveInvulnerable),
      revivePosition:action.revivePosition === "start" ? "start" : "death"
    } : {}),
    ...(type === "command_summon" ? {summonCommand:["hold","release","recall","dismiss","relocate","suspend","attack",...Object.keys(COMPANION_COMMAND_LABELS)].includes(action.summonCommand) ? action.summonCommand : "hold"} : {}),
    ...(type === "swap_equipment_set" ? {
      equipmentSetIndex: Math.max(1, Math.min(3, Math.floor(Number(action.equipmentSetIndex ?? action.equipment_set_index) || 1)))
    } : {}),
    ...(type === "override_rule" ? {ruleOverride:{
      id:String(action.ruleOverride?.id ?? action.rule_override?.id ?? "skill_rule").trim() || "skill_rule",
      disableTeamSynergies:Boolean(action.ruleOverride?.disableTeamSynergies ?? action.rule_override?.disable_team_synergies),
      disableEquipmentEffects:Boolean(action.ruleOverride?.disableEquipmentEffects ?? action.rule_override?.disable_equipment_effects),
      disableActiveSkills:Boolean(action.ruleOverride?.disableActiveSkills),
      disableAllSkills:Boolean(action.ruleOverride?.disableAllSkills ?? action.rule_override?.disable_all_skills),
      disabledSkillIds:[...new Set(Array.isArray(action.ruleOverride?.disabledSkillIds ?? action.rule_override?.disabled_skill_ids) ? (action.ruleOverride?.disabledSkillIds ?? action.rule_override?.disabled_skill_ids).map(String).filter(Boolean) : [])].slice(0,20),
      ...Object.fromEntries(["damagePercent","receivedDamagePercent","healingPercent","receivedHealingPercent","resourceCostPercent","cooldownPercent"].map(key=>{
        const value=Number(action.ruleOverride?.[key] ?? action.rule_override?.[key]);
        return [key,Number.isFinite(value) ? Math.max(0,value) : 100];
      }))
    }} : {}),
    critical: Number(action.critical) || 0,
    defenseIgnoreFlat:Math.max(0,Number(action.defenseIgnoreFlat) || 0),
    penetration: Number(action.penetration) || 0,
    moveType: type === "move"
      ? MOVE_ACTION_TYPES.includes(moveTypeValue) ? moveTypeValue : "Dash"
      : ACTION_MOVE_TYPES.includes(moveTypeValue) ? moveTypeValue : "Walk",
    distanceSource:action.distanceSource === "previousMoveDistance" ? "previousMoveDistance" : "",
    distanceAdd:Number(action.distanceAdd) || 0,
    movePlacement: MOVE_PLACEMENTS.includes(action.movePlacement ?? action.move_placement) ? (action.movePlacement ?? action.move_placement) : "target",
    moveSpeed: Number.isFinite(moveSpeedValue) ? Math.max(0, moveSpeedValue) : 1,
    distance: type === "move"
      ? Number.isFinite(distanceValue) ? Math.max(1, Math.min(10, distanceValue)) : 10
      : Number(action.distance) || 0,
    duration: normalizeSkillCooldown(action.duration ?? (type === "summon_entity" ? 20 : 0)),
    fieldShape: (action.fieldShape ?? action.field_shape) === "line" ? "line" : "circle",
    fieldRadius: Number(action.fieldRadius ?? action.field_radius) || 0,
    fieldWidth:Math.max(0.1,Number(action.fieldWidth ?? action.field_width) || 2),
    ...(action.reflected === true ? {reflected:true} : {}),
    noDamageSeconds:Math.max(0,Number(action.noDamageSeconds) || 0),
    fieldStoreHpPercent:Math.max(0,Number(action.fieldStoreHpPercent) || 0),
    fieldFollowSource:action.fieldFollowSource === true,
    fieldEffect:["none","deal_damage","heal","drain_resource","move","add_buff","add_state"].includes(action.fieldEffect ?? action.field_effect) ? (action.fieldEffect ?? action.field_effect) : "deal_damage",
    fieldEffectDuration:normalizeSkillCooldown(action.fieldEffectDuration ?? action.field_effect_duration ?? 5),
    ...(type === "create_field" && ["add_buff","add_state"].includes(action.fieldEffect ?? action.field_effect) ? {effect:normalizeSkillEffect(action.effect,action.fieldEffect ?? action.field_effect)} : {}),
    fieldMoveType:["Knockback","Push","Pull"].includes(action.fieldMoveType ?? action.field_move_type) ? (action.fieldMoveType ?? action.field_move_type) : "Push",
    fieldDistance:Math.max(1,Math.min(10,Number(action.fieldDistance ?? action.field_distance) || 1)),
    fieldCenter:(action.fieldCenter ?? action.field_center) === "self" ? "self" : "target",
    fieldInterval:Math.max(1/60,Number(action.fieldInterval ?? action.field_interval) || 1),
    fieldMovementStCostCenter:Math.max(0,Number(action.fieldMovementStCostCenter ?? action.field_movement_st_cost_center) || 0),
    fieldMovementStCostFalloff:Math.max(0,Number(action.fieldMovementStCostFalloff ?? action.field_movement_st_cost_falloff) || 0),
    fieldMovementStCostMinimum:Math.max(0,Number(action.fieldMovementStCostMinimum ?? action.field_movement_st_cost_minimum) || 0),
    ...(action.interruptOnApply === true ? {interruptOnApply:true} : {}),
    ...(action.distanceByArmor ? {distanceByArmor:Object.fromEntries(Object.entries(action.distanceByArmor).map(([key,value])=>[key,Math.max(0,Number(value) || 0)]))} : {}),
    ...(action.fieldTickHpCost>0 ? {fieldTickHpCost:Number(action.fieldTickHpCost)} : {}),
    ...(action.fieldEntryActions?.length ? {fieldEntryActions:action.fieldEntryActions.map(normalizeSkillAction)} : {}),
    ...(action.ownedDebuffDamagePercent>0 ? {ownedDebuffDamagePercent:Number(action.ownedDebuffDamagePercent)} : {}),
    ...(action.damageHealPercent>0 ? {damageHealPercent:Number(action.damageHealPercent)} : {}),
    ...(action.refreshOwnedDebuffs === true ? {refreshOwnedDebuffs:true} : {}),
    ...(action.targetStatAboveSource ? {targetStatAboveSource:String(action.targetStatAboveSource)} : {}),
    ...(action.exhaustionBonusPercent>0 ? {exhaustionBonusPercent:Number(action.exhaustionBonusPercent)} : {}),
    ...(action.clearBarriers === true ? {clearBarriers:true} : {}),
    ...(action.moveMeters>0 ? {moveMeters:Number(action.moveMeters)} : {}),
    ...(action.reflectMpSkills === true ? {reflectMpSkills:true} : {}),
    fieldAuras:normalizeFieldAuras(action.fieldAuras ?? action.field_auras)
  };
}

function normalizeFieldAuras(values) {
  return (Array.isArray(values) ? values : []).map(aura=>({target:aura?.target === "enemy" ? "enemy" : "ally",stat:String(aura?.stat ?? "speed"),
    mode:["flat","percent","cast_time_percent","attack_rate_percent","received_damage_percent","received_healing_percent"].includes(aura?.mode) ? aura.mode : "percent",value:Number(aura?.value) || 0})).filter(aura=>aura.value!==0);
}

function normalizeSkillCombo(combo) {
  if (!combo || !Array.isArray(combo.stages) || combo.stages.length < 2) return null;
  const stages = combo.stages.slice(0, 20).map((stage, index) => ({
    name:String(stage?.name ?? `${index + 1}단계`).trim() || `${index + 1}단계`,
    ...(stage.resourceCosts ? {resourceCosts:structuredClone(stage.resourceCosts)} : {}),
    ...(stage.castTime != null ? {castTime:normalizeSkillCastTime(stage.castTime)} : {}),
    actions:(Array.isArray(stage?.actions) ? stage.actions : []).map(normalizeSkillAction)
  })).filter(stage => stage.actions.length);
  if (stages.length < 2) return null;
  return {
    stages,
    stepCooldown:normalizeSkillCooldown(combo.stepCooldown ?? 0.5),
    completionActions:(Array.isArray(combo.completionActions) ? combo.completionActions : []).map(normalizeSkillAction)
  };
}

function normalizePassiveConversions(value) {
  if (!value || typeof value !== "object") return null;
  const stat = value.stat && typeof value.stat === "object" ? {
    source:String(value.stat.source ?? "magic"), target:String(value.stat.target ?? "atk"),
    percent:Math.max(0,Number(value.stat.percent ?? 100) || 0), consumeSource:value.stat.consumeSource !== false
  } : null;
  const resource = value.resource && typeof value.resource === "object" ? {
    source:String(value.resource.source ?? "MP").toUpperCase(), target:String(value.resource.target ?? "ST").toUpperCase(),
    percent:Math.max(0,Number(value.resource.percent ?? 100) || 0), consumeSource:value.resource.consumeSource !== false
  } : null;
  const adaptiveOffense = value.adaptiveOffense === "atk" || value.adaptiveOffense === "magic" ? value.adaptiveOffense : "";
  const magicWeaponToPhysical = value.magicWeaponToPhysical === true;
  return stat || resource || adaptiveOffense || magicWeaponToPhysical
    ? {stat,resource,adaptiveOffense,...(magicWeaponToPhysical ? {magicWeaponToPhysical} : {})} : null;
}

// Values for scripted effects which have no equivalent action in the editor.
// Entries: default, Korean label, minimum, step, optional maximum.
const SKILL_TUNING = {
  skill_class_puppet_master:{range:[5,'피해 연동 회복 범위 (칸)'],healing:[30,'피해 대비 회복량 (%)']},
  skill_class_puppet_dance:{healing:[100,'아군 회복량 (가한 피해 대비 %)']},
  skill_class_knight_order:{speed:[30,'마법말 이동속도 증가 (%)']},
  skill_class_tamer_unleash_ultimate:{attack:[100,'야수 공격력 증가 (%)'],speed:[30,'야수 공격속도 증가 (%)']},
  skill_class_inquisitor_truth_room_ultimate:{range:[3,'격리 시전 사거리 (칸)',1]},
  skill_class_puppet_cursed_doll:{radius:[4,'인형 주변 약화 반경 (칸)'],loss:[2,'모든 기본 능력치 감소량']},
  skill_class_druid_germination:{growth:[80,'꽃씨 최대 체력 증가량']},
  skill_class_forbidden_mark:{damageIncrease:[20,'받는 피해 증가량 (%)',-100],duration:[3,'징표 지속시간 (초)',0.01]},
  skill_class_forbidden_combine:{duration:[10,'능력치 전이 지속시간 (초)',0.01]},
  skill_class_forbidden_perfect_match:{extra:[5,'결합 지속시간 추가 (초)']},
  skill_class_forbidden_void_land:{radius:[3,'공허화살 범위 (칸)']},
  skill_class_forbidden_thanks:{mp:[5,'회복 시전자 마나 회복량'],st:[5,'회복 시전자 기력 회복량']},
  skill_class_forbidden_bystander:{mp:[5,'강화 시전자 마나 회복량'],st:[5,'강화 시전자 기력 회복량']},
  skill_class_forbidden_rule_reuse:{hp:[50,'부활 체력 (%)',1,1,100],mp:[100,'부활 마나 (%)',0,1,100],st:[100,'부활 기력 (%)',0,1,100]},
  skill_class_forbidden_rule_dull:{healing:[50,'적용 치유량 (%)']},
  skill_class_forbidden_rule_feast:{seconds:[10,'궁극기 재사용 대기 (초)'],uses:[1,'궁극기 추가 사용 횟수',0,1]},
  skill_class_fairy_hunter_more_butterflies:{seconds:[5,'나비독 재사용 시간 (초)']},
  skill_class_fairy_hunter_blade_arrow:{seconds:[8,'출혈 지속시간 (초)',0.01]},
  skill_class_fairy_hunter_absolute_value:{rate:[5,'지속 피해 하나당 공격속도 증가 (%)']},
  skill_class_fairy_hunter_poison_cycle:{gain:[1,'중독 피해당 기력 회복량']},
  skill_class_fairy_hunter_bleed_value:{gain:[30,'출혈 피해당 체력 회복량']},
  skill_class_fairy_hunter_nature_tracking:{factor:[2,'지속시간 갱신 배율',0.01]},
  skill_class_spellblade_harmony:{rate:[15,'공격력·마력 상호 반영률 (%)'],spent:[10,'자원 소모 기준',1,1],gain:[2,'반대 자원 회복량']},
  skill_class_spellblade_balance:{rate:[25,'공격력·마력 상호 반영률 (%)']},
  skill_class_spellblade_guardian_deity:{factor:[2,'자기 회복 배율']},
  skill_class_soul_reaper_soul_and_body:{atk:[50,'육신 공격력 증가량'],range:[5,'영혼 사거리 (칸)',1],regen:[5,'영혼 최대 체력 회복률 (%)'],interval:[1,'영혼 회복 주기 (초)',0.01]},
  skill_class_soul_reaper_battle_maniac:{speed:[10,'육신 이동속도 증가 (%)'],received:[120,'육신 받는 피해 (%)']},
  skill_class_soul_reaper_share:{range:[5,'전이 사거리 (칸)',1],duration:[5,'방어력·저항력 전이 시간 (초)',0.01]},
  skill_class_soul_reaper_inclusive_soul:{duration:[5,'공격력 증가 시간 (초)',0.01]},
  skill_class_soul_reaper_ascend:{rate:[100,'분배할 최대 체력 비율 (%)']},
  skill_class_soul_reaper_separate:{hp:[1,'분리된 영혼 시작 체력',1]},
  skill_class_robot_cycle:{period:[15,'변신 포함 모드 주기 (초)',0.1],transition:[0.5,'변신 무적 시간 (초)',0.02],heal:[5,'지원가 진입 자원 회복 (%)']},
  skill_class_robot_weighted:{start:[30,'시작 모드 주기 (초)',0.1],other:[10,'다른 모드 주기 (초)',0.1]},
  skill_class_robot_golden:{transition:[1.5,'변신 무적 시간 (초)',0.02]},
  skill_class_robot_accumulate:{knight:[20,'기사 최대 체력 증가'],assassin:[1,'암살자 공격력 증가'],destroyer:[1,'파괴자 마력 증가'],support:[4,'지원가 최대 마나 증가']},
  skill_class_robot_module_r:{area:[3,'기사 공격 범위 (칸)'],speed:[30,'암살자 이동속도 증가 (%)'],duration:[4,'암살자 가속 시간 (초)',0.01],root:[1,'파괴자 이동 불가 추가 (초)'],agility:[2,'지원가 민첩 추가 (초)']},
  skill_class_robot_module_p:{taunt:[1,'기사 도발 추가 (초)'],combo:[135,'암살자 연계 계수 (%)'],cooldown:[2,'파괴자 재사용 단축 (초)'],channel:[2,'지원가 집중 시간 (초)',0.01],heal:[30,'지원가 회복 계수 (%)']},
  skill_class_robot_module_k:{uses:[2,'기사 방어 횟수',1,1],bleed:[2,'암살자 출혈 추가 (초)'],cast:[1,'파괴자 시전 단축 (초)']},
  skill_basic_shield:{every:[5,'발동에 필요한 직접 피격 횟수',1,1],duration:[2,'방어 지속시간 (초)',0.01],uses:[1,'물리 공격 방어 횟수',1,1]}
};
for (const [id,every,duration,bleed,knockback] of [
  ['oneHandMace',6,2],['twoHandMace',3,3],['oneHandAxe',6,3,33],['twoHandAxe',3,2,50],
  ['whip',5,2],['bow',3,0,0,1],['crossbow',3,0,0,2],['dagger',6]
]) {
  SKILL_TUNING['skill_basic_'+id]={every:[every,'발동 공격 주기 (회)',1,1],
    ...(duration ? {duration:[duration,(bleed?'출혈':id==='whip'?'이동 불가':'기절')+' 지속시간 (초)',0.01]} : {}),
    ...(bleed ? {bleed:[bleed,'매초 출혈 공격력 계수 (%)']} : {}),
    ...(knockback ? {knockback:[knockback,'넉백 거리 (칸)',1,1,10]} : {}),
    ...(id==='dagger' ? {bonus:[100,'추가 피해 (%)']} : {})};
}

function normalizeSkillTuning(skill) {
  const schema=SKILL_TUNING[skill.id];
  if (!schema) return {};
  const tuning={};
  for (const [key,[fallback,,min=0,step,max=Infinity]] of Object.entries(schema)) {
    const value=skill.tuning?.[key];
    tuning[key]=Number.isFinite(value) && value>=min && value<=max && (step!==1 || Number.isInteger(value)) ? value : fallback;
  }
  return {tuning};
}

function classTuning(suffix) {
  const id='skill_class_'+suffix;
  return getSkillById(id)?.tuning ?? normalizeSkillTuning({id}).tuning;
}

function normalizeSkillJson(skills) {
  const defaults = createDefaultSkillJson();
  const normalized = (Array.isArray(skills) && skills.length ? skills : defaults)
    .map((skill, index) => ({
      id: String(skill?.id ?? `skill_${Date.now()}_${index}`),
      name: String(skill?.name ?? "").trim(),
      className: inferSkillClassName(skill),
      ...(typeof skill?.icon === 'string' && skill.icon ? {icon: skill.icon} : {}),
      description: String(skill?.description ?? ""),
      ...(skill?.internal === true ? {internal:true} : {}),
      ...(skill.specialEquipment ? {specialEquipment:structuredClone(skill.specialEquipment)} : {}),
      ...normalizeSkillExecutionRules(skill),
      ...normalizeSkillTuning(skill),
      ...(Array.isArray(skill.editedNumberPaths) ? {editedNumberPaths:skill.editedNumberPaths.filter(path=>typeof path==='string')} : {}),
      ...(skill.choiceScope ? {choiceScope:skill.choiceScope === "battle" ? "battle" : "character"} : {}),
      ...(skill.settleOwnedDots ? {settleOwnedDots:true} : {}),
      ...(skill.hpCeilingPercent>0 ? {hpCeilingPercent:Number(skill.hpCeilingPercent)} : {}),
      ...(skill.tabooChoice ? {tabooChoice:true} : {}),
      ...(skill.tabooRule ? {tabooRule:String(skill.tabooRule)} : {}),
      ...(skill.tabooRole ? {tabooRole:String(skill.tabooRole)} : {}),
      ...(skill.soulRole ? {soulRole:String(skill.soulRole)} : {}),
      ...(skill.spellbladeHarmony ? {spellbladeHarmony:true} : {}),
      slot: normalizeSkillSlot(String(skill?.slot ?? "active").trim()),
      cooldown: normalizeSkillCooldown(skill?.cooldown ?? skill?.reuseCooldown ?? skill?.reuse_cooldown),
      castTime: normalizeSkillCastTime(skill?.castTime),
      castReceivedDamagePercent:Math.max(0,Number(skill?.castReceivedDamagePercent ?? 100) || 0),
      channel:normalizeSkillChannel(skill?.channel),
      ...(skill?.summonCost ? {summonCost:normalizeSummonCost(skill.summonCost)} : {}),
      ...(skill?.slot === "passive" || skill?.passiveTrigger ? {passiveTrigger:normalizePassiveTrigger(skill?.passiveTrigger)} : {}),
      ...(isChoiceSkill(skill?.slot) ? {choice:normalizeSkillChoice(skill?.choice)} : {}),
      ...(skill?.selectionModifier ? {selectionModifier:normalizeSelectionModifier(skill.selectionModifier)} : {}),
      ...(normalizePassiveConversions(skill?.passiveConversions) ? {passiveConversions:normalizePassiveConversions(skill.passiveConversions)} : {}),
      ...(normalizeSkillCombo(skill?.combo) ? {combo:normalizeSkillCombo(skill.combo)} : {}),
      resourceCosts: isShieldGuard(skill?.id) ? [] : normalizeSkillResourceCosts(skill),
      actions: isShieldGuard(skill?.id) || skill?.specialEquipment || skill?.settleOwnedDots || skill?.tabooRole || skill?.tabooRule || skill?.soulRole || skill?.spellbladeHarmony || skill?.robotCycle || skill?.runeChannel || skill?.torture || skill?.channel?.auraActions?.length || skill?.repeatResourceExchange || skill?.directAttackerDefense || skill?.reload || skill?.ownedSummonAura || skill?.weaponControl || skill?.independentAttackSkillId || skill?.basicAttackSkillId || skill?.singleTargetMark || skill?.basicAttackCycle || skill?.instantCastHpPerTenth>0 || skill?.revivalOnly || skill?.passiveTrigger?.revival || isChoiceSkill(skill?.slot) || (skill?.selectionModifier && !skill?.actions?.length) || (skill?.slot === "passive" && (normalizePassiveTrigger(skill?.passiveTrigger)?.damageMultiplierPercent != null || skill?.passiveTrigger?.lethalTransformation))
        ? (skill?.settleOwnedDots || skill?.tabooRole || skill?.soulRole || skill?.torture || skill?.runeChannel ? (skill.actions ?? []).map(normalizeSkillAction) : []) : (Array.isArray(skill?.actions) && skill.actions.length ? skill.actions.map(normalizeSkillAction) : [createDefaultAction()])
    }))
    .filter(skill => skill.id && skill.name);

  defaults.forEach(defaultSkill => {
    if (!normalized.some(skill => skill.id === defaultSkill.id)) {
      normalized.unshift(defaultSkill);
    }
  });

  return normalized;
}

async function loadSkillJson() {
  let rawJson = null;

  try {
    const response = await fetch(API_URLS.skills, { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    rawJson = await response.json();
    localStorage.setItem(SKILL_STORAGE_KEY, JSON.stringify(rawJson));
    log("스킬 데이터를 불러왔습니다.", "skill");
  } catch (error) {
    logError("skill", "스킬 API 데이터를 읽지 못했습니다. 브라우저 저장소를 확인합니다.", error);
  }

  if (!rawJson) {
    try {
      rawJson = JSON.parse(localStorage.getItem(SKILL_STORAGE_KEY) || "null");
      if (rawJson) {
        logWarn("skill", "스킬 API 대신 브라우저 저장소 데이터를 사용합니다.");
      }
    } catch (error) {
      logError("skill", "브라우저 저장소의 스킬 데이터를 읽지 못했습니다.", error);
      rawJson = null;
    }
  }

  skillsJson = normalizeSkillJson(rawJson || createDefaultSkillJson());
  localStorage.setItem(SKILL_STORAGE_KEY, JSON.stringify(skillsJson));
}

async function saveSkillJson() {
  skillsJson = normalizeSkillJson(skillsJson);

  try {
    await saveJsonFile("skills", skillsJson);
    localStorage.setItem(SKILL_STORAGE_KEY, JSON.stringify(skillsJson));
    log("스킬 데이터가 API와 브라우저 저장소에 저장되었습니다.", "skill");
  } catch (error) {
    logError("skill", "스킬 API 저장에 실패했습니다.", error);
    throw error;
  }
}

let skillIdIndex = null;
// Call after in-place catalog edits (including rollback). Replacing the array
// on load/normalization is detected lazily; never cache unit-specific results.
function invalidateSkillIdIndex() {
  skillIdIndex = null;
}

function getSkillById(skillId) {
  // Map uses SameValueZero; the old strict comparison never matched NaN.
  if (Number.isNaN(skillId)) return undefined;
  if (!skillIdIndex || skillIdIndex.source !== skillsJson || skillIdIndex.length !== skillsJson.length) {
    const byId = new Map();
    for (const skill of skillsJson) {
      if (!byId.has(skill.id)) byId.set(skill.id, skill);
    }
    skillIdIndex = {source: skillsJson, length: skillsJson.length, byId};
  }
  return skillIdIndex.byId.get(skillId);
}

function normalizeItemSkillModifiers(source) {
  return (Array.isArray(source) ? source : []).filter(row => row && typeof row.skillId === "string"
    && typeof row.target === "string" && typeof row.signature === "string"
    && Number.isFinite(Number(row.value)) && Number(row.value) !== 0)
    .map(row => ({skillId:row.skillId, target:row.target, signature:row.signature, value:Number(row.value)}));
}

// Enumerate only numeric fields actually consumed by the engine. Action signatures
// prevent an edited/reordered skill from silently redirecting an item modifier.
function getItemSkillTargets(skill) {
  if (!skill || !isSkillExecutable(skill)) return [];
  const targets = [];
  const add = (path, label, signature = "skill", min = 0) => targets.push({target:path.join("."), path, label, signature, min});
  add(["cooldown"], "재사용 대기시간 (초)");
  (skill.resourceCosts ?? []).forEach((cost, i) => add(["resourceCosts",i,"value"],
    `자원 소모 ${i+1} · ${getResourceLabel(cost.resource)} · ${RESOURCE_COST_MODE_LABELS[cost.mode] ?? cost.mode}`, JSON.stringify(cost)));
  if (skill.channel?.duration > 0) add(["channel","duration"], "채널링 지속시간 (초)");
  (skill.actions ?? []).forEach((action, i) => {
    const prefix = `${i+1}. ${ACTION_TYPE_LABELS[action.type] ?? action.type}`;
    const signature = JSON.stringify(action);
    const valueTypes = ["deal_damage","heal","drain_resource"];
    if (valueTypes.includes(action.type) || (action.type === "add_buff" && action.effect?.mode === "barrier" && action.effect.barrierMode === "coefficient") || (action.type === "create_field" && valueTypes.includes(action.fieldEffect))) {
      (action.coefficients ?? []).forEach((coefficient,j) => add(["actions",i,"coefficients",j,"value"],
        `${prefix} · 계수 ${j+1} (${formatCoefficientSummary(coefficient)})`, signature, -Infinity));
    }
    if (["add_buff","add_state","create_field","summon_entity","transform","override_rule"].includes(action.type))
      add(["actions",i,"duration"], `${prefix} · 지속시간 (초, 0의 의미는 스킬 설정과 동일)`, signature);
    if (action.rangeMode === "custom") add(["actions",i,"rangeValue"], `${prefix} · 대상 사정거리`, signature);
    if (valueTypes.includes(action.type)) add(["actions",i,"area"], `${prefix} · 광역 반경`, signature);
    if (action.type === "create_field") add(["actions",i,"fieldRadius"], `${prefix} · 필드 반경`, signature);
    if (action.type === "create_field" && ["add_buff","add_state"].includes(action.fieldEffect))
      add(["actions",i,"fieldEffectDuration"], `${prefix} · 필드가 부여하는 효과 지속시간 (초)`, signature);
  });
  return targets;
}

function getRuntimeItemSkill(unit, skill) {
  if (!skill || !unit?.itemSkillModifiers?.length || (unit.runtimeRuleOverrides ?? []).some(rule => rule.disableEquipmentEffects)) return skill;
  const modifiers = unit.itemSkillModifiers.filter(row => row.skillId === (skill.copiedFrom || skill.id));
  if (!modifiers.length) return skill;
  const targets = getItemSkillTargets(skill);
  let result = null;
  for (const target of targets) {
    const matching = modifiers.filter(row => row.target === target.target && row.signature === target.signature);
    if (!matching.length) continue;
    result ??= structuredClone(skill);
    let parent = result;
    for (const key of target.path.slice(0,-1)) parent = parent[key];
    const key = target.path.at(-1);
    parent[key] = Math.max(target.min, (Number(parent[key]) || 0) + matching.reduce((sum,row) => sum + row.value,0));
  }
  return result ?? skill;
}

function getBattleTraits(unit) {
  const traits={bodySizePercent:100,allowNegativeResistance:false,twoHandSingleSlot:false,backShieldSlot:false};
  for (const skill of (unit?.skillIds ?? []).map(getSkillById).filter(skill=>skill?.slot === "passive" && skill.battleTraits && !isUnitSkillDisabled(unit,skill))) {
    traits.bodySizePercent*=skill.battleTraits.bodySizePercent/100;
    traits.allowNegativeResistance ||= skill.battleTraits.allowNegativeResistance;
    traits.twoHandSingleSlot ||= skill.battleTraits.twoHandSingleSlot;
    traits.backShieldSlot ||= getSelectedSkillModifiers(unit,skill).some(modifier=>modifier.backShieldSlot);
  }
  return traits;
}

function hasEquippedMeleeWeapon(unit) {
  return (unit?.weaponAttacks ?? []).some(weapon=>Number.isFinite(Number(weapon.attackRange)) && Number(weapon.attackRange)<=1);
}

function getSelectedSkillModifiers(unit, skill) {
  const targetId=skill?.copiedFrom || skill?.formVariantId || skill?.id;
  if (!targetId) return [];
  const selected=limitOptionalSkillIds(unit?.skillIds).map(getSkillById);
  return [...(unit.activeEffects ?? []).flatMap(effect=>effect.skillModifiers ?? []),...selected.filter(skill=>skill?.slot === "optional").map(skill=>skill.selectionModifier),...selected.filter(isChoiceSkill).map(choiceSkill=>{
    const option=getChoiceSkillOption(choiceSkill,unit?.skillSelections?.[choiceSkill.id],unit?.skillIds);
    return option ? getSkillById(option.skillId)?.selectionModifier : null;
  })].filter(Boolean).flatMap(modifier=>[modifier,...(modifier.skillModifiers ?? [])]).filter(modifier=>
    (!modifier.requiredMeleeWeapon || hasEquippedMeleeWeapon(unit)) && (!modifier.targetSkillIds.length || modifier.targetSkillIds.includes(targetId)) && (!modifier.requiredChoiceSkillId ||
      (selected.some(skill=>skill?.id === modifier.requiredChoiceSkillId) && getChoiceSkillOption(getSkillById(modifier.requiredChoiceSkillId),unit?.skillSelections?.[modifier.requiredChoiceSkillId],unit?.skillIds)?.id === modifier.requiredChoiceOptionId)));
}

// A tree cloned as part of a skill already belongs exclusively to this runtime
// result. Graphs with shared/cyclic nodes retain the original per-action clone
// boundary, since modifying one action must not change a sibling or channel.
function hasSharedSkillData(value) {
  if (!value || typeof value !== "object") return false;
  const seen=new WeakSet(),pending=[value];
  while (pending.length) {
    const current=pending.pop();
    if (seen.has(current)) return true;
    seen.add(current);
    // Scalar leaves need no recursive call or temporary traversal frame.
    for (const child of Object.values(current)) if (child && typeof child === "object") pending.push(child);
  }
  return false;
}

// Only original catalog definitions with selection-only modifiers can use a
// private template. Re-resolve modifiers first (choices can change in place).
const selectionPreparations = new WeakMap();

function applySelectionCoefficients(unit, skill, next, modifiers) {
  const coefficientPercent=modifiers.filter(m=>(!m.coefficientSelfHpBelow || unit.hp/Math.max(1,unit.maxHp)*100<m.coefficientSelfHpBelow) && (!m.coefficientDamageType || (next.type === "deal_damage" && m.coefficientDamageType === next.damageType))).reduce((value,m)=>value*m.coefficientPercent/100,100);
  const alternatingPercent=next.type === "deal_damage" && (unit.skillUseCounts?.[skill.id] || 0)%2 === 1 ? 100+modifiers.reduce((sum,m)=>sum+m.alternatingDamagePercent,0) : 100;
  next.coefficients=(next.coefficients ?? []).map(coefficient=>({...coefficient,value:coefficient.value*coefficientPercent/100*alternatingPercent/100+(next.type === "heal" && coefficient.type === "calculated" && coefficient.field === "magic" ? modifiers.reduce((sum,m)=>sum+m.healCoefficientAdd,0) : 0)}));
}

function getRuntimeSelectionSkill(unit, skill) {
  if (skill?.robotMode) skill=applyRobotSkillModules(unit,skill);
  if(skill?.className === "요정 사냥꾼") skill=modifyFairySkill(unit,skill);
  if (skill?.id === "skill_class_taboo_attack" && hasTabooOption(unit,"void_land")) {skill=structuredClone(skill);for(const action of skill.actions ?? [])action.area=classTuning("forbidden_void_land").radius;}
  if (skill?.copyChoice) return makeMimicSkill(unit,skill) ?? {...skill,actions:[]};
  if (skill?.id === "skill_class_spellblade_strike" && hasSpellbladeOption(unit,"guardian_deity")) {
    skill=structuredClone(skill);for (const action of skill.actions ?? []) if (action.type === "heal") {action.target="self";for(const coefficient of action.coefficients ?? []) coefficient.value*=classTuning("spellblade_guardian_deity").factor;}
  }
  const modifiers=getSelectedSkillModifiers(unit,skill);
  if (!modifiers.length && !skill?.killChain) return skill;
  // Forms, item variants, copies and combo stages can have the same ID but
  // different actions. Proxy actions copy already-adjusted coefficients.
  const prepare=typeof isBattleRunning !== "undefined" && isBattleRunning
    && !skill.killChain && !skill.combo && !skill.robotMode && !skill.copiedFrom
    && !skill.formVariantId && !skill.mimicOriginal && skill.className !== "요정 사냥꾼"
    && getSkillById(skill.id) === skill
    && !unit.activeEffects?.some(effect=>effect.skillModifiers?.length)
    && !modifiers.some(m=>m.requiredMeleeWeapon)
    && !skill.actions?.some(action=>action.effect?.mode === "damage_proxy");
  if (prepare) {
    let entries=selectionPreparations.get(unit);
    if (!entries) selectionPreparations.set(unit,entries=new WeakMap());
    let entry=entries.get(skill);
    if (!entry || entry.index !== skillIdIndex || entry.modifiers.length !== modifiers.length
        || modifiers.some((m,i)=>m!==entry.modifiers[i])) {
      entry={index:skillIdIndex,modifiers,template:prepareSelectionSkill(unit,skill,modifiers,true)};
      entries.set(skill,entry);
    }
    // Never expose the template to movement, pending casts or effect handlers.
    const runtime=structuredClone(entry.template);
    // Appended modifier actions do not receive the base action adjustment.
    for (let i=0;i<(skill.actions?.length ?? 0);i++) applySelectionCoefficients(unit,skill,runtime.actions[i],modifiers);
    return runtime;
  }
  return prepareSelectionSkill(unit,skill,modifiers,false);
}

function prepareSelectionSkill(unit,skill,modifiers,deferCoefficients) {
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
    if (next.effect?.damageSeed && modifiers.some(m=>m.seedGrowthOnly)) next.effect.damageSeed={heal:0,maxHp:classTuning("druid_germination").growth};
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
    if (!deferCoefficients) applySelectionCoefficients(unit,skill,next,modifiers);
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
  for (const modifier of modifiers) for (const action of modifier.additionalActions) {
    const added = structuredClone(action);
    if (added.type === "summon_entity") {
      // The passive executes the action, but the selected upgrade supplied it.
      const provider = limitOptionalSkillIds(unit.skillIds).map(getSkillById).find(candidate =>
        candidate?.selectionModifier === modifier || candidate?.selectionModifier?.skillModifiers?.includes(modifier));
      if (provider) added.summonCreditSkillId = provider.id;
    }
    result.actions.push(added);
  }
  return result;
}

function getSkillCooldownTicks(skill, unit = null) {
  const percent = getUnitTeamBattleRules(unit).cooldownPercent;
  return Math.max(0, Math.round(normalizeSkillCooldown(skill?.cooldown) * BASE_ATTACK_COOLDOWN * percent / 100));
}

function getModifiedSkillCooldownTicks(skill,unit,modifier=null) {
  return Math.max(0,Math.round(getSkillCooldownTicks(skill,unit)*(modifier?.cooldownPercent ?? 100)/100));
}

function getComboStepCooldownTicks(skill,unit,modifier=null) {
  const combo=normalizeSkillCombo(skill?.combo);
  if (!combo) return getModifiedSkillCooldownTicks(skill,unit,modifier);
  const percent=getUnitTeamBattleRules(unit).cooldownPercent;
  return Math.max(0,Math.round(combo.stepCooldown*BASE_ATTACK_COOLDOWN*percent/100*(modifier?.cooldownPercent ?? 100)/100));
}

function getResolvedSkillCooldownTicks(skill,unit,modifier=null) {
  const runtime=skill?.runtimeCombo;
  return runtime && runtime.stageIndex < runtime.stageCount-1
    ? getComboStepCooldownTicks(skill,unit,modifier)
    : getModifiedSkillCooldownTicks(skill,unit,modifier);
}

function isUnitSkillDisabled(unit, skillOrId) {
  const skill=typeof skillOrId === "string" ? (getSkillById(skillOrId) ?? {id:skillOrId}) : skillOrId;
  if (skill && !["basic","passive","optional"].includes(skill.slot) && (unit?.activeEffects ?? []).some(effect=>effect.activeSkillLock)) return true;
  if ((unit?.runtimeRuleOverrides ?? []).some(rule=>rule.disableAllSkills)) return Boolean(skill);
  if ((unit?.runtimeRuleOverrides ?? []).some(rule=>rule.disableActiveSkills) && skill && !["passive","optional"].includes(skill.slot)) return true;
  const ids=new Set((unit?.runtimeRuleOverrides ?? []).flatMap(rule=>rule.disabledSkillIds ?? []));
  return Boolean(skill && (ids.has(skill.id) || (skill.copiedFrom && ids.has(skill.copiedFrom))));
}

function getUnitIncomingRulePercent(unit,key, incoming = 0) {
  // Track each reduction at its place in the multiplicative chain.
  const mitigate = (factor,effect) => {
    if (incoming > 0 && factor < 100) recordBlockedDamage(unit,effect,incoming * percent / 100 * (100-factor) / 100);
    percent *= factor / 100;
  };
  let percent=(unit?.runtimeRuleOverrides ?? []).reduce((value,rule)=>value * (Number.isFinite(Number(rule[key])) ? Math.max(0,Number(rule[key])) : 100) / 100,100);
  if (key === "receivedDamagePercent") {
    for (const effect of unit.activeEffects ?? []) if (effect.mode === "received_damage_percent") mitigate(Math.max(0,effect.value),effect);
    if (unit.damageStorage?.phase === "storing") mitigate(unit.damageStorage.receivedDamagePercent,unit.damageStorage);
    for (const skill of (unit.skillIds ?? []).map(getSkillById).filter(s=>s?.ownedSummonAura && !isUnitSkillDisabled(unit,s))) {
      const config=skill.ownedSummonAura;
      const count=getLivingOwnedSummons(unit).filter(s=>(!config.entityIds.length || config.entityIds.includes(s.entityId)) && distance(unit,s)<=config.radius*ATTACK_RANGE_UNIT).length;
      mitigate(Math.max(0,100-count*(config.damageReduction || 0)),skill);
    }
    for (const summon of getLivingOwnedSummons(unit)) mitigate(Math.max(0,summon.ownerReceivedDamagePercent ?? 100),{skillId:summon.summonSkillId});
  }
  if (key === "receivedDamagePercent") for (const aura of getBattleFieldAuraEffects(unit).filter(effect=>effect.mode === "received_damage_percent")) mitigate(Math.max(0,aura.value),aura);
  if (key === "receivedDamagePercent") for (const shield of getTimedBarriers(unit)) mitigate(Math.max(0,Number(shield.receivedDamagePercent ?? 100)),shield);
  if (key === "receivedDamagePercent") percent*=Math.max(0,Number(unit?.entityReceivedDamagePercent ?? 100))/100;
  if (key === "receivedDamagePercent" && unit?.channelAction) mitigate(normalizeSkillChannel(unit.channelAction.skill?.channel).receivedDamagePercent,unit.channelAction.skill);
  if (key === "receivedDamagePercent" && unit?.pendingAction?.skill) mitigate(Math.max(0,Number(unit.pendingAction.skill.castReceivedDamagePercent ?? 100) || 0),unit.pendingAction.skill);
  if (key === "receivedDamagePercent") {
    const transform=(unit?.activeEffects ?? []).find(effect=>effect.kind === "transform");
    const lethal=getLethalTransformationPassive(unit)?.passiveTrigger.lethalTransformation;
    if (!getLifeCycleForm(unit) && lethal) percent*=(isNewSoulReaper(unit) && hasSoulOption(unit,"battle_maniac") ? classTuning("soul_reaper_battle_maniac").received : lethal.bodyReceivedDamagePercent)/100;
    if (transform) mitigate(Math.max(0,Number(transform.receivedDamagePercent ?? 100) || 0),transform);
  }
  if (key === "receivedHealingPercent") for (const effect of [...(unit?.activeEffects ?? []),...getSelectedOptionalStatEffects(unit),...getBattleFieldAuraEffects(unit)]) {
    if (effect.mode === "received_healing_percent") percent*=Math.max(0,Number(effect.value ?? 100))/100;
  }
  return percent;
}

function getEquippedSkills(unit) {
  const transform=(unit?.activeEffects ?? []).find(effect=>effect.kind === "transform");
  const baseIds=transform?.skillIds?.length ? transform.skillIds : unit?.skillIds ?? [];
  const equippedIds=unit?.companionFusion ? [...baseIds,...(unit.companionFusion.beast.skillIds ?? [])] : baseIds;
  const equipped = resolveSelectedSkillIds(equippedIds, unit?.skillSelections)
    .map(id=>{const skill=getSkillById(id);return skill?.copyChoice ? makeMimicSkill(unit,skill) : skill;})
    .filter(skill => skill && (typeof isRobotSkillAllowed !== "function" || isRobotSkillAllowed(unit,skill)) && !isDefaultSkill(skill.id) && skill.slot !== "basic" && skill.slot !== "passive" && skill.slot !== "optional" && (!skill.internal || unit?.isSummon || unit?.companionFusion?.beast.skillIds.includes(skill.id)) && !skill.revivalOnly && !skill.lethalActivation && isSkillExecutable(skill) && !isUnitSkillDisabled(unit,skill));
  const copied = (Array.isArray(unit?.runtimeCopiedSkills) ? unit.runtimeCopiedSkills : [])
    .filter(skill => skill && skill.slot !== "basic" && isSkillExecutable(skill) && !isUnitSkillDisabled(unit,skill));
  const runtime=[...equipped, ...copied].map(skill => getRuntimeSelectionSkill(unit,getRuntimeItemSkill(unit,getFormSkill(unit,skill))));
  if (isNewSoulReaper(unit) && getLifeCycleForm(unit)) {
    const priority=skill=>skill.soulRole==='ascend' ? 0 : isUltimateSkill(skill) ? 1 : skill.formVariantId==='skill_class_soul_reaper_kiss' ? 2 : skill.soulRole==='share' ? 3 : 4;
    runtime.sort((a,b)=>priority(a)-priority(b));
  }
  return runtime;
}

function getRuntimeComboSkill(unit, skill) {
  const combo=normalizeSkillCombo(skill?.combo);
  if (!combo) return skill;
  const stageIndex=Math.max(0,Math.min(combo.stages.length-1,Math.floor(Number(unit?.skillComboStages?.[skill.id]) || 0)));
  const stage=combo.stages[stageIndex];
  return {
    ...skill,
    ...(stage.resourceCosts ? {resourceCosts:getRuntimeSelectionSkill(unit,{...skill,combo:null,resourceCosts:stage.resourceCosts}).resourceCosts} : {}),
    ...(stage.castTime != null ? {castTime:stage.castTime} : {}),
    actions:[...stage.actions,...(stageIndex === combo.stages.length-1 ? combo.completionActions : [])],
    runtimeCombo:{stageIndex,stageCount:combo.stages.length,stageName:stage.name}
  };
}

function advanceSkillCombo(unit, skill) {
  const runtime=skill?.runtimeCombo;
  if (!unit || !runtime) return;
  unit.skillComboStages ??= {};
  unit.skillComboStages[skill.id]=(runtime.stageIndex+1)%runtime.stageCount;
}

function getCopyableUnitSkills(unit) {
  return (Array.isArray(unit?.skillIds) ? unit.skillIds : [])
    .map(getSkillById)
    .filter(skill => skill && skill.slot === "active" && !skill.copiedFrom
      && isSkillExecutable(skill) && !skill.actions.some(action => action.type === "copy_skill"));
}

function getCopySkillCandidate(source, action, preferredTarget = null) {
  const ownSquad = source.side === "enemy" ? enemySquad : playerSquad;
  const index = Math.max(1, Number(action.copySourceIndex) || 1) - 1;
  const candidates = ownSquad.filter(unit => unit !== source && !unit.isSummon
    && (unit.alive || unit.isWaiting) && getCopyableUnitSkills(unit)[index]);
  return candidates.includes(preferredTarget) ? preferredTarget : candidates[0] ?? null;
}

function getReserveSwapTarget(source, action, preferredTarget = null) {
  const squad = source.side === "enemy" ? enemySquad : playerSquad;
  if (!getReserveCandidates(source)[Math.max(1, Number(action.reserveIndex) || 1) - 1]) return null;
  const candidates = action.target === "self" ? [source] : squad.filter(unit => unit !== source && unit.alive && !unit.isSummon && !unit.isReserve);
  return candidates.includes(preferredTarget) ? preferredTarget : candidates[0] ?? null;
}

function copyUnitSkill(source, target, action) {
  const original = getCopyableUnitSkills(target)[Math.max(1, Number(action.copySourceIndex) || 1) - 1];
  if (!original) return null;
  const slot = Math.max(1, Math.min(4, Number(action.copySlot) || 1));
  const copy = structuredClone(original);
  copy.id = `runtime_copy_${slot}_${original.id}`;
  copy.name = `복제 · ${original.name}`;
  copy.slot = "active";
  copy.copiedFrom = original.id;
  copy.copySlot = slot;
  const previous = (source.runtimeCopiedSkills ?? []).find(skill => skill.copySlot === slot);
  if (previous) delete source.skillCooldowns[previous.id];
  source.runtimeCopiedSkills = (source.runtimeCopiedSkills ?? []).filter(skill => skill.copySlot !== slot);
  source.runtimeCopiedSkills.push(copy);
  source.skillCooldowns[copy.id] = 0;
  source.skillCooldownTotals ??= {};
  source.skillCooldownTotals[copy.id] = 0;
  publishBattleEvents([{type:"skill_copy",source,target,skill:copy,reason:original.name}]);
  return copy;
}

function applyRuleOverride(source,target,action,skill=null) {
  if (!canInteractIsolatedUnits(source,target)) return;
  const config=action.ruleOverride;
  if (!target?.alive || !config?.id) return null;
  const equipmentWasDisabled=getRuntimeModifierSuppression(target);
  const instance={...config,remainingTicks:action.duration>0 ? Math.max(1,Math.ceil(action.duration*BASE_ATTACK_COOLDOWN)) : null,sourceName:source.name,skillId:skill?.id};
  rememberEffectCredit(instance,source,skill);
  target.runtimeRuleOverrides=(target.runtimeRuleOverrides ?? []).filter(rule=>rule.id!==instance.id);
  target.runtimeRuleOverrides.push(instance);
  const equipmentIsDisabled=getRuntimeModifierSuppression(target);
  if (equipmentWasDisabled !== equipmentIsDisabled) refreshBattleEquipmentRuleState(target);
  if (isUnitSkillDisabled(target,target.pendingAction?.skill) || isUnitSkillDisabled(target,target.channelAction?.skill)) {
    interruptBattleCast(target,"스킬 금지 규칙");
  }
  publishBattleEvents([{type:"rule_override",source,target,skill,reason:instance.id}]);
  return instance;
}

function getActionRangePixels(source, action) {
  if (action.unlimitedRange) return Infinity;
  if (action.contactRange) return COLLISION_DISTANCE;
  if (action.rangeMode === "custom") {
    return Math.max(1, Number(action.rangeValue) || 1) * ATTACK_RANGE_UNIT;
  }
  return (getBasicAttackReplacement(source) ? Math.max(1,Number(source.attackRange) || 1)*ATTACK_RANGE_UNIT : getUnitRange(source)) * Math.max(0,Number(action.rangeMultiplier ?? 100) || 0) / 100;
}

function isChainAction(action) {
  return ["deal_damage", "heal"].includes(action.type) && (action.chainCount > 0 || action.chainAll);
}

function supportsActionArea(type) {
  return ["deal_damage","heal","drain_resource","interrupt","command_summon",...TIMED_EFFECT_ACTIONS].includes(type);
}

function getActionMinimumRangePixels(action) {
  // Minimum range constrains a selected target, not the area hit shape.
  if (action.target === "self" || (action.type === "summon_entity" && action.summonCenter !== "target")
    || (!isChainAction(action) && action.area > 0 && action.areaCenter === "self" && supportsActionArea(action.type))) return 0;
  return normalizeSkillCooldown(action.minRange) * ATTACK_RANGE_UNIT;
}

function getSkillRangePixels(source, skill) {
  const ranges = skill.actions
    .map(action => getActionRangePixels(source, action))
    .filter(value => Number.isFinite(value) && value > 0);
  return ranges.length ? Math.max(...ranges) : getUnitRange(source);
}

function getSkillPrimaryTargetType(skill) {
  const targetAction = skill.actions.find(action => action.target && action.target !== "self");
  return targetAction?.target ?? "self";
}

function getResourceField(resource) {
  const reference = normalizeResourceReference(resource, "");
  const normalized = reference.toUpperCase();
  if (normalized === "HP") return { current: "hp", max: "maxHp" };
  if (normalized === "MP") return { current: "mp", max: "maxMp" };
  if (normalized === "ST") return { current: "st", max: "maxSt" };
  if (normalized === "BP") return { current: "bp", max: "maxBp" };
  if (reference.startsWith(CUSTOM_RESOURCE_PREFIX)) return { customId: reference.slice(CUSTOM_RESOURCE_PREFIX.length) };
  return null;
}

function getUnitResourceState(unit, resource) {
  const field = getResourceField(resource);
  if (!field) return null;
  if (field.customId) return unit?.customResources?.[field.customId] ?? null;
  return { current: Number(unit?.[field.current]) || 0, max: Number(unit?.[field.max]) || 0, field };
}

function getUnitResourceCurrent(unit, resource) {
  return Math.max(0, Number(getUnitResourceState(unit, resource)?.current) || 0);
}

function getUnitResourceMax(unit, resource) {
  return Math.max(0, Number(getUnitResourceState(unit, resource)?.max) || 0);
}

function setUnitResourceCurrent(unit, resource, value) {
  const field = getResourceField(resource);
  if (!field) return false;
  const next = Math.max(0, Number(value) || 0);
  if (field.customId) {
    if (!unit?.customResources?.[field.customId]) return false;
    unit.customResources[field.customId].current = next;
  } else unit[field.current] = next;
  return true;
}

function getResourceCostAmount(unit, cost, modifierPercent = 100, skill = null) {
  if (cost.resource === "MP" && getReloadCastInfo(unit,skill,getNextSkillModifier(unit))?.free) return 0;
  const field = getResourceField(cost.resource);
  if (!field) {
    return 0;
  }

  const value = Math.max(0, Number(cost.value) || 0);
  let amount = value;
  if (cost.mode === "maxPercent") amount = (getUnitResourceMax(unit, cost.resource) * value) / 100;
  else if (cost.mode === "currentPercent") amount = (getUnitResourceCurrent(unit, cost.resource) * value) / 100;
  return amount * getUnitTeamBattleRules(unit).resourceCostPercent / 100 * Math.max(0,Number(modifierPercent) || 0) / 100 * (cost.resource === "ST" ? getCombatStMultiplier(unit,isOffensiveSkill(skill)) : 1);
}

function getSkillResourceCosts(skill) {
  return normalizeSkillResourceCosts(skill);
}

function normalizeSummonCost(cost={}) {
  return {entityId:String(cost.entityId ?? ""),choiceSkillId:String(cost.choiceSkillId ?? ""),count:Math.max(1,Math.min(20,Math.floor(Number(cost.count) || 1)))};
}

function getChoiceSummonEntityId(unit,choiceSkillId,fallback="") {
  const choice=getSkillById(choiceSkillId);
  const option=choice && getChoiceSkillOption(choice,unit.skillSelections?.[choiceSkillId],unit.skillIds);
  return getSkillById(option?.skillId)?.actions?.find(action=>action.type === "summon_entity")?.entityId || fallback;
}

function getSelectedSummonCount(unit,choiceSkillId) {
  const id=getChoiceSummonEntityId(unit,choiceSkillId);
  return id ? getLivingOwnedSummons(unit,id).length : 0;
}

function refreshSummonCountBuffs(unit) {
  updateSummonSynergies();
  if (unit?.alive && getSelectedOptionalStatEffects(unit).some(effect=>effect.countChoiceSkillId)) recalculateBattleBuffs(unit);
}

function getSkillCostSummons(unit,skill) {
  const cost=normalizeSummonCost(skill.summonCost);
  const id=cost.choiceSkillId ? getChoiceSummonEntityId(unit,cost.choiceSkillId,cost.entityId) : cost.entityId;
  return id ? getLivingOwnedSummons(unit,id) : [];
}

function paySkillSummonCost(unit,skill) {
  if (!skill.summonCost) return true;
  const count=normalizeSummonCost(skill.summonCost).count,available=getSkillCostSummons(unit,skill);
  if (available.length<count) return false;
  for (const summon of available.slice(0,count)) removeSummonedBattleUnit(summon);
  return true;
}

function canPaySkillResourceCosts(unit, skill, modifierPercent = 100) {
  if (!canActivateSkill(unit,skill)) return false;
  if (skill.summonCost && getSkillCostSummons(unit,skill).length<normalizeSummonCost(skill.summonCost).count) return false;
  const totals = {};
  getSkillResourceCosts(skill).forEach(cost => {
    const field = getResourceField(cost.resource);
    if (!field) {
      return;
    }
    const key = normalizeResourceReference(cost.resource);
    totals[key] = (totals[key] ?? 0) + getResourceCostAmount(unit, cost, modifierPercent,skill);
  });

  return Object.entries(totals).every(([resource, amount]) => getUnitResourceState(unit, resource) && getUnitResourceCurrent(unit, resource) >= amount);
}

function spendSkillResourceCosts(unit, skill, modifierPercent = 100) {
  const spent={total:0,HP:0,MP:0,ST:0,BP:0};
  getSkillResourceCosts(skill).forEach(cost => {
    const field = getResourceField(cost.resource);
    if (!field) {
      return;
    }
    const before=getUnitResourceCurrent(unit,cost.resource);
    setUnitResourceCurrent(unit,cost.resource,before-getResourceCostAmount(unit,cost,modifierPercent,skill));
    const amount=before-getUnitResourceCurrent(unit,cost.resource);
    spent[cost.resource]=(spent[cost.resource] ?? 0)+amount;
    spent.total+=amount;
  });
  recordStConsumption(unit,spent.ST);
  recoverSpellbladeResources(unit,{MP:spent.MP});
  return spent;
}

function getSkillOptionsHtml(selectedSkillId = "") {
  return [
    `<option value="">기본 공격</option>`,
    ...skillsJson.filter(skill=>skill.slot !== "optional" && !skill.internal).map(skill => `<option value="${skill.id}" ${skill.id === selectedSkillId ? "selected" : !isSkillExecutable(skill) || skill.slot === "passive" ? "disabled" : ""}>${escapeHtml(skill.name)}${skill.slot === "passive" ? " · 패시브 (사용 스킬에 장착)" : isSkillExecutable(skill) ? "" : " · 미지원 (전투 사용 불가)"}</option>`)
  ].join("");
}

function getCharacterSkillOptionsHtml(selectedSkillIds = []) {
  const selectedSet = new Set(selectedSkillIds);
  return skillsJson
    .filter(skill => !isDefaultSkill(skill.id) && !skill.internal)
    .map(skill => `<option value="${skill.id}" ${selectedSet.has(skill.id) ? "selected" : !isSkillExecutable(skill) ? "disabled" : ""}>${escapeHtml(skill.name)} (${getSkillSlotLabel(skill.slot)})${isSkillExecutable(skill) ? "" : " · 미지원 (전투 사용 불가)"}</option>`)
    .join("");
}

function isDefaultSkill(skillId) {
  return [DEFAULT_ATTACK_SKILL_ID,DEFAULT_MAGIC_ATTACK_SKILL_ID,DEFAULT_HEAL_SKILL_ID].includes(skillId);
}

function createDefaultAttackSkillForUnit(unit) {
  const id=getUnitAttackType(unit)==="magic" ? DEFAULT_MAGIC_ATTACK_SKILL_ID : DEFAULT_ATTACK_SKILL_ID;
  return structuredClone(getSkillById(id) ?? createDefaultSkillJson().find(skill=>skill.id===id));
}

function formatCoefficientSummary(coefficient) {
  if (coefficient.type === "fixed") {
    return `고정 ${coefficient.value}`;
  }
  const reference = ["sourceEffectIdStacks","targetEffectIdStacks","alliedEffectMagic"].includes(coefficient.field) ? coefficient.effectId || "ID 미설정"
    : coefficient.field === "targetEffectTagStacks" ? `${coefficient.effectTag || "태그 미설정"} · ${COEFFICIENT_FIELD_LABELS[coefficient.stackSourceField] ?? coefficient.stackSourceField}`
    : coefficient.field === "customResourceCurrent" ? coefficient.resourceId || "자원 ID 미설정" : "";
  return `${COEFFICIENT_FIELD_LABELS[coefficient.field] ?? coefficient.field}${reference ? ` (${reference})` : ""} ${COEFFICIENT_CALC_LABELS[coefficient.calc] ?? coefficient.calc} ${coefficient.value}`;
}

function formatResourceCostSummary(resourceCost) {
  return `${getResourceLabel(resourceCost.resource)} ${RESOURCE_COST_MODE_LABELS[resourceCost.mode]} ${resourceCost.value}`;
}

function formatResourceCostsSummary(resourceCosts) {
  return normalizeResourceCosts({ resourceCosts }).map(formatResourceCostSummary).join(" + ");
}

function formatRangeSummary(action) {
  if (action.unlimitedRange) return "사정거리 무제한";
  if (action.contactRange) return "접촉 거리";
  const maximum = action.rangeMode === "mainWeapon" ? `주장비 사정거리${Number(action.rangeMultiplier ?? 100) !== 100 ? ` ${action.rangeMultiplier}%` : ""}` : `사정거리 ${action.rangeValue}`;
  return getActionMinimumRangePixels(action) > 0 ? `최소 거리 ${action.minRange} / ${maximum}` : maximum;
}

function formatActionSummary(action) {
  if (action.type === "install_runes") return "전투 전 선택한 룬 설치 / 고정 위치·영구 유지";
  if (action.type === "advance_runes") return `직전 실제 적중 시 내 룬 다음 발동 ${action.runeAdvanceSeconds}초 앞당김`;
  if (!isSkillActionSupported(action)) return `${getUnsupportedActionNames({actions:[action]}).join(", ")} · 미지원`;
  if (TIMED_EFFECT_ACTIONS.includes(action.type)) {
    const effect = action.effect;
    if (action.type === "add_buff" && effect.mode === "received_damage_percent") return `받는 피해 ${effect.value}% / ${action.duration || "연결 효과 종료까지"}`;
    if (action.type === "add_buff" && effect.damageSeed) return `피해 시 1회 HP ${effect.damageSeed.heal} 회복 · 최대 HP +${effect.damageSeed.maxHp} 누적 / ${action.duration}초`;
    if (action.type === "add_buff" && effect.mode === "received_healing_percent") return `받는 회복량 ${effect.value}% / ${action.duration}초`;
    if (action.type === "add_buff" && effect.mode === "priority_attack_damage") return `모든 직접 공격을 현재 공격력의 ${effect.value ?? 1}배만큼 최우선 피해로 적용 / ${action.duration}초`;
    if (action.type === "add_buff" && effect.mode === "mark_damage_link") return `받은 실제 피해 ${effect.value}%를 현재 징벌대상에 전달 / ${action.duration}초`;
    if (action.type === "add_buff" && effect.mode === "next_attack_miss") return `다음 공격 1회 빗나감 / ${action.duration}초`;
    if (action.type === "add_buff" && effect.mode === "damage_link") return `시전자가 받은 실제 피해 ${effect.value}% 전달 / ${action.duration}초`;
    if (action.type === "add_buff" && effect.mode === "attached_guard") return `부착 방벽 HP ${effect.value} / 직접 공격 ${effect.guardHits}회 / ${action.duration}초`;
    if (action.type === "add_buff" && effect.mode === "basic_cycle_repeat") return `주기 강화 일반 공격 ${effect.value}회 적용 / ${action.duration}초`;
    if (action.type === "add_buff" && effect.mode === "barrier") return `보호막 ${effect.barrierMode === "coefficient" ? action.coefficients.map(formatCoefficientSummary).join(" + ") : effect.barrierMode === "fixed" ? effect.value : `최대 HP ${effect.value}%`} / ${action.duration || "무제한"}초${effect.breakSkillId ? ` / 공격 소진 시 ${getSkillById(effect.breakSkillId)?.name ?? effect.breakSkillId}` : ""}`;
    if (action.type === "add_buff" && effect.mode === "cast_time_flat") return `모든 시전시간 ${effect.value}초 / ${action.duration || "무제한"}초`;
    if (action.type === "add_buff" && effect.mode === "cast_time_percent") return `모든 시전시간 ${effect.value}% / ${action.duration || "무제한"}초`;
    if (action.type === "add_buff" && effect.mode === "heal_absorb") return `다른 시전자 HP 치유 ${effect.value} 흡수 / ${action.duration}초`;
    if (action.type === "add_buff" && effect.mode === "basic_echo") return `기본 공격 추가타 ${effect.value}% / 입힌 피해 ${effect.echoHealPercent}% 자기 치유 / ${action.duration}초`;
    if (action.type === "add_buff" && effect.mode === "damage_recovery") return `${action.duration}초간 실제 받은 피해 저장 / 종료 시 ${effect.value}% HP 회복`;
    if (action.type === "add_buff" && effect.mode === "hp_floor") return `${action.duration}초간 최소 HP ${effect.value} 유지`;
    if (action.type === "add_buff" && effect.mode === "damage_pool") return `스킬 피해 ${effect.value}% 누적 / ${action.duration}초 분배 / ${effect.maxStacks}중첩 시 남은 피해 폭발`;
    if (action.type === "add_buff" && effect.mode === "stealth") return `은신 / 직접 타겟 제외${effect.breakOnAttack ? " / 공격 시 해제" : ""} / ${action.duration || "무제한"}초`;
    if (action.type === "add_buff" && effect.mode === "disguise") return `적 외형 위장 / 직접 타겟 제외 / ${action.duration || "무제한"}초`;
    if (action.type === "add_buff" && effect.mode === "melee_reaction")
      return `근접 피격 반응 / ${getSkillById(effect.reactionSkillId)?.name ?? "반응 스킬 선택 필요"} / ${action.duration || "무제한"}초`;
    if (action.type.startsWith("delete_")) return `${ACTION_TYPE_LABELS[action.type]} / ${effect.dispelCostCategory ? `${EFFECT_CATEGORY_LABELS[effect.dispelCostCategory]} (시전 비용 기준)` : effect.dispelMode === "all" ? "전체" : effect.dispelMode === "category" ? EFFECT_CATEGORY_LABELS[effect.dispelCategory] : effect.dispelMode === "tags" ? (effect.dispelTags ?? []).join(", ") : effect.id} / ${effect.dispelPolarity === "harmful" ? "해로운 효과만" : effect.dispelPolarity === "beneficial" ? "이로운 효과만" : "모든 성격"}`;
    const value = action.type === "add_state" ? STATE_LABELS[effect.state] : effect.mode === "attack_rate_percent" ? `공격속도 ${effect.value>0 ? "+" : ""}${effect.value}%` : effect.mode === "immunity" ? "면역" : effect.mode === "damage_immunity" ? "피해 무시" : effect.mode === "periodic" ? "주기 효과만 적용" : effect.mode === "damage_reflect" ? `실제 피해 ${effect.reflectPercent}% 반사 (${effect.reflectScope === "basic" ? "기본 공격" : effect.reflectScope === "skill" ? "스킬" : "모든 피해"})` : effect.mode === "next_skill_modifier" ? `다음 스킬 시전 ${effect.nextCastTimePercent}% · 비용 ${effect.nextResourceCostPercent}% · 쿨타임 ${effect.nextCooldownPercent}%` : effect.mode === "override" ? `${BUFF_STAT_LABELS[effect.stat]} 최종 ${effect.value}` : effect.mode === "convert" ? `${BUFF_STAT_LABELS[effect.sourceStat]}의 ${effect.value}%를 ${BUFF_STAT_LABELS[effect.stat]}에 전환` : `${BUFF_STAT_LABELS[effect.stat]} ${effect.value}${effect.mode === "percent" ? "%" : ""}`;
    const periodic = effect.periodic?.type === "interrupt" ? ` / ${effect.periodic.interval}초마다 시전 차단` : effect.periodic ? ` / ${effect.periodic.interval}초마다 ${effect.periodic.value} ${effect.periodic.type === "damage" ? `${ACTION_DAMAGE_TYPE_LABELS[effect.periodic.damageType]} 피해` : `${getResourceLabel(effect.periodic.resource)} 회복`}` : "";
    const immune = effect.immunity ? ` / 면역: ${effect.immunity.scope === "state" ? "상태" : effect.immunity.scope === "harmful" ? "해로운 효과" : "상태·버프"}·${EFFECT_CATEGORY_LABELS[effect.immunity.category] ?? "모든 분류"}·${STATE_LABELS[effect.immunity.state] ?? "모든 상태"}` : "";
    return `${ACTION_TYPE_LABELS[action.type]} / ${effect.name} / ${value} / ${action.duration || "무제한"}초 / 최대 ${effect.maxStacks}중첩${effect.uses > 0 ? ` / ${effect.uses}회 사용` : ""}${periodic} / ${EFFECT_CATEGORY_LABELS[effect.category] ?? "일반"}${effect.dispellable === false ? "·해제 불가" : ""}${immune}`;
  }
  const coefficientText = action.coefficients.map(formatCoefficientSummary).join(" + ");
  const rangeText = formatRangeSummary(action) + (isChainAction(action)
    ? ` / 추가 연쇄 ${action.chainCount}회 / 연쇄 거리 ${action.chainRange} / 최대 ${Math.min(action.chainCount + 1, action.maxTargets > 0 ? action.maxTargets : Infinity)}명`
    : action.area > 0 ? ` / 광역 반경 ${action.area} (${action.areaCenter === "self" ? "자신" : "대상"} 중심, ${action.maxTargets > 0 ? `${action.maxTargets}명` : "전체"})` : "");
  if (action.type === "summon_entity") {
    const entity = getEntityById(action.entityId);
    const protection=action.protectOwnerPercent > 0 ? ` / 소환자 피해 ${action.protectOwnerPercent}% 대리` : "";
    const transfer=action.transferStateScope !== "none" ? ` / ${EFFECT_CATEGORY_LABELS[action.transferStateScope] ?? "모든"} 상태이상 이전` : "";
    const inheritance=Object.values(action.inheritStats ?? {}).some(value=>value>0) ? " / 소환자 능력치 계승" : "";
    return `소환 / ${entity?.name ?? "Entity 선택 필요"} ${action.count}체 / ${action.summonCenter === "target" ? `${ACTION_TARGET_LABELS[action.target]} 주변` : "시전자 주변"} / 동시 ${action.limit}체 / 수명 ${action.duration || "무제한"}초${inheritance}${protection}${transfer}`;
  }

  if (action.type === "deal_damage") {
    return `피해 / ${ACTION_TARGET_LABELS[action.target]} / ${ACTION_DAMAGE_TYPE_LABELS[action.damageType]} / ${rangeText} / ${coefficientText}`;
  }
  if (action.type === "heal") {
    return `회복 / ${ACTION_TARGET_LABELS[action.target]} / ${getResourceLabel(action.healResource)} / ${rangeText} / ${coefficientText}`;
  }
  if(action.type === "transform") return `변신 / ${action.transform.name} / ${action.duration || "무제한"}초 / ${action.transform.mode === "percent" ? "%" : "고정값"} 능력치 변경 / 받는 피해 ${action.transform.receivedDamagePercent}%${action.transform.immobile ? " / 이동 불가" : ""}${action.transform.exitHpBelow > 0 ? ` / HP ${action.transform.exitHpBelow}% 이하 자동 해제` : ""}${action.transform.skillIds.length ? ` / 액티브 ${action.transform.skillIds.length}개 교체` : ""}${action.transform.attackSkillId ? " / 기본 공격 교체" : ""}`;
  if(action.type === "copy_skill") return `스킬 복제 / 아군의 ${action.copySourceIndex}번째 액티브 / 내 복제 슬롯 ${action.copySlot}`;
  if(action.type === "command_summon") return `소환수 명령 / ${{hold:"정지",release:"행동 재개",recall:"복귀",dismiss:"소환 해제",relocate:"이동·경로 피해",suspend:"일시 숨김",attack:"공격·주변 치유"}[action.summonCommand]} / ${rangeText}`;
  if(action.type === "revive_ally" && action.temporaryReviveDuration>0) return `아군 임시 부활 ${action.temporaryReviveDuration}초 / HP ${action.reviveHpPercent}% / 개체당 전투 중 1회`;
  if(action.type === "revive_ally") return `아군 부활 / HP ${action.reviveHpPercent}% · MP ${action.reviveMpPercent}% · ST ${action.reviveStPercent}% / 무적 ${action.reviveInvulnerable}초 / ${action.revivePosition === "start" ? "시작" : "사망"} 위치`;
  if(action.type === "deploy_reserve") return `예비대 증원 / 예비대 ${action.reserveIndex}순번 / ${action.duration || "전투 종료까지"}${action.duration ? "초" : ""}`;
  if(action.type === "swap_reserve") return `예비대 교대 / ${ACTION_TARGET_LABELS[action.target]} 퇴장 / 예비대 ${action.reserveIndex}순번 투입${action.duration > 0 ? ` / ${action.duration}초 뒤 복귀` : ""}`;
  if(action.type === "swap_equipment_set") return `장비 세트 교체 / ${ACTION_TARGET_LABELS[action.target]} / 세트 ${action.equipmentSetIndex}`;
  if(action.type === "override_rule") return `규칙 변경 / ${action.ruleOverride.id} / 주는 피해 ${action.ruleOverride.damagePercent}% · 받는 피해 ${action.ruleOverride.receivedDamagePercent}% · 주는 치유 ${action.ruleOverride.healingPercent}% · 받는 치유 ${action.ruleOverride.receivedHealingPercent}% · 비용 ${action.ruleOverride.resourceCostPercent}% · 쿨타임 ${action.ruleOverride.cooldownPercent}%${action.ruleOverride.disableTeamSynergies ? " · 팀 시너지 무효" : ""}${action.ruleOverride.disableEquipmentEffects ? " · 장비 효과 무효" : ""}${action.ruleOverride.disableAllSkills ? " · 모든 스킬 금지" : action.ruleOverride.disabledSkillIds.length ? ` · 스킬 ${action.ruleOverride.disabledSkillIds.length}개 금지` : ""} / ${action.duration || "무제한"}초`;
  if (action.type === "drain_resource") return `자원 감소 / ${ACTION_TARGET_LABELS[action.target]} / ${getResourceLabel(action.drainResource)} / ${rangeText} / ${coefficientText}`;
  if (action.type === "move") {
    const speedText = action.moveType === "Dash" ? ` / 이동속도 +${action.moveSpeed}` : "";
    const placementText = action.moveType === "Teleport" && action.movePlacement === "behind" ? " / 대상 뒤" : "";
    return `이동 / ${ACTION_TARGET_LABELS[action.target]} / ${ACTION_MOVE_TYPE_LABELS[action.moveType]}${placementText} / 이동 거리 ${action.distance}${speedText}`;
  }
  if (action.type === "create_field") {
    const timed=["add_buff","add_state"].includes(action.fieldEffect);
    const effectText=action.fieldEffect === "move" ? `${ACTION_MOVE_TYPE_LABELS[action.fieldMoveType]} ${action.fieldDistance}` : timed ? `${ACTION_TYPE_LABELS[action.fieldEffect]} (${action.effect?.name || action.effect?.id || "효과"}, ${action.fieldEffectDuration || "무제한"}초)` : ACTION_TYPE_LABELS[action.fieldEffect];
    const shapeText=action.fieldShape === "line" ? `선형 폭 ${action.fieldWidth}` : `반경 ${action.fieldRadius}`;
    return `필드 생성 / ${ACTION_TARGET_LABELS[action.target]}에게 ${effectText ?? "오라"} / ${action.fieldCenter === "self" ? "자신" : "대상"} 위치 / ${shapeText} / ${action.fieldInterval}초 간격 / ${action.duration || "무제한"}초 / ${rangeText}${["none","move"].includes(action.fieldEffect) || timed ? "" : ` / ${coefficientText}`}`;
  }
  return `${ACTION_TYPE_LABELS[action.type] ?? action.type} / ${ACTION_TARGET_LABELS[action.target] ?? action.target}`;
}

function getSkillDescription(skill) {
  if (isChoiceSkill(skill)) {
    const labels = normalizeSkillChoice(skill.choice).options.map(option => option.label);
    return String(skill.description ?? "").trim() || `${getSkillSlotLabel(skill.slot)}: ${labels.join(", ")}`;
  }
  if (String(skill.description ?? "").trim()) return skill.description;
  return skill.actions.map(action => {
    const target = ACTION_TARGET_LABELS[action.target] ?? "대상";
    const area = action.area > 0 ? `반경 ${action.area} 범위의 ` : "";
    if (action.type === "deal_damage") return `${area}${target}에게 ${ACTION_DAMAGE_TYPE_LABELS[action.damageType]} 피해를 줍니다.`;
    if (action.type === "heal") return `${area}${target}의 ${getResourceLabel(action.healResource)}를 회복합니다.`;
    if (action.type === "drain_resource") return `${area}${target}의 ${getResourceLabel(action.drainResource)}를 감소시킵니다.`;
    if (action.type === "move") {
      const movement = {Dash:"돌진",Teleport:"순간이동",Knockback:"넉백",Pull:"끌어오기",Push:"밀치기"}[action.moveType] ?? "이동";
      return `${target}에게 ${movement} 효과를 적용합니다.`;
    }
    if(action.type === "transform") return `${action.transform.name}(으)로 ${action.duration || "전투 종료까지"}${action.duration ? "초 동안" : ""} 변신합니다.`;
    if (action.type === "summon_entity") return `${action.summonCenter === "target" ? target : "자신"} 주변에 ${getEntityById(action.entityId)?.name ?? "Entity"} ${action.count}체를 소환합니다.`;
    if (action.type === "create_field") return `${action.fieldCenter === "self" ? "자신" : target} 위치에 반경 ${action.fieldRadius}의 ${action.fieldEffect === "move" ? ACTION_MOVE_TYPE_LABELS[action.fieldMoveType] : ACTION_TYPE_LABELS[action.fieldEffect]} 필드를 생성합니다.`;
    if (action.type === "copy_skill") return `아군의 ${action.copySourceIndex}번째 액티브 스킬을 복제 슬롯 ${action.copySlot}에 복제합니다.`;
    if (action.type === "command_summon") return `내 소환수에게 ${{hold:"정지",release:"행동 재개",recall:"소환자 위치 복귀",dismiss:"소환 해제",relocate:"이동·경로 피해",suspend:"일시 숨김",attack:"공격·주변 치유"}[action.summonCommand]} 명령을 내립니다.`;
    if (action.type === "revive_ally") return `쓰러진 ${target}을 최대 HP ${action.reviveHpPercent}%로 부활시킵니다.`;
    if (action.type === "deploy_reserve") return `예비대 ${action.reserveIndex}순번을 ${action.duration || "전투 종료까지"}${action.duration ? "초 동안" : ""} 추가 투입합니다.`;
    if (action.type === "swap_reserve") return `${target}을 대기시키고 예비대 ${action.reserveIndex}순번을 투입${action.duration > 0 ? `한 뒤 ${action.duration}초 후 복귀시킵니다` : "합니다"}.`;
    if (action.type === "swap_equipment_set") return `${target}의 장비를 세트 ${action.equipmentSetIndex}(으)로 교체합니다.`;
    if (action.type === "override_rule") return `${target}에게 ${action.ruleOverride.id} 규칙을 ${action.duration || "전투 종료까지"}${action.duration ? "초 동안" : ""} 적용합니다${action.ruleOverride.disableAllSkills ? " (모든 스킬 금지)" : action.ruleOverride.disabledSkillIds.length ? ` (${action.ruleOverride.disabledSkillIds.length}개 스킬 금지)` : ""}.`;
    if (TIMED_EFFECT_ACTIONS.includes(action.type) && isSkillActionSupported(action)) return `${target}: ${formatActionSummary(action)}.`;
    return `${ACTION_TYPE_LABELS[action.type] ?? action.type} 효과입니다.`;
  }).join(" ");
}

function summarizeSkillDescription(skill) {
  const description = getSkillDescription(skill).replace(/\s+/g, " ").trim();
  return description.length > 120 ? description.slice(0, 120) + "…" : description;
}

async function saveSkillFromForm(event) {
  if (skillModalEl.classList.contains("skill-number-only")) return saveSkillNumberEditor(event);
  event?.preventDefault?.();
  logWarn("skill", "스킬 저장 버튼 동작이 시작되었습니다.", JSON.stringify({
    eventType: event?.type ?? "manual",
    skillName: skillNameEl?.value ?? "",
    actionRows: skillActionsEl?.querySelectorAll(".skill-action-row").length ?? 0,
    resourceCostRows: skillResourceCostsEl?.querySelectorAll(".skill-resource-cost-row").length ?? 0
  }, null, 2));

  let editIndex = "";
  let skill = null;

  try {
    editIndex = skillEditIndexEl.value;
    const previous = editIndex !== "" ? skillsJson[Number(editIndex)] : null;
    const executionRules=normalizeSkillExecutionRules(JSON.parse(document.getElementById("skillExecutionRules").value || "{}"));
    const choiceType = isChoiceSkill(skillSlotEl.value);
    const actions = previous?.independentAttackSkillId || isShieldGuard(previous?.id) || previous?.specialEquipment || choiceType || executionRules.revivalOnly || skillSlotEl.value === "optional" || (skillSlotEl.value === "passive" && (document.getElementById("skillPassiveLethalTransformation").value.trim() || document.getElementById("skillPassiveRevival").value.trim())) ? [] : readSkillActionsFromForm();
    const resourceCosts = readSkillResourceCostsFromForm();
    skill = {
      id: previous?.id ?? `skill_${Date.now()}`,
      name: skillNameEl.value.trim(),
      className: skillClassNameEl.value.trim(),
      icon: getRecordImageSelection('skills'),
      description: skillDescriptionEl.value.trim(),
      slot: normalizeSkillSlot(skillSlotEl.value),
      ...(previous?.independentAttackSkillId ? {independentAttackSkillId:previous.independentAttackSkillId} : {}),
      ...executionRules,
      cooldown: normalizeSkillCooldown(skillCooldownEl.value),
      castTime: normalizeSkillCastTime(skillCastTimeEl.value),
      castReceivedDamagePercent:Math.max(0,Number(skillCastReceivedDamagePercentEl.value) || 0),
      channel:readSkillChannelForm(),
      ...(document.getElementById("skillSummonCostCount").value>0 ? {summonCost:normalizeSummonCost({entityId:document.getElementById("skillSummonCostEntity").value,choiceSkillId:document.getElementById("skillSummonCostChoice").value,count:document.getElementById("skillSummonCostCount").value})} : {}),
      ...(skillSlotEl.value === "passive" ? {passiveTrigger:readPassiveTriggerForm()} : {}),
      ...(skillSlotEl.value === "optional" ? {selectionModifier:normalizeSelectionModifier(JSON.parse(document.getElementById("skillOptionalModifier").value || "{}"))} : previous?.selectionModifier ? {selectionModifier:previous.selectionModifier} : {}),
      ...(previous?.specialEquipment ? {specialEquipment:previous.specialEquipment} : {}),
      ...(previous?.internal ? {internal:true} : {}),
      ...(previous?.settleOwnedDots ? {settleOwnedDots:true} : {}),
      ...(previous?.hpCeilingPercent>0 ? {hpCeilingPercent:previous.hpCeilingPercent} : {}),
      ...(previous?.choiceScope ? {choiceScope:previous.choiceScope} : {}),
      ...(previous?.tabooChoice ? {tabooChoice:true} : {}),
      ...(previous?.tabooRule ? {tabooRule:previous.tabooRule} : {}),
      ...(previous?.tabooRole ? {tabooRole:previous.tabooRole} : {}),
      ...(previous?.soulRole ? {soulRole:previous.soulRole} : {}),
      ...(previous?.spellbladeHarmony ? {spellbladeHarmony:true} : {}),
      ...(previous?.passiveConversions ? {passiveConversions:previous.passiveConversions} : {}),
      ...(choiceType ? {choice:readSkillChoiceForm(!executionRules.copyChoice)} : {}),
      ...(previous?.combo ? {combo:{...previous.combo,stepCooldown:normalizeSkillCooldown(skillComboCooldownEl.value ?? 0.5)}} : {}),
      resourceCosts: isShieldGuard(previous?.id) ? [] : resourceCosts,
      actions
    };

    logWarn("skill", "스킬 저장 폼을 읽었습니다.", JSON.stringify({
      editIndex,
      id: skill.id,
      name: skill.name,
      slot: skill.slot,
      cooldown: skill.cooldown,
      resourceCosts: skill.resourceCosts,
      actionTypes: skill.actions.map(action => action.type)
    }, null, 2));
  } catch (error) {
    logError("skill", "스킬 저장 폼을 읽는 중 실패했습니다.", error);
    alert(`스킬 입력값을 확인해주세요: ${error.message}`);
    return;
  }

  const conditionalPassive=skill.slot === "passive" && (skill.specialEquipment || skill.selectionModifier || skill.weaponControl || skill.independentAttackSkillId || skill.basicAttackSkillId || skill.singleTargetMark || skill.basicAttackCycle || skill.instantCastHpPerTenth>0 || normalizePassiveTrigger(skill.passiveTrigger)?.damageMultiplierPercent != null || Boolean(skill.passiveTrigger?.lethalTransformation) || Boolean(skill.passiveTrigger?.revival));
  if (!skill.name || (!isChoiceSkill(skill) && !conditionalPassive && !isShieldGuard(skill.id) && !skill.revivalOnly && skill.slot !== "optional" && !skill.actions.length)) {
    logError("skill", "스킬 저장 검증에 실패했습니다.", JSON.stringify({
      hasName: Boolean(skill.name),
      actionCount: skill.actions.length
    }, null, 2));
    alert("스킬 이름과 액션을 입력하세요.");
    return;
  }

  if (skill.actions.some(action => action.type === 'summon_entity' && !getEntityById(action.entityId))) {
    alert('모든 소환 액션에 Entity를 선택하세요.');
    return;
  }
  if (skill.actions.some(action => action.coefficients?.some(coefficient => ["sourceEffectIdStacks","targetEffectIdStacks","alliedEffectMagic"].includes(coefficient.field) && !coefficient.effectId))) {
    alert("특정 효과 ID 중첩 계수에 효과 ID를 입력하세요.");
    return;
  }
  if (skill.actions.some(action => action.coefficients?.some(coefficient => coefficient.field === "targetEffectTagStacks" && !coefficient.effectTag))) {
    alert("특정 효과 태그 중첩 계수에 효과 태그를 입력하세요.");
    return;
  }
  if (!isSkillChannelConfigured(skill)) {
    alert("채널링의 적용 간격은 0보다 큰 값으로 설정하세요.");return;
  }
  if (skill.slot === "passive" && !conditionalPassive && !isPassiveTriggerConfigured(skill)) {
    alert("패시브의 발동 조건과 0~100 사이의 발동 확률을 설정하세요.");
    return;
  }
  if (!isSkillExecutable(skill)) {
    alert(`미지원 액션을 지원 액션으로 변경하거나 삭제하세요: ${getUnsupportedActionNames(skill).join(", ")}`);
    return;
  }

  const skillsBeforeSave = skillsJson.slice();
  if (editIndex !== "") {
    skillsJson[Number(editIndex)] = skill;
  } else {
    skillsJson.push(skill);
  }
  invalidateSkillIdIndex();

  try {
    await saveSkillJson();
    logWarn("skill", "스킬 저장 데이터 반영이 완료되었습니다.", JSON.stringify({
      id: skill.id,
      name: skill.name,
      totalSkills: skillsJson.length
    }, null, 2));
  } catch (error) {
    logError("skill", "스킬 저장 요청이 실패했습니다.", error);
    skillsJson = skillsBeforeSave;
    alert("스킬 데이터를 저장하지 못했습니다. 로그를 확인하세요.");
    return;
  }

  try {
    renderSkillPage();
    renderItemPage();
    skillFormInitialState = captureSkillFormState();
    closeSkillModal(true);
  } catch (error) {
    logError("skill", "스킬은 저장됐지만 화면 갱신 중 실패했습니다.", error);
    alert("스킬은 저장됐지만 화면 갱신 중 문제가 발생했습니다. 로그를 확인하세요.");
  }
}

async function deleteSkillFromModal() {
  const index = Number(skillEditIndexEl.value);
  const skill = skillsJson[index];
  if (!skill || isDefaultSkill(skill.id)) return;
  const choiceUsers = skillsJson.filter(candidate => isChoiceSkill(candidate)
    && normalizeSkillChoice(candidate.choice).options.some(option => option.skillId === skill.id));
  if (choiceUsers.length) {
    alert(`이 스킬은 선택 스킬 ${choiceUsers.length}개에서 사용 중입니다.\n\n${choiceUsers.map(candidate => `- ${candidate.name}`).join("\n")}`);
    return;
  }
  const barrierUsers=skillsJson.filter(candidate=>candidate.id !== skill.id && candidate.actions?.some(action=>action.effect?.breakSkillId === skill.id));
  if (barrierUsers.length) {alert(`이 스킬은 보호막 파괴 반응으로 사용 중입니다: ${barrierUsers.map(candidate=>candidate.name).join(", ")}`);return;}
  const attackUsers=skillsJson.filter(candidate=>candidate.id !== skill.id && [candidate.basicAttackSkillId,candidate.independentAttackSkillId,candidate.barrageSkillId].includes(skill.id));
  if (attackUsers.length) {alert(`이 스킬은 기본 공격 또는 포격에서 사용 중입니다: ${attackUsers.map(candidate=>candidate.name).join(", ")}`);return;}
  const entityUsers=(entitiesJson ?? []).filter(entity=>entity.attackSkillId === skill.id);
  if (entityUsers.length) {
    alert(`이 스킬은 Entity ${entityUsers.length}개의 기본 공격으로 사용 중입니다.\n\n${entityUsers.map(entity=>`- ${entity.name}`).join("\n")}`);
    return;
  }
  if (skill.actions.some(action => action.coefficients?.some(coefficient => coefficient.field === "customResourceCurrent" && !coefficient.resourceId))) {
    alert("커스텀 자원 현재값 계수의 자원 ID를 입력하세요.");
    return;
  }
  if (!confirm(`'${skill.name}' 스킬을 삭제할까요?`)) return;
  const skillsBeforeDelete = skillsJson.slice();
  const itemSkillIdsBeforeDelete = itemsJson.map(item => item.attackSkillId);
  const characterSkillIdsBeforeDelete = characterJson.map(character => Array.isArray(character.skillIds) ? [...character.skillIds] : character.skillIds);
  const monsterSkillIdsBeforeDelete = monsterJson.map(monster => Array.isArray(monster.skillIds) ? [...monster.skillIds] : monster.skillIds);
  const deletedIds = [skill.id];
  skillsJson.splice(index, 1);
  invalidateSkillIdIndex();
  itemsJson.forEach(item => {
    if (deletedIds.includes(item.attackSkillId)) {
      item.attackSkillId = "";
    }
  });
  characterJson.forEach(character => {
    if (Array.isArray(character.skillIds)) {
      character.skillIds = character.skillIds.filter(skillId => !deletedIds.includes(skillId));
    }
  });
  monsterJson.forEach(monster => {
    monster.skillIds = (monster.skillIds ?? []).filter(id => !deletedIds.includes(id));
  });

  try {
    await saveSkillJson();
    if (typeof saveCharacterJson === "function") {
      await saveCharacterJson();
    }
    await saveItemJson();
    await saveMonsterJson();
    renderSkillPage();
    renderItemPage();
    closeSkillModal(true);
  } catch (error) {
    skillsJson = skillsBeforeDelete;
    itemsJson.forEach((item, itemIndex) => { item.attackSkillId = itemSkillIdsBeforeDelete[itemIndex]; });
    characterJson.forEach((character, characterIndex) => { character.skillIds = characterSkillIdsBeforeDelete[characterIndex]; });
    monsterJson.forEach((monster, monsterIndex) => { monster.skillIds = monsterSkillIdsBeforeDelete[monsterIndex]; });
    logError("skill", "스킬 삭제 처리 중 실패했습니다.", error);
    alert("스킬 데이터를 삭제하지 못했습니다.");
  }
}

function getBasicAttackReplacement(unit) {
  const passive=(unit?.skillIds ?? []).map(getSkillById).find(skill=>skill?.slot === "passive" && skill.basicAttackSkillId && !isUnitSkillDisabled(unit,skill));
  const skill=passive && getSkillById(passive.basicAttackSkillId);
  return skill && !isUnitSkillDisabled(unit,skill) ? getRuntimeSelectionSkill(unit,getRuntimeItemSkill(unit,skill)) : null;
}

function getShieldDefense(unit) {
  return Math.max(0,Number(unit?.shieldDefense) || 0);
}

// Resolve only the weapon profile, not active spells, transformed attacks or healing.
function getEffectiveWeaponAttack(unit, weapon = unit) {
  const id = weapon?.attackSkillId;
  if (id !== DEFAULT_MAGIC_ATTACK_SKILL_ID && weapon?.attackType !== "magic") return weapon;
  if (id && id !== DEFAULT_MAGIC_ATTACK_SKILL_ID) {
    const assigned = getSkillById(id);
    if (assigned?.slot !== "basic" || !assigned.actions.some(action => action.type === "deal_damage" && action.damageType === "magic")) return weapon;
  }
  if (!getUnitPassiveConversions(unit)?.magicWeaponToPhysical) return weapon;
  return {attackType:"physical",attackSkillId:DEFAULT_ATTACK_SKILL_ID};
}

function getUnitSkill(unit, fallbackSkillId = DEFAULT_ATTACK_SKILL_ID) {
  if (fallbackSkillId === DEFAULT_ATTACK_SKILL_ID) {const replacement=getBasicAttackReplacement(unit);if (replacement) return replacement;}
  const transform=(unit?.activeEffects ?? []).find(effect=>effect.kind === "transform");
  const assigned = getSkillById(transform?.attackSkillId || getEffectiveWeaponAttack(unit)?.attackSkillId);
  if (isSkillExecutable(assigned) && assigned.slot !== "passive" && !isUnitSkillDisabled(unit,assigned)) return getRuntimeItemSkill(unit, assigned);
  if (fallbackSkillId === DEFAULT_ATTACK_SKILL_ID) {
    return isUnitSkillDisabled(unit,DEFAULT_ATTACK_SKILL_ID) ? null : getRuntimeItemSkill(unit, createDefaultAttackSkillForUnit(unit));
  }
  if (isUnitSkillDisabled(unit,fallbackSkillId)) return null;
  const fallback = getSkillById(fallbackSkillId);
  return getRuntimeItemSkill(unit, (isSkillExecutable(fallback) && !isUnitSkillDisabled(unit,fallback) ? fallback : null)
    ?? createDefaultSkillJson().find(skill => skill.id === fallbackSkillId)
    ?? createDefaultSkillJson()[0]);
}

function getLivingOwnedSummons(source, entityId = "") {
  return [...playerSquad,...enemySquad].filter(unit => unit.alive && unit.isSummon && unit.summoner === source
    && !(unit.suspendedTicks>0)
    && (!entityId || unit.entityId === entityId));
}

function meetsOwnedSummonCondition(source, action, ownedEntityIds = null) {
  if (action.ownedSummonCondition === "any" || !action.ownedSummonEntityId) return true;
  const alive = ownedEntityIds ? ownedEntityIds.has(action.ownedSummonEntityId)
    : getLivingOwnedSummons(source,action.ownedSummonEntityId).length > 0;
  return action.ownedSummonCondition === "alive" ? alive : !alive;
}

function resolveSkillActionTarget(source, action, preferredTarget = null, skill = null, requirePreferred = false) {
  if (!source?.alive || !isSkillActionSupported(action) || !meetsOwnedSummonCondition(source,action)) return null;
  if ((skill?.killChain || skill?.lockExecutionTarget) && preferredTarget) requirePreferred=true;
  if (action.type === "command_summon" && COMPANION_COMMAND_LABELS[action.summonCommand]) return resolveCompanionCommandTarget(source,action,preferredTarget,skill);
  if (["install_runes","advance_runes","pulse_runes"].includes(action.type)) return source;
  if (action.originEntityId && !action._origin) {
    const origins=getCommandOrigins(source,action.originEntityId);
    if (!origins.length) return null;
    if (action.type === "create_field" || action.battlefieldArea || (action.type === "command_summon" && action.summonCommand === "suspend")) return source;
    return origins.map(origin=>resolveSkillActionTarget(source,{...action,_origin:origin},preferredTarget,skill,requirePreferred)).find(Boolean) ?? null;
  }
  if (action.battlefieldArea && action.target === "summon") return getLivingOwnedSummons(source).length ? source : null;
  const forcedMovement = action.type === "move" && (action.moveToRear || ["Knockback","Pull","Push"].includes(action.moveType));
  if (action.type === "move" && !forcedMovement && (hasBattleState(source,"stun") || hasBattleState(source,"root"))) return null;
  if (action.type === "summon_entity") {
    if (!canSummonBattleUnit(source,action,skill)) return null;
    if (action.summonCenter !== "target") return isActionTargetEligible(source,source,action,skill) ? source : null;
    const ownSquad=source.side === "enemy" ? enemySquad : playerSquad;
    const squad=action.target === "enemy" ? (source.side === "enemy" ? playerSquad : enemySquad) : action.target === "summon" ? ownSquad.filter(unit=>unit.isSummon && unit.summoner===source) : ownSquad;
    const minimum=getActionMinimumRangePixels(action),maximum=getActionRangePixels(source,action);
    const candidates=(action.target === "self" ? [source] : squad).filter(unit=>unit.alive && (action.target !== "ally" || unit !== source) && canDirectlyTarget(source,unit) && isActionTargetEligible(source,unit,action,skill)
      && distance(source,unit)>=minimum && distance(source,unit)<=maximum).sort((a,b)=>distance(source,a)-distance(source,b));
    return candidates.includes(preferredTarget) ? preferredTarget : candidates[0] ?? null;
  }
  if (action.type === "copy_skill") return getCopySkillCandidate(source, action, preferredTarget);
  if (action.type === "deploy_reserve") return getReserveCandidates(source)[Math.max(1,Number(action.reserveIndex)||1)-1] ? source : null;
  if (action.type === "revive_ally") {
    const squad=source.side === "enemy" ? enemySquad : playerSquad;
    const range=getActionRangePixels(source,action),minimumRange=getActionMinimumRangePixels(action);
    const candidates=squad.filter(unit=>!unit.alive && !unit.isSummon && !unit.isWaiting && !unit.isReserve && unit.hp <= 0 && !(action.temporaryReviveDuration>0 && unit.temporaryReviveUsed)
      && distance(source,unit) >= minimumRange && distance(source,unit) <= range).sort((a,b)=>distance(source,a)-distance(source,b));
    return candidates.includes(preferredTarget) ? preferredTarget : candidates[0] ?? null;
  }
  if (action.type === "swap_reserve") return getReserveSwapTarget(source, action, preferredTarget);
  const ownSquad = source.side === "enemy" ? enemySquad : playerSquad;
  const otherSquad = source.side === "enemy" ? playerSquad : enemySquad;
  if (action.area>0 && preferredTarget?.alive && hasEvasiveConcealment(preferredTarget) && isActionTargetEligible(source,preferredTarget,action,skill)
    && distance(source,preferredTarget)<=getActionRangePixels(source,action)) return preferredTarget;
  const selfArea = !isChainAction(action) && action.area > 0 && (action.areaCenter === "self" || action.target === "self") && supportsActionArea(action.type);
  const domainField=skill?.id === "skill_class_spellblade_ranged" && action.type === "create_field" && action.fieldCenter === "self";
  const range = domainField ? action.fieldRadius*ATTACK_RANGE_UNIT : selfArea ? action.area * ATTACK_RANGE_UNIT : getActionRangePixels(source, action);
  const pool = action.target === "self" && !selfArea ? [source] : action.target === "enemy" ? otherSquad
    : action.target === "summon" ? ownSquad.filter(unit=>unit.isSummon && unit.summoner===source
      && (!action.targetSummonEntityId || unit.entityId === action.targetSummonEntityId)) : ownSquad;
  const minimumRange = getActionMinimumRangePixels(action);
  let candidates = pool.filter(unit => {
    if (!unit.alive) return false;
    if (skill?.slot === "active" && Number(skill.cooldown) === 0 && action.type === "transform"
      && (unit.activeEffects ?? []).some(effect=>effect.kind === "transform" && effect.id === action.transform?.id)) return false;
    if (skill?.slot === "active" && Number(skill.cooldown) === 0 && action.type === "add_buff"
      && (unit.activeEffects ?? []).some(effect=>effect.kind === "buff" && effect.id === action.effect?.id
        && (effect.remainingTicks === null || effect.remainingTicks > 0))) return false;
    if ((!selfArea && !canDirectlyTarget(source,unit)) || !isActionTargetEligible(source,unit,action,skill)) return false;
    const targetDistance = distance(action._origin ?? source, unit);
    return targetDistance >= minimumRange && targetDistance <= range+(selfArea ? 0 : getUnitSizeRangeBonus(source,unit));
  });
  if (action.type === "swap_equipment_set") {
    const setIndex=Math.max(0,Math.min(2,Math.floor(Number(action.equipmentSetIndex)||1)-1));
    candidates=candidates.filter(unit=>!unit.isSummon && unit.equipmentLoadouts?.[setIndex]);
  }
  const resource = action.type === "heal" ? getResourceField(action.healResource ?? "HP") : null;
  const drainedResource = action.type === "drain_resource" ? getResourceField(action.drainResource ?? "MP") : null;
  if (action.type.startsWith("delete_")) {
    candidates = candidates.filter(unit => unit.activeEffects?.some(effect => matchesEffectDispel(effect,action)));
  }
  if (resource && normalizeResourceReference(action.healResource) !== "BP") {
    candidates = candidates.filter(unit => getUnitResourceState(unit, action.healResource)
      && (getUnitResourceCurrent(unit, action.healResource) < getUnitResourceMax(unit, action.healResource) || getFullResourceAlternative(unit,action)));
    candidates.sort((a, b) => getUnitResourceCurrent(a, action.healResource) / Math.max(1, getUnitResourceMax(a, action.healResource)) - getUnitResourceCurrent(b, action.healResource) / Math.max(1, getUnitResourceMax(b, action.healResource)) || distance(source, a) - distance(source, b));
  } else {
    if (drainedResource) candidates = candidates.filter(unit => getUnitResourceCurrent(unit, action.drainResource) > 0);
    if (candidates.includes(preferredTarget)) return preferredTarget;
    if (requirePreferred || candidates.length < 2) return requirePreferred ? null : candidates[0] ?? null;
    // Stable nearest: keep the first candidate on equal distances.
    let nearest=candidates[0], best=distance(source,nearest);
    for (let i=1;i<candidates.length;i++) {
      const d=distance(source,candidates[i]);
      if (d<best) { nearest=candidates[i]; best=d; }
    }
    return nearest;
  }
  return candidates.includes(preferredTarget) ? preferredTarget : requirePreferred ? null : candidates[0] ?? null;
}

function getCoefficientBaseValue(coefficient, source, target = null, execution = null) {
  if (coefficient.field === "previousBarrierCreated") return execution?.previousBarrierCreated ?? 0;
  if (coefficient.field === "maxHp") return Number(source.maxHp) || 0;
  if (coefficient.field === "missingHp") return Math.max(0,(Number(source.maxHp) || 0)-(Number(source.hp) || 0));
  if (coefficient.field === "shieldDefense") return getShieldDefense(source);
  if (coefficient.field === "storedDamage") return source.damageStorage?.amount || 0;
  if (coefficient.field === "ownerMagic") return Number((source.summoner ?? source.owner)?.magic) || 0;
  if (coefficient.field === "missingMp") return Math.max(0,(Number(source.maxMp) || 0)-(Number(source.mp) || 0));
  if (coefficient.field === "triggerMpSpent") return execution?.triggerMpSpent ?? 0;
  if (coefficient.field === "previousMoveDistance") return execution?.previousMoveDistance ?? 0;
  if (coefficient.field === "magicPerMovedMeter") return (Number(source.magic) || 0)*(execution?.previousMoveDistance ?? 0);
  if (coefficient.field === "actualDamageTotal") return source.actualDamageTotal ?? 0;
  if (coefficient.field === "moveDistanceTotal") return source.moveDistanceTotal ?? 0;
  if (coefficient.field === "targetEffectStacks") return (target?.activeEffects ?? []).reduce((sum, effect) => sum + (effect.stacks || 0), 0);
  if (coefficient.field === "sourceEffectIdStacks") return (source?.activeEffects ?? []).filter(effect=>effect.id === coefficient.effectId).reduce((sum,effect)=>sum+(effect.stacks || 0),0);
  if (coefficient.field === "targetEffectIdStacks") return (target?.activeEffects ?? []).filter(effect => effect.id === coefficient.effectId).reduce((sum, effect) => sum + (effect.stacks || 0), 0);
  if (coefficient.field === "targetEffectTagStacks") return (target?.activeEffects ?? []).filter(effect => effect.polarity === "harmful" && effect.tags?.includes(coefficient.effectTag)).reduce((sum, effect) => sum + (effect.stacks || 0), 0);
  if (coefficient.field === "alliedEffectMagic") return (Number(source.magic)||0)*getSummonSquad(source).filter(unit=>unit.alive && (unit.activeEffects ?? []).some(effect=>effect.id === coefficient.effectId && effect.casterId === source.effectCasterId)).length;
  if (coefficient.field === "ownedSummonCount") return [...playerSquad, ...enemySquad].filter(unit => unit.alive && unit.isSummon && unit.summoner === source).length;
  if (coefficient.field === "targetMaxHp") return Number(target?.maxHp) || 0;
  if (coefficient.field === "triggerActualDamage") return execution?.triggerActualDamage ?? 0;
  if (coefficient.field === "triggerActualAmount") return execution?.triggerActualAmount ?? 0;
  if (coefficient.field === "customResourceCurrent") return getUnitResourceCurrent(source, `${CUSTOM_RESOURCE_PREFIX}${coefficient.resourceId}`);
  if (coefficient.field === "previousActualDamage") return execution?.previousActualDamage ?? 0;
  if (coefficient.field === "executionActualDamage") return execution?.actualDamage ?? 0;
  if (coefficient.field === "previousActualHealing") return execution?.previousActualHealing ?? 0;
  if (coefficient.field === "executionActualHealing") return execution?.actualHealing ?? 0;
  if (coefficient.field === "previousResourceDrained") return execution?.previousResourceDrained ?? 0;
  if (coefficient.field === "executionResourceDrained") return execution?.resourceDrained ?? 0;
  if (coefficient.field === "resourceSpentTotal") return execution?.resourceSpent?.total ?? 0;
  if (coefficient.field === "hpResourceSpent") return execution?.resourceSpent?.HP ?? 0;
  if (coefficient.field === "mpResourceSpent") return execution?.resourceSpent?.MP ?? 0;
  if (coefficient.field === "stResourceSpent") return execution?.resourceSpent?.ST ?? 0;
  if (coefficient.field === "bpResourceSpent") return execution?.resourceSpent?.BP ?? 0;
  if (["hp", "mp", "st", "bp", "atk", "magic", "defense", "resistance"].includes(coefficient.field)) {
    return Number(source[coefficient.field]) || 0;
  }
  return Number(source.attributes?.[coefficient.field]) || 0;
}

function getCoefficientValue(coefficient, source, target = null, execution = null) {
  if (coefficient.type === "fixed") {
    return Number(coefficient.value) || 0;
  }

  const baseValue = getCoefficientBaseValue(coefficient, source, target, execution);
  const inputValue = Number(coefficient.value) || 0;
  if (coefficient.field === "targetEffectTagStacks") {
    const sourceBase=Number(source[coefficient.stackSourceField ?? "magic"]) || 0;
    return baseValue * (coefficient.calc === "percent" ? sourceBase * inputValue / 100 : inputValue);
  }
  return coefficient.calc === "percent" ? baseValue * inputValue / 100 : baseValue + inputValue;
}

function getActionCoefficientValue(action, source, target = null, execution = null) {
  return action.coefficients.reduce((total, coefficient) => total + getCoefficientValue(coefficient, source, target, execution), 0);
}

function getRuntimeModifierSuppression(unit) {
  return (unit.runtimeRuleOverrides ?? []).reduce((state, rule) => state
    | (rule.disableEquipmentEffects ? 1 : 0) | (rule.disableTeamSynergies ? 2 : 0), 0);
}

function inferSkillClassName(skill) {
  const explicit = String(skill?.className ?? "").trim();
  if (explicit) return explicit;
  if (isDefaultSkill(skill?.id)) return "공용/아이템";
  const separator = String(skill?.name ?? "").indexOf("·");
  return separator > 0 ? String(skill.name).slice(0, separator).trim() : "";
}

function getSkillClassNames() {
  return [...new Set([
    ...(Array.isArray(characterJson) ? characterJson.map(character => String(character.name ?? "").trim()) : []),
    ...skillsJson.map(inferSkillClassName)
  ].filter(Boolean))].sort((left, right) => left.localeCompare(right, "ko"));
}

function getAssignableSkillClassNames() {
  return [...new Set([
    "공용",
    ...(Array.isArray(characterJson) ? characterJson.map(character => String(character.name ?? "").trim()) : [])
  ].filter(Boolean))].sort((left, right) => left.localeCompare(right, "ko"));
}

function getSkillShortName(skill) {
  const className = inferSkillClassName(skill);
  let name = String(skill?.name ?? "").trim();
  if (className && name.startsWith(`${className} ·`)) name = name.slice(name.indexOf("·") + 1).trim();
  return name.replace(/\s*\(기본형\)\s*$/, "");
}

function getSkillsForClass(className) {
  const normalized = String(className ?? "").trim();
  return skillsJson.filter(skill => !isDefaultSkill(skill.id) && inferSkillClassName(skill) === normalized && !skill.internal && isSkillExecutable(skill));
}

function applyBattleEquipmentLoadout(target,loadout,index) {
  updateAttributeBuffs(target,true);
  restorePassiveStatConversion(target);
  restorePassiveResourceConversion(target);
  const disabled=(target.runtimeRuleOverrides ?? []).some(rule=>rule.disableEquipmentEffects);
  const synergyDisabled=(target.runtimeRuleOverrides ?? []).some(rule=>rule.disableTeamSynergies);
  const selected=synergyDisabled && loadout.withoutSynergy ? loadout.withoutSynergy : loadout;
  const applied=disabled && selected.withoutEquipment ? selected.withoutEquipment : selected;
  const current={hp:target.hp,mp:target.mp,st:target.st,bp:target.bp};
  const combatStats=["atk","magic","speed","attackSpeed","castSpeed","defense","resistance","attackRange","shieldDefense"];
  for (const stat of combatStats) {
    target[stat]=applied[stat];
    if (target.effectBaseStats?.[stat]) {
      target.effectBaseStats[stat].original=applied[stat];
      target.effectBaseStats[stat].value=applied[stat];
    }
  }
  for (const stat of ["maxHp","maxMp","maxSt"]) if (target.effectBaseStats?.[stat]) target.effectBaseStats[stat]={original:applied[stat],value:applied[stat]};
  target.maxHp=applied.maxHp;target.maxMp=applied.maxMp;target.maxSt=applied.maxSt;target.baseBp=applied.baseBp;target.maxBp=applied.baseBp;
  target.hp=Math.min(current.hp,target.maxHp);target.mp=Math.min(current.mp,target.maxMp);target.st=Math.min(current.st,target.maxSt);target.bp=Math.min(current.bp,target.maxBp);
  target.attackType=applied.attackType;target.attackSkillId=applied.attackSkillId;
  target.shieldDefense=Number(applied.shieldDefense) || 0;
  target.armorCategory=applied.armorCategory ?? "";
  if (applied.attributes) target.attributes=structuredClone(applied.attributes);
  target.specialSkillId=applied.specialSkillId || "";
  target.itemSkillModifiers=structuredClone(applied.itemSkillModifiers ?? []);
  target.weaponAttacks=structuredClone(applied.weaponAttacks ?? []);
  target.sameTargetWeaponPenaltyPercent=applied.sameTargetWeaponPenaltyPercent;
  target.weaponAttackStates=target.weaponAttacks.map(weapon=>({weapon,cooldown:getAttackCooldown(target),castTimer:0,target:null,focusTarget:null}));
  target.activeEquipmentSet=index;
  applyPassiveResourceConversion(target);
  recalculateBattleBuffs(target);
  target.hp=Math.min(current.hp,target.maxHp);
}

function refreshBattleEquipmentRuleState(target) {
  const index=Math.max(0,Math.min(2,Number(target?.activeEquipmentSet)||0));
  const robotIndex=typeof ROBOT_MODES !== "undefined" ? ROBOT_MODES.findIndex(mode=>mode.id===target?.robotState?.mode) : -1;
  const loadout=target?.robotLoadouts?.[robotIndex] ?? target?.equipmentLoadouts?.[index];
  if (loadout) applyBattleEquipmentLoadout(target,loadout,index);
}

function swapBattleEquipmentSet(source,target,action,skill=null) {
  if (!target?.alive || target.isSummon) return false;
  const index=Math.max(0,Math.min(2,Math.floor(Number(action.equipmentSetIndex)||1)-1));
  const loadout=target.equipmentLoadouts?.[index];
  if (!loadout) {
    return false;
  }
  applyBattleEquipmentLoadout(target,loadout,index);
  publishBattleEvents([{type:"equipment_set_swap",source,target,skill,reason:loadout.name}]);
  return true;
}

function createSkillExecutionContext(resourceSpent = null, triggerEvent = null) {
  return {previousBarrierCreated:0,previousActualDamage:0,actualDamage:0,previousActualHealing:0,actualHealing:0,previousResourceDrained:0,resourceDrained:0,
    triggerActualDamage:Math.max(0,Number(triggerEvent?.amount) || 0),triggerActualAmount:Math.max(0,Number(triggerEvent?.amount) || 0),
    triggerMpSpent:Math.max(0,Number(triggerEvent?.resourceSpent?.MP) || 0),previousMoveDistance:0,
    resourceSpent:resourceSpent ?? {total:0,HP:0,MP:0,ST:0,BP:0}};
}

function skillUsesExecutionResults(skill) {
  if (skill.actions.some(action=>action.exhaustionBonusPercent>0 || action.type === "summon_entity" || action.effect?.refundMpOnExpire)) return true;
  if (skill.actions.some(action=>action.bowlingPercent>0 || action.type === "advance_runes" || action.requirePreviousDamage || action.requireExecutionHpHealing || action.distanceSource === "previousMoveDistance")) return true;
  return skill.actions.some(action => action.coefficients?.some(coefficient => ["previousBarrierCreated", "previousMoveDistance", "magicPerMovedMeter","previousActualDamage","executionActualDamage","previousActualHealing","executionActualHealing","previousResourceDrained","executionResourceDrained","resourceSpentTotal","hpResourceSpent","mpResourceSpent","stResourceSpent","bpResourceSpent"].includes(coefficient.field)));
}

function skillActionUsesExecutionResults(action) {
  if (action.distanceSource === "previousMoveDistance") return true;
  if (action.requirePreviousDamage) return true;
  return action.coefficients?.some(coefficient => ["previousBarrierCreated", "previousMoveDistance", "magicPerMovedMeter","previousActualDamage","executionActualDamage","previousActualHealing","executionActualHealing","previousResourceDrained","executionResourceDrained","resourceSpentTotal","hpResourceSpent","mpResourceSpent","stResourceSpent","bpResourceSpent"].includes(coefficient.field)) ?? false;
}

function applySkill(source, target, skill, execution = createSkillExecutionContext()) {
  if (!source?.alive || !isSkillExecutable(skill)) {
    return;
  }
  // Triggered skills have no cast_complete event. Count one activation, not its hits.
  if (skill.triggered && !execution.skipActionUsage) recordBattleActionUse(source,skill);
  if (skill.puppetDance) {executePuppetDance(source,skill);return;}
  if(skill.settleOwnedDots || skill.hpCeilingPercent>0) {executeFinalSkillExtensions(source,target,skill);return;}
  if (skill.tabooRole === "combine") {executeTabooCombine(source,target,skill);return;}
  if (["share","ascend","separate"].includes(skill.soulRole)) {executeSoulSkill(source,target,skill);return;}
  skill=prepareAttackOutcome(source,target,skill);
  if (skill._attackMissed) return;
  initializeMarkExecution(source,target,execution);
  if (skill.weaponCommand) {executeWeaponCommand(source,target,skill);return;}
  if (skill.barrageSkillId) {
    const cannon=getSkillById(skill.barrageSkillId);
    if (!cannon) return;
    const runtime=getRuntimeSelectionSkill(source,getRuntimeItemSkill(source,cannon));
    const factor=getSelectedSkillModifiers(source,skill).reduce((value,m)=>value*m.coefficientPercent/100,1);
    const shot={...runtime,id:skill.id,name:skill.name,slot:skill.slot,_attackOutcomeChecked:true,actions:runtime.actions.map(action=>({...action,rangeMode:"custom",rangeValue:100000,coefficients:(action.coefficients ?? []).map(c=>({...c,value:c.value*factor}))}))};
    const targets=(source.side === "enemy" ? playerSquad : enemySquad).filter(unit=>unit.alive && canDirectlyTarget(source,unit));
    for (const enemy of targets) if (source.alive) {
      if (execution.barrageProjectiles) dispatchSkillActions(source,enemy,shot,true,true);
      else applySkill(source,enemy,shot,{...createSkillExecutionContext(),skipActionUsage:true});
    }
    return;
  }
  const ownedEntityIds = new Set(getLivingOwnedSummons(source).map(unit=>unit.entityId));
  skill.actions.forEach(action => {
    if (!meetsOwnedSummonCondition(source,action,ownedEntityIds)) return;
    const resolved = resolveSkillActionTarget(source, action, target, skill,skill.lockExecutionTarget === true);
    if (resolved) applySkillAction(source, resolved, action, skill, execution);
    else {
      execution.previousActualDamage=0;
      execution.previousActualHealing=0;
      execution.previousResourceDrained=0;
    }
  });
}

function applySkillAction(source, target, action, skill = null, execution = createSkillExecutionContext(), blastHits = null) {
  if (!isSkillActionSupported(action)) return;
  if (action.originEntityId && !action._origin) {
    for (const origin of getCommandOrigins(source,action.originEntityId))
      applySkillAction(source,target,{...action,_origin:origin},skill,execution);
    return;
  }
  if (action.type === "create_field" && action._origin) {createBattleField(source,target,action,skill);return;}
  if (action.requiredPriorMark && execution.priorMarkTarget !== target) return;
  if (action.requireExecutionHpHealing && !execution.hpHealingSucceeded) return;
  if (action.requirePreviousDamage && (!(execution.previousActualDamage>0) || (!action.targetPreviousDamage && !execution.previousDamagedTargets?.has(target)))) return;
  if (action.type === "pulse_runes") {pulseOwnedRunes(source);return;}
  if (action.type === "install_runes") {installRuneLoadout(source,skill);return;}
  if (action.type === "advance_runes") {if (execution.previousActualDamage>0) advanceOwnedRunes(source,action.runeAdvanceSeconds);return;}
  if (action.type === "summon_entity" && action.grantMount) {grantBattleMounts(source,action,skill);return;}
  if (action.type === "summon_entity") {
    if (!isActionTargetEligible(source, source, action, skill)) return;
    markActionTargetCooldown(source, source, action, skill);
    summonBattleUnits(source, {...action,_resourceSpent:execution.resourceSpent}, skill, target);
    execution.previousActualDamage = 0;
    execution.previousActualHealing = 0;
    execution.previousResourceDrained = 0;
    return;
  }
  if (action.type === "copy_skill") {
    copyUnitSkill(source,target,action);
    execution.previousActualDamage = 0;
    execution.previousActualHealing = 0;
    execution.previousResourceDrained = 0;
    return;
  }
  if (action.type === "revive_ally") {
    reviveBattleUnitWithSkill(source,target,action,skill);
    execution.previousActualDamage=execution.previousActualHealing=execution.previousResourceDrained=0;
    return;
  }
  if (action.type === "deploy_reserve") {
    deployReserveWithSkill(source,action,skill);
    execution.previousActualDamage=execution.previousActualHealing=execution.previousResourceDrained=0;
    return;
  }
  if (action.type === "swap_reserve") {
    swapBattleUnitWithReserve(source,target,action);
    execution.previousActualDamage = 0;
    execution.previousActualHealing = 0;
    execution.previousResourceDrained = 0;
    return;
  }
  if (action.type === "swap_equipment_set") {
    swapBattleEquipmentSet(source,target,action,skill);
    execution.previousActualDamage = 0;
    execution.previousActualHealing = 0;
    execution.previousResourceDrained = 0;
    return;
  }
  if (action.type === "override_rule") {
    applyRuleOverride(source,target,action,skill);
    execution.previousActualDamage = 0;
    execution.previousActualHealing = 0;
    execution.previousResourceDrained = 0;
    return;
  }
  let targets = action.targetPreviousDamage ? [...(execution.previousDamagedTargets ?? [])] : getSkillActionTargets(source, target, action, skill);
  // Freeze impact centers before any explosion can kill a later chain/meteor target.
  if (action.chainExplosions || action.eachTargetExplosion) {
    const centers=targets.map(unit=>({x:unit.x,y:unit.y,alive:true}));
    const combined={actualDamage:0,actualHealing:0,resourceDrained:0},damaged=new Set();
    const blast={...action,chainCount:0,chainAll:false,chainExplosions:false,eachTargetExplosion:false,battlefieldArea:false,maxTargets:0};
    if (action.chainExplosions) showSkillChainImpact(source,targets,action);
    // Keep all chain centers, even after their occupants reach the damage cap.
    const hits = action.chainExplosions && (skill?.copiedFrom || skill?.id) === "skill_class_fiend_chain_blast" ? new Map() : null;
    for (const center of centers) {
      const result=applySkillAction(source,center,blast,skill,execution,hits);
      for (const key of Object.keys(combined)) combined[key]+=result?.[key] || 0;
      for (const unit of execution.previousDamagedTargets ?? []) damaged.add(unit);
    }
    execution.previousActualDamage=combined.actualDamage;execution.previousActualHealing=combined.actualHealing;
    execution.previousResourceDrained=combined.resourceDrained;execution.previousDamagedTargets=damaged;
    return combined;
  }
  if (blastHits) targets = targets.filter(unit => (blastHits.get(unit) ?? 0) < 2);
  let blastMpPerHit = 0;
  if (action.type === "deal_damage" && skill && (action.area>0 || action.battlefieldArea || action._areaTargetCount>0)) {
    const count=action.areaCountOverride || action._areaTargetCount || targets.length;
    let bonus=0,mp=0;
    for (const id of source.skillIds ?? []) {
      const passive=getSkillById(id);
      if (passive?.slot !== "passive" || !passive.areaTargetScaling || passive.className !== skill.className || isUnitSkillDisabled(source,passive)) continue;
      const rule=getRuntimeSelectionSkill(source,passive).areaTargetScaling;
      bonus+=count*rule.damagePercent;
      if (blastHits) blastMpPerHit+=rule.mpPerTarget;
      else mp+=count*rule.mpPerTarget;
    }
    if (bonus) action={...action,coefficients:action.coefficients.map(c=>({...c,value:c.value*(1+bonus/100)}))};
    if (mp>0 && targets.length && !action._skipAreaRecovery) applyActionHeal(source,source,{healResource:"MP",coefficients:[{type:"fixed",value:mp}]},skill);
  }
  if (isChainAction(action)) {
    showSkillChainImpact(source, targets, action);
  } else if (action.area > 0 && supportsActionArea(action.type)) {
    showSkillAreaImpact(source, target, action, skill);
  } else if (action.splashPercent > 0 && action.splashRadius > 0 && (["deal_damage","heal","drain_resource"].includes(action.type) || (action.type === "add_buff" && action.effect?.mode === "barrier"))) {
    showSkillAreaImpact(source,target,{...action,area:action.splashRadius,areaCenter:"target"},skill);
  }
  const radialCenter=action.radialKnockback>0 ? {...getSkillAreaCenter(source,target,action)} : null;
  let actualDamage = 0;
  const damagedTargets=new Set();
  let actualHealing = 0;
  let resourceDrained = 0;
  targets.forEach(resolvedTarget => {
    if (!resolvedTarget.alive || !isActionTargetEligible(source, resolvedTarget, action, skill)) return;
    markActionTargetCooldown(source, resolvedTarget, action, skill);
    if (action.type === "deal_damage") {
      const damageAction=action.exhaustionBonusPercent>0 && execution.resourceExhaustedTargets?.has(resolvedTarget)
        ? {...action,coefficients:action.coefficients.map(c=>({...c,value:c.value*(1+action.exhaustionBonusPercent/100)}))} : action;
      const debuffs=action.ownedDebuffDamagePercent>0 ? new Set((resolvedTarget.activeEffects ?? []).filter(effect=>effect.casterId===source.effectCasterId && effect.polarity === "harmful" && effect.tags?.includes("disease") && (!skill?.className || getSkillById(effect.skillId)?.className===skill.className)).map(effect=>effect.id)).size : 0;
      const attack=debuffs ? {...damageAction,coefficients:damageAction.coefficients.map(c=>({...c,value:c.value*(1+debuffs*action.ownedDebuffDamagePercent/100)}))} : damageAction;
      const priorHits = blastHits?.get(resolvedTarget) ?? 0;
      const hit = priorHits === 1
        ? {...attack,coefficients:attack.coefficients.map(c=>({...c,value:c.value/2}))} : attack;
      const dealt=applyActionDamage(source, resolvedTarget, hit, skill, execution);
      if (blastHits && dealt>0) blastHits.set(resolvedTarget,priorHits+1);
      if (dealt>0 && action.damageHealPercent>0 && source.alive) applyActionHeal(source,source,{healResource:"HP",coefficients:[{type:"fixed",value:dealt*action.damageHealPercent/100}]},skill);
      if (action.clearBarriers && resolvedTarget.alive) {
        resolvedTarget.bp=0;resolvedTarget.activeEffects=(resolvedTarget.activeEffects ?? []).filter(effect=>effect.mode !== "barrier");recalculateBattleBuffs(resolvedTarget);
      }
      actualDamage+=dealt;
      if (radialCenter && resolvedTarget.alive) applyActionMove(source,resolvedTarget,{type:"move",moveType:"Knockback",distance:action.radialKnockback,_moveOrigin:radialCenter});
      if (dealt>0) damagedTargets.add(resolvedTarget);
    } else if (action.type === "interrupt") {
      interruptBattleCast(resolvedTarget,skill?.name || "시전 차단");
      for (const state of resolvedTarget.weaponAttackStates ?? []) if (state.castTimer>0) {state.castTimer=0;state.target=null;publishBattleEvents([{type:"cast_interrupt",source:resolvedTarget,target:resolvedTarget,skill,reason:skill?.name || "시전 차단"}]);}
    } else if (action.type === "heal") {
      actualHealing += applyActionHeal(source, resolvedTarget, action, skill, execution);
    } else if (action.type === "drain_resource") {
      resourceDrained += applyActionResourceDrain(source,resolvedTarget,action,skill,execution);
    } else if (action.type === "move") {
      const moved=applyActionMove(source,resolvedTarget,action.pullToCenter ? {...action,_moveOrigin:getSkillAreaCenter(source,target,action)} : action.bowlingPercent>0 ? {...action,_skill:skill,_bowlingDamage:execution.previousActualDamage*action.bowlingPercent/100} : action.distanceSource === "previousMoveDistance" ? {...action,_resolvedDistance:Math.max(0,execution.previousMoveDistance+(action.distanceAdd || 0))} : action)/ATTACK_RANGE_UNIT;
      if (action.distanceSource !== "previousMoveDistance") execution.previousMoveDistance=moved;
    } else if (action.type === "command_summon") {
      applySummonCommand(source,resolvedTarget,action,skill);
    } else if (TIMED_EFFECT_ACTIONS.includes(action.type)) {
      if (action.interruptOnApply) {
        interruptBattleCast(resolvedTarget,skill?.name || "시전 차단");
        for (const state of resolvedTarget.weaponAttackStates ?? []) if (state.castTimer>0) {state.castTimer=0;state.target=null;publishBattleEvents([{type:"cast_interrupt",source:resolvedTarget,target:resolvedTarget,skill,reason:"시전 차단"}]);}
      }
      const applied=applyTimedEffectAction(source,resolvedTarget,action,skill,execution);
      if (applied && action._copyAllyBuffToSelf && resolvedTarget !== source && resolvedTarget.side === source.side) applyTimedEffectAction(source,source,action,skill,execution);
      if (action.type === "add_buff" && action.effect?.mode === "barrier") execution.previousBarrierCreated=applied?.shieldInitial ?? 0;
    } else if (action.type === "transform") {
      applyTransformation(source,resolvedTarget,action,skill);
    } else if (action.type === "create_field") {
      applyCreateField(source, resolvedTarget, action, skill);
    }
  });
  if (action.splashPercent > 0 && action.splashRadius > 0 && (["deal_damage","heal","drain_resource"].includes(action.type) || (action.type === "add_buff" && action.effect?.mode === "barrier"))) {
    const splashAction={...action,target:action.target === "self" ? "ally" : action.target,area:action.splashRadius,areaCenter:"target",chainCount:0,maxTargets:0,splashPercent:0,splashRadius:0,
      coefficients:(action.coefficients ?? []).map(coefficient=>({...coefficient,value:coefficient.value*action.splashPercent/100}))};
    getSkillActionTargets(source,target,splashAction,skill).filter(candidate=>!targets.includes(candidate)).forEach(resolvedTarget=>{
      if (!resolvedTarget.alive || !isActionTargetEligible(source,resolvedTarget,splashAction,skill)) return;
      if (action.type === "deal_damage") {
        const dealt=applyActionDamage(source,resolvedTarget,splashAction,skill,execution);
        actualDamage+=dealt;
        if (dealt>0) damagedTargets.add(resolvedTarget);
      }
      else if (action.type === "heal") actualHealing+=applyActionHeal(source,resolvedTarget,splashAction,skill,execution);
      else if (action.type === "drain_resource") resourceDrained+=applyActionResourceDrain(source,resolvedTarget,splashAction,skill,execution);
      else applyTimedEffectAction(source,resolvedTarget,splashAction,skill,execution);
    });
  }
  if (blastMpPerHit>0 && damagedTargets.size && source.alive && !action._skipAreaRecovery) {
    applyActionHeal(source,source,{healResource:"MP",coefficients:[{type:"fixed",value:blastMpPerHit*damagedTargets.size}]},skill);
  }
  execution.previousActualDamage = action.type === "deal_damage" ? actualDamage : 0;
  execution.previousDamagedTargets=damagedTargets;
  execution.previousActualHealing = action.type === "heal" ? actualHealing : 0;
  execution.previousResourceDrained = action.type === "drain_resource" ? resourceDrained : 0;
  execution.actualDamage += actualDamage;
  execution.actualHealing += actualHealing;
  execution.resourceDrained += resourceDrained;
  return {actualDamage,actualHealing,resourceDrained};
}

function getSkillAreaCenter(source, target, action) {
  if (action._origin) return action._origin;
  return action.target === "self" || action.areaCenter === "self" ? source : target;
}

function getSkillActionTargets(source, target, action, skill = null) {
  if (action.battlefieldArea) return (action.target === "enemy" ? (source.side === "enemy" ? playerSquad : enemySquad) : getSummonSquad(source))
    .filter(unit=>unit.alive && (action.target !== "summon" || (unit.isSummon && unit.summoner === source)) && isActionTargetEligible(source,unit,action,skill));
  const ownSquad = source.side === "enemy" ? enemySquad : playerSquad;
  const otherSquad = source.side === "enemy" ? playerSquad : enemySquad;
  const drainedResource = action.type === "drain_resource" ? getResourceField(action.drainResource ?? "MP") : null;
  const targetPool=action.target === "enemy" ? otherSquad : action.target === "summon" ? ownSquad.filter(unit=>unit.isSummon && unit.summoner===source
    && (!action.targetSummonEntityId || unit.entityId === action.targetSummonEntityId)) : ownSquad;
  const candidates = targetPool.filter(unit => isActionTargetEligible(source, unit, action, skill)
    && (!drainedResource || getUnitResourceCurrent(unit, action.drainResource) > 0)
    && (!action.type.startsWith("delete_") || unit.activeEffects?.some(effect=>matchesEffectDispel(effect,action))));
  if (isChainAction(action)) {
    const first = action.target === "self" ? source : target;
    if (!first?.alive || !candidates.includes(first)) return [];
    const selected = [first];
    const limit = Math.min(action.chainAll ? Infinity : 1 + Math.min(20, Math.floor(action.chainCount)), action.maxTargets > 0 ? action.maxTargets : Infinity);
    const resource = action.type === "heal" ? getResourceField(action.healResource ?? "HP") : null;
    while (selected.length < limit) {
      const previous = action.chainOrigin === "primary" ? first : selected[selected.length - 1];
      const next = candidates.filter(unit => unit.alive && !selected.includes(unit)
        && distance(previous, unit) <= action.chainRange * ATTACK_RANGE_UNIT
        && (!resource || normalizeResourceReference(action.healResource) === "BP" || (getUnitResourceState(unit, action.healResource) && (getUnitResourceCurrent(unit, action.healResource) < getUnitResourceMax(unit, action.healResource) || getFullResourceAlternative(unit,action))))
        && (!drainedResource || getUnitResourceCurrent(unit, action.drainResource) > 0))
        .sort((a, b) => distance(previous, a) - distance(previous, b))[0];
      if (!next) break;
      selected.push(next);
    }
    return selected;
  }
  const center = getSkillAreaCenter(source, target, action);
  if (action.area > 0 && (supportsActionArea(action.type) || action.pullToCenter)) {
    if (!center) return [];
    const hits = candidates.filter(unit => unit.alive && distance(unit, center) <= action.area * ATTACK_RANGE_UNIT)
      .sort((a, b) => distance(a, center) - distance(b, center));
    return action.maxTargets > 0 ? hits.slice(0, action.maxTargets) : hits;
  }
  const resolved = action.target === "self" ? source : target;
  return resolved?.alive && candidates.includes(resolved) ? [resolved] : [];
}

function applyActionDamage(source, target, action, skill = null, execution = null) {
  const rules=source?.combatRules;
  if(rules?.damage && action.damageType!==rules.damage)action={...action,damageType:rules.damage};
  if(rules?.contact && distance(source,target)>getUnitCollisionDistance(source,target)+.01)return 0;
  if (!canInteractIsolatedUnits(source,target)) return 0;
  if (source!==target && (target.activeEffects ?? []).some(effect=>effect.blockExternalTargeting)) return 0;
  if (target?.fusedInto) target=target.fusedInto;
  execution ??= createSkillExecutionContext();
  initializeMarkExecution(source,target,execution);
  const direct=!action.periodic && !action.reflected && !action.countered && !skill?.triggered;
  if (direct && source.side !== target.side && !action.area && !action.battlefieldArea && !action._areaContact && hasEvasiveConcealment(target)) return 0;
  if (direct && source.side !== target.side) beginCombatCycle(target);
  if (action.unmitigatedFixed) action={...action,settledDamage:true};
  const priorityEffect=direct && (source.activeEffects ?? []).find(effect=>effect.mode === "priority_attack_damage");
  const priority=Boolean(priorityEffect);
  if (priority) action={...action,priorityDamage:true,settledDamage:true,damageType:"fixed"};
  if (!target.alive || (!priority && getUnitBattleForm(target)?.damageImmune)) return 0;
  const meleeReactions=(target.activeEffects ?? []).filter(effect=>effect.kind === "buff" && effect.mode === "melee_reaction");
  if (!priority && target.reviveInvulnerableTicks > 0) {
    const context={source,target,skill,periodic:action.periodic,damageType:action.damageType,amount:0,hpDamage:0,barrierDamage:0};
    publishBattleEvents([{...context,type:"hit"},{...context,type:"damaged"}]);
    return 0;
  }
  recordDirectAttacker(source,target,action,skill);
  const falloff=action.distanceFalloff;
  const distanceFactor=falloff?.step>0 ? Math.max(falloff.minimum,100-Math.floor(distance(action._origin ?? source,target)/ATTACK_RANGE_UNIT/falloff.step)*falloff.percent)/100 : 1;
  const stationaryBonus=skill?._stationaryTargetBonus;
  const stationaryFactor=stationaryBonus && stationaryBonus.targetId === target.effectCasterId ? 1+stationaryBonus.percent/100 : 1;
  const form=getUnitBattleForm(source);
  const distanceBonus=!action.periodic && !action.reflected && form?.distanceDamagePercent>0 && distance(source,target)>=form.distanceDamageMinRange*ATTACK_RANGE_UNIT ? 1+form.distanceDamagePercent/100 : 1;
  const rawDamage = priority ? Math.max(0,Number(source.atk) || 0)*(priorityEffect.value ?? 1) : action.settledDamage ? getActionCoefficientValue(action,source,target,execution) : getActionCoefficientValue(action, source, target, execution) * stationaryFactor * distanceBonus * distanceFactor * (action.armorMultipliers?.[target.armorCategory] ?? 1) * getUnitTeamBattleRules(source).damagePercent / 100 * (Number(skill?.weaponDamagePercent ?? 100) / 100) * getPassiveTargetDamageMultiplierPercent(source,target,action,skill) / 100 * getMarkedMagicDamageMultiplier(source,target,action);
  const immunity=!priority && rawDamage>0 && consumeDamageImmunity(target,Boolean(action.periodic),action.damageType,direct && source.side!==target.side,source,skill);
  if (immunity) {
    recordBlockedDamage(target,immunity,rawDamage);
    const context={source,target,skill,periodic:action.periodic,damageType:action.damageType,amount:0,hpDamage:0,barrierDamage:0};
    publishBattleEvents([{...context,type:"hit"},{...context,type:"damaged"}]);
    applyDamageImmunityCounter(target,source,action,skill,immunity,rawDamage);
    return 0;
  }
  let remainingRaw=Math.max(0,Number(rawDamage) || 0);
  const portions=[];
  for (const route of (priority || (getAttachedGuardEffect(target) && isDirectGuardedAttack(source,target,action,skill)) ? [] : getDamageProxyRoutes(target,skill).filter(route=>canInteractIsolatedUnits(source,route.protector)))) {
    if (!(remainingRaw>0)) break;
    const assigned=Math.min(remainingRaw,Math.max(0,rawDamage) * route.effect.proxyPercent / 100);
    remainingRaw-=assigned;
    portions.push({recipient:route.protector,raw:assigned,proxy:true,effect:route.effect});
  }
  portions.push({recipient:target,raw:remainingRaw,proxy:false});
  const reflections=portions.map(portion=>getDamageReflectionEffects(portion.recipient,skill,action));
  const results=portions.map(portion=>applyDamagePortion(source,portion.recipient,action,skill,portion.raw,!portion.proxy,execution));
  const actualTotal=results.reduce((sum,result)=>sum+result.actual,0);
  source.stats.damage+=actualTotal;
  source.actualDamageTotal=(source.actualDamageTotal ?? 0)+actualTotal;
  const targetResult=results[results.length-1];
  if (direct && source.side!==target.side && target.alive && targetResult.actual>0) countShieldHit(target);
  const hitContext={source,target,skill,periodic:action.periodic,damageType:action.damageType,amount:actualTotal,
    hpDamage:results.reduce((sum,result)=>sum+result.hpDamage,0),barrierDamage:results.reduce((sum,result)=>sum+result.barrierDamage,0)};
  if (skill?.killChain && targetResult.actual>0) recordKillChainHit(source,target,skill);
  const events=[{...hitContext,type:"hit",credits:results.flatMap(r=>r.credits ?? [])},{...targetResult.context,type:"damaged"},...targetResult.channelEvents,...targetResult.deathEvents];
  portions.slice(0,-1).forEach((portion,index)=>{
    const result=results[index];
    events.push({type:"damage_redirect",source:target,target:portion.recipient,skill,amount:result.actual,damageType:action.damageType,reason:portion.effect.name},
      {...result.context,type:"damaged"},...result.channelEvents,...result.deathEvents);
  });
  publishBattleEvents(events);
  for(const [index,portion] of portions.entries()) {
    if(results[index].actual>0) triggerEffect(portion.recipient,"damage");
  }
  portions.forEach((portion,index)=>applyIncomingDamageLinks(portion.recipient,results[index].actual,action));
  portions.forEach((portion,index)=>applyBarrierBreakReaction(portion.recipient,source,action,results[index].brokenShields ?? []));
  portions.forEach((portion,index)=>applyDamageReflection(portion.recipient,source,action,skill,results[index].actual,reflections[index]));
  if (targetResult.actual>0) {applyBasicEcho(source,target,action,skill,targetResult.actual);applyBasicHitStates(source,target,action,skill);applyTortureAftershock(source,target,action,skill);}
  if (targetResult.actual>0) recordSkillDamagePool(source,target,action,skill,targetResult.actual);
  if (targetResult.actual>0) applyMeleeReaction(target,source,action,skill,meleeReactions);
  applySingleMarkDamageBonus(source,target,action,skill,actualTotal,execution);
  if (actualTotal>0 && action.interruptOnHit && target.alive) interruptCombatCasting(target,skill?.name || "적중 시전 차단");
  if (actualTotal>0 && skill?.controlledWeaponAttack) applyControlledWeaponHitExtras(source,target,skill);
  return actualTotal;
}

function applyDamageImmunityCounter(defender,attacker,blockedAction,blockedSkill,effect,rawDamage=0) {
  if (effect?.reflectBlockedMagic && defender?.alive && attacker?.alive && blockedAction.damageType === "magic" && !blockedAction.periodic && !blockedAction.reflected && !blockedAction.countered) {
    return applyActionDamage(defender,attacker,{type:"deal_damage",damageType:"magic",reflected:true,settledDamage:true,coefficients:[{type:"fixed",value:rawDamage}]},creditEffectReaction({id:effect.skillId,name:effect.name,triggered:true},effect));
  }
  if (effect?.counterOnMelee && effect.counterActions?.length && defender?.alive && attacker && !blockedAction.periodic && !blockedAction.reflected && !blockedAction.countered && getActionRangePixels(attacker,blockedAction)<=ATTACK_RANGE_UNIT) {
    const counterSkill={id:"counter_custom",name:`${effect.name} 반격`,slot:"active",triggered:true,actions:effect.counterActions.map(action=>({...action,countered:true}))};
    const first=counterSkill.actions.map(action=>resolveSkillActionTarget(defender,action,attacker,counterSkill)).find(Boolean);
    if (!first) return 0;
    showSkillBubble(defender,counterSkill.name);applySkill(defender,first,creditEffectReaction(counterSkill,effect));return 1;
  }
  if (!effect?.counterOnMelee || !defender?.alive || !attacker?.alive || blockedAction.periodic || blockedAction.reflected || blockedAction.countered) return 0;
  if (getActionRangePixels(attacker,blockedAction) > ATTACK_RANGE_UNIT) return 0;
  const basic=getUnitSkill(defender,DEFAULT_ATTACK_SKILL_ID);
  if (!isSkillExecutable(basic)) return 0;
  const counterSkill={...basic,id:`counter_${basic.id}`,name:`${effect.name} 반격`,triggered:true,
    actions:basic.actions.map(action=>({...action,countered:true}))};
  if (!counterSkill.actions.some(action=>resolveSkillActionTarget(defender,action,attacker,counterSkill,true))) return 0;
  showSkillBubble(defender,counterSkill.name,basic.icon);
  applySkill(defender,attacker,creditEffectReaction(counterSkill,effect));
  return 1;
}

function getDamageReflectionEffects(unit,skill,action) {
  if (action.reflected) return [];
  const basic=skill?.slot === "basic" || skill?.id === DEFAULT_ATTACK_SKILL_ID;
  return (unit?.activeEffects ?? []).filter(effect=>effect.kind === "buff" && effect.mode === "damage_reflect"
    && (effect.reflectScope === "all" || (effect.reflectScope === "basic") === basic));
}

function applyDamageReflection(reflector,attacker,originalAction,originalSkill,actualDamage,effects) {
  if (!(actualDamage>0) || !attacker?.alive || !effects?.length) return 0;
  const percent=effects.reduce((sum,effect)=>sum+effect.reflectPercent*effect.stacks,0);
  const damageType=effects.some(effect=>effect.reflectDamageType === "same") ? originalAction.damageType : "fixed";
  const action={type:"deal_damage",target:"enemy",coefficients:[{type:"fixed",value:actualDamage*percent/100}],damageType,periodic:false,reflected:true};
  const reflectedSkill={id:`reflected_${originalSkill?.id ?? "damage"}`,name:`${effects.map(effect=>effect.name).join(" + ")} (반사)`,slot:"passive",triggered:true};
  creditTriggeredSkill(reflectedSkill,effects.map(effect=>({...effectCredit(effect),weight:effect.reflectPercent*effect.stacks})));
  const reflected=applyActionDamage(reflector,attacker,action,reflectedSkill);
  return reflected;
}

function getDamageProxyRoutes(target,skill) {
  const basic=skill?.slot === "basic" || skill?.id === DEFAULT_ATTACK_SKILL_ID;
  const effectRoutes=(target.activeEffects ?? []).filter(effect=>effect.kind === "buff" && effect.mode === "damage_proxy"
      && (effect.proxyScope === "all" || (effect.proxyScope === "basic") === basic))
    .map((effect,index)=>({effect,index,protector:[...playerSquad,...enemySquad].find(unit=>unit.effectCasterId === effect.casterId)}))
    .filter(route=>route.protector?.alive && route.protector !== target && route.protector.side === target.side);
  const summonRoutes=[...playerSquad,...enemySquad]
    .filter(unit=>unit.alive && unit.isSummon && unit.summoner === target && unit.protectOwnerPercent > 0
      && (unit.protectOwnerScope === "all" || (unit.protectOwnerScope === "basic") === basic))
    .map((protector,index)=>({protector,index:effectRoutes.length+index,effect:{name:protector.name,proxyPercent:protector.protectOwnerPercent,proxyPriority:protector.protectOwnerPriority}}));
  return [...effectRoutes,...summonRoutes].sort((a,b)=>a.effect.proxyPriority-b.effect.proxyPriority || a.index-b.index);
}

function getAttachedGuardEffect(unit) {
  return (unit?.activeEffects ?? []).find(effect=>effect.mode === "attached_guard" && effect.guardRemaining>0 && effect.guardRemainingHits>0);
}

function isDirectGuardedAttack(source,target,action,skill) {
  return source.side !== target.side && !action.periodic && !action.reflected && !action.countered && !skill?.triggered && !(action.area>0) && !action.battlefieldArea && !action._areaContact;
}

function applyDamagePortion(source,target,action,skill,rawDamage,skipImmunity=false,execution=null) {
  rawDamage=Math.max(0,Number(rawDamage) || 0) * (action.settledDamage ? 100 : getUnitIncomingRulePercent(target,"receivedDamagePercent",rawDamage)) / 100;
  const shieldsBefore=getTimedBarriers(target);
  const hpBefore=Math.max(0,target.hp),bpBefore=getUnitBarrierValue(target);
  if (!action.priorityDamage && (target.reviveInvulnerableTicks > 0 || getUnitBattleForm(target)?.damageImmune)) return {actual:0,hpDamage:0,barrierDamage:0,deathEvents:[],channelEvents:[],
    context:{source,target,skill,periodic:action.periodic,damageType:action.damageType,amount:0,hpDamage:0,barrierDamage:0}};
  const immunity=!action.priorityDamage && !skipImmunity && rawDamage>0 ? consumeDamageImmunity(target,Boolean(action.periodic),action.damageType,true,source,skill) : null;
  if (immunity) recordBlockedDamage(target,immunity,rawDamage);
  let guardAbsorbed=0,creditPlan=null,creditBase=0;
  if(!immunity) {
    const recentAttackerReduction=!action.priorityDamage && !action.unmitigatedFixed && rawDamage>0 && typeof getRecentAttackerDamageReductionPercent === "function" ? getRecentAttackerDamageReductionPercent(target,source,rawDamage) : 0;
    rawDamage*=Math.max(0,100-recentAttackerReduction)/100;
    const guard=!action.priorityDamage && rawDamage>0 && isDirectGuardedAttack(source,target,action,skill) ? getAttachedGuardEffect(target) : null;
    creditPlan=supportPlan(source,target,action,skill,execution,false,Boolean(guard || bpBefore>0));
    if (creditPlan) {
      creditBase=rawDamage*creditPlan.base;
      if (!guard && !bpBefore && !action.priorityDamage && !action.unmitigatedFixed) {
        const defenseTarget=action.damageType==="physical" && action.defenseIgnoreFlat>0
          ? {...target,defense:Math.max(0,(Number(target.defense)||0)-action.defenseIgnoreFlat)} : target;
        creditBase=getReducedDamage(source,defenseTarget,action.damageType,creditBase);
      }
    }
    if (guard) {
      guardAbsorbed=Math.min(guard.guardRemaining,rawDamage);guard.guardRemaining-=guardAbsorbed;guard.guardRemainingHits--;
      recordBlockedDamage(target,guard,guardAbsorbed);
      if (guard.guardRemaining<=0 || guard.guardRemainingHits<=0) {target.activeEffects=target.activeEffects.filter(effect=>effect!==guard);recalculateBattleBuffs(target);}
    } else applyBarrierOrHpDamage(source,target,action,rawDamage);
  }
  const damagedHp=Math.min(hpBefore,Math.max(0,hpBefore-target.hp));
  const forcedSummonExit=target.disappearOnHit && !immunity && rawDamage>0;
  if (forcedSummonExit) target.hp=0;
  const deathEvents=syncAliveState(target,{source,skill,periodic:action.periodic,damageTaken:true,deferEvents:true,forceDeath:forcedSummonExit});
  const hpDamage=forcedSummonExit ? damagedHp : Math.max(0,hpBefore-target.hp),barrierDamage=Math.max(0,bpBefore-getUnitBarrierValue(target))+guardAbsorbed;
  const actual=hpDamage+barrierDamage;
  if (actual>0) target.undamagedTicks=0;
  processStateDamage(source,target,action,actual,skill);
  processTransformationDamage(target,actual);
  target.stats.taken+=actual;
  const channelEvents=target.channelAction && actual>0 && normalizeSkillChannel(target.channelAction.skill.channel).interruptOnDamage
    ? finishBattleChannel(target,"피해",{deferEvents:true}) : [];
  return {actual,hpDamage,barrierDamage,credits:earnedSupport(creditPlan,actual,creditBase),brokenShields:shieldsBefore.filter(effect=>effect.shieldRemaining<=0),deathEvents,channelEvents,
    context:{source,target,skill,periodic:action.periodic,damageType:action.damageType,melee:source.side !== target.side && !action.periodic && !action.reflected && !action.countered && getActionRangePixels(source,action)<=ATTACK_RANGE_UNIT,amount:actual,hpDamage,barrierDamage}};
}

function applyBarrierOrHpDamage(source, target, action, rawDamage) {
  const incomingDamage = Math.max(0, Number(rawDamage) || 0);
  const currentBp=getUnitBarrierValue(target);
  if (currentBp>0) {
    let remaining=incomingDamage;
    for (const effect of getTimedBarriers(target)) {
      const absorbed=Math.min(effect.shieldRemaining,remaining);
      effect.shieldRemaining-=absorbed;remaining-=absorbed;
      recordBarrierAbsorption(target,effect,absorbed);
    }
    recordBarrierAbsorption(target,null,Math.min(Math.max(0,Number(target.bp)||0),remaining));
    target.bp=Math.max(0,(Number(target.bp) || 0)-remaining);
    const oldLength=target.activeEffects?.length ?? 0;
    target.activeEffects=(target.activeEffects ?? []).filter(effect=>effect.mode !== "barrier" || effect.shieldRemaining>0);
    if (target.activeEffects.length !== oldLength) recalculateBattleBuffs(target);
    // Preserve the engine's existing BP rule: a shielded hit does not overflow to HP.
    if (action.priorityDamage) {target.hp-=Math.max(0,incomingDamage-currentBp);return incomingDamage;}
    return Math.min(currentBp,incomingDamage);
  }

  const damage = action.priorityDamage || action.unmitigatedFixed ? incomingDamage : getReducedDamage(source, action.damageType === "physical" && action.defenseIgnoreFlat>0 ? {...target,defense:Math.max(0,(Number(target.defense)||0)-action.defenseIgnoreFlat)} : target, action.damageType, incomingDamage);
  target.hp -= damage;
  return damage;
}

function getFullResourceAlternative(target,action) {
  if (!action.fullResourceAlternative || !getUnitResourceState(target,action.healResource)) return "";
  return getUnitResourceCurrent(target,action.healResource) >= getUnitResourceMax(target,action.healResource)
    ? normalizeResourceReference(action.fullResourceAlternative,"") : "";
}

function blocksDirectHealing(target,action,skill=null) {
  return !skill?.triggered && !action.area && !action.battlefieldArea && !action.periodic && (target.activeEffects ?? []).some(effect=>effect.noDirectHealing);
}

function applyActionHeal(source, target, action, skill = null, execution = null) {
  if (blocksDirectHealing(target,action,skill)) return 0;
  if (!canInteractIsolatedUnits(source,target)) return 0;
  if (source!==target && (target.activeEffects ?? []).some(effect=>effect.blockExternalTargeting)) return 0;
  if (target?.fusedInto && normalizeResourceReference(action.healResource || "HP") === "HP") target=target.fusedInto;
  if (isPuppetActor(target) || target.hp <= 0 || getUnitBattleForm(target)?.blockHealing && !allowsSoulRecovery(source,target,skill)) {
    return 0;
  }

  const appliedResource=getFullResourceAlternative(target,action) || action.healResource;
  let amount = getActionCoefficientValue(action, source, target, execution) * getUnitTeamBattleRules(source).healingPercent / 100 * getPuppetHealingMultiplier(source) * getUnitIncomingRulePercent(target,"receivedHealingPercent") / 100;
  const reversal=(target.activeEffects ?? []).find(effect=>effect.healToDamage);
  if (reversal && normalizeResourceReference(appliedResource,"HP") === "HP" && amount>0) {
    const caster=[...playerSquad,...enemySquad].find(unit=>unit.effectCasterId===reversal.casterId) || source;
    applyActionDamage(caster,target,{damageType:"fixed",settledDamage:true,reflected:true,periodic:action.periodic,coefficients:[{type:"fixed",value:amount}]},{id:reversal.skillId,name:reversal.name,triggered:true});
    return 0;
  }
  if (normalizeResourceReference(appliedResource) === "HP" && source.tabooRules?.has("dull")) amount*=classTuning("forbidden_rule_dull").healing/100;
  const healingPlan=normalizeResourceReference(appliedResource,"HP")==="HP" ? supportPlan(source,target,action,skill,execution,true) : null;
  const beforeAbsorb=amount;
  if (normalizeResourceReference(appliedResource) === "HP") amount=absorbOtherHealing(source,target,Math.max(0,amount));
  const healingBase=healingPlan ? Math.max(0,beforeAbsorb*healingPlan.base-(beforeAbsorb-amount)) : 0;
  const resourceResult = applyResourceGain(target, appliedResource, amount, allowsSoulRecovery(source,target,skill));
  if (resourceResult.applied) {
    if (execution && resourceResult.gained>0 && normalizeResourceReference(appliedResource,"HP") === "HP") execution.hpHealingSucceeded=true;
    source.stats.heal += resourceResult.gained;
    if (normalizeResourceReference(appliedResource) === "HP") {recordHealingCurse(source,target,resourceResult.gained);applyMarkedLinkDamage(target,resourceResult.gained,true);}
    if (resourceResult.gained > 0) publishBattleEvents([{type:"heal",source,target,skill,credits:earnedSupport(healingPlan,resourceResult.gained,healingBase),periodic:action.periodic,direct:!skill?.triggered && !action.periodic && !action.area && !action.battlefieldArea,amount:resourceResult.gained,resource:normalizeResourceReference(appliedResource,"HP")}]);
    triggerEffect(target, "heal");
    return resourceResult.gained;
  }

  const previousHp = target.hp;
  target.hp = Math.min(target.maxHp, target.hp + amount);
  const gained = target.hp - previousHp;
  if (execution && gained>0) execution.hpHealingSucceeded=true;
  source.stats.heal += gained;
  recordHealingCurse(source,target,gained);
  applyMarkedLinkDamage(target,gained,true);
  if (gained > 0) publishBattleEvents([{type:"heal",source,target,skill,credits:earnedSupport(healingPlan,gained,healingBase),periodic:action.periodic,direct:!skill?.triggered && !action.periodic && !action.area && !action.battlefieldArea,amount:gained,resource:"HP"}]);
  triggerEffect(target, "heal");
  return gained;
}

function applyActionResourceDrain(source,target,action,skill=null,execution=null) {
  if (!canInteractIsolatedUnits(source,target)) return 0;
  if (!target.alive) return 0;
  const resource=normalizeResourceReference(action.drainResource,"MP");
  if (resource === "HP" && (target.reviveInvulnerableTicks > 0 || getUnitBattleForm(target)?.damageImmune)) return 0;
  const field=getResourceField(resource);
  if (!field || !getUnitResourceState(target,resource)) return 0;
  const before=getUnitResourceCurrent(target,resource);
  const requested=Math.max(0,getActionCoefficientValue(action,source,target,execution));
  setUnitResourceCurrent(target,resource,before-requested);
  const drained=before-getUnitResourceCurrent(target,resource);
  if (execution) {execution.resourceExhaustedTargets ??= new Set();if (before>0 && getUnitResourceCurrent(target,resource)===0 && drained>0) execution.resourceExhaustedTargets.add(target);}
  if (action.transferDrainedResource && drained>0) {
    const gained=applyResourceGain(source,resource,drained).gained;
    if (gained>0) {source.stats.heal+=gained;publishBattleEvents([{type:"heal",source,target:source,skill,periodic:action.periodic,amount:gained,resource}]);}
  }
  const deathEvents=resource === "HP" ? syncAliveState(target,{source,skill,reason:"HP 자원 소진",deferEvents:true}) : [];
  if (drained > 0) publishBattleEvents([{type:"resource_drain",source,target,skill,amount:drained,resource},...deathEvents]);
  else if (deathEvents.length) publishBattleEvents(deathEvents);
  return drained;
}

function applyResourceGain(target, resource, amount, allowSoulRecovery=false) {
  if (isPuppetActor(target) || getUnitBattleForm(target)?.blockHealing && !allowSoulRecovery) return {applied:true,gained:0};
  const gain = Math.max(0, Number(amount) || 0);
  const normalizedResource = normalizeResourceReference(resource, "HP");

  if (normalizedResource.startsWith(CUSTOM_RESOURCE_PREFIX)) {
    const state = getUnitResourceState(target, normalizedResource);
    if (!state) return { applied: true, gained: 0 };
    const previous = getUnitResourceCurrent(target, normalizedResource);
    setUnitResourceCurrent(target, normalizedResource, Math.min(getUnitResourceMax(target, normalizedResource), previous + gain));
    return { applied: true, gained: getUnitResourceCurrent(target, normalizedResource) - previous };
  }

  if (normalizedResource === "BP") {
    const previousBp = Math.max(0, Number(target.bp) || 0);
    target.bp = previousBp + gain;
    target.maxBp = Math.max(Number(target.maxBp) || 0, target.bp);
    return { applied: true, gained: target.bp - previousBp };
  }

  if (normalizedResource === "MP") {
    const previousMp = Math.max(0, Number(target.mp) || 0);
    target.mp = Math.min(Math.max(0, Number(target.maxMp) || 0), previousMp + gain);
    return { applied: true, gained: target.mp - previousMp };
  }

  if (normalizedResource === "ST") {
    const previousSt = Math.max(0, Number(target.st) || 0);
    target.st = Math.min(Math.max(0, Number(target.maxSt) || 0), previousSt + gain);
    return { applied: true, gained: target.st - previousSt };
  }

  if (normalizedResource !== "HP") {
    return { applied: true, gained: 0 };
  }

  return { applied: false, gained: 0 };
}

function applyActionMove(source, target, action) {
  if (!canInteractIsolatedUnits(source,target)) return 0;
  const moveType = action.moveType ?? "Dash";
  const forced = ["Knockback","Pull","Push"].includes(moveType);
  const movedUnit = forced ? target : source;
  if (action.moveToRear && source.side === target.side) return moveBattleUnitToRear(source,target);
  if (!movedUnit?.alive || (!forced && (hasBattleState(source,"stun") || hasBattleState(source,"root")))) return 0;
  const origin=action._moveOrigin ?? source;
  let dx = target.x - origin.x, dy = target.y - origin.y;
  if (action.pullToCenter && dx === 0 && dy === 0) return 0;
  if (action._moveOrigin && dx === 0 && dy === 0) {dx=target.x-source.x || 1;dy=target.y-source.y;}
  const length = Math.hypot(dx,dy);
  if (length === 0) return 0;
  let desiredX, desiredY;
  if (forced) {
    const direction = moveType === "Pull" ? -1 : 1;
    const amount = action.pullToCenter ? length : (action.distanceByArmor?.[target.armorCategory] ?? action._resolvedDistance ?? Math.max(1,Math.min(10,Number(action.distance) || 10))) * ATTACK_RANGE_UNIT;
    desiredX = target.x + dx / length * amount * direction;
    desiredY = target.y + dy / length * amount * direction;
  } else {
    if (moveType === "Teleport" && action.movePlacement === "behind") {
      desiredX = target.x + dx / length * COLLISION_DISTANCE;
      desiredY = target.y + dy / length * COLLISION_DISTANCE;
    } else {
      const ratio = action.moveMeters>0 ? Math.min(1,action.moveMeters*ATTACK_RANGE_UNIT/length) : Math.max(1,Math.min(10,Number(action.distance) || 10)) / 10;
      desiredX = source.x + dx * ratio;
      desiredY = source.y + dy * ratio;
    }
  }
  const start={x:movedUnit.x,y:movedUnit.y};
  const moved = moveUnitWithCollision(movedUnit,desiredX,desiredY,{sweep:moveType !== "Teleport"});
  if (forced && moved>0 && action._bowlingDamage>0) {
    const enemies=source.side === "enemy" ? playerSquad : enemySquad;
    for (const enemy of enemies.filter(unit=>unit!==movedUnit && unit.alive && isUnitBattleTargetable(unit) && !(unit.suspendedTicks>0)
      && getPointToSegmentDistance(unit.x,unit.y,start.x,start.y,movedUnit.x,movedUnit.y)<=COLLISION_DISTANCE))
      applyActionDamage(source,enemy,{type:"deal_damage",damageType:"magic",coefficients:[{type:"fixed",value:action._bowlingDamage}]},action._skill);
  }
  movedUnit.moveDistanceTotal = (movedUnit.moveDistanceTotal ?? 0) + moved / ATTACK_RANGE_UNIT;
  if (moved > 0) processMovementEffectTriggers(movedUnit);
  if (forced && moved > 0) publishBattleEvents([{type:"forced_move",source,target,moveType,amount:moved / ATTACK_RANGE_UNIT}]);
  return moved;
}

function applySummonCommand(source,target,action,skill=null) {
  if (COMPANION_COMMAND_LABELS[action.summonCommand]) return executeCompanionCommand(source,target,action,skill);
  if (action.summonCommand === "attack" && action._origin) {
    const summon=action._origin;
    if (!summon.alive || hasBattleState(summon,"stun") || hasBattleState(summon,"disarm") || hasBattleState(summon,"flee") || !canDirectlyTarget(summon,target)) return false;
    if (distance(summon,target)>getActionRangePixels(summon,action)) return false;
    const command=puppetCommandSkill(source,summon,skill);
    const damage=applyActionDamage(summon,target,{...action,type:"deal_damage",originEntityId:"",_origin:undefined},command);
    if (damage>0 && action.commandHealRadius>0 && source.alive) {
      const squad=source.side === "enemy" ? enemySquad : playerSquad;
      for (const ally of getActiveBattleEntities(squad).filter(ally=>distance(summon,ally)<=action.commandHealRadius*ATTACK_RANGE_UNIT))
        applyActionHeal(source,ally,{healResource:"HP",coefficients:[{type:"fixed",value:damage*action.commandHealPercent/100}]},{...skill,triggered:true});
    }
    publishBattleEvents([{type:"summon_command",source,target:summon,skill,reason:"공격"}]);
    return true;
  }
  if (action.summonCommand === "relocate" && action._origin) {
    const origin=action._origin,startX=origin.x,startY=origin.y;
    const end=getClampedPosition(origin,target.x,target.y);
    origin.x=end.x;origin.y=end.y;
    showSkillChainImpact(source,[{x:startX,y:startY},origin],action);
    origin.moveDistanceTotal=(origin.moveDistanceTotal ?? 0)+Math.hypot(end.x-startX,end.y-startY)/ATTACK_RANGE_UNIT;
    const enemies=source.side === "enemy" ? playerSquad : enemySquad;
    const damage={...action,type:"deal_damage",area:0,battlefieldArea:false};
    for (const enemy of enemies.filter(unit=>unit.alive && isActionTargetEligible(source,unit,damage,skill)
      && getPointToSegmentDistance(unit.x,unit.y,startX,startY,end.x,end.y)<=action.pathWidth*ATTACK_RANGE_UNIT/2))
      applyActionDamage(source,enemy,damage,skill);
    refreshTrackedBattleFields();
    publishBattleEvents([{type:"summon_command",source,target:origin,skill,reason:"이동"}]);
    return;
  }
  if (action.summonCommand === "suspend" && action._origin) {
    action._origin.suspendedTicks=Math.max(1,Math.ceil(action.duration*BASE_ATTACK_COOLDOWN));
    action._origin.suspensionEffectId=action.suspensionEffectId;
    refreshTrackedBattleFields();
    return;
  }
  if (!source?.alive || !target?.alive || !target.isSummon || target.summoner !== source) return false;
  if (action.summonCommand === "hold") {
    target.ai="stationary";target.speed=0;target.isMoving=false;target.pendingAction=null;target.castTimer=0;target.castDuration=0;clearBattleChannel(target);
  } else if (action.summonCommand === "release") {
    target.ai=target.summonBaseAi;target.speed=target.summonBaseSpeed;
  } else if (action.summonCommand === "recall") {
    const dx=target.x-source.x,dy=target.y-source.y,length=Math.hypot(dx,dy) || 1;
    moveUnitWithCollision(target,source.x+dx/length*COLLISION_DISTANCE,source.y+dy/length*COLLISION_DISTANCE,{sweep:false});
    target.isMoving=false;
  } else if (action.summonCommand === "dismiss") {
    target.hp=0;syncAliveState(target,{source,skill,reason:"소환 해제"});target.pendingAction=null;target.castTimer=0;
  } else return false;
  publishBattleEvents([{type:"summon_command",source,target,skill,reason:action.summonCommand}]);
  return true;
}

function applyCreateField(source, target, action, skill = null) {
  createBattleField(source,target,action,skill);
}

// Per-caster runtime references stay outside serialized unit data.
let actionTargetCooldowns = new WeakMap();
function actionTargetCooldownKey(action, skill) {
  return skill ? `${skill.id}:${action._actionIndex ?? skill.actions.indexOf(action)}` : action;
}
function isActionTargetEligible(source, target, action, skill) {
  if (!canInteractIsolatedUnits(source,target)) return false;
  if (target?.fusedInto) return false;
  if (isBlockedBySoulSmoke(source,target,action)) return false;
  if (source!==target && (target.activeEffects ?? []).some(effect=>effect.blockExternalTargeting)) return false;
  if (action.targetStatAboveSource && !(Number(target[action.targetStatAboveSource])>Number(source[action.targetStatAboveSource]))) return false;
  if (action.noDamageSeconds>0 && (source.undamagedTicks || 0)<action.noDamageSeconds*BASE_ATTACK_COOLDOWN) return false;
  if (action.type === "heal" && (isPuppetActor(target) || getUnitBattleForm(target)?.blockHealing && !allowsSoulRecovery(source,target,skill))) return false;
  if (source.side !== target.side && (!isUnitBattleTargetable(target) || target.suspendedTicks>0)) return false;
  if (action.requiredTargetState && !hasBattleState(target,action.requiredTargetState)) return false;
  if (action.type === "heal" && blocksDirectHealing(target,action,skill)) return false;
  if (action.targetMaxGrade>0 && Number(target.entityGrade ?? 2)>action.targetMaxGrade) return false;
  if (action.allowSelfTarget === false && source === target) return false;
  if (action.requiredTargetEffectId) {
    const requiredCasterId=action.requiredTargetEffectCaster === "self" ? source.effectCasterId : null;
    if (!(target.activeEffects ?? []).some(effect=>effect.id === action.requiredTargetEffectId
      && (action.requiredTargetEffectCaster !== "self" || (requiredCasterId != null && effect.casterId === requiredCasterId)))) return false;
  }
  if (action.effect?.stackMode === "reject" && action.effect.id
    && (target.activeEffects ?? []).some(effect => effect.id === action.effect.id)) return false;
  if (action.targetHpAtLeast>0 && (!(target.maxHp>0) || target.hp/target.maxHp*100<action.targetHpAtLeast)) return false;
  const threshold = action.targetHpBelow ?? 100;
  if (threshold < 100 && (!(target.maxHp > 0) || (action.targetHpStrict ? target.hp / target.maxHp * 100 >= threshold : target.hp / target.maxHp * 100 > threshold))) return false;
  if (action.targetCooldownScope === "global" && action.targetCooldownEffectId
    && (target.activeEffects ?? []).some(effect => effect.id === action.targetCooldownEffectId)) return false;
  const until = actionTargetCooldowns.get(source)?.get(actionTargetCooldownKey(action, skill))?.get(target) ?? 0;
  return combatEventTick >= until;
}
function markActionTargetCooldown(source, target, action, skill) {
  if (!(action.targetCooldown > 0)) return;
  if (action.targetCooldownScope === "global" && action.targetCooldownEffectId) {
    target.activeEffects ??= [];
    const remainingTicks = Math.max(1,Math.ceil(action.targetCooldown * BASE_ATTACK_COOLDOWN));
    const existing = target.activeEffects.find(effect => effect.id === action.targetCooldownEffectId);
    const marker = {kind:"state",id:action.targetCooldownEffectId,name:action.targetCooldownEffectName || action.targetCooldownEffectId,
      state:"periodic",category:"general",polarity:"harmful",dispellable:true,stacks:1,remainingTicks,usesRemaining:null,
      skillId:skill?.id,casterName:source?.name};
    if (existing) Object.assign(existing,marker); else target.activeEffects.push(marker);
    return;
  }
  if (!actionTargetCooldowns.has(source)) actionTargetCooldowns.set(source, new Map());
  const actions = actionTargetCooldowns.get(source), key = actionTargetCooldownKey(action, skill);
  if (!actions.has(key)) actions.set(key, new WeakMap());
  actions.get(key).set(target, combatEventTick + Math.ceil(action.targetCooldown * BASE_ATTACK_COOLDOWN));
}

// Cache only catalog membership, never eligibility or per-unit combat state.
// Reference validation also handles replacement, splice/push, reordering and rollback.
let mimicCatalogIndex = null;
function getMimicCatalogIndex() {
  if (!mimicCatalogIndex || mimicCatalogIndex.catalog !== skillsJson
      || mimicCatalogIndex.entries.length !== skillsJson.length
      || !mimicCatalogIndex.entries.every((skill,index)=>skill === skillsJson[index] && skill.id === mimicCatalogIndex.ids[index])) {
    const byId=new Map();
    for (const skill of skillsJson) {
      if (!byId.has(skill.id)) byId.set(skill.id,[]);
      byId.get(skill.id).push(skill);
    }
    mimicCatalogIndex={catalog:skillsJson,entries:skillsJson.slice(),ids:skillsJson.map(skill=>skill.id),byId};
  }
  return mimicCatalogIndex;
}
function isMimicCandidate(skill,blocked) {
  const dependent=value=>value && typeof value === "object" && (value.type === "command_summon" || value.target === "summon" || value.originEntityId || value.requiredOwnedSummonEntityId || value.summonRequirement || value.companion || Object.values(value).some(child=>typeof child === "object" && dependent(child)));
  return skill.slot === "active" && !isUltimateSkill(skill) && !skill.internal && !skill.copyChoice && !blocked.has(skill.className) && isSkillExecutable(skill) && !dependent(skill) && !skill.actions.some(action=>action.type === "copy_skill");
}
function getMimicBlockedClasses() {
  const rule=skillsJson.find(skill=>skill.mimicRule)?.mimicRule;
  return new Set(rule?.excludedClasses ?? []);
}
function getMimicCandidates() {
  const blocked=getMimicBlockedClasses();
  return skillsJson.filter(skill=>isMimicCandidate(skill,blocked));
}
function getMimicCandidateById(id) {
  const candidates=getMimicCatalogIndex().byId.get(id);
  if (!candidates) return null;
  const blocked=getMimicBlockedClasses();
  // Re-evaluate nested definitions and exclusions even after in-place edits.
  // Duplicate IDs retain the old filter(...).find(...) first eligible match.
  return candidates.find(skill=>isMimicCandidate(skill,blocked)) ?? null;
}
function getMimicSelectedSkill(unit,slot) {
  const selected=unit?.skillSelections?.[slot.id];
  const slots=(unit?.skillIds ?? []).map(getSkillById).filter(skill=>skill?.copyChoice);
  const prior=slots.slice(0,Math.max(0,slots.findIndex(skill=>skill.id===slot.id)));
  if (!selected || prior.some(skill=>unit.skillSelections?.[skill.id]===selected)) return null;
  return getMimicCandidateById(selected);
}
function makeMimicSkill(unit,slot) {
  const original=getMimicSelectedSkill(unit,slot);if(!original)return null;
  const copy=structuredClone(original);copy.id=slot.id;copy.mimicOriginal=original.id;copy.slot="active";
  const modifiers=(limitOptionalSkillIds(unit.skillIds) ?? []).map(getSkillById).filter(skill=>skill?.className===slot.className && skill.slot === "optional").map(skill=>skill.selectionModifier?.mimicModifier ?? {});
  const activePassive=(unit.skillIds ?? []).map(getSkillById).some(skill=>skill?.mimicRule && !isUnitSkillDisabled(unit,skill));
  const adaptive=activePassive ? (Number(unit.atk)>=Number(unit.magic) ? "atk" : "magic") : null;
  const visit=value=>{
    if (!value || typeof value!=="object") return;
    if (adaptive && value.type === "calculated" && ["atk","magic"].includes(value.field)) value.field=adaptive;
    if (value.type === "calculated" && typeof value.value === "number") value.value*=1+modifiers.reduce((sum,m)=>sum+(m.coefficientPercent || 0),0)/100;
    if (value.area>0) value.area+=modifiers.reduce((sum,m)=>sum+(m.areaAdd || 0),0);
    if (value.fieldRadius>0) value.fieldRadius+=modifiers.reduce((sum,m)=>sum+(m.areaAdd || 0),0);
    if (value.type === "heal") value.coefficients=(value.coefficients ?? []).map(c=>({...c,value:c.value*(1+modifiers.reduce((sum,m)=>sum+(m.healingPercent || 0),0)/100)}));
    for(const child of Object.values(value))if(child && typeof child === "object")visit(child);
  };visit(copy.actions);if(copy.channel)visit(copy.channel);if(copy.combo)visit(copy.combo);
  copy.resourceCosts=normalizeSkillResourceCosts(copy).map(cost=>({...cost,value:cost.value*(1-modifiers.reduce((sum,m)=>sum+(m.costReduction || 0),0)/100)}));
  copy.cooldown=Math.max(0,copy.cooldown-modifiers.reduce((sum,m)=>sum+(m.cooldownReduction || 0),0));
  return copy;
}


function hasSpellbladeOption(unit,suffix) {
 const id="skill_class_spellblade_"+suffix;
 return limitOptionalSkillIds(unit.skillIds).includes(id) && !isUnitSkillDisabled(unit,id);
}
function hasSpellbladeHarmony(unit) {
 return (unit.skillIds ?? []).some(id=>getSkillById(id)?.spellbladeHarmony && !isUnitSkillDisabled(unit,getSkillById(id)))
  && (unit.weaponAttackStates ?? []).some(state=>!state.weapon.virtual && ["oneHandSword","twoHandSword"].includes(state.weapon.weaponCategory));
}
function recoverSpellbladeResources(unit,spent) {
 if (!hasSpellbladeHarmony(unit) || hasSpellbladeOption(unit,"balance")) return;
 const totals=unit.spellbladeSpent ??= {ST:0,MP:0};
 for (const [resource,other] of [["ST","MP"],["MP","ST"]]) {
  totals[resource]+=spent[resource] || 0;
  const {spent:threshold,gain}=classTuning("spellblade_harmony");
  const amount=Math.floor(totals[resource]/threshold)*gain;totals[resource]%=threshold;
  if (amount>0) {const before=getUnitResourceCurrent(unit,other);setUnitResourceCurrent(unit,other,before+amount);publishBattleEvents([{type:"resource_refund",source:unit,target:unit,skill:getSkillById("skill_class_spellblade_harmony"),resource:other,amount:getUnitResourceCurrent(unit,other)-before}]);}
 }
}
