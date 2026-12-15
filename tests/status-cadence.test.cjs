const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
test('playback status cadence does not suppress forced or stopped updates',()=>{
 const text=fs.readFileSync('js/ui-battle-view.js','utf8');
 const begin=text.indexOf('const BATTLE_STATUS_REFRESH_MS');
 const end=text.indexOf('// Battle action log',begin);
 let now=0,calls=0;
 const c={performance:{now:()=>now},isBattleRunning:true,playerStatusEl:{},enemyStatusEl:{},playerSquad:[],enemySquad:[],renderStatus:()=>'',getRoleColor:()=>'',updateBattleStatusPanel:()=>calls++,battleSkillTooltipTarget:null};
 vm.createContext(c);vm.runInContext(text.slice(begin,end),c);
 c.updateStatusUI();assert.equal(calls,2);
 now=99;c.updateStatusUI(false);assert.equal(calls,2);
 now=100;c.updateStatusUI(false);assert.equal(calls,4);
 now=101;c.updateStatusUI();assert.equal(calls,6);
 c.isBattleRunning=false;c.updateStatusUI(false);assert.equal(calls,8);
 c.isBattleRunning=true;c.updateStatusUI();assert.equal(calls,10);
});
