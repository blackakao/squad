const canvas = document.getElementById("battleCanvas");
const ctx = canvas.getContext("2d");

const charactersEl = document.getElementById("characters");
const playerStatusEl = document.getElementById("playerStatus");
const enemyStatusEl = document.getElementById("enemyStatus");
const battleBtnEl = document.getElementById("battleBtn");
const abortBattleBtnEl = document.getElementById("abortBattleBtn");
const quickBattleResultBtnEl = document.getElementById("quickBattleResultBtn");
const enemyButtonsEl = document.getElementById("enemyButtons");
const battleTeamButtonsEl = document.getElementById("battleTeamButtons");
const battleSelectionSummaryEl = document.getElementById("battleSelectionSummary");
const enemyControlTitleEl = document.getElementById("enemyControlTitle");
const enemyStatusTitleEl = document.getElementById("enemyStatusTitle");
const battlePageEl = document.getElementById("root");
const monsterPageEl = document.getElementById("monsterPage");
const characterPageEl = document.getElementById("characterPage");
const teamPageEl = document.getElementById("teamPage");
const statsPageEl = document.getElementById("statsPage");
const recordPageEl = document.getElementById("recordPage");
const equipmentPageEl = document.getElementById("equipmentPage");
const itemPageEl = document.getElementById("itemPage");
const categoryPageEl = document.getElementById("categoryPage");
const skillPageEl = document.getElementById("skillPage");
const imagePageEl = document.getElementById("imagePage");
const layoutPageEl = document.getElementById("layoutPage");
const logPageEl = document.getElementById("logPage");
const monsterTableBodyEl = document.getElementById("monsterTableBody");
const recordTableBodyEl = document.getElementById("recordTableBody");
const recordPaginationEl = document.getElementById("recordPagination");
const monsterModalEl = document.getElementById("monsterModal");
const monsterModalTitleEl = document.getElementById("monsterModalTitle");
const monsterFormEl = document.getElementById("monsterForm");
const monsterEditIndexEl = document.getElementById("monsterEditIndex");
const monsterLabelEl = document.getElementById("monsterLabel");
const monsterHpEl = document.getElementById("monsterHp");
const monsterMpEl = document.getElementById("monsterMp");
const monsterStEl = document.getElementById("monsterSt");
const monsterAtkEl = document.getElementById("monsterAtk");
const monsterMagicEl = document.getElementById("monsterMagic");
const monsterSpeedEl = document.getElementById("monsterSpeed");
const monsterAttackSpeedEl = document.getElementById("monsterAttackSpeed");
const monsterCastSpeedEl = document.getElementById("monsterCastSpeed");
const monsterDefenseEl = document.getElementById("monsterDefense");
const monsterResistanceEl = document.getElementById("monsterResistance");
const monsterAttackRangeEl = document.getElementById("monsterAttackRange");
const monsterRoleEl = document.getElementById("monsterRole");
const monsterSkillsEl = document.getElementById("monsterSkills");
const monsterCustomResourcesEl = document.getElementById("monsterCustomResources");
const monsterPortraitEl = document.getElementById("monsterPortrait");
const monsterPortraitPreviewEl = document.getElementById("monsterPortraitPreview");
const characterTableBodyEl = document.getElementById("characterTableBody");
const characterRoleFilterEl = document.getElementById("characterRoleFilter");
const factionPageEl = document.getElementById("factionPage");
const factionNameEl = document.getElementById("factionName");
const factionTableBodyEl = document.getElementById("factionTableBody");
const characterModalEl = document.getElementById("characterModal");
const characterModalTitleEl = document.getElementById("characterModalTitle");
const characterFormEl = document.getElementById("characterForm");
const characterEditIndexEl = document.getElementById("characterEditIndex");
const characterNameEl = document.getElementById("characterName");
const characterHpEl = document.getElementById("characterHp");
const characterMpEl = document.getElementById("characterMp");
const characterStEl = document.getElementById("characterSt");
const characterAtkEl = document.getElementById("characterAtk");
const characterMagicEl = document.getElementById("characterMagic");
const characterSpeedEl = document.getElementById("characterSpeed");
const characterAttackSpeedEl = document.getElementById("characterAttackSpeed");
const characterCastSpeedEl = document.getElementById("characterCastSpeed");
const characterDefenseEl = document.getElementById("characterDefense");
const characterResistanceEl = document.getElementById("characterResistance");
const characterAttackRangeEl = document.getElementById("characterAttackRange");
const characterRoleEl = document.getElementById("characterRole");
const characterFactionEl = document.getElementById("characterFaction");
const characterSkillsEl = document.getElementById("characterSkills");
const characterPortraitEl = document.getElementById("characterPortrait");
const characterPortraitPreviewEl = document.getElementById("characterPortraitPreview");
const statCharacterButtonsEl = document.getElementById("statCharacterButtons");
const statSelectedNameEl = document.getElementById("statSelectedName");
const statPointSummaryEl = document.getElementById("statPointSummary");
const statRowsEl = document.getElementById("statRows");
const statAbilityPreviewEl = document.getElementById("statAbilityPreview");
const equipmentCharacterButtonsEl = document.getElementById("equipmentCharacterButtons");
const equipmentSlotGridEl = document.getElementById("equipmentSlotGrid");
const equipmentSetControlsEl = document.getElementById("equipmentSetControls");
const equipmentItemTableBodyEl = document.getElementById("equipmentItemTableBody");
const equipmentAbilityPreviewEl = document.getElementById("equipmentAbilityPreview");
const equipmentItemSlotFilterEl = document.getElementById("equipmentItemSlotFilter");
const itemTableBodyEl = document.getElementById("itemTableBody");
const itemSlotFilterEl = document.getElementById("itemSlotFilter");
const itemModalEl = document.getElementById("itemModal");
const itemModalTitleEl = document.getElementById("itemModalTitle");
const itemFormEl = document.getElementById("itemForm");
const itemEditIndexEl = document.getElementById("itemEditIndex");
const itemNameEl = document.getElementById("itemName");
const itemSlotEl = document.getElementById("itemSlot");
const itemWeaponCategoryEl = document.getElementById("itemWeaponCategory");
const itemArmorCategoryEl = document.getElementById("itemArmorCategory");
const itemHandTypeEl = document.getElementById("itemHandType");
const itemWeaponSlotTypeEl = document.getElementById("itemWeaponSlotType");
const itemHpEl = document.getElementById("itemHp");
const itemMpEl = document.getElementById("itemMp");
const itemStEl = document.getElementById("itemSt");
const itemAtkEl = document.getElementById("itemAtk");
const itemMagicEl = document.getElementById("itemMagic");
const itemSpeedEl = document.getElementById("itemSpeed");
const itemAttackSpeedEl = document.getElementById("itemAttackSpeed");
const itemCastSpeedEl = document.getElementById("itemCastSpeed");
const itemDefenseEl = document.getElementById("itemDefense");
const itemResistanceEl = document.getElementById("itemResistance");
const itemAttackRangeEl = document.getElementById("itemAttackRange");
const itemAttackSkillEl = document.getElementById("itemAttackSkill");
const skillTableBodyEl = document.getElementById("skillTableBody");
const skillModalEl = document.getElementById("skillModal");
const skillModalTitleEl = document.getElementById("skillModalTitle");
const skillDeleteButtonEl = document.getElementById("skillDeleteButton");
const skillFormEl = document.getElementById("skillForm");
const skillEditIndexEl = document.getElementById("skillEditIndex");
const skillNameEl = document.getElementById("skillName");
const skillClassNameEl = document.getElementById("skillClassName");
const skillSlotEl = document.getElementById("skillSlot");
const skillCooldownEl = document.getElementById("skillCooldown");
const skillComboCooldownEl = document.getElementById("skillComboCooldown");
const skillComboCooldownFieldEl = document.getElementById("skillComboCooldownField");
const skillDescriptionEl = document.getElementById("skillDescription");
const skillCastTimeEl = document.getElementById("skillCastTime");
const skillCastReceivedDamagePercentEl = document.getElementById("skillCastReceivedDamagePercent");
const skillResourceCostsEl = document.getElementById("skillResourceCosts");
const skillActionsEl = document.getElementById("skillActions");
const layoutPageFilterEl = document.getElementById("layoutPageFilter");
const layoutControlRowsEl = document.getElementById("layoutControlRows");
const layoutFrameEl = document.getElementById("layoutFrame");
const layoutSelectionTitleEl = document.getElementById("layoutSelectionTitle");
const layoutSelectionHintEl = document.getElementById("layoutSelectionHint");
const layoutSelectedControlsEl = document.getElementById("layoutSelectedControls");
const weaponCategoryTableBodyEl = document.getElementById("weaponCategoryTableBody");
const armorCategoryTableBodyEl = document.getElementById("armorCategoryTableBody");
const weaponCategoryModalEl = document.getElementById("weaponCategoryModal");
const weaponCategoryModalTitleEl = document.getElementById("weaponCategoryModalTitle");
const weaponCategoryFormEl = document.getElementById("weaponCategoryForm");
const weaponCategoryEditIndexEl = document.getElementById("weaponCategoryEditIndex");
const weaponCategoryNameEl = document.getElementById("weaponCategoryName");
const weaponCategoryHandTypeEl = document.getElementById("weaponCategoryHandType");
const weaponCategoryAttackRangeEl = document.getElementById("weaponCategoryAttackRange");
const weaponCategoryAttackSpeedEl = document.getElementById("weaponCategoryAttackSpeed");
const weaponCategoryCastSpeedEl = document.getElementById("weaponCategoryCastSpeed");
const weaponCategoryAttackTypeEl = document.getElementById("weaponCategoryAttackType");
const weaponCategorySlotTypeEl = document.getElementById("weaponCategorySlotType");
const armorCategoryModalEl = document.getElementById("armorCategoryModal");
const armorCategoryModalTitleEl = document.getElementById("armorCategoryModalTitle");
const armorCategoryFormEl = document.getElementById("armorCategoryForm");
const armorCategoryEditIndexEl = document.getElementById("armorCategoryEditIndex");
const armorCategoryNameEl = document.getElementById("armorCategoryName");
const teamNameEl = document.getElementById("teamName");
const teamListEl = document.getElementById("teamList");
const teamSelectedNameEl = document.getElementById("teamSelectedName");
const teamMemberSummaryEl = document.getElementById("teamMemberSummary");
const teamMemberListEl = document.getElementById("teamMemberList");
const teamCharacterListEl = document.getElementById("teamCharacterList");
const battleScreenModalEl = document.getElementById("battleScreenModal");
const battleStatusTabBtnEl = document.getElementById("battleStatusTabBtn");
const battleLogTabBtnEl = document.getElementById("battleLogTabBtn");
const battleStatusPanelEl = document.getElementById("battleStatusPanel");
const battleLogPanelEl = document.getElementById("battleLogPanel");
const battleEventLogListEl = document.getElementById("battleEventLogList");

