'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {aggregate}=require('../balance/simulator/report.cjs');
test('synergy summary counts side appearances, tiers, duplicates and undecided battles',()=>{
  const synergy={id:'s',name:'Test',count:2};
  const battle=(winner,termination,activeSynergies)=>({teamA:[],teamB:[],characters:[],duration:1,winner,termination,activeSynergies});
  const summary=aggregate([
    battle('A','victory',{player:[synergy,synergy],enemy:[synergy]}),
    battle(null,'draw',{player:[synergy],enemy:[]}),
    battle(null,'timeout',{player:[{...synergy,count:3}],enemy:[]}),
    battle('B','victory',undefined)
  ],[],3);
  const row=summary.synergies.find(r=>r.count===2);
  assert.equal(row.battles,3);assert.equal(row.wins,1);assert.equal(row.losses,1);assert.equal(row.draws,1);
  assert(Math.abs(row.winRate-100/3)<1e-10);assert(Math.abs(row.lossRate-100/3)<1e-10);assert.equal(row.lowSample,false);
  const tier=summary.synergies.find(r=>r.count===3);
  assert.equal(tier.timeouts,1);assert.equal(tier.losses,0);assert.equal(tier.lowSample,true);
  assert.equal(summary.synergyRecordedBattles,3);
  assert.deepEqual(aggregate([battle(null,'draw',undefined)],[]).synergies,[]);
});
