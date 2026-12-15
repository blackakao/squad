const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
test('skill ID index preserves strict first-match lookup across catalog changes',()=>{
 const source=fs.readFileSync('js/skill.js','utf8');
 const e={skillsJson:[]};vm.createContext(e);
 vm.runInContext(source.slice(source.indexOf('let skillIdIndex ='),source.indexOf('function normalizeItemSkillModifiers')),e);
 const verify=()=>{for(const id of ['x','missing',1,'1',undefined,null,NaN,0,-0])assert.strictEqual(e.getSkillById(id),e.skillsJson.find(s=>s.id===id));};
 e.skillsJson=[{id:'x',value:1},{id:'x',value:2},{id:1},{id:'1'},{id:NaN},{id:null},{id:undefined},{id:0}];verify();
 e.skillsJson[0]={id:'x',value:3};e.invalidateSkillIdIndex();verify();
 const previous=e.skillsJson.slice();e.skillsJson[0]={id:'changed'};e.invalidateSkillIdIndex();verify();
 e.skillsJson=previous;verify();
 e.skillsJson.push({id:'missing'});verify();e.skillsJson.splice(0,1);verify();
 e.skillsJson=[{id:'x',value:4}];verify();
 e.skillsJson[0].id='missing';e.invalidateSkillIdIndex();verify();
});
