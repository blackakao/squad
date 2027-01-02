const ITEM_STORAGE_KEY = "squad-auto-battle-items";

function normalizeEquipmentRules(rules = {}) {
  return {
    ...(rules.robotModeWeapons === true ? {robotModeWeapons:true} : {}),
    ...(Array.isArray(rules?.allowedWeaponCategories) && rules.allowedWeaponCategories?.length ? {allowedWeaponCategories:[...new Set(rules.allowedWeaponCategories.map(String))]} : {}),
    extraWeaponSlots: Math.max(0, Math.min(5, Math.floor(Number(rules?.extraWeaponSlots) || 0))),
    twoHandSingleSlot: rules?.twoHandSingleSlot === true,
    sameTargetWeaponPenaltyPercent: Math.max(0, Math.min(100, Number(rules?.sameTargetWeaponPenaltyPercent) || 0))
  };
}

function getEffectiveEquipmentRules(character={}) {
  const rules=normalizeEquipmentRules(character.equipmentRules);
  const traits=typeof getBattleTraits === "function" ? getBattleTraits(character) : {};
  return {...rules,...(typeof getRobotPassive === "function" && getRobotPassive(character) ? {robotModeWeapons:true} : {}),twoHandSingleSlot:rules.twoHandSingleSlot || traits.twoHandSingleSlot === true,backShieldSlot:traits.backShieldSlot === true};
}

function getCharacterEquipmentSlots(character = {}) {
  const rules = getEffectiveEquipmentRules(character);
  return [
    ...(rules.robotModeWeapons && typeof getRobotWeaponSlots === "function" ? [...EQUIPMENT_SLOTS.filter(slot=>!isWeaponSlot(slot.key)),...getRobotWeaponSlots()] : EQUIPMENT_SLOTS),
    ...(rules.backShieldSlot || character.equipment?.backShield || character.equipmentSets?.some(set=>set.equipment?.backShield) ? [{key:"backShield",label:rules.backShieldSlot ? "등 방패 (능력치 전용)" : "등 방패 (비활성)",inactive:!rules.backShieldSlot}] : []),
    ...Array.from({ length: rules.extraWeaponSlots }, (_, index) => ({
      key: `extraWeapon${index + 1}`,
      label: `추가 무기 ${index + 1}`,
      weaponOnly: true
    }))
  ];
}

function createEquipmentSlots(source = {}, character = {}) {
  const circle = character.growth ? circleInfo(character.growth).circle : 5;
  return getCharacterEquipmentSlots(character).reduce((equipment, slot) => {
    const id = typeof source?.[slot.key] === "string" ? source[slot.key] : "";
    equipment[slot.key] = circle < 5 && id && getItemById(id)?.requiredCircle > circle ? "" : id;
    return equipment;
  }, {});
}

function normalizeEquipmentSets(character = {}) {
  const rawSets = Array.isArray(character.equipmentSets) && character.equipmentSets.length
    ? character.equipmentSets.slice(0, 3)
    : [{ name: "세트 1", equipment: character.equipment }];
  return rawSets.map((set, index) => ({
    name: String(set?.name ?? `세트 ${index + 1}`).trim() || `세트 ${index + 1}`,
    equipment: createEquipmentSlots(set?.equipment, character)
  }));
}

function normalizeCharacterEquipmentSets(character = {}) {
  const equipmentSets = normalizeEquipmentSets(character);
  const activeEquipmentSet = Math.max(0, Math.min(equipmentSets.length - 1, Math.floor(Number(character.activeEquipmentSet) || 0)));
  return {
    ...character,
    equipmentSets,
    activeEquipmentSet,
    equipment: createEquipmentSlots(equipmentSets[activeEquipmentSet].equipment, character)
  };
}

function syncActiveEquipmentSet(character) {
  const normalized = normalizeCharacterEquipmentSets(character);
  normalized.equipmentSets[normalized.activeEquipmentSet].equipment = createEquipmentSlots(character.equipment, normalized);
  character.equipmentSets = normalized.equipmentSets;
  character.activeEquipmentSet = normalized.activeEquipmentSet;
  character.equipment = createEquipmentSlots(normalized.equipmentSets[normalized.activeEquipmentSet].equipment, normalized);
  return character;
}

