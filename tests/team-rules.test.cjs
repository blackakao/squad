const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

test('battle modifiers require no saved teams and stay local to the unit',()=>{
  const context=vm.createContext({});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'..','js/team.js'),'utf8'),context);
  const rules=context.getUnitTeamBattleRules;
  const override={damagePercent:125,healingPercent:80,resourceCostPercent:0,cooldownPercent:75};
  assert.deepEqual({...rules({runtimeRuleOverrides:[override]})},override);
  assert.deepEqual({...rules({})},{damagePercent:100,healingPercent:100,resourceCostPercent:100,cooldownPercent:100});
});
