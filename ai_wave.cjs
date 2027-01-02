const {createEngine,loadData}=require('./balance/simulator/engine.cjs');
const {attempt,characters,items,seed}=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
const data=loadData(process.cwd());
data.characters=characters;
if (items) data.items=items;

const ids=characters.map(c=>c.instanceId);
const index=id=>String(ids.indexOf(id));
attempt.party=attempt.party.map(index);
attempt.entryVitals=Object.fromEntries(Object.entries(attempt.entryVitals).map(([id,v])=>[index(id),v]));
for(const result of attempt.results) for(const ally of result.allies) if(ally.instanceId!==attempt.allyId) ally.instanceId=index(ally.instanceId);
const engine=createEngine(data,{dungeonMonsters:attempt.monsters,dungeonSeed:seed});
engine.simulateDungeonWave(attempt).then(result=>{
  for(const ally of result.allies) if(ally.instanceId!==attempt.allyId) ally.instanceId=ids[+ally.instanceId];
  result.events=result.events.slice(0,1000);
  process.stdout.write(JSON.stringify(result));
});