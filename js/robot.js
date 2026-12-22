// Four-mode robot: equipment ownership is persistent; combat phase is battle-local.
const ROBOT_MODES=[{id:"knight",name:"기사메카모드",role:"tank"},{id:"assassin",name:"암살자메카모드",role:"melee"},{id:"destroyer",name:"파괴자메카모드",role:"ranged"},{id:"support",name:"지원가메카모드",role:"healer"}];
function getRobotPassive(unit) {return (unit?.skillIds ?? []).map(getSkillById).find(skill=>skill?.robotCycle);}
function isRobotCharacter(unit) {return unit?.equipmentRules?.robotModeWeapons === true || Boolean(getRobotPassive(unit));}
function getRobotModeId(unit) {const passive=getRobotPassive(unit);return unit?.robotState?.mode ?? (ROBOT_MODES.some(mode=>mode.id===unit?.skillSelections?.[passive?.id]) ? unit.skillSelections[passive.id] : "knight");}
function getRobotWeaponSlots() {return ROBOT_MODES.map(mode=>({key:`modeWeapon_${mode.id}`,label:`${mode.name} 주무기`,weaponOnly:true}));}
function isRobotEquipmentSlotActive(unit,key) {return !isRobotCharacter(unit) || !key.startsWith("modeWeapon_") || key===`modeWeapon_${getRobotModeId(unit)}`;}
function getRobotOptions(unit) {const passive=getRobotPassive(unit);return passive ? getRuntimeSelectionSkill(unit,passive).robotCycle : null;}
function getRobotStatEffects(unit) {
 if (!unit.robotState?.initialized || isUnitSkillDisabled(unit,getRobotPassive(unit))) return [];
 const state=unit.robotState,mode=getRobotPassive(unit)?.robotCycle?.modes.find(mode=>mode.id===state.mode);
 return [...(mode?.effects ?? []),...Object.entries(state.growth ?? {}).map(([stat,value])=>({stat,mode:"flat",value}))].map((effect,index)=>({...effect,id:`robot_mode_${index}`,kind:"buff",stacks:1}));
}
function makeRobotLoadouts(character) {
 if (!isRobotCharacter(character)) return null;
 return ROBOT_MODES.map(mode=>{
  const build=source=>{
   const c=applyCharacterStatAbilities({...source,robotState:{mode:mode.id}}),weapon=getEquippedWeaponItemForCombat(c);
   return {attributes:getCharacterEffectiveAttributes(c),specialSkillId:getSpecialEquipmentSkillId(c),itemSkillModifiers:getCharacterItemSkillModifiers(c),maxHp:c.hp,maxMp:c.mp,maxSt:c.st,baseBp:c.bp ?? 0,
    ...Object.fromEntries(["atk","magic","speed","attackSpeed","castSpeed","defense","resistance","attackRange","attackType"].map(key=>[key,c[key]])),
    armorCategory:getCharacterArmorCategory(c),shieldDefense:getCharacterShieldDefense(c),attackSkillId:weapon?.attackSkillId || "",weaponAttacks:getCharacterWeaponAttacks(c),sameTargetWeaponPenaltyPercent:0};
  };
  const plain={...character,runtimeSynergyModifiers:{}};
  return {...build(character),withoutEquipment:build({...character,equipment:{}}),withoutSynergy:{...build(plain),withoutEquipment:build({...plain,equipment:{}})}};
 });
}
function enterRobotMode(unit,modeId,initial=false) {
 const options=getRobotOptions(unit);if(!options)return;
 unit.robotState.mode=modeId;unit.robotState.elapsed=0;unit.robotState.transition=0;unit.robotState.initialized=true;
 if (options.accumulate) {const stat={knight:"maxHp",assassin:"atk",destroyer:"magic",support:"maxMp"}[modeId],amount=classTuning("robot_accumulate")[modeId];unit.robotState.growth[stat]=(unit.robotState.growth[stat] || 0)+amount;unit.robotState.entries++;}
 const index=ROBOT_MODES.findIndex(mode=>mode.id===modeId),loadout=unit.robotLoadouts?.[index];
 if (loadout) {const active=unit.activeEquipmentSet;applyBattleEquipmentLoadout(unit,loadout,active ?? 0);}else recalculateBattleBuffs(unit);
 unit.role=ROBOT_MODES[index].role;
 publishBattleEvents([{type:"transform_start",source:unit,target:unit,skill:getRobotPassive(unit),reason:ROBOT_MODES[index].name}]);
 if (initial) {unit.hp=unit.maxHp;unit.mp=unit.maxMp;unit.st=unit.maxSt;}
 if (modeId === "support") for(const resource of ["HP","MP","ST"]) applyActionHeal(unit,unit,{healResource:resource,coefficients:[{type:"fixed",value:getUnitResourceMax(unit,resource)*classTuning("robot_cycle").heal/100}]},{id:getRobotPassive(unit).id,name:"지원가 모드 진입",triggered:true});
 showSkillBubble(unit,ROBOT_MODES[index].name);
}
function initializeRobotCycle(unit) {
 if (!getRobotPassive(unit))return;
 const start=getRobotModeId(unit);unit.robotState={mode:start,start,initialized:true,elapsed:0,transition:0,growth:{},entries:0};enterRobotMode(unit,start,true);
}
function updateRobotCycles() {
 for (const unit of [...playerSquad,...enemySquad]) {
  const state=unit.robotState;if(!state?.initialized || !unit.alive || unit.isWaiting || unit.isReserve || unit.suspendedTicks>0)continue;
  const base=getRobotPassive(unit);if(!base || isUnitSkillDisabled(unit,base))continue;
  const options=getRobotOptions(unit);
  if (state.transition>0) {if(--state.transition===0)enterRobotMode(unit,ROBOT_MODES[(ROBOT_MODES.findIndex(mode=>mode.id===state.mode)+1)%4].id);continue;}
  const total=options.weighted ? classTuning("robot_weighted")[state.mode===state.start ? "start" : "other"] : base.tuning.period;
  const duration=options.golden ? classTuning("robot_golden").transition : base.tuning.transition;
  if (++state.elapsed>=Math.round((total-duration)*BASE_ATTACK_COOLDOWN)) {
   interruptCombatCasting(unit,"모드 전환");unit.skillComboStages={};unit.skillConsecutiveUses={};unit.vx=unit.vy=0;unit.isMoving=false;
   state.transition=Math.round(duration*BASE_ATTACK_COOLDOWN);
   applyTimedEffectAction(unit,unit,{type:"add_buff",target:"self",duration:duration+1/BASE_ATTACK_COOLDOWN,effect:{id:"robot_transition",name:"메카 변신",mode:"damage_immunity",uses:0,consumePeriodic:true,dispellable:false}},{id:base.id,name:base.name,triggered:true});showSkillBubble(unit,"메카 변신");
  }
 }
}
function isRobotTransition(unit) {return (unit?.robotState?.transition ?? 0)>0;}
function isRobotSkillAllowed(unit,skill) {return !isRobotTransition(unit) && (!skill.robotMode || skill.robotMode===getRobotModeId(unit));}
function renderRobotSkillPicker(skills) {
 const passive=skills.find(skill=>skill.robotCycle);if(!passive)return false;
 characterSkillsEl.innerHTML=`<div class="character-passive-slot">${renderCharacterSkillBox(passive,"패시브 · 시작 모드")}</div>`+ROBOT_MODES.map(mode=>`<fieldset class="robot-mode-skills"><legend>${mode.name}</legend><div class="robot-mode-skill-grid">${skills.filter(skill=>skill.robotMode===mode.id).map((skill,i)=>renderCharacterSkillBox(skill,`기본 ${i+1}`)).join("")}</div></fieldset>`).join("")+renderCharacterSkillBox(skills.find(skill=>skill.slot === "ultimate"),"궁극기");
 const optional=skills.filter(skill=>skill.slot === "optional");document.getElementById("characterSelectedSkills").innerHTML=optional.map((skill,i)=>renderCharacterSkillBox(skill,`선택 ${i+1}`)).join("");renderCharacterSelectedSkills();return true;
}