const ROLES = ["tank", "melee", "ranged", "healer", "special"];
const ROLE_ALIASES = {
  mlee: "melee"
};
const ROLE_LABELS = {
  tank: "1종 전투계열",
  melee: "2종 전투계열",
  ranged: "마법사",
  healer: "지원가",
  special: "특수"
};
const DEFAULT_FACTIONS = ["기본 진영"];
const CHARACTER_STAT_DEFS = [
  { key: "str", label: "힘" },
  { key: "vit", label: "체력" },
  { key: "agi", label: "민첩" },
  { key: "focus", label: "집중" },
  { key: "int", label: "지능" },
  { key: "wis", label: "지혜" }
];
const EQUIPMENT_SLOTS = [
  { key: "mainWeapon", label: "주무기" },
  { key: "subWeapon", label: "보조무기" },
  { key: "top", label: "상의" },
  { key: "bottom", label: "하의" },
  { key: "accessory", label: "장신구" },
  { key: "special", label: "특수장비" }
];
const WEAPON_SLOT_KEYS = ["mainWeapon", "subWeapon"];
const ARMOR_SLOT_KEYS = ["top", "bottom"];
const HAND_TYPES = [
  { key: "oneHand", label: "한손착용" },
  { key: "twoHand", label: "양손착용" }
];
const WEAPON_SLOT_TYPES = [
  { key: "mainOnly", label: "주무기 자리만" },
  { key: "subOnly", label: "보조무기 자리만" },
  { key: "both", label: "양쪽 다 착용 가능" }
];
const WEAPON_ATTACK_TYPES = [
  { key: "physical", label: "물리" },
  { key: "magic", label: "마법" }
];
const BARE_HAND_ATTACK_SPEED = 1;
const BARE_HAND_CAST_SPEED = 0.5;
const BARE_HAND_ATTACK_TYPE = "physical";
const DEFAULT_CATEGORIES = {
  weapons: [
    {"key": "glove", "label": "글러브", "handType": "oneHand", "attackRange": 1, "attackSpeed": 1, "castSpeed": 0.5, "attackType": "physical", "slotType": "both"},
    {"key": "crossbow", "label": "석궁", "handType": "twoHand", "attackRange": 5, "attackSpeed": 3.5, "castSpeed": 2, "attackType": "physical", "slotType": "mainOnly"},
    {"key": "whip", "label": "채찍", "handType": "oneHand", "attackRange": 3, "attackSpeed": 2.5, "castSpeed": 1, "attackType": "physical", "slotType": "both"},
    {"key": "oneHandAxe", "label": "한손도끼", "handType": "oneHand", "attackRange": 1, "attackSpeed": 2.5, "castSpeed": 1, "attackType": "physical", "slotType": "both"},
    {"key": "twoHandAxe", "label": "양손도끼", "handType": "twoHand", "attackRange": 1, "attackSpeed": 4, "castSpeed": 1.5, "attackType": "physical", "slotType": "mainOnly"},
    { key: "oneHandSword", label: "한손검", handType: "oneHand", attackRange: 0, attackSpeed: 1, castSpeed: 0.5, attackType: "physical", slotType: "both" },
    { key: "twoHandSword", label: "양손검", handType: "twoHand", attackRange: 0, attackSpeed: 1.2, castSpeed: 0.5, attackType: "physical", slotType: "mainOnly" },
    { key: "oneHandMace", label: "한손둔기", handType: "oneHand", attackRange: 0, attackSpeed: 1.1, castSpeed: 0.5, attackType: "physical", slotType: "both" },
    { key: "twoHandMace", label: "양손둔기", handType: "twoHand", attackRange: 0, attackSpeed: 1.3, castSpeed: 0.5, attackType: "physical", slotType: "mainOnly" },
    { key: "staff", label: "지팡이", handType: "twoHand", attackRange: 2, attackSpeed: 1, castSpeed: 1, attackType: "magic", slotType: "mainOnly" },
    { key: "bow", label: "활", handType: "twoHand", attackRange: 4, attackSpeed: 1, castSpeed: 0.5, attackType: "physical", slotType: "mainOnly" },
    { key: "gun", label: "총", handType: "twoHand", attackRange: 4, attackSpeed: 0.8, castSpeed: 0.5, attackType: "physical", slotType: "mainOnly" }
  ],
  armors: [
    { key: "plate", label: "판금" },
    { key: "chain", label: "사슬" },
    { key: "leather", label: "가죽" },
    { key: "cloth", label: "천" }
  ]
};
const ABILITY_ROWS = [
  ["HP", "hp"],
  ["MP", "mp"],
  ["ST", "st"],
  ["공격력", "atk"],
  ["마력", "magic"],
  ["이동속도", "speed"],
  ["공격속도", "attackSpeed"],
  ["시전속도", "castSpeed"],
  ["방어력", "defense"],
  ["저항력", "resistance"],
  ["사정거리", "attackRange"]
];
const CHARACTER_STAT_MAX = 50;
const CHARACTER_STAT_TOTAL = 150;
const CHARACTER_STAT_STEP = 10;
const DEFAULT_RESOURCE_VALUE = 100;
const MP_ACTION_COST = 5;
const MP_REGEN_PER_SECOND = 1;
const EXHAUSTED_MOVE_MULTIPLIER = 0.5;
const EXHAUSTED_ATTACK_SPEED_MULTIPLIER = 0.7;
const API_URLS = {
  stRules: "/api/st-rules",
  baseStats: "/api/base-stats",
  statRules: "/api/stat-rules",
  runes: "/api/runes",
  synergies: "/api/synergies",
  iconMappings: "/api/icon-mappings",
  monsters: "/api/monsters",
  characters: "/api/characters",
  factions: "/api/factions",
  teams: "/api/teams",
  records: "/api/records",
  items: "/api/items",
  categories: "/api/categories",
  skills: "/api/skills"
};
const DEFAULT_MONSTER_JSON = [
  { label: "슬라임", hp: 2000, mp: DEFAULT_RESOURCE_VALUE, st: DEFAULT_RESOURCE_VALUE, bp: 0, atk: 8, magic: 10, speed: 1.2, attackSpeed: 1, castSpeed: 0.5, defense: 0, resistance: 0, attackRange: 1, role: "melee" },
  { label: "오크", hp: 2000, mp: DEFAULT_RESOURCE_VALUE, st: DEFAULT_RESOURCE_VALUE, bp: 0, atk: 12, magic: 10, speed: 1, attackSpeed: 0.1, castSpeed: 3, defense: 0, resistance: 0, attackRange: 1, role: "ranged" },
  { label: "드래곤", hp: 2000, mp: DEFAULT_RESOURCE_VALUE, st: DEFAULT_RESOURCE_VALUE, bp: 0, atk: 20, magic: 10, speed: 1.2, attackSpeed: 1, castSpeed: 0.5, defense: 0, resistance: 0, attackRange: 1, role: "melee" }
];

