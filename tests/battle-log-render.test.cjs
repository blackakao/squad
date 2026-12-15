const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
test('hidden battle log defers DOM work, catches up, preserves scrolled position and resets',()=>{
 let top=0,height=100,reads=0,writes=0;
 const list={dataset:{},innerHTML:'',get scrollTop(){reads++;return top;},set scrollTop(v){top=v;},get scrollHeight(){reads++;return height;},insertAdjacentHTML(_,html){writes++;height+=20;this.html=html;}};
 const e={battleEventLogListEl:list,battleEventLogs:[],selectedBattleScreenTab:'status',renderBattleActionLogRow:r=>String(r.id)};vm.createContext(e);
 const s=fs.readFileSync('js/ui-battle-view.js','utf8'),start=s.indexOf('function renderBattleEventLogs()');vm.runInContext(s.slice(start,s.indexOf('\n}',start)+2),e);
 e.battleEventLogs=[{id:1},{id:2}];e.renderBattleEventLogs();assert.equal(writes,0);assert.equal(reads,0);
 e.selectedBattleScreenTab='log';e.renderBattleEventLogs();assert.equal(list.html,'21');assert.equal(reads,1);
 e.renderBattleEventLogs();assert.equal(writes,1);
 top=30;e.battleEventLogs.push({id:3});e.renderBattleEventLogs();assert.equal(top,50);
 e.selectedBattleScreenTab='status';e.battleEventLogs=[];e.renderBattleEventLogs();assert.equal(list.dataset.renderedCount,'0');
 e.battleEventLogs=[{id:4}];e.selectedBattleScreenTab='log';e.renderBattleEventLogs();assert.equal(list.html,'4');
});
