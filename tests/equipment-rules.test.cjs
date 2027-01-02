const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

test('item modifiers follow two-hand deduplication and add across distinct equipment', () => {
  const e=equipmentEngine();
  e.CHARACTER_STAT_DEFS=[{key:'str',label:'힘'}];
  e.createCharacterAttributes=source=>({str:Number(source?.str)||0});
  e.itemsJson[1].statModifiers={str:5};e.itemsJson[2].statModifiers={str:3};
  const c={attributes:{str:10},equipmentRules:{extraWeaponSlots:1},equipment:{mainWeapon:'two',subWeapon:'two',extraWeapon1:'two_b'}};
  assert.equal(e.getCharacterEffectiveAttributes(c).str,18);
  assert.equal(e.getCharacterEffectiveAttributes(c).str,18);
  assert.equal(c.attributes.str,10);
  assert.equal(e.getCharacterEffectiveAttributes({...c,equipment:{}}).str,10);
});

function equipmentEngine() {
  const categories = [
    {key:'sword',label:'한손검',handType:'oneHand',slotType:'both'},
    {key:'greatsword',label:'양손검',handType:'twoHand',slotType:'mainOnly'}
  ];
  const itemsJson = [
    {id:'one',name:'검',slot:'mainWeapon',weaponCategory:'sword',handType:'oneHand',atk:5},
    {id:'two',name:'대검',slot:'mainWeapon',weaponCategory:'greatsword',handType:'twoHand',atk:10},
    {id:'two_b',name:'대검2',slot:'mainWeapon',weaponCategory:'greatsword',handType:'twoHand',atk:12}
  ];
  const context = {
    EQUIPMENT_SLOTS:[{key:'mainWeapon',label:'주무기'},{key:'subWeapon',label:'보조무기'},{key:'top',label:'상의'}],
    WEAPON_SLOT_KEYS:['mainWeapon','subWeapon'],
    ABILITY_ROWS:[['공격력','atk']],
    itemsJson, characterJson:[], selectedEquipmentCharacterIndex:'',
    getEquippedWeaponItemForCombat:character=>itemsJson.find(i=>i.id===character.equipment?.mainWeapon),
    getWeaponControlPassive:()=>null, getBasicAttackReplacement:()=>null,
    isShieldGuard:()=>false, getBaseCharacterAbilities:()=>({attackRange:1}),
    getWeaponCategory:key=>categories.find(item=>item.key===key),
    getWeaponCategories:()=>categories,
    isArmorSlot:()=>false,
    escapeHtml:String
  };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(__dirname,'..','js/equipment.js'),'utf8'),context);
  return context;
}

test('equipment rules normalize and create up to five extra weapon slots', () => {
  const e=equipmentEngine();
  assert.deepEqual(JSON.parse(JSON.stringify(e.normalizeEquipmentRules({extraWeaponSlots:9,twoHandSingleSlot:true}))),{extraWeaponSlots:5,twoHandSingleSlot:true,sameTargetWeaponPenaltyPercent:0});
  const character={equipmentRules:{extraWeaponSlots:2,twoHandSingleSlot:false}};
  assert.deepEqual(Array.from(e.getCharacterEquipmentSlots(character),slot=>slot.key),['mainWeapon','subWeapon','top','extraWeapon1','extraWeapon2']);
  assert.equal(e.canEquipItemToSlot(e.itemsJson[0],'extraWeapon1',character),true);
  assert.equal(e.canEquipItemToSlot(e.itemsJson[1],'extraWeapon1',character),false);
});

test('normal two handed weapons occupy both base slots', () => {
  const e=equipmentEngine();
  const character={equipmentRules:{extraWeaponSlots:1,twoHandSingleSlot:false}};
  const equipment=e.createEquipmentSlots({},character);
  e.equipItemToSlot(equipment,e.itemsJson[1],'mainWeapon',character);
  assert.equal(equipment.mainWeapon,'two');
  assert.equal(equipment.subWeapon,'two');
  e.equipItemToSlot(equipment,e.itemsJson[0],'extraWeapon1',character);
  assert.equal(equipment.mainWeapon,'two');
  assert.equal(equipment.subWeapon,'two');
  assert.equal(equipment.extraWeapon1,'one');
});

test('single-slot two handed rule permits distinct weapons and counts both bonuses', () => {
  const e=equipmentEngine();
  const character={equipmentRules:{extraWeaponSlots:1,twoHandSingleSlot:true}};
  const equipment=e.createEquipmentSlots({},character);
  assert.equal(e.canEquipItemToSlot(e.itemsJson[1],'subWeapon',character),true);
  assert.equal(e.canEquipItemToSlot(e.itemsJson[2],'extraWeapon1',character),true);
  e.equipItemToSlot(equipment,e.itemsJson[1],'subWeapon',character);
  e.equipItemToSlot(equipment,e.itemsJson[2],'extraWeapon1',character);
  assert.equal(equipment.subWeapon,'two');
  assert.equal(equipment.extraWeapon1,'two_b');
  assert.equal(e.getCharacterEquipmentBonus({...character,equipment}).atk,22);
});

test('legacy equipment becomes set one and active equipment sets stay independent', () => {
  const e=equipmentEngine();
  const legacy=e.normalizeCharacterEquipmentSets({equipment:{mainWeapon:'one'}});
  assert.equal(legacy.equipmentSets.length,1);assert.equal(legacy.equipmentSets[0].name,'세트 1');assert.equal(legacy.equipment.mainWeapon,'one');
  const character=e.normalizeCharacterEquipmentSets({activeEquipmentSet:1,equipmentSets:[
    {name:'A',equipment:{mainWeapon:'one'}},{name:'B',equipment:{mainWeapon:'two'}}
  ]});
  assert.equal(character.equipment.mainWeapon,'two');
  character.equipment.mainWeapon='two_b';e.syncActiveEquipmentSet(character);
  assert.equal(character.equipmentSets[1].equipment.mainWeapon,'two_b');assert.equal(character.equipmentSets[0].equipment.mainWeapon,'one');
});