const ROLE_STATS = {
  tank: { hp: 2000, mp: DEFAULT_RESOURCE_VALUE, st: DEFAULT_RESOURCE_VALUE, bp: 0, atk: 10, magic: 10, color: "gray", attackRange: 1, attackSpeed: 2, castSpeed: 1, defense: 0, resistance: 0, speedMultiplier: 1.2 },
  melee: { hp: 2000, mp: DEFAULT_RESOURCE_VALUE, st: DEFAULT_RESOURCE_VALUE, bp: 0, atk: 10, magic: 10, color: "yellow", attackRange: 1, attackSpeed: 1, castSpeed: 0.5, defense: 0, resistance: 0, speedMultiplier: 1.2 },
  ranged: { hp: 2000, mp: DEFAULT_RESOURCE_VALUE, st: DEFAULT_RESOURCE_VALUE, bp: 0, atk: 12, magic: 10, color: "blue", attackRange: 1, attackSpeed: 0.1, castSpeed: 3, defense: 0, resistance: 0, speedMultiplier: 1 },
  healer: { hp: 2000, mp: DEFAULT_RESOURCE_VALUE, st: DEFAULT_RESOURCE_VALUE, bp: 0, atk: 10, magic: 10, color: "violet", attackRange: 1, attackSpeed: 0.1, castSpeed: 2, defense: 0, resistance: 0, speedMultiplier: 1 },
  special: { hp: 2000, mp: DEFAULT_RESOURCE_VALUE, st: DEFAULT_RESOURCE_VALUE, bp: 0, atk: 10, magic: 10, color: "orange", attackRange: 1, attackSpeed: 1, castSpeed: 1, defense: 0, resistance: 0, speedMultiplier: 1 }
};

