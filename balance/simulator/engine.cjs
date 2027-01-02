'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const ROOT = path.resolve(__dirname, '../..');
const SOURCES = ['portrait/hair-colors', 'portrait/imported-catalog', 'portrait/catalog',
  'ui', 'category', 'record-images', 'battle-events', 'skill-channel', 'skill-passives', 'skill-effects',
  'skill', 'rune', 'entity', 'equipment', 'robot', 'monster', 'faction', 'character', 'synergy', 'team', 'stats', 'battle', 'simulation-skills'];

function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state += 0x6D2B79F5;
    let n = Math.imul(state ^ state >>> 15, 1 | state);
    n ^= n + Math.imul(n ^ n >>> 7, 61 | n);
    return ((n ^ n >>> 14) >>> 0) / 4294967296;
  };
}

function loadData(root = ROOT) {
  const data = {};
  for (const name of ['characters', 'categories', 'items', 'skills', 'factions']) {
    data[name] = JSON.parse(fs.readFileSync(path.join(root, 'data', name + '.json'), 'utf8'));
    if (!Array.isArray(data[name])) throw new Error(`${name}: expected an array`);
  }
  const stPath = path.join(root, "data/st-rules.json");
  data.stRules = fs.existsSync(stPath) ? JSON.parse(fs.readFileSync(stPath, "utf8")) : [];
  const basePath = path.join(root, "data/base-stats.json");
  data.baseStats = fs.existsSync(basePath) ? JSON.parse(fs.readFileSync(basePath, "utf8")) : [];
  const rules = path.join(root, "data/stat-rules.json");
  data.statRules = fs.existsSync(rules) ? JSON.parse(fs.readFileSync(rules, "utf8")) : [];
  data.runes = fs.existsSync(path.join(root,'data/runes.json')) ? JSON.parse(fs.readFileSync(path.join(root,'data/runes.json'),'utf8')) : [];
  data.synergies = fs.existsSync(path.join(root, 'data/synergies.json')) ? JSON.parse(fs.readFileSync(path.join(root, 'data/synergies.json'), 'utf8')) : [];
  const entityDir = path.join(root, 'data/entities');
  data.entities = fs.readdirSync(entityDir).filter(name => name.endsWith('.json')).sort()
    .map(name => JSON.parse(fs.readFileSync(path.join(entityDir, name), 'utf8')));
  // Do not invoke the migrating API or silently invent replacements for legacy summons.
  if (data.skills.some(skill => skill.actions?.some(action => action.summon))) {
    throw new Error('Legacy summon data: migrate using the game before simulation. No user files were changed.');
  }
  return data;
}

function fingerprint(value) {
  return crypto.createHash('sha256').update(typeof value === 'string' ? value : JSON.stringify(value)).digest('hex');
}

