'use strict';
const {diagnosticEngine,ROOT}=require('./benchmark.cjs');
const assert=require('node:assert/strict');
const {context:e}=diagnosticEngine(ROOT,'isolation');
const task=require('./tasks.json')[4];
e.prepareSimulation(task.teamA,task.teamB);
const units=e.simState().units;
const mimic=units.find(u=>u.id===39);
const slot=e.getSkillById('skill_class_mimic_copy1');
const first=e.makeMimicSkill({...mimic,atk:1000,magic:1},slot);
const second=e.makeMimicSkill({...mimic,atk:1,magic:1000},slot);
assert.notEqual(first.actions,second.actions);
assert.notEqual(first.actions[0],second.actions[0]);
assert.notEqual(first.actions[0],e.getSkillById(first.mimicOriginal).actions[0]);
let checked=0;
for(const unit of units) {
  for(const id of unit.skillIds) {
    const skill=e.getSkillById(id);
    if(!skill || !e.getSelectedSkillModifiers(unit,skill).length) continue;
    const runtime=e.getRuntimeSelectionSkill(unit,skill);
    if(runtime===skill || runtime!==e.getRuntimeSelectionSkill(unit,skill)) continue;
    const peer={...unit};
    const other=e.getRuntimeSelectionSkill(peer,skill);
    assert.notEqual(runtime,other);
    assert.notEqual(runtime.actions,other.actions);
    const before=JSON.stringify(other);
    peer.activeEffects=[{skillModifiers:[e.normalizeSelectionModifier({cooldownAdd:10})]}];
    const changed=e.getRuntimeSelectionSkill(peer,skill);
    assert.equal(changed.cooldown,other.cooldown+10);
    assert.equal(JSON.stringify(e.getRuntimeSelectionSkill(unit,skill)),before);
    peer.activeEffects=[];
    assert.equal(e.getRuntimeSelectionSkill(peer,skill),other);
    peer.skillSelections={...peer.skillSelections};
    assert.notEqual(e.getRuntimeSelectionSkill(peer,skill),other);
    checked++;
  }
}
assert(checked>0);
console.log({checked});