function isCharacterWeaponSlot(character, slotKey) {
  return isWeaponSlot(slotKey) || getCharacterEquipmentSlots(character).some(slot => slot.key === slotKey && slot.weaponOnly);
}

function createEmptyItemStats() {
  return ABILITY_ROWS.reduce((stats, [, key]) => {
    stats[key] = 0;
    return stats;
  }, {});
}

function createDefaultItemJson() {
  return [
    { id: "main_weapon_sample1", name: "주무기 샘플1", slot: "mainWeapon", weaponCategory: "oneHandSword", handType: "oneHand", ...createEmptyItemStats(), atk: 18, attackSpeed: -0.1, attackRange: 0 },
    { id: "sub_weapon_sample1", name: "보조무기 샘플1", slot: "subWeapon", weaponCategory: "oneHandSword", handType: "oneHand", ...createEmptyItemStats(), mp: 20, atk: 6, magic: 6, castSpeed: -0.1, attackRange: 0 },
    { id: "top_sample1", name: "상의 샘플1", slot: "top", armorCategory: "plate", ...createEmptyItemStats(), hp: 350, defense: 8, resistance: 2 },
    { id: "bottom_sample1", name: "하의 샘플1", slot: "bottom", armorCategory: "leather", ...createEmptyItemStats(), hp: 180, st: 30, speed: 0.1, defense: 4, resistance: 1 },
    { id: "accessory_sample1", name: "장신구 샘플1", slot: "accessory", ...createEmptyItemStats(), mp: 40, st: 20, atk: 4, magic: 10, castSpeed: -0.2, resistance: 5 },
    { id: "special_sample1", name: "특수장비 샘플1", slot: "special", ...createEmptyItemStats(), hp: 100, mp: 10, st: 10, atk: 3, magic: 3, speed: 0.1, defense: 1, resistance: 1 }
  ];
}

function isWeaponSlot(slotKey) {
  return WEAPON_SLOT_KEYS.includes(slotKey);
}

function isWeaponItem(item) {
  return isWeaponSlot(item?.slot);
}

function getWeaponCategoryLabel(categoryKey) {
  return getWeaponCategories().find(category => category.key === categoryKey)?.label ?? "-";
}

function getArmorCategoryLabel(categoryKey) {
  return getArmorCategories().find(category => category.key === categoryKey)?.label ?? "-";
}

function getHandTypeLabel(handTypeKey) {
  return HAND_TYPES.find(type => type.key === handTypeKey)?.label ?? "-";
}

function getDefaultWeaponCategory(item) {
  return isWeaponItem(item) || ["주무기 샘플1", "보조무기 샘플1", "강검"].includes(item?.name)
    ? "oneHandSword"
    : "";
}

function getDefaultHandType(item) {
  if (!isWeaponItem(item) && !["주무기 샘플1", "보조무기 샘플1", "강검"].includes(item?.name)) {
    return "";
  }

  return getWeaponCategory(item?.weaponCategory ?? "oneHandSword")?.handType ?? "oneHand";
}

function getDefaultArmorCategory(item) {
  return isArmorSlot(item?.slot) ? getArmorCategories()[0]?.key ?? "" : "";
}

const WEAPON_BASIC_SKILLS = Object.freeze({
  "oneHandMace": "skill_basic_oneHandMace",
  "twoHandMace": "skill_basic_twoHandMace",
  "oneHandAxe": "skill_basic_oneHandAxe",
  "twoHandAxe": "skill_basic_twoHandAxe",
  "단검": "skill_basic_dagger",
  "bow": "skill_basic_bow",
  "crossbow": "skill_basic_crossbow",
  "whip": "skill_basic_whip",
  "방패": "skill_basic_shield"
});

function getWeaponAttackSkillId(category, selected) {
  if (selected && !Object.values(WEAPON_BASIC_SKILLS).includes(selected)) return selected;
  return WEAPON_BASIC_SKILLS[category] || "";
}

function applyWeaponCategoryStats(item) {
  const category = getWeaponCategory(item.weaponCategory);
  if (!category) {
    return item;
  }

  return {
    ...item,
    weaponCategory: category.key,
    handType: category.handType,
    attackRange: category.attackRange,
    attackSpeed: category.attackSpeed,
    castSpeed: category.castSpeed,
    attackType: category.attackType,
    attackSkillId: getWeaponAttackSkillId(category.key,item.attackSkillId)
  };
}