function createEngine(data = loadData(), {width = 400, height = 300, dungeonMonsters, dungeonSeed = 12345, observeDungeon} = {}) {
  if (!vm.constants?.DONT_CONTEXTIFY) throw new Error('전투 테스트에는 Node.js 22.8 이상이 필요합니다.');
  let time = 1700000000000;
  let random = seededRandom(0);
  const errors = [];
  class VirtualDate extends Date {
    constructor(...args) { super(...(args.length ? args : [time])); }
    static now() { return time; }
  }
  const math = Object.create(Math);
  math.random = () => random();
  // ui.js binds elements on load. Only this dimension object is supplied; there is
  // no DOM, canvas renderer, browser, timer, network or storage in the simulation.
  const field = {width, height, getContext: () => null};
  // A direct VM global avoids proxy lookups in hot shared-engine functions.
  // It retains a separate JS realm; no combat function or tick is replaced.
  const context = vm.createContext(vm.constants.DONT_CONTEXTIFY);
  Object.assign(context, {structuredClone, Date: VirtualDate, Math: math,
    performance: {now: () => time},
    document: {getElementById: id => id === 'battleCanvas' ? field : null, addEventListener() {}, removeEventListener() {}},
    addEventListener() {}, removeEventListener() {},
    log() {}, logWarn() {}, logError: (...args) => errors.push(args.map(String).join(' ')),
    alert: message => { throw new Error(message); },
  });
  context.window = context;
  for (const name of SOURCES) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', name + '.js'), 'utf8'), context, {filename: 'js/' + name + '.js'});
  }
  delete context.document;
  context.inputData = structuredClone(data);
  vm.runInContext(`
    updateBattleButton = () => {};
    battlePresentationEnabled = false;
    clearBattleEventLogs = () => { battleEventLogs = []; };
    showSkillBubble = () => {};
    showSkillAreaImpact = () => {};
    showSkillChainImpact = () => {};
    stRules = normalizeStRules(inputData.stRules);
    baseStats = normalizeBaseStats(inputData.baseStats);
    statRules = normalizeStatRules(inputData.statRules);
    categoriesJson = normalizeCategoryJson(inputData.categories);
    itemsJson = normalizeItemJson(inputData.items);
    factionsJson = normalizeFactionJson(inputData.factions);
    entitiesJson = structuredClone(inputData.entities);
    skillsJson = normalizeSkillJson(inputData.skills);
    runesJson = (inputData.runes ?? []).map(normalizeRune).filter(isRuneDefinitionValid);
    // This headless realm owns a fixed skill catalog for the entire run.
    // Preserve Array.find's first match and object identity; only index lookup changes.
    const simulationSkillIndex = new Map();
    for (const skill of skillsJson) if (!simulationSkillIndex.has(skill.id)) simulationSkillIndex.set(skill.id, skill);
    getSkillById = skillId => simulationSkillIndex.get(skillId);
    installSimulationSkillCache(skillsJson);
    characterJson = normalizeCombatJson(inputData.characters, [], 'name');
    synergiesJson = validateSynergies(inputData.synergies || []);
    globalThis.getSimulationSynergies = () => structuredClone(activeBattleSynergies);
    globalThis.roster = characterJson.map((c,id) => ({id,name:c.name,role:c.role}));
    globalThis.simState = () => ({running:isBattleRunning,tick:combatEventTick,
      units:[...playerSquad,...enemySquad]});
    globalThis.simRunning = () => isBattleRunning;
    globalThis.focusCatalog = id => {
      const character=characterJson[id];
      if(!character)throw new Error('분석할 캐릭터를 찾을 수 없습니다.');
      const skills=getSkillsForClass(character.name);
      return {characterId:id,name:character.name,character:structuredClone(character),
        stats:CHARACTER_STAT_DEFS,statMax:CHARACTER_STAT_MAX,statTotal:CHARACTER_STAT_TOTAL,
        fixedSkillIds:[...new Set([...character.skillIds.filter(key=>getSkillById(key)?.slot!=='optional'),...skills.filter(s=>s.slot!=='optional').map(s=>s.id)])],
        optionalSkills:skills.filter(s=>s.slot==='optional').map(s=>({id:s.id,name:s.name,exclusiveSkillIds:s.exclusiveSkillIds || []})),
        skills:skills.map(s=>({id:s.id,name:s.name,slot:s.slot,icon:s.icon || ''})),
        slots:getCharacterEquipmentSlots(character).map(slot=>({...slot,items:itemsJson.filter(item=>canEquipItemToSlot(item,slot.key,character)).map(item=>({id:item.id,name:item.name,icon:item.icon || '',image:item.image || '',weaponCategory:item.weaponCategory,armorCategory:item.armorCategory,slot:item.slot}))}))};
    };
    globalThis.focusNormalize = (id,variant) => {
      const base=characterJson[id],equipment=createEquipmentSlots({},base);
      const skillIds=limitOptionalSkillIds(variant.skillIds);
      if(skillIds.length!==variant.skillIds.length)throw new Error('함께 사용할 수 없는 선택 스킬입니다.');
      for(const slot of getCharacterEquipmentSlots(base)) {
        const item=getItemById(variant.equipment[slot.key]);
        if(item) {
          // Equipping a two-handed main weapon already fills its paired slot.
          if(equipment[slot.key]===item.id)continue;
          if(!canEquipItemToSlot(item,slot.key,base))throw new Error('착용할 수 없는 장비입니다.');
          if(equipment[slot.key]!==item.id)equipItemToSlot(equipment,item,slot.key,base);
        }
      }
      return {attributes:createCharacterAttributes(variant.attributes),skillIds,equipment,skillSelections:structuredClone(base.skillSelections)};
    };
    globalThis.focusApply = (id,variant) => {
      const previous=characterJson[id];
      characterJson[id]=applyCharacterStatAbilities({...previous,...variant,
        equipmentSets:[{name:'분석 세팅',equipment:variant.equipment}],activeEquipmentSet:0});
      return previous;
    };
    globalThis.focusRestore = (id,previous) => {characterJson[id]=previous;};
    battleResultSink = result => { globalThis.simWinner = result; };
    globalThis.prepareSimulation = (teamA,teamB) => {
      nextSummonId = 1;
      nextEffectCasterId = 1;
      actionTargetCooldowns = new WeakMap();
      selectedBattleCharacterIds = new Set(teamA);
      battleMode = 'simulation';
      enemySquad = createSquadFromCharacterIds(teamB,'enemy');
      return prepareBattleSession({openScreen:false});
    };
  `, context);
  if (context.roster.length !== data.characters.length) throw new Error('Invalid character data: normalization removed entries');
  if (!context.roster.length) throw new Error('No registered characters');
  delete context.inputData;

  function runBattle({teamA, teamB, seed = 12345, maxSeconds = 600, battleId = 'battle-1', trace = false, drive = 'tick', focus}) {
    for (const team of [teamA, teamB]) {
      if (!Array.isArray(team) || team.length < 1 || team.length > 10 || new Set(team).size !== team.length
        || team.some(id => !Number.isInteger(id) || !context.roster[id])) throw new Error('Each team needs 1–10 distinct valid character indexes');
    }
    if (!Number.isInteger(seed) || seed < 0 || seed > 0xFFFFFFFF) throw new Error('seed must be uint32');
    if (!Number.isFinite(maxSeconds) || maxSeconds <= 0) throw new Error('maxSeconds must be positive');
    errors.length = 0;
    time = 1700000000000;
    random = seededRandom(seed);
    context.simWinner = null;
    let previous;
    if(focus)previous=context.focusApply(focus.characterId,structuredClone(focus.variant));
    try {context.prepareSimulation(teamA, teamB);} catch(error) {if(focus)context.focusRestore(focus.characterId,previous);throw error;}
    const rows = new Map();
    for (const unit of context.simState().units.filter(unit => !unit.isSummon)) rows.set(unit, {characterId:unit.id,name:unit.name,role:unit.role,
      team:unit.side === 'player' ? 'A' : 'B',damageDealt:0,healingDone:0,damageTaken:0,
      kills:0,deaths:0,survivalTime:0,resourceRecovery:{},skillUsage:{},damageBySkill:{},healingBySkill:{}});
    const events = [];
    const summonTotals = {damageDealt:0,healingDone:0};
    const unsubscribe = context.subscribeBattleEvent('*', (event, refs) => {
      if (trace) events.push(structuredClone(event));
      const target = rows.get(refs.target);
      if (event.type === 'damaged' && target) target.damageTaken += event.amount;
      if (event.type === 'death' && target) target.deaths++;
    });
    let ticks = 0;
    const maxTicks = Math.ceil(maxSeconds * 60);
    try {
      // gameLoop is also available to compare the UI scheduler against direct ticks.
      // No browser timer in this realm: scheduleBattlePlayback already skips it.
      if (drive === 'loop') vm.runInContext('lastGameLoopAt = performance.now(); draw=()=>{}; updateStatusUI=()=>{};', context);
      while (context.simRunning() && ticks < maxTicks) {
        for (const [unit,row] of rows) if (unit.alive) row.survivalTime += 1 / 60;
        time = 1700000000000 + (++ticks * 1000 / 60);
        if (drive === 'loop') context.gameLoop(); else context.runBattleTick();
        if (errors.length) throw new Error(errors.join('\n'));
      }
      const timedOut = context.simRunning();
      const winner = timedOut ? null : ({'승리':'A','패배':'B','무승부':null})[context.simWinner];
      const duration = ticks / 60;
      const result = {battleId,seed,activeSynergies:context.getSimulationSynergies(),teamA:[...teamA],teamB:[...teamB],winner,
        termination:timedOut ? 'timeout' : winner ? 'victory' : 'draw',duration,ticks,
        contributionVersion:4,
        characters:[...rows.entries()].map(([unit,row]) => {
          const contribution = structuredClone(context.getBattleContribution(unit,duration));
          return {...row,...contribution.total,contribution,
            remainingMp:unit.mp,remainingSt:unit.st,
            outcome:timedOut ? 'timeout' : !winner ? 'draw' : row.team === winner ? 'win' : 'loss'};
        }),summonTotals}; // Diagnostic subset already included in characters; never add twice.
      // Use the shared ledger, including BP absorption without synthetic heal events.
      summonTotals.damageDealt = result.characters.reduce((sum,c)=>sum+c.contribution.summon.damageDealt,0);
      summonTotals.healingDone = result.characters.reduce((sum,c)=>sum+c.contribution.summon.healingDone,0);
      if(focus)result.focus={characterId:focus.characterId,variantId:focus.variantId,teamSize:teamA.length,round:focus.round};
      if (trace) result.events = events;
      return result;
    } finally {
      unsubscribe();
      context.clearBattleSummons();
      vm.runInContext('isBattleRunning=false;', context);
      if(focus)context.focusRestore(focus.characterId,previous);
    }
  }
  // Use the same wave preparation, tick loop and result snapshots as dungeon skip.
  if (dungeonMonsters) {
    random=seededRandom(dungeonSeed);
    context.document={querySelector:()=>({addEventListener(){}})};
    context.Accounts={player:false};
    context.dungeonMonsters=dungeonMonsters;
    for(const name of ['record','dungeon']) {
      vm.runInContext(fs.readFileSync(path.join(ROOT,'js',name+'.js'),'utf8'),context);
    }
    delete context.document;
    vm.runInContext('battleResultSink=null; monsterJson=dungeonMonsters;',context);
    if (observeDungeon) observeDungeon(context);
    return {simulateDungeonWave:context.Dungeon.simulate};
  }

  return {runBattle,roster:structuredClone(context.roster),
    focusCatalog:id=>structuredClone(context.focusCatalog(id)),
    normalizeFocus:(id,variant)=>structuredClone(context.focusNormalize(id,structuredClone(variant))),
    engineHash:fingerprint(SOURCES.map(name => fs.readFileSync(path.join(ROOT,'js',name+'.js'),'utf8')).join('\n'))};
}
module.exports = {createEngine,loadData,seededRandom,fingerprint,ROOT,SOURCES};
