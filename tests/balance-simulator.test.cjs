'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {createEngine,loadData,ROOT} = require('../balance/simulator/engine.cjs');

test('base stats apply before bonuses, preserve role defaults and keep roster IDs when sorted', () => {
  const build = require('../balance/simulator/build-context.cjs');
  const data = loadData();
  delete data.baseStats;
  const before = build(data);
  const role = before.characters[0].role;
  const base = before.getBaseCharacterAbilities(role);
  data.baseStats = [{role,hp:base.hp+321,mp:0,attackSpeed:1.7,castSpeed:0,attackRange:3,atk:-1}];
  const after = build(data);
  assert.equal(after.getBaseCharacterAbilities(role).atk,base.atk);
  assert.equal(after.getBaseCharacterAbilities(role).mp,0);
  assert.equal(after.getWeaponCombatSettings({role,equipment:{}}).attackSpeed,1.7);
  assert.equal(after.getWeaponCombatSettings({role,equipment:{}}).castSpeed,0);
  for (const [id,c] of after.characters.entries()) {
    assert.equal(c.hp,before.characters[id].hp+(c.role===role ? 321 : 0));
    assert.equal(c.attackRange,before.characters[id].attackRange+(c.role===role ? 2 : 0));
  }
  const names=after.characters.map(c=>c.name);
  const entries=after.characterEntriesByName();
  entries.forEach(([id,c],i)=>{
    assert.equal(names[id],c.name);
    if (i) assert.ok(after.compareCharacterNames(entries[i-1][1],c)<=0);
  });
  assert.deepEqual(after.characters.map(c=>c.name),names);
  assert.equal(createEngine(data).roster.length,names.length);
});

test('stat rules preserve defaults, allow replacement and deletion, and keep the roster valid', () => {
  const context = require('../balance/simulator/build-context.cjs');
  const data = loadData();
  delete data.statRules;
  const base = context(data);
  const points = {str:19,vit:15,agi:15,focus:11,int:12,wis:5};
  assert.deepEqual({...base.getStatAbilityBonus(points)}, {
    hp:750,mp:15,st:15,bp:0,atk:21,magic:12,speed:3*0.1,attackSpeed:-0.1,
    castSpeed:-0.1,defense:4,resistance:3,attackRange:0
  });
  data.statRules = [{stat:'str',effects:[['hp',5,2.5],['magic',1,-1]]},{stat:'vit',effects:[]}];
  const changed = context(data).getStatAbilityBonus(points);
  assert.equal(changed.hp,7.5);
  assert.equal(changed.magic,-7);
  assert.equal(changed.atk,2);
  assert.equal(changed.defense,0);
  assert.doesNotThrow(() => createEngine(data));
  for (const effects of [[['hp',0,2]], [['hp',1,2],['hp',2,3]], [['invalid',1,1]]]) {
    assert.throws(() => base.normalizeStatRules([{stat:'agi',effects}]));
  }
});
const {createSampler,parseArgs} = require('../balance/simulator/runner.cjs');
const {aggregate,parseTargets,evaluate,makeReport} = require('../balance/simulator/report.cjs');
const {runSimulation} = require('../balance/simulator/service.cjs');

test('headless engine initializes rune image dependencies without a browser', () => {
  const data=loadData();
  assert(data.runes.length>0);
  data.runes[0].icon='assets/images/runes/regression.png';
  assert.doesNotThrow(()=>createEngine(data));
});

test('shared service cancels at battle boundaries and preserves a zero-battle report', async () => {
  const inputSnapshot=loadData(),targetMarkdown=fs.readFileSync(path.join(ROOT,'docs/balance/BALANCE_TARGETS.md'),'utf8');
  const settings={count:5,teamSize:1,seed:17,maxSeconds:1,minSamples:30,width:400,height:300};
  let completed=0;
  const partial=await runSimulation({settings,inputSnapshot,targetMarkdown,
    onBattle:()=>completed++,shouldCancel:()=>completed===2});
  assert.equal(partial.status,'CANCELLED');assert.equal(partial.completed,2);
  assert.equal(partial.summary.battles,2);assert.equal(partial.results.length,2);
  const empty=await runSimulation({settings,inputSnapshot,targetMarkdown,shouldCancel:()=>true});
  assert.equal(empty.status,'CANCELLED');assert.equal(empty.completed,0);
  assert.match(makeReport(empty,parseTargets(targetMarkdown),'result.json'),/완료 전투 0/);
});