const BASE_ATTACK_COOLDOWN = 60;
const BATTLE_FRAME_MS = 1000 / 60;
const MAX_BATTLE_TICKS_PER_LOOP = 600;
const ATTACK_RANGE_UNIT = 30;
const COLLISION_DISTANCE = 10;
const UNIT_RADIUS = 5;
const MAX_PLAYER_SQUAD = 10;
const PROJECTILE_SPEED = 7;
const EFFECT_DURATION = 18;
const PORTRAIT_MAX_SIZE = 256;
const PORTRAIT_MAX_FILE_SIZE = 5 * 1024 * 1024;
const BATTLE_EVENT_LOG_LIMIT = 300;
const EFFECT_COLORS = {
  damage: "#fff18f",
  heal: "#8fffc1"
};

let allCharacters = [];
let playerSquad = [];
let enemySquad = [];
let projectiles = [];
let isBattleRunning = false;
let gameSpeed = 1;
let scale = 1;
let monsterJson = [];
let characterJson = [];
let factionsJson = [];
let teamsJson = [];
let battleRecordsJson = [];
let itemsJson = [];
let skillsJson = [];
let categoriesJson = {
  weapons: DEFAULT_CATEGORIES.weapons.map(category => ({ ...category })),
  armors: DEFAULT_CATEGORIES.armors.map(category => ({ ...category }))
};
let battleStartedAt = null;
let battleStartedAtText = "";
let lastBattleDurationMs = 0;
let lastResourceUpdateAt = null;
let selectedStatCharacterIndex = "";
let selectedEquipmentCharacterIndex = "";
let selectedItemSlotFilter = "all";
let selectedEquipmentItemSlotFilter = "all";
let selectedCharacterRoleFilter = "all";
let selectedTeamIndex = "";
let selectedTeamMemberIds = [];
let selectedBattleTeamIds = new Set();
let selectedBattleCharacterIds = new Set();
let selectedEnemyTeamIndex = "";
let selectedPreBattleSkillChoices = {};
let battleMode = "duel";
let duelCharacterIds = {player: [], enemy: []};
let duelMonsterIds = {player: [], enemy: []};
let duelSkillChoices = {player: {}, enemy: {}};
let selectedBattleScreenTab = "status";
let battleEventLogs = [];
// Presentation-only consumers can be disabled by the headless simulator.
// Combat events, contribution accounting and subscribers remain enabled.
let battlePresentationEnabled = true;
const portraitImageCache = new Map();
const portraitDrafts = {
  monster: { dataUrl: "", cleared: false },
  character: { dataUrl: "", cleared: false }
};