function normalizeItemJson(items) {
  const defaults = createDefaultItemJson();
  if (!Array.isArray(items)) {
    return defaults;
  }

  const validSlots = EQUIPMENT_SLOTS.map(slot => slot.key);
  const normalized = items.map((item, index) => {
    const stats = createEmptyItemStats();
    ABILITY_ROWS.forEach(([, key]) => {
      const value = Number(item[key]);
      stats[key] = Number.isFinite(value) ? value : 0;
    });

    if (item.slot === "accessory") stats.attackRange = 0;
    return {
      requiredCircle: item.requiredCircle ?? 5,
      ...(item.baseItemId ? {baseItemId:item.baseItemId} : {}),
      id: String(item.id ?? `item_${Date.now()}_${index}`),
      name: String(item.name ?? "").trim(),
      ...(item.icon ? { icon: item.icon } : {}),
      slot: String(item.slot ?? ""),
      weaponCategory: String(item.weaponCategory ?? getDefaultWeaponCategory(item)),
      handType: String(item.handType ?? getDefaultHandType(item)),
      attackType: String(item.attackType ?? ""),
      attackSkillId: String(item.attackSkillId ?? ""),
      armorCategory: String(item.armorCategory ?? getDefaultArmorCategory(item)),
      ...(Object.keys(normalizeItemStatModifiers(item.statModifiers)).length ? {statModifiers:normalizeItemStatModifiers(item.statModifiers)} : {}),
      ...(normalizeItemSkillModifiers(item.skillModifiers).length ? {skillModifiers:normalizeItemSkillModifiers(item.skillModifiers)} : {}),
      ...stats
    };
  }).filter(item => item.name && validSlots.includes(item.slot))
    .map(item => {
      if (isWeaponItem(item)) {
        return applyWeaponCategoryStats({
          ...item,
          weaponCategory: getWeaponCategories().some(category => category.key === item.weaponCategory) ? item.weaponCategory : getWeaponCategories()[0]?.key
        });
      }

      if (isArmorSlot(item.slot)) {
        return {
          ...item,
          weaponCategory: "",
          handType: "",
          attackType: "",
          attackSkillId: "",
          armorCategory: getArmorCategories().some(category => category.key === item.armorCategory) ? item.armorCategory : getArmorCategories()[0]?.key
        };
      }

      return {
        ...item,
        armorCategory: "",
        weaponCategory: "",
        handType: "",
        attackType: "",
        attackSkillId: item.slot === "special" ? item.attackSkillId : ""
      };
    })
    .filter(item => !isWeaponItem(item) || item.weaponCategory);

  return normalized;
}