test('real engine replays identical events after unrelated battles, without mutating input', () => {
  const data=loadData(), before=JSON.stringify(data), e=createEngine(data);
  const config={teamA:[0,3,4],teamB:[1,7,8],seed:42,trace:true,maxSeconds:120};
  const first=e.runBattle(config);
  e.runBattle({teamA:[2,5],teamB:[6,8],seed:91,maxSeconds:60});
  assert.deepEqual(e.runBattle(config),first);
  assert.deepEqual(createEngine(data).runBattle(config),first);
  assert.equal(JSON.stringify(data),before);
  assert(first.events.some(event=>event.type==='cast_complete'));
  assert(first.events.some(event=>event.type==='heal' && event.resource==='HP'));
  assert(first.events.some(event=>event.type==='death'));
  assert(first.characters.some(c=>c.damageDealt>0));
});

test('UI gameLoop schedule and direct ticks use the same damage, healing, skills and victory', () => {
  const config={teamA:[0,3,4],teamB:[1,7,8],seed:345,trace:true,maxSeconds:120};
  const e=createEngine();
  assert.deepEqual(e.runBattle({...config,drive:'loop'}),e.runBattle(config));
});

test('event accumulation includes the whole fight and HP healing plus absorbed BP', () => {
  // The old 3v3 now ends before the history limit. Include a real marionette battle.
  const result=createEngine().runBattle({teamA:[26,42,12,3,14,2,9,23,38,1],
    teamB:[17,15,16,37,11,4,29,41,10,32],seed:2862837302,trace:true,maxSeconds:300});
  assert(result.events.length>1000,'exercise beyond the UI history limit');
  const damage=result.events.filter(e=>e.type==='hit').reduce((n,e)=>n+e.amount,0);
  const hpHeal=result.events.filter(e=>e.type==='heal' && e.resource==='HP').reduce((n,e)=>n+e.amount,0);
  const bpHeal=result.characters.reduce((n,c)=>n+c.barrierAbsorbed,0);
  assert.equal(result.contributionVersion,4);
  for (const c of result.characters) {
    const [[,total]]=require('../js/simulation-analysis.js').actionSections(c.contribution);
    for (const [field,amount] of [['damageBySkill',c.damageDealt],['healingBySkill',c.healingDone],['barrierBySkill',c.barrierAbsorbed]]) {
      assert(Math.abs(Object.values(total[field]).reduce((a,b)=>a+b,0)-amount)<1e-7);
    }
  }
  assert(Math.abs(result.characters.reduce((n,c)=>n+c.damageDealt,0)-damage)<1e-7);
  assert(Math.abs(result.characters.reduce((n,c)=>n+c.healingDone,0)-hpHeal-bpHeal)<1e-7);
  for (const c of result.characters) assert.equal(c.dps,c.damageDealt/result.duration);
});

test('contribution v4 headless basic attacks include absorbed BP without heal events',()=>{
  const data=loadData();
  for(const c of data.characters) Object.assign(c,{skillIds:[],skillSelections:{},equipment:{},equipmentSets:[],hp:100000,bp:100000,attackRange:100,atk:100,attackSpeed:1});
  const result=createEngine(data).runBattle({teamA:[0],teamB:[1],seed:12345,maxSeconds:10,trace:true,width:400,height:300});
  assert.equal(result.contributionVersion,4);
  const absorbed=result.events.filter(e=>e.type==='hit').reduce((sum,e)=>sum+e.barrierDamage,0);
  assert(absorbed>0);
  assert.equal(result.characters.reduce((sum,c)=>sum+c.barrierAbsorbed,0),absorbed);
  for(const c of result.characters){
    assert.equal(c.healingDone,c.barrierAbsorbed);
    assert(c.skillUsage.skill_basic_weapon_attack>0);
    assert.equal(c.damageBySkill.skill_basic_weapon_attack,c.damageDealt);
  }
  assert.equal(result.events.filter(e=>e.type==='heal').length,0);
});

test('survival and remaining resources average per appearance without inventing legacy values', () => {
  const {aggregate}=require('../balance/simulator/report.cjs');
  const engine=createEngine();
  const battle=engine.runBattle({teamA:[0],teamB:[1],maxSeconds:0.1});
  for (const c of battle.characters) {
    assert.ok(Number.isFinite(c.remainingMp) && Number.isFinite(c.remainingSt));
    assert.ok(Math.abs(c.survivalTime-battle.duration)<1e-8);
  }
  const second=structuredClone(battle);
  Object.assign(battle.characters[0],{survivalTime:0.05,remainingMp:0,remainingSt:10});
  Object.assign(second.characters[0],{survivalTime:0.1,remainingMp:30,remainingSt:0});
  delete second.characters[1].remainingMp;
  const rows=aggregate([battle,second],engine.roster).characters;
  const first=rows.find(c=>c.characterId===battle.characters[0].characterId);
  assert.ok(Math.abs(first.averageSurvivalTime-0.075)<1e-8);
  assert.equal(first.averageRemainingMp,15);
  assert.equal(first.averageRemainingSt,5);
  assert.equal(rows.find(c=>c.characterId===battle.characters[1].characterId).averageRemainingMp,null);
  assert.equal(rows.find(c=>!c.battles).averageSurvivalTime,null);
});