function createStats() {
  return { damage: 0, taken: 0, heal: 0 };
}

function normalizeRole(role) {
  const key = String(role ?? "").trim();
  return ROLE_ALIASES[key] ?? key;
}

function getRoleLabel(role) {
  return ROLE_LABELS[normalizeRole(role)] ?? role;
}

function normalizeCombatValue(value, fallback, min = 0) {
  const number = Number(value);
  return Number.isFinite(number) && number >= min ? number : fallback;
}

function normalizeBattleRules(rules = {}) {
  return {
    entryDelay: Math.max(0, Number(rules?.entryDelay) || 0),
    reviveCount: Math.max(0, Math.min(10, Math.floor(Number(rules?.reviveCount) || 0))),
    reviveDelay: Math.max(0, Number(rules?.reviveDelay) || 0),
    reviveHpPercent: Math.max(1, Math.min(100, Number(rules?.reviveHpPercent) || 50)),
    reviveMpPercent: Math.max(0, Math.min(100, Number(rules?.reviveMpPercent ?? 100))),
    reviveStPercent: Math.max(0, Math.min(100, Number(rules?.reviveStPercent ?? 100))),
    reviveInvulnerable: Math.max(0, Number(rules?.reviveInvulnerable) || 0),
    revivePosition: rules?.revivePosition === "start" ? "start" : "death"
  };
}

function getDefaultAbility(role, key) {
  return ROLE_STATS[normalizeRole(role)]?.[key] ?? ROLE_STATS.melee[key];
}

function createCharacterAttributes(source = {}) {
  return CHARACTER_STAT_DEFS.reduce((attributes, stat) => {
    const value = Number(source[stat.key] ?? 0);
    attributes[stat.key] = Math.max(0, Math.min(CHARACTER_STAT_MAX, Math.floor(value / CHARACTER_STAT_STEP) * CHARACTER_STAT_STEP));
    return attributes;
  }, {});
}

function getAttributeTotal(attributes) {
  return CHARACTER_STAT_DEFS.reduce((total, stat) => total + Number(attributes?.[stat.key] ?? 0), 0);
}

const BASE_STAT_MIN = {hp:1,atk:1,speed:0.1,attackSpeed:0.1,attackRange:1};
function normalizeBaseStats(rows) {
  return Object.fromEntries(ROLES.map(role => {
    const defaults = ROLE_STATS[role];
    const source = Array.isArray(rows) && rows.find(row => row?.role === role);
    const stats = {role, ...defaults, speed:defaults.speedMultiplier,
      attackSpeed:BARE_HAND_ATTACK_SPEED, castSpeed:BARE_HAND_CAST_SPEED};
    for (const [,key] of ABILITY_ROWS) {
      const value = source?.[key];
      if (Number.isFinite(value) && value >= (BASE_STAT_MIN[key] ?? 0)) stats[key] = value;
    }
    return [role,stats];
  }));
}
let baseStats = normalizeBaseStats([]);

function getBaseCharacterAbilities(role) {
  const normalizedRole = normalizeRole(role);
  const roleStat = baseStats[normalizedRole] ?? baseStats.melee;

  return {
    hp: roleStat.hp,
    mp: roleStat.mp,
    st: roleStat.st,
    bp: roleStat.bp,
    atk: roleStat.atk,
    magic: roleStat.magic,
    speed: roleStat.speed,
    attackSpeed: roleStat.attackSpeed,
    castSpeed: roleStat.castSpeed,
    defense: roleStat.defense,
    resistance: roleStat.resistance,
    attackRange: roleStat.attackRange
  };
}

// Each entry grants its signed change per complete interval of effective points.
const DEFAULT_STAT_RULES = {
  str: [["atk",1,1], ["defense",10,1]],
  vit: [["hp",1,50], ["defense",5,1], ["resistance",10,1]],
  agi: [["st",1,1], ["speed",5,0.1], ["attackSpeed",10,-0.1]],
  focus: [["atk",5,1], ["castSpeed",10,-0.1]],
  int: [["mp",10,10], ["magic",1,1], ["resistance",10,1]],
  wis: [["mp",1,1], ["resistance",5,1]]
};
let statRules = DEFAULT_STAT_RULES;

function normalizeStatRules(rows = []) {
  const rules = {...DEFAULT_STAT_RULES};
  for (const {stat, effects} of rows) {
    if (!Object.hasOwn(DEFAULT_STAT_RULES, stat) || !Array.isArray(effects)
      || effects.some(([key, step, value]) => !ABILITY_ROWS.some(([, field]) => field === key)
        || !Number.isSafeInteger(step) || step < 1 || !Number.isFinite(value))
      || new Set(effects.map(([key]) => key)).size !== effects.length) {
      throw new Error("스탯 능력치 설정을 확인하세요.");
    }
    rules[stat] = effects;
  }
  return rules;
}

