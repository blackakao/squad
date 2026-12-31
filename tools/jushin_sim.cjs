// node tools/jushin_sim.cjs taebaek 0,1,2,3,4 [wave] [seed]
const {createEngine,loadData}=require('../balance/simulator/engine.cjs');
const data=loadData();

const monsters=require('../data/monsters.json');
const [key,team,only,seed]=process.argv.slice(2);
// NOVICES=4,5: match newly recruited guild members (no gear, attributes or optional selections).
const optional=new Set(data.skills.filter(s=>s.slot==='optional').map(s=>s.id));
for(const id of (process.env.NOVICES||'').split(',').filter(Boolean)){
  const c=data.characters[id];
  Object.assign(c,{attributes:{},equipment:{},equipmentSets:[],activeEquipmentSet:0,skillSelections:{},
    skillIds:c.skillIds.filter(s=>!optional.has(s))});
}
const engine=createEngine(data,{dungeonMonsters:monsters,dungeonSeed:Number(seed)||12345});
const definition=require('../data/dungeons.json').find(d=>d.id==='dungeon_jushin_'+key);
const party=team.split(',');
const simulate=engine.simulateDungeonWave;
const run={definition,party,monsters,results:[],current:Number(only)||1};
const totals={normal:[],boss:[]};
const skills=new Set();
const sum=(units,k)=>Math.round(units.reduce((s,u)=>s+u[k],0));
(async()=>{
  if(party.length>definition.limit||new Set(party).size!==party.length||party.some(i=>!data.characters[i]))throw Error('party');
  for(;run.current<=definition.waves.length;run.current++){
    const w=definition.waves[run.current-1];
    const r=await simulate(run);
    run.results.push(r);
    totals[w.kind==='normal'?'normal':'boss'].push(r.durationSeconds);
    for(const u of r.enemies)for(const id of Object.keys(u.contribution.direct.skillUsage))if(id.startsWith('skill_jushin'))skills.add(id.slice(13));
    console.log(key,team,run.current,r.result,r.durationSeconds.toFixed(1),r.allies.filter(u=>u.alive).length,sum(r.allies,'hp'),sum(r.allies,'mp'));
    if(r.result!=='승리'||only)break;
  }
  console.log('summary',key,team,...Object.values(totals).map(v=>[v.length,v.length?(v.reduce((a,b)=>a+b,0)/v.length).toFixed(1):'-']),[...skills].join(','));
})().catch(e=>{console.error(e);process.exitCode=1});