test('time limit never invents a winner and invalid teams do not silently shrink', () => {
  const e=createEngine();
  const result=e.runBattle({teamA:[0],teamB:[1],maxSeconds:0.1});
  assert.equal(result.termination,'timeout');assert.equal(result.winner,null);
  assert(result.characters.every(c=>c.outcome==='timeout'));
  for (const teamA of [[],[0,0],[100]]) assert.throws(()=>e.runBattle({teamA,teamB:[1]}));
});

test('real summon battles credit each owner and team exactly once, retaining direct and summon analysis', () => {
  const data=loadData();
  for(const c of data.characters) { c.skillIds=[];c.equipment={};c.equipmentSets=[];c.hp=100000;c.speed=0;c.attackRange=30; }
  const template=structuredClone(data.entities[0]);
  template.ai='stationary';template.attackType='physical';template.name='same summon';
  Object.assign(template.stats,{hp:10000,atk:30,attackRange:50,attackSpeed:2,castTime:0});
  data.entities.push({...template,entityId:'credit_temp',summonType:'temporary'},
    {...structuredClone(template),entityId:'credit_pet',summonType:'persistent'});
  data.skills.push({id:'credit_summon',name:'credit summon',slot:'active',castTime:0,cooldown:1,
    actions:[{type:'summon_entity',target:'self',entityId:'credit_temp',count:1,limit:2,duration:0.8},
      {type:'summon_entity',target:'self',entityId:'credit_pet',count:1,limit:3,duration:0}]});
  data.characters[0].skillIds=data.characters[1].skillIds=['credit_summon'];
  data.characters[0].name=data.characters[1].name='same owner';
  const engine=createEngine(data), result=engine.runBattle({teamA:[0,1,2],teamB:[3,4,5],seed:234,maxSeconds:8,trace:true});
  assert.equal(result.characters.length,6);
  for(const id of [0,1]) {
    const c=result.characters.find(c=>c.characterId===id);
    const damage=result.events.filter(e=>e.type==='hit' && e.source?.isSummon && e.source.ownerId===id).reduce((n,e)=>n+e.amount,0);
    assert(damage>0);assert(Math.abs(c.contribution.summon.damageDealt-damage)<1e-7);
    assert(c.contribution.groups.find(g=>g.summonType==='temporary').count>1);
    assert(c.contribution.groups.find(g=>g.summonType==='persistent').damageDealt>0);
    assert.equal(c.damageDealt,c.contribution.direct.damageDealt+c.contribution.summon.damageDealt);
    assert.equal(c.dps,c.damageDealt/result.duration);
  }
  const summary=aggregate([result],engine.roster);
  const team=summary.combinations.find(c=>c.ids.join(',')==='0,1,2');
  const raw=result.events.filter(e=>e.type==='hit' && e.source.side==='player').reduce((n,e)=>n+e.amount,0);
  assert(Math.abs(team.totalDamage-raw)<1e-7);
  assert.equal(summary.characters[0].summonDamage,result.characters[0].contribution.summon.damageDealt);
  const stats=JSON.parse(JSON.stringify(summary.characters[0].actionStats));
  const [[,total]]=require('../js/simulation-analysis.js').actionSections(stats);
  assert.equal(total.damageDealt,summary.characters[0].totalDamage);
  assert.equal(total.damageBySkill.credit_summon,summary.characters[0].summonDamage);
  assert.equal(total.skillUsage.credit_summon,stats.direct.skillUsage.credit_summon);
});

