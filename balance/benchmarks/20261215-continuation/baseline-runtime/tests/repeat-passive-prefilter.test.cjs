const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync('js/skill-passives.js','utf8');
const start=source.indexOf('function updateRepeatingPassives(unit)');
const current=source.slice(start,source.indexOf('\nfunction ',start+1));
const previous=current.replace(/^    if \(base\?\.slot !== "passive".*continue;\r?\n/m,'');
function run(code){
 const skills=[{id:'inactive',slot:'passive',passiveTrigger:{repeatInterval:0}},
 {id:'repeat',slot:'passive',passiveTrigger:{repeatInterval:1}},
 {id:'copy',slot:'passive',copyChoice:true}];
 const calls=[],events=[];
 const unit={alive:true,skillIds:skills.map(s=>s.id),mp:20};
 const context={BASE_ATTACK_COOLDOWN:2,limitOptionalSkillIds:()=>[],resolveSelectedSkillIds:x=>x,
 getSkillById:id=>skills.find(s=>s.id===id),isSkillExecutable:()=>true,isUnitSkillDisabled:()=>false,
 getRuntimeSelectionSkill:(u,s)=>{calls.push(s.id);return {...s,passiveTrigger:{repeatInterval:s.copyChoice?1:s.passiveTrigger.repeatInterval},capturedMp:u.mp}},
 canPaySkillResourceCosts:()=>true,spendSkillResourceCosts:u=>{u.mp--;return 1},syncAliveState:()=>{},
 createSkillExecutionContext:()=>({}),applySkill:(u,t,s)=>{events.push([s.id,s.capturedMp]);u.mp-=2;}};
 vm.createContext(context);vm.runInContext(code,context);
 for(let i=0;i<6;i++)context.updateRepeatingPassives(unit);
 return {unit,events,calls};
}
test('nonrepeating transform is skipped; repeating and copy skills retain fresh state and order',()=>{
 const before=run(previous),after=run(current);
 assert.deepEqual(after.events,before.events);
 assert.equal(JSON.stringify(after.unit),JSON.stringify(before.unit));
 assert.equal(before.calls.length,18);assert.equal(after.calls.length,12);
 assert.deepEqual(after.events.slice(0,2),[['repeat',20],['copy',17]]);
});