function applyRobotSkillModules(unit,skill) {
 if(skill._robotModulesApplied)return skill;
 const options=getRobotOptions(unit);if(!options)return skill;
 const copy=structuredClone(skill);copy._robotModulesApplied=true;const id=skill.id.replace("skill_class_robot_","");
 if(options.moduleR) {
  const tuning=classTuning("robot_module_r");
  if(id==="knight_strike") for(const action of copy.actions) {action.area=tuning.area;action.areaCenter="target";}
  if(id==="assassin_stealth") copy.actions.push(normalizeSkillAction({type:"add_buff",target:"self",duration:tuning.duration,effect:{id:"robot_stealth_speed",name:"스텔스 가속",stat:"speed",mode:"percent",value:tuning.speed,linkedEffectId:"robot_stealth"}}));
  if(id==="destroyer_root") for(const action of copy.actions)action.duration+=tuning.root;
  if(id==="support_agility") for(const action of copy.actions)action.duration+=tuning.agility;
 }
 if(options.moduleP) {
  const tuning=classTuning("robot_module_p");
  if(id==="knight_taunt") for(const action of copy.actions)action.duration+=tuning.taunt;
  if(id==="assassin_combo") {for(const stage of copy.combo?.stages ?? [])for(const action of stage.actions)for(const c of action.coefficients)c.value=tuning.combo;for(const action of copy.actions)for(const c of action.coefficients)c.value=tuning.combo;}
  if(id==="destroyer_vulcan")copy.cooldown=Math.max(0,copy.cooldown-tuning.cooldown);
  if(id==="support_heal") {copy.channel.duration=tuning.channel;for(const action of copy.actions)for(const c of action.coefficients)c.value=tuning.heal;}
 }
 if(options.moduleK) {
  const tuning=classTuning("robot_module_k");
  if(id==="knight_guard")for(const action of copy.actions)action.effect.uses=tuning.uses;
  if(id==="assassin_bleed")for(const action of copy.actions)action.duration+=tuning.bleed;
  if(id==="destroyer_arrow")copy.castTime=Math.max(0,copy.castTime-tuning.cast);
  if(id==="support_totem")copy.resourceCosts=copy.resourceCosts.map(cost=>({...cost,value:0}));
 }
 return copy;
}

function getRobotStatusLabel(unit) {
 if(!unit.robotState?.initialized)return "";
 const state=unit.robotState,mode=ROBOT_MODES.find(mode=>mode.id===state.mode);
 return `${mode.name}${state.transition>0 ? ` · 변신 중 ${(state.transition/BASE_ATTACK_COOLDOWN).toFixed(1)}초` : ""}${state.entries>0 ? ` · 누적 ${state.entries}회` : ""}`;
}