function getStatAbilityBonus(attributes = {}) {
  const bonus = {hp:0, mp:0, st:0, bp:0, atk:0, magic:0, speed:0, attackSpeed:0,
    castSpeed:0, defense:0, resistance:0, attackRange:0};
  for (const stat in statRules) {
    const points = Number(attributes[stat]) || 0;
    for (const [key, step, value] of statRules[stat]) {
      bonus[key] += (step === 1 ? points : Math.floor(points / step)) * value;
    }
  }
  return bonus;
}

function getEquippedWeaponItemForCombat(character) {
  const equipment = createEquipmentSlots(character?.equipment, character);
  if (typeof isRobotCharacter === "function" && isRobotCharacter(character)) return getItemById(equipment[`modeWeapon_${getRobotModeId(character)}`]) ?? null;
  const mainWeapon = getItemById(equipment.mainWeapon);

  if (isWeaponItem(mainWeapon)) {
    return mainWeapon;
  }

  const subWeapon = getItemById(equipment.subWeapon);
  return isWeaponItem(subWeapon) ? subWeapon : null;
}

function getCharacterWeaponAttacks(character) {
  const equipment=createEquipmentSlots(character?.equipment,character);
  const rules=getEffectiveEquipmentRules(character);
  const dual = isDualWielding(character, equipment);
  const countedStandardTwoHand=new Set();
  return getCharacterEquipmentSlots(character).flatMap(slot=>{
    if (!isCharacterWeaponSlot(character,slot.key) || (typeof isRobotEquipmentSlotActive === "function" && !isRobotEquipmentSlotActive(character,slot.key))) return [];
    const item=getItemById(equipment[slot.key]);
    if (!isWeaponItem(item) || (rules.allowedWeaponCategories?.length && !canEquipItemToSlot(item,slot.key,character))) return [];
    if (item.handType === "twoHand" && !rules.twoHandSingleSlot) {
      if (countedStandardTwoHand.has(item.id)) return [];
      countedStandardTwoHand.add(item.id);
    }
    const category=getWeaponCategory(item.weaponCategory);
    if (!category) return [];
    const dualHand = dual && WEAPON_SLOT_KEYS.includes(slot.key);
    const rate = dualHand && slot.key === "subWeapon" ? OFF_HAND_ATK_RATE : 1;
    return [{slot:slot.key,dualHand,itemId:item.id,name:item.name,atk:Math.max(0,Number(item.atk) || 0)*rate,attackSkillId:item.attackSkillId ?? "",
      weaponCategory:category.key,attackType:category.attackType,attackRange:getBaseCharacterAbilities(character.role).attackRange + Math.max(0,Number(category.attackRange)||0),
      attackSpeed:Math.max(0.1,Number(category.attackSpeed)||BARE_HAND_ATTACK_SPEED),
      castSpeed:Math.max(0,Number(category.castSpeed)||0)}];
  });
}

function getWeaponCombatSettings(character) {
  const weapon = getEquippedWeaponItemForCombat(character);
  const category = weapon ? getWeaponCategory(weapon.weaponCategory) : null;
  const categoryAttackSpeed = Number(category?.attackSpeed);
  const categoryCastSpeed = Number(category?.castSpeed);

  if (!category) {
    const base = getBaseCharacterAbilities(character.role);
    return {
      attackSpeed: base.attackSpeed,
      castSpeed: base.castSpeed,
      attackType: BARE_HAND_ATTACK_TYPE
    };
  }

  return {
    attackSpeed: Number.isFinite(categoryAttackSpeed) && categoryAttackSpeed > 0 ? categoryAttackSpeed : BARE_HAND_ATTACK_SPEED,
    castSpeed: Math.max(0, Number.isFinite(categoryCastSpeed) ? categoryCastSpeed : BARE_HAND_CAST_SPEED),
    attackType: WEAPON_ATTACK_TYPES.some(type => type.key === category.attackType) ? category.attackType : BARE_HAND_ATTACK_TYPE
  };
}