test('weapon category restrictions reject other weapons in every weapon slot and exclude invalid saved gear from bonuses',()=>{
 const e=equipmentEngine();const c={equipmentRules:{extraWeaponSlots:4,allowedWeaponCategories:['sword']},equipment:{mainWeapon:'one',subWeapon:'two',extraWeapon1:'two_b'}};
 for(const slot of ['mainWeapon','subWeapon','extraWeapon1']){assert.equal(e.canEquipItemToSlot(e.itemsJson[0],slot,c),true);assert.equal(e.canEquipItemToSlot(e.itemsJson[1],slot,c),false);}
 assert.equal(e.getCharacterEquipmentBonus(c).atk,5);assert.equal(e.getCharacterModifierItems(c).length,1);assert.equal(e.getCharacterEquipmentSlots(c).filter(slot=>e.isCharacterWeaponSlot(c,slot.key)).length,6);
});

test('viking back shield grants stats without defense procs and survives deselection',()=>{
 const e=equipmentEngine();let enabled=true;
 e.getBattleTraits=()=>({twoHandSingleSlot:true,backShieldSlot:enabled});
 e.normalizeItemSkillModifiers=x=>x ?? [];
 e.ABILITY_ROWS.push(['방어력','defense']);
 const shield={id:'shield',slot:'subWeapon',weaponCategory:'shield',handType:'oneHand',atk:0,defense:15,skillModifiers:[{coefficientPercent:200}]};e.itemsJson.push(shield);
 const c={equipment:{mainWeapon:'two',subWeapon:'two'}};
 assert.equal(e.getCharacterEquipmentBonus(c).atk,20);
 assert(e.canEquipItemToSlot(shield,'backShield',c));assert(!e.canEquipItemToSlot(e.itemsJson[0],'backShield',c));
 e.equipItemToSlot(c.equipment,shield,'backShield',c);
 assert.equal(c.equipment.mainWeapon,'two');assert.equal(c.equipment.subWeapon,'two');
 const ui=fs.readFileSync(path.join(__dirname,'..','js/ui.js'),'utf8'),start=ui.indexOf('function getCharacterWeaponAttacks(');e.BARE_HAND_ATTACK_SPEED=1;vm.runInContext(ui.slice(start,ui.indexOf('\n}',start)+2),e);assert.equal(e.getCharacterWeaponAttacks(c).length,2);
 assert.equal(e.getCharacterEquipmentBonus(c).defense,15);assert.equal(e.getCharacterShieldDefense(c),0);assert.equal(e.getCharacterItemSkillModifiers(c).length,0);
 enabled=false;const dormant=e.normalizeCharacterEquipmentSets(c);assert.equal(dormant.equipment.backShield,'shield');assert.equal(e.getCharacterEquipmentBonus(dormant).defense,0);
 enabled=true;assert.equal(e.getCharacterEquipmentBonus(dormant).defense,15);
});

test('robot equips four independent two handed mode weapons but counts only the active mode',()=>{
 const e=equipmentEngine();e.getSkillById=()=>null;vm.runInContext(fs.readFileSync(path.join(__dirname,'..','js/robot.js'),'utf8'),e);
 const c={equipmentRules:{robotModeWeapons:true},equipment:{},robotState:{mode:'knight'}};
 const slots=e.getCharacterEquipmentSlots(c).filter(slot=>slot.weaponOnly);assert.equal(slots.length,4);assert(!e.getCharacterEquipmentSlots(c).some(slot=>slot.key==='mainWeapon'));
 for(const slot of slots){assert(e.canEquipItemToSlot(e.itemsJson[1],slot.key,c));e.equipItemToSlot(c.equipment,e.itemsJson[1],slot.key,c);}
 assert.equal(Object.keys(c.equipment).length,4);assert.equal(e.getCharacterEquipmentBonus(c).atk,10);assert.equal(e.getCharacterModifierItems(c).length,1);
 c.equipment.modeWeapon_support='two_b';c.robotState.mode='support';assert.equal(e.getCharacterEquipmentBonus(c).atk,12);
 const normalized=e.normalizeCharacterEquipmentSets(c);assert.equal(normalized.equipment.modeWeapon_knight,'two');assert.equal(normalized.equipment.modeWeapon_support,'two_b');
});

test('inventory reserves worn copies but counts a paired weapon only once', () => {
  const e=equipmentEngine();
  e.Accounts={player:true,data:{counts:{two:1}}};
  const owner={equipment:{mainWeapon:'two',subWeapon:'two'}};
  const next={equipment:{}};
  e.characterJson=[owner,next];
  assert.equal(e.hasEquipmentCopy(e.itemsJson[1],next,'mainWeapon'),false);
  assert.equal(e.hasEquipmentCopy(e.itemsJson[1],owner,'mainWeapon'),true);
  e.Accounts.data.counts.two=2;
  assert.equal(e.hasEquipmentCopy(e.itemsJson[1],next,'mainWeapon'),true);
  owner.equipmentRules={twoHandSingleSlot:true};
  assert.equal(e.hasEquipmentCopy(e.itemsJson[1],next,'mainWeapon'),false);
});