test('3v3 headless battles retain six character rows with both summon lifecycles and repeatable removal', () => {
  const data=loadData();
  const template=data.entities[0];
  assert(template);
  data.entities.push({...structuredClone(template),entityId:'test_persistent',summonType:'persistent'},
    {...structuredClone(template),entityId:'test_temporary',summonType:'temporary'});
  data.skills.push({id:'test_summons',name:'lifecycle test',slot:'active',castTime:0,cooldown:0.5,
    actions:[{type:'summon_entity',target:'self',entityId:'test_persistent',count:1,limit:3,duration:0.2},
      {type:'summon_entity',target:'self',entityId:'test_temporary',count:2,limit:3,duration:0.2}]});
  data.characters[0].skillIds=['test_summons'];
  const e=createEngine(data), config={teamA:[0,1,2],teamB:[3,4,5],seed:9,maxSeconds:20,trace:true};
  const result=e.runBattle(config);
  assert.equal(result.characters.length,6);
  assert(result.characters.every(row=>Number.isInteger(row.characterId)));
  const deaths=result.events.filter(event=>event.type==='death' && event.target?.isSummon);
  assert.equal(deaths.filter(event=>event.target.summonType==='persistent').length,1);
  assert(deaths.filter(event=>event.target.summonType==='temporary').length>2);
  assert(deaths.every(event=>event.target.ownerId===0 && event.target.ownerEventId>0));
  assert.deepEqual(e.runBattle(config),result);
  const report=aggregate([result],e.roster,3);
  assert.equal(report.characters.filter(row=>row.battles>0).length,6);
  // Ten simulated minutes with healers and repeated expiry, without a victory.
  for(const c of data.characters) {
    c.role='healer';c.equipment={};c.equipmentSets=[];
    c.skillIds=[];
  }
  data.entities.forEach(entity=>{entity.ai='healer';});
  data.characters[0].skillIds=['test_summons'];
  const long=createEngine(data).runBattle({...config,maxSeconds:600});
  assert.equal(long.ticks,36000);
  assert.equal(long.characters.length,6);
  assert(long.events.filter(event=>event.type==='death' && event.target?.summonType==='temporary').length>=100);
});

test('balanced sampler has disjoint teams, reproducible order and at most one appearance spread', () => {
  for (const size of [1,2,3,4]) {
    const a=createSampler(9,size,123), b=createSampler(9,size,123), counts=Array(9).fill(0);
    for (let i=0;i<1000;i++) {
      const sample=a();assert.deepEqual(sample,b());
      const ids=[...sample.teamA,...sample.teamB];assert.equal(new Set(ids).size,2*size);
      ids.forEach(id=>counts[id]++);
      assert(Math.max(...counts)-Math.min(...counts)<=1);
    }
  }
  assert.throws(()=>createSampler(9,5,1));
});

test('aggregate has correct win denominators, unweighted DPS, medians and canonical combinations', () => {
  const roster=[{id:0,name:'a',role:'tank'},{id:1,name:'b',role:'healer'}];
  const results=[{teamA:[0],teamB:[1],winner:'A',termination:'victory',duration:10,
    characters:[{characterId:0,team:'A',outcome:'win',damageDealt:100,healingDone:0},{characterId:1,team:'B',outcome:'loss',damageDealt:50,healingDone:20}]},
  {teamA:[1],teamB:[0],winner:null,termination:'timeout',duration:30,
    characters:[{characterId:0,team:'B',outcome:'timeout',damageDealt:60,healingDone:0},{characterId:1,team:'A',outcome:'timeout',damageDealt:30,healingDone:60}]}];
  const s=aggregate(results,roster,3);
  assert.equal(s.characters[0].winRate,50);assert.equal(s.characters[0].dps,6);
  assert.equal(s.characters[0].pooledDps,4);assert.equal(s.characters[1].hps,2);
  assert.equal(s.duration.median,20);assert.equal(s.combinations.length,2);
  assert(s.combinations.every(c=>c.battles===2 && c.lowSample));
  assert.equal(s.combinations.find(c=>c.ids[0]===0).totalDamage,160);
  assert.equal(s.combinations.find(c=>c.ids[0]===1).totalHealing,80);
});

test('reports retain unselected registered characters as unmeasured', () => {
  const engine=createEngine();
  const result=engine.runBattle({teamA:[0],teamB:[1],maxSeconds:0.1});
  const targets=parseTargets(fs.readFileSync(path.join(ROOT,'docs/balance/BALANCE_TARGETS.md'),'utf8'));
  const report=makeReport({summary:aggregate([result],engine.roster),settings:{teamSize:1,seed:12345,minSamples:30,width:400,height:300},elapsedSeconds:1},targets,'raw.json');
  for (const character of engine.roster) assert(report.includes(character.name));
  assert(report.includes('미측정'));
});

test('undefined targets never evaluate; editing only the markdown changes evaluation', () => {
  const markdown=fs.readFileSync(path.join(ROOT,'docs/balance/BALANCE_TARGETS.md'),'utf8');
  const s={duration:{average:60},characters:[{name:'a',role:'tank',winRate:80,dps:10,hps:0,lowSample:false}]};
  assert.deepEqual(evaluate(s,parseTargets(markdown)),[]);
  const changed=markdown.replace('| winRate | 미정 | 미정 |','| winRate | 47 | 53 |');
  assert.match(evaluate(s,parseTargets(changed))[0],/목표 상한 초과/);
  assert.throws(()=>parseTargets(changed.replace('47 | 53','70 | 53')));
  assert.throws(()=>parseTargets(changed.replace('47 | 53','oops | 53')));
  assert.throws(()=>parseArgs(['--count','NaN']));assert.throws(()=>parseArgs(['--seed','-1']));
});