function applyCharacterStatAbilities(character) {
  const attributes = createCharacterAttributes(character.attributes);
  const base = getBaseCharacterAbilities(character.role);
  const bonus = getStatAbilityBonus(getCharacterEffectiveAttributes(character));
  const equipmentRules = normalizeEquipmentRules(character.equipmentRules);
  const equipment = createEquipmentSlots(character.equipment, { ...character, equipmentRules });
  const equipmentBonus = getCharacterEquipmentBonus({ ...character, equipmentRules, equipment });
  const weaponCombat = getWeaponCombatSettings({ ...character, equipment });

  const result = {
    ...character,
    equipmentRules,
    attributes,
    equipment,
    hp: base.hp + bonus.hp + equipmentBonus.hp,
    mp: base.mp + bonus.mp + equipmentBonus.mp,
    st: base.st + bonus.st + equipmentBonus.st,
    bp: Math.max(0, Number(character.bp ?? base.bp + bonus.bp) || 0),
    atk: base.atk + bonus.atk + equipmentBonus.atk,
    magic: base.magic + bonus.magic + equipmentBonus.magic,
    speed: Math.round((base.speed + bonus.speed + equipmentBonus.speed) * 10) / 10,
    attackSpeed: isDualWielding(character, equipment) ? 1 : Math.max(0.1, Math.round((weaponCombat.attackSpeed + bonus.attackSpeed) * 100) / 100),
    castSpeed: Math.max(0, Math.round((weaponCombat.castSpeed + bonus.castSpeed) * 100) / 100),
    attackType: weaponCombat.attackType,
    defense: base.defense + bonus.defense + equipmentBonus.defense,
    resistance: base.resistance + bonus.resistance + equipmentBonus.resistance,
    attackRange: Math.max(1, base.attackRange + bonus.attackRange + equipmentBonus.attackRange)
  };
  for (const [, key] of ABILITY_ROWS) {
    result[key] += Number(character.runtimeSynergyModifiers?.[key]) || 0;
  }
  result.hp = Math.max(1, result.hp);
  result.mp = Math.max(0, result.mp); result.st = Math.max(0, result.st);
  // Keep negative stat modifiers within normalizeCombatJson's roster bounds.
  result.atk = Math.max(1, result.atk);
  result.magic = Math.max(0, result.magic);
  result.defense = Math.max(0, result.defense);
  result.resistance = Math.max(0, result.resistance);
  result.speed = Math.max(0.1, result.speed); result.attackRange = Math.max(1, result.attackRange);
  result.attackSpeed = Math.max(0.1, result.attackSpeed); result.castSpeed = Math.max(0, result.castSpeed);
  return result;
}

function getBattleElapsedSeconds() {
  if (battleStartedAt) {
    return Math.max(0.001, (Date.now() - battleStartedAt) / 1000);
  }

  return Math.max(0.001, lastBattleDurationMs / 1000);
}

function getUnitDps(unit) {
  const elapsedSeconds = getBattleElapsedSeconds();
  return (unit.stats?.damage ?? 0) / elapsedSeconds;
}

function getRoleColor(role) {
  return ROLE_STATS[normalizeRole(role)]?.color ?? "black";
}

function getUnitRange(unit) {
  const replacement=getBasicAttackReplacement(unit),action=replacement?.actions.find(action=>action.type === "deal_damage");if (action?.rangeMode === "custom") return getActionRangePixels(unit,action);
  return Math.max(1, Number(unit.attackRange ?? getDefaultAbility(unit.role, "attackRange"))) * ATTACK_RANGE_UNIT;
}

function getAttackCooldown(unit) {
  const replacement=getBasicAttackReplacement(unit);if (replacement?.fixedAttackInterval>0) return Math.max(1,Math.round(BASE_ATTACK_COOLDOWN*replacement.fixedAttackInterval));
  const attackSpeed = Math.max(0.1, Number(unit.attackSpeed ?? getDefaultAbility(unit.role, "attackSpeed")));
  const exhaustedMultiplier = unit.exhausted ? EXHAUSTED_ATTACK_SPEED_MULTIPLIER : 1;
  return Math.max(1, Math.round(BASE_ATTACK_COOLDOWN * (attackSpeed / exhaustedMultiplier)));
}

function getCastDuration(unit) {
  const castSpeed = Math.max(0, Number(unit.castSpeed ?? getDefaultAbility(unit.role, "castSpeed")));
  return Math.max(0, Math.round(BASE_ATTACK_COOLDOWN * castSpeed));
}

function isMagicRole(role) {
  return normalizeRole(role) === "ranged" || normalizeRole(role) === "healer";
}

function getUnitAttackType(unit) {
  if (WEAPON_ATTACK_TYPES.some(type => type.key === unit?.attackType)) {
    return getEffectiveWeaponAttack(unit).attackType;
  }

  return isMagicRole(unit?.role) ? "magic" : "physical";
}

function isMagicAttackUnit(unit) {
  return getUnitAttackType(unit) === "magic";
}

function isPhysicalAttackRole(role) {
  const normalizedRole = normalizeRole(role);
  return normalizedRole === "tank" || normalizedRole === "melee";
}

function isPhysicalAttackUnit(unit) {
  return getUnitAttackType(unit) === "physical";
}

function getReducedDamage(attacker, target, damageType = getUnitAttackType(attacker), rawDamageValue = null) {
  const rawDamage = Number(rawDamageValue ?? (damageType === "magic" ? attacker.magic : attacker.atk)) || 0;
  if (damageType === "fixed") {
    return Math.max(0, Math.round(rawDamage * 10) / 10);
  }

  const isMagicDamage = damageType === "magic";
  const mitigation = Math.max(isMagicDamage && target.allowNegativeResistance ? -Infinity : 0, Math.min(100, Number(isMagicDamage ? target.resistance : target.defense) || 0));
  return Math.max(0, Math.round(rawDamage * (1 - mitigation / 100) * 10) / 10);
}

function getHealAmount(healer) {
  return Math.max(0, Number(isMagicRole(healer.role) ? healer.magic : healer.atk) || 0);
}

function normalizeFactionName(value) {
  return String(value ?? "").trim();
}

function getDefaultFactionName() {
  return factionsJson[0] ?? DEFAULT_FACTIONS[0];
}

function createDefaultCharacterJson() {
  const characters = [];

  ROLES.forEach(role => {
    const roleStat = ROLE_STATS[role];

    for (let i = 0; i < 5; i++) {
      characters.push({
        name: `${role}${i + 1}`,
        hp: roleStat.hp,
        mp: roleStat.mp,
        st: roleStat.st,
        atk: roleStat.atk,
        magic: roleStat.magic,
        speed: roleStat.speedMultiplier,
        attackSpeed: roleStat.attackSpeed,
        castSpeed: roleStat.castSpeed,
        defense: roleStat.defense,
        resistance: roleStat.resistance,
        attackRange: roleStat.attackRange,
        role,
        faction: getDefaultFactionName()
      });
    }
  });

  return characters;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
    "'": "&#39;"
  }[char]));
}