async function loadItemJson() {
  let rawJson = null;

  try {
    const response = await fetch(API_URLS.items, { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    rawJson = await response.json();
    localStorage.setItem(ITEM_STORAGE_KEY, JSON.stringify(rawJson));
    log("아이템 데이터를 불러왔습니다.", "item");
  } catch (error) {
    logError("item", "아이템 API 데이터를 읽지 못했습니다. 브라우저 저장소를 확인합니다.", error);
  }

  if (!rawJson) {
    try {
      rawJson = JSON.parse(localStorage.getItem(ITEM_STORAGE_KEY) || "null");
      if (rawJson) {
        logWarn("item", "아이템 API 대신 브라우저 저장소 데이터를 사용합니다.");
      }
    } catch (error) {
      logError("item", "브라우저 저장소의 아이템 데이터를 읽지 못했습니다.", error);
      rawJson = null;
    }
  }

  itemsJson = normalizeItemJson(rawJson || createDefaultItemJson());
}

async function saveItemJson() {
  try {
    itemsJson = normalizeItemJson(await saveJsonFile("items", itemsJson.filter(i=>!i.baseItemId)));
    localStorage.setItem(ITEM_STORAGE_KEY, JSON.stringify(itemsJson));
    log("아이템 데이터가 API와 브라우저 저장소에 저장되었습니다.", "item");
  } catch (error) {
    logError("item", "아이템 API 저장에 실패했습니다.", error);
    throw error;
  }
}

function getItemById(itemId) {
  return itemsJson.find(item => item.id === itemId);
}

function getCharacterArmorCategory(character) {
  // Mixed armor uses the torso first, then the first equipped armor piece.
  const torso=getItemById(character?.equipment?.top);
  return torso?.armorCategory || getCharacterModifierItems(character).find(item=>item.armorCategory)?.armorCategory || "";
}

const OFF_HAND_ATK_RATE = 0.7;

function isDualWielding(character, equipment = character.equipment) {
  if (!equipment?.mainWeapon || !equipment.subWeapon || getEffectiveEquipmentRules(character).robotModeWeapons) return false;
  if (getWeaponControlPassive(character) || getBasicAttackReplacement(character)) return false;
  return WEAPON_SLOT_KEYS.every(slot => {
    const item = getItemById(equipment[slot]);
    return isWeaponItem(item) && !["shield", "방패"].includes(item.weaponCategory)
      && getWeaponCategory(item.weaponCategory)?.handType === "oneHand"
      && !isShieldGuard(item.attackSkillId) && canEquipItemToSlot(item, slot, character);
  });
}

function dualWieldSummary() {
  return `쌍수 · 오른손 → 왼손 1초 간격 · 보조무기 공격력 ${OFF_HAND_ATK_RATE * 100}% · 물리 기본 공격 ST +${stRules.dualWieldPercent}%`;
}

function getCharacterEquipmentBonus(character) {
  const dual = isDualWielding(character);
  const equipment = createEquipmentSlots(character?.equipment, character);
  const countedTwoHandIds = new Set();
  const primaryWeapon = getEquippedWeaponItemForCombat(character);
  let rangeCounted = false;

  return getCharacterEquipmentSlots(character).reduce((bonus, slot) => {
    const item = getItemById(equipment[slot.key]);
    if ((typeof isRobotEquipmentSlotActive === "function" && !isRobotEquipmentSlotActive(character,slot.key)) || slot.inactive || !item || (slot.key === "backShield" && !canEquipItemToSlot(item,slot.key,character)) || (isWeaponItem(item) && getEffectiveEquipmentRules(character).allowedWeaponCategories?.length && !canEquipItemToSlot(item,slot.key,character))) {
      return bonus;
    }

    if (isWeaponItem(item) && item.handType === "twoHand" && !getEffectiveEquipmentRules(character).twoHandSingleSlot) {
      if (countedTwoHandIds.has(item.id)) {
        return bonus;
      }
      countedTwoHandIds.add(item.id);
    }

    ABILITY_ROWS.forEach(([, key]) => {
      if (isWeaponItem(item) && (key === "attackSpeed" || key === "castSpeed")) {
        return;
      }
      if (isWeaponItem(item) && key === "attackRange") {
        if (rangeCounted || item.id !== primaryWeapon?.id) return;
        rangeCounted = true;
      }
      const rate = dual && slot.key === "subWeapon" && key === "atk" ? OFF_HAND_ATK_RATE : 1;
      bonus[key] += (Number(item[key]) || 0) * rate;
    });
    return bonus;
  }, createEmptyItemStats());
}

function getCharacterBaseWithoutEquipment(character) {
  return applyCharacterStatAbilities({
    ...character,
    equipment: createEquipmentSlots({}, character)
  });
}

function getCharacterShieldDefense(character) {
  return getCharacterModifierItems(character,{excludeBackShield:true}).filter(item=>["shield","방패"].includes(item.weaponCategory)).reduce((sum,item)=>sum+Math.max(0,Number(item.defense) || 0),0);
}

function getCharacterModifierItems(character,{excludeBackShield=false}={}) {
  const seen = new Set();
  return getCharacterEquipmentSlots(character).flatMap(slot => {
    if (excludeBackShield && slot.key === "backShield") return [];
    const item = getItemById(character?.equipment?.[slot.key]);
    if ((typeof isRobotEquipmentSlotActive === "function" && !isRobotEquipmentSlotActive(character,slot.key)) || slot.inactive || !item || (slot.key === "backShield" && !canEquipItemToSlot(item,slot.key,character)) || (isWeaponItem(item) && getEffectiveEquipmentRules(character).allowedWeaponCategories?.length && !canEquipItemToSlot(item,slot.key,character))) return [];
    if (isWeaponItem(item) && item.handType === "twoHand" && !getEffectiveEquipmentRules(character).twoHandSingleSlot) {
      if (seen.has(item.id)) return [];
      seen.add(item.id);
    }
    return [item];
  });
}

function normalizeItemStatModifiers(source = {}) {
  return Object.fromEntries(CHARACTER_STAT_DEFS.flatMap(({key}) => {
    const value = Number(source?.[key]);
    return Number.isFinite(value) && value !== 0 ? [[key, value]] : [];
  }));
}

function getCharacterEffectiveAttributes(character) {
  const attributes = createCharacterAttributes(character.attributes);
  const items = getCharacterModifierItems(character);
  for (const {key} of CHARACTER_STAT_DEFS) {
    attributes[key] = Math.max(0, attributes[key] + (Number(character.runtimeSynergyModifiers?.[key]) || 0) + items.reduce((sum, item) => sum + (Number(item.statModifiers?.[key]) || 0), 0));
  }
  return attributes;
}

function getSpecialEquipmentSkillId(character) {
  return getCharacterModifierItems(character).find(item => item.slot === "special")?.attackSkillId || "";
}

function getCharacterItemSkillModifiers(character) {
  return getCharacterModifierItems(character,{excludeBackShield:true}).flatMap(item => normalizeItemSkillModifiers(item.skillModifiers));
}

async function saveEquipmentSetChange(character) {
  characterJson[Number(selectedEquipmentCharacterIndex)] = applyCharacterStatAbilities(syncActiveEquipmentSet(character));
  await saveCharacterJson();
  playerSquad = [];
  refreshCharacterUI();
  renderEquipmentPage();
}

async function activateEquipmentSet(index) {
  const character = characterJson[selectedEquipmentCharacterIndex];
  if (!character) return;
  syncActiveEquipmentSet(character);
  const target = Math.max(0, Math.min(character.equipmentSets.length - 1, Number(index) || 0));
  character.activeEquipmentSet = target;
  character.equipment = createEquipmentSlots(character.equipmentSets[target].equipment, character);
  try {
    await saveEquipmentSetChange(character);
  } catch (error) {
    logError("equipment", "장비 세트 전환 저장 처리 중 실패했습니다.", error);
    alert("장비 세트를 전환하지 못했습니다.");
  }
}

async function copyActiveEquipmentSet() {
  const character = characterJson[selectedEquipmentCharacterIndex];
  if (!character) return;
  syncActiveEquipmentSet(character);
  if (character.equipmentSets.length >= 3) return;
  const source = character.equipmentSets[character.activeEquipmentSet];
  character.equipmentSets.push({name:`세트 ${character.equipmentSets.length + 1}`, equipment:createEquipmentSlots(source.equipment, character)});
  character.activeEquipmentSet = character.equipmentSets.length - 1;
  character.equipment = createEquipmentSlots(character.equipmentSets[character.activeEquipmentSet].equipment, character);
  try {
    await saveEquipmentSetChange(character);
  } catch (error) {
    logError("equipment", "장비 세트 복제 저장 처리 중 실패했습니다.", error);
    alert("장비 세트를 복제하지 못했습니다.");
  }
}

async function deleteActiveEquipmentSet() {
  const character = characterJson[selectedEquipmentCharacterIndex];
  if (!character) return;
  syncActiveEquipmentSet(character);
  if (character.equipmentSets.length <= 1) return;
  character.equipmentSets.splice(character.activeEquipmentSet, 1);
  character.activeEquipmentSet = Math.min(character.activeEquipmentSet, character.equipmentSets.length - 1);
  character.equipment = createEquipmentSlots(character.equipmentSets[character.activeEquipmentSet].equipment, character);
  try {
    await saveEquipmentSetChange(character);
  } catch (error) {
    logError("equipment", "장비 세트 삭제 저장 처리 중 실패했습니다.", error);
    alert("장비 세트를 삭제하지 못했습니다.");
  }
}

function canEquipItemToSlot(item, slotKey, character = null) {
  if (!item) {
    return false;
  }
  if (character?.growth && circleInfo(character.growth).circle < (item.requiredCircle ?? 5)) return false;
  if (slotKey.startsWith("modeWeapon_") && getEffectiveEquipmentRules(character ?? {}).robotModeWeapons) return isWeaponItem(item) && !["shield","방패"].includes(item.weaponCategory);
  if (slotKey === "backShield") return getEffectiveEquipmentRules(character ?? {}).backShieldSlot && ["shield","방패"].includes(item.weaponCategory);

  if (isWeaponItem(item)) {
    const category = getWeaponCategory(item.weaponCategory);
    if (!(character ? isCharacterWeaponSlot(character, slotKey) : isWeaponSlot(slotKey)) || !category) {
      return false;
    }

    const rules = getEffectiveEquipmentRules(character ?? {});
    if (rules.allowedWeaponCategories?.length && !rules.allowedWeaponCategories.includes(item.weaponCategory)) return false;
    if (slotKey.startsWith("extraWeapon")) return category.handType === "oneHand" || rules.twoHandSingleSlot;
    if (category.handType === "twoHand" && rules.twoHandSingleSlot) return true;

    if (category.slotType === "mainOnly") {
      return slotKey === "mainWeapon";
    }

    if (category.slotType === "subOnly") {
      return slotKey === "subWeapon";
    }

    return true;
  }

  return item.slot === slotKey;
}

function clearTwoHandWeaponIfNeeded(equipment, slotKey, character = null) {
  if (!(character ? isCharacterWeaponSlot(character, slotKey) : isWeaponSlot(slotKey))) {
    return;
  }

  const currentItem = getItemById(equipment[slotKey]);
  if (isWeaponItem(currentItem) && currentItem.handType === "twoHand") {
    if (getEffectiveEquipmentRules(character ?? {}).twoHandSingleSlot) return;
    getCharacterEquipmentSlots(character ?? {}).filter(slot => isCharacterWeaponSlot(character ?? {}, slot.key)).forEach(({ key: weaponSlot }) => {
      if (equipment[weaponSlot] === currentItem.id) {
        equipment[weaponSlot] = "";
      }
    });
  }
}

function equipItemToSlot(equipment, item, slotKey, character = null) {
  if (character && !canEquipItemToSlot(item,slotKey,character)) return;
  if (slotKey === "backShield" || slotKey.startsWith("modeWeapon_")) {equipment[slotKey]=item.id;return;}
  if (isWeaponItem(item)) {
    const rules = getEffectiveEquipmentRules(character);
    if (isWeaponSlot(slotKey)) {
      WEAPON_SLOT_KEYS.forEach(key => clearTwoHandWeaponIfNeeded(equipment, key, character));
    }

    if (getWeaponCategory(item.weaponCategory)?.handType === "twoHand" && !rules.twoHandSingleSlot) {
      WEAPON_SLOT_KEYS.forEach(weaponSlot => {
        equipment[weaponSlot] = item.id;
      });
      return;
    }
  }

  equipment[slotKey] = item.id;
}

// Ownership includes worn copies. A standard paired weapon consumes one copy.
function hasEquipmentCopy(item, character, slot) {
  if (!globalThis.Accounts?.player || character.equipment[slot] === item.id) return true;
  let free = Accounts.data.counts[item.id] ?? 0;
  for (const owner of characterJson) {
    const gear = owner.equipment;
    free -= Object.values(gear).filter(id=>id===item.id).length;
    if (item.handType==="twoHand" && !getEffectiveEquipmentRules(owner).twoHandSingleSlot &&
        gear.mainWeapon===item.id && gear.subWeapon===item.id) free++;
  }
  return free>0;
}

function equipSelectedInventoryItem(slotKey) {
  if (!selectedInventoryItemId) return;
  return dropEquipmentItem({preventDefault() {}, dataTransfer: {getData: () => selectedInventoryItemId}}, slotKey);
}

async function dropEquipmentItem(event, slotKey) {
  event.preventDefault();
  const character = characterJson[selectedEquipmentCharacterIndex];
  const item = getItemById(event.dataTransfer.getData("text/plain"));
  endEquipmentDrag();
  if (!character || !canEquipItemToSlot(item, slotKey, character)) {
    alert(character && item && circleInfo(character.growth).circle < item.requiredCircle
      ? `요구 ${item.requiredCircle}서클 · 현재 ${circleInfo(character.growth).circle}서클입니다.`
      : "해당 슬롯에 착용할 수 없는 장비입니다.");
    return;
  }

  if (!hasEquipmentCopy(item,character,slotKey)) {
    alert("보유 수량을 모두 착용 중입니다.");
    return;
  }
  character.equipment = createEquipmentSlots(character.equipment, character);
  equipItemToSlot(character.equipment, item, slotKey, character);
  syncActiveEquipmentSet(character);
  characterJson[Number(selectedEquipmentCharacterIndex)] = applyCharacterStatAbilities(character);
  try {
    await saveCharacterJson();
    playerSquad = [];
    refreshCharacterUI();
    renderEquipmentPage();
  } catch (error) {
    logError("equipment", "장비 착용 저장 처리 중 실패했습니다.", error);
    alert("장비 착용 정보를 저장하지 못했습니다.");
  }
}

function removeEquipmentFromSlot(character,slotKey) {
  const currentItem = getItemById(character.equipment[slotKey]);
  if (!slotKey.startsWith("modeWeapon_") && isWeaponItem(currentItem) && currentItem.handType === "twoHand" && !getEffectiveEquipmentRules(character).twoHandSingleSlot) {
    WEAPON_SLOT_KEYS.forEach(weaponSlot => {
      if (character.equipment[weaponSlot] === currentItem.id) {
        character.equipment[weaponSlot] = "";
      }
    });
  } else {
    character.equipment[slotKey] = "";
  }
}

async function unequipItem(slotKey) {
  const character = characterJson[selectedEquipmentCharacterIndex];
  if (!character) {
    return;
  }

  character.equipment = createEquipmentSlots(character.equipment, character);
  removeEquipmentFromSlot(character,slotKey);
  syncActiveEquipmentSet(character);
  characterJson[Number(selectedEquipmentCharacterIndex)] = applyCharacterStatAbilities(character);
  try {
    await saveCharacterJson();
    playerSquad = [];
    refreshCharacterUI();
    renderEquipmentPage();
  } catch (error) {
    logError("equipment", "장비 해제 저장 처리 중 실패했습니다.", error);
    alert("장비 해제 정보를 저장하지 못했습니다.");
  }
}

const ITEM_TABLE_COLUMNS = [['category','카테고리'],['name','이름'],['handType','착용방식'],['atk','공격력'],['magic','마력'],['defense','방어력'],['resistance','저항력'],['attackRange','사정거리'],['skill','작동스킬'],['extra','부가 능력치']];
const ITEM_SECONDARY_STATS = [['HP','hp'],['MP','mp'],['ST','st'],['이동속도','speed'],['공격속도','attackSpeed'],['시전속도','castSpeed']];
let itemTableSort = {key:'', direction:1};
let itemMutationPending = false;
async function saveItemFromForm(event) {
  event.preventDefault();
  if (itemMutationPending) return;
  let modifiers;
  try { modifiers=readItemModifiers(); } catch(error) { alert(error.message);return; }
  const before=itemsJson.slice();
  const editIndex = itemEditIndexEl.value;
  const isWeapon = isWeaponSlot(itemSlotEl.value);
  const weaponCategory = isWeapon ? getWeaponCategory(itemWeaponCategoryEl.value) : null;
  const item = {
    requiredCircle: Number(document.getElementById("itemCircle").value),
    ...modifiers,
    ...(editIndex !== "" && itemsJson[Number(editIndex)].icon ? { icon: itemsJson[Number(editIndex)].icon } : {}),
    id: editIndex !== "" ? itemsJson[Number(editIndex)].id : `item_${Date.now()}`,
    name: itemNameEl.value.trim(),
    slot: itemSlotEl.value,
    weaponCategory: isWeapon ? weaponCategory?.key ?? "" : "",
    handType: isWeapon ? weaponCategory?.handType ?? "" : "",
    attackType: isWeapon ? weaponCategory?.attackType ?? BARE_HAND_ATTACK_TYPE : "",
    attackSkillId: isWeapon ? getWeaponAttackSkillId(weaponCategory?.key,itemAttackSkillEl?.value) : itemSlotEl.value === "special" ? itemAttackSkillEl?.value ?? "" : "",
    armorCategory: isArmorSlot(itemSlotEl.value) ? itemArmorCategoryEl.value : "",
    hp: Number(itemHpEl.value),
    mp: Number(itemMpEl.value),
    st: Number(itemStEl.value),
    atk: Number(itemAtkEl.value),
    magic: Number(itemMagicEl.value),
    speed: Number(itemSpeedEl.value),
    attackSpeed: isWeapon ? Number(weaponCategory?.attackSpeed ?? 0) : Number(itemAttackSpeedEl.value),
    castSpeed: isWeapon ? Number(weaponCategory?.castSpeed ?? BARE_HAND_CAST_SPEED) : Number(itemCastSpeedEl.value),
    defense: Number(itemDefenseEl.value),
    resistance: Number(itemResistanceEl.value),
    attackRange: isWeapon ? Number(weaponCategory?.attackRange ?? 0) : itemSlotEl.value === "accessory" ? 0 : Number(itemAttackRangeEl.value)
  };

  if (!item.name || !EQUIPMENT_SLOTS.some(slot => slot.key === item.slot) || (isWeapon && !item.weaponCategory)) {
    alert("아이템 정보를 올바르게 입력하세요.");
    return;
  }

  if (editIndex !== "") {
    itemsJson[Number(editIndex)] = item;
  } else {
    itemsJson.push(item);
  }

  itemMutationPending=true;
  try {
    await saveItemJson();
  } catch (error) {
    itemsJson=before;
    logError("item", "아이템 저장 요청이 실패했습니다.", error);
    alert("아이템 데이터를 저장하지 못했습니다.");
    return;
  } finally { itemMutationPending=false; }

  try {
    await loadCharacterJson();
    renderItemPage();
    if (!equipmentPageEl.classList.contains("hidden")) {
      renderEquipmentPage();
    }
    closeItemModal();
  } catch (error) {
    logError("item", "아이템 저장 후 화면 갱신 중 실패했습니다.", error);
    alert("아이템은 저장됐지만 화면 갱신 중 문제가 발생했습니다.");
  }
}

async function deleteItemFromModal() {
  if (itemMutationPending || itemEditIndexEl.value==='') return;
  const index=Number(itemEditIndexEl.value), item=itemsJson[index];
  if(!item || item.baseItemId) return;
  itemMutationPending=true;
  let rawCharacters;
  try {
  // Characters (all saved loadouts) are the only persistent item-ID owners.
  // Detach first: if item saving fails, the item remains and no reference dangles.
  const response=await fetch(API_URLS.characters,{cache:'no-store'});
  if(!response.ok) { alert('장착 참조를 확인하지 못했습니다. 다시 시도하세요.');return; }
  rawCharacters=await response.json();
  } catch(error) {
    logError('item','장착 참조 조회 실패',error);
    alert('장착 참조를 확인하지 못했습니다. 다시 시도하세요.');return;
  } finally { itemMutationPending=false; }
  const family = new Set(itemsJson.filter(i=>i.id===item.id || i.baseItemId===item.id).map(i=>i.id));
  const references=rawCharacters.filter(c=>[c.equipment,...(c.equipmentSets ?? []).map(s=>s.equipment)]
    .some(gear=>Object.values(gear ?? {}).some(id=>family.has(id)))).map(c=>c.name);
  if (!window.confirm(`"${item.name}"${family.size>1 ? " 및 연결된 하위 서클 장비" : ""} 아이템을 삭제하시겠습니까?`+(references.length ? `\n장착 중: ${references.join(', ')}\n모든 장비 세트에서 해제됩니다.` : ''))) return;
  const cleaned=structuredClone(rawCharacters);
  for (const character of cleaned) {
    for (const equipment of [character.equipment,...(character.equipmentSets ?? []).map(set=>set.equipment)]) {
      if(equipment) for (const key of Object.keys(equipment)) if(family.has(equipment[key])) equipment[key]='';
    }
  }
  itemMutationPending=true;
  const before=itemsJson.slice();
  try {
    if(references.length) await saveJsonFile('characters',cleaned);
    itemsJson.splice(index,1);
    await saveItemJson();
  } catch(error) {
    itemsJson=before;
    logError('item','아이템 삭제 저장 실패',error);
    alert('아이템을 삭제하지 못했습니다. 장비 해제가 먼저 저장됐을 수 있습니다. 장착 상태를 확인하고 다시 시도하세요.');
    return;
  } finally {
    itemMutationPending=false;
    await loadCharacterJson();
    renderItemPage();renderEquipmentPage();refreshCharacterUI();
  }
  closeItemModal();
}