function normalizePortrait(value) {
  const portrait = String(value ?? "").trim();
  if (portrait.startsWith("data:image/")) {
    return portrait;
  }

  if (portrait.startsWith("assets/images/portraits/") || /^assets\/images\/entities\/[^/\\?#]+\.(png|jpe?g|webp|gif)$/i.test(portrait)) {
    return portrait;
  }

  return "";
}

function normalizeCombatJson(items, defaults, nameKey) {
  if (!Array.isArray(items)) {
    return defaults.map(item => ({ ...item }));
  }

  if (items.length === 0) {
    return [];
  }

  const normalized = items
    .map(item => {
      const role = normalizeRole(item.role);
      const normalizedItem = {
        ...(nameKey==="label" ? {id:item.id,rank:item.rank,test:item.test,level:item.level,
          customResources:item.customResources,attackSkillId:item.attackSkillId,attackType:item.attackType} : {}),
        [nameKey]: String(item[nameKey] ?? item.label ?? item.name ?? "").trim(),
        ...(item.entityGrade != null ? {entityGrade:Math.max(1,Math.min(10,Math.floor(Number(item.entityGrade) || 2)))} : {}),
        hp: Number(item.hp),
        mp: normalizeCombatValue(item.mp, getDefaultAbility(role, "mp"), 0),
        st: normalizeCombatValue(item.st, getDefaultAbility(role, "st"), 0),
        bp: normalizeCombatValue(item.bp, getDefaultAbility(role, "bp") ?? 0, 0),
        atk: Number(item.atk),
        magic: normalizeCombatValue(item.magic, getDefaultAbility(role, "magic"), 0),
        speed: normalizeCombatValue(item.speed, getDefaultAbility(role, "speedMultiplier"), 0.1),
        attackSpeed: normalizeCombatValue(item.attackSpeed, getDefaultAbility(role, "attackSpeed"), 0.1),
        castSpeed: normalizeCombatValue(item.castSpeed, getDefaultAbility(role, "castSpeed"), 0),
        defense: Math.min(100, normalizeCombatValue(item.defense, getDefaultAbility(role, "defense"), 0)),
        resistance: Math.min(100, normalizeCombatValue(item.resistance, getDefaultAbility(role, "resistance"), -100000)),
        attackRange: normalizeCombatValue(item.attackRange, getDefaultAbility(role, "attackRange"), 1),
        role,
        skillIds: Array.isArray(item.skillIds) ? [...new Set(item.skillIds.map(String).filter(Boolean))] : [],
        skillSelections: Object.fromEntries(Object.entries(item.skillSelections ?? {}).filter(([,value]) => typeof value === 'string' || Array.isArray(value) && value.every(id => typeof id === 'string'))),
        portrait: normalizePortrait(item.portrait)
      };

      if (nameKey === "name") {
        const appearance = PortraitCatalog.normalize(item.appearance);
        if (appearance) normalizedItem.appearance = appearance;
        normalizedItem.attributes = createCharacterAttributes(item.attributes);
        normalizedItem.equipmentRules = normalizeEquipmentRules(item.equipmentRules);
        normalizedItem.battleRules = normalizeBattleRules(item.battleRules);
        const equipmentCharacter = normalizeCharacterEquipmentSets({...normalizedItem, equipment:item.equipment, equipmentSets:item.equipmentSets, activeEquipmentSet:item.activeEquipmentSet});
        normalizedItem.equipment = equipmentCharacter.equipment;
        normalizedItem.equipmentSets = equipmentCharacter.equipmentSets;
        normalizedItem.activeEquipmentSet = equipmentCharacter.activeEquipmentSet;
        normalizedItem.faction = normalizeFactionName(item.faction) || getDefaultFactionName();
        return applyCharacterStatAbilities(normalizedItem);
      }

      return normalizedItem;
    })
    .filter(item => item[nameKey] && item.hp > 0 && item.mp >= 0 && item.st >= 0 && item.bp >= 0 && item.atk > 0 && item.magic >= 0 && item.speed > 0
      && item.attackSpeed > 0 && item.castSpeed >= 0 && item.defense >= 0 && item.resistance >= 0 && item.attackRange >= 1 && ROLES.includes(item.role));

  return normalized.length > 0 ? normalized : defaults.map(item => ({ ...item }));
}

function getBattleUnitSide(unit) {
  if (unit?.side === "player" || playerSquad.includes(unit)) {
    return "player";
  }

  if (unit?.side === "enemy" || enemySquad.includes(unit)) {
    return "enemy";
  }

  return "neutral";
}

function formatBattleEventValue(value) {
  const number = Number(value) || 0;
  return Number.isInteger(number) ? String(number) : number.toFixed(1);
}

function recordBattleActionLog(event) {
  if (!battlePresentationEnabled) return;
  if (event.type !== 'shield_block' && (!['damaged', 'heal'].includes(event.type) || !(event.amount > 0))) return;
  battleEventLogs.push(event);
}

function clearBattleEventLogs() {
  battleEventLogs = [];
  renderBattleEventLogs();
}

