const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
function setup(){
 const source=fs.readFileSync('js/battle.js','utf8'),timers=new Map();let id=0;
 const e={now:0,isBattleRunning:true,isImmediateBattleResolving:false,gameSpeed:1,BATTLE_FRAME_MS:1000/60,performance:{now:()=>e.now},window:{setTimeout:f=>{timers.set(++id,f);return id;},clearTimeout:i=>timers.delete(i)},draw(){},updateStatusUI(){},updateEffects(){},log(){}};
 vm.createContext(e);vm.runInContext(source.slice(source.indexOf('let lastGameLoopAt ='),source.indexOf('function runBattleTick(')),e);
 const start=source.indexOf('function gameLoop()');vm.runInContext(source.slice(start,source.indexOf('\n// A mirror',start)),e);
 const speed=source.indexOf('function setSpeed(');vm.runInContext(source.slice(speed,source.indexOf('\n}',speed)+2),e);
 e.runBattleTick=()=>{e.count=(e.count||0)+1;e.now+=5;};e.state=()=>vm.runInContext('({pending:pendingBattleTicks,fraction:battleTickFraction})',e);
 e.updateBattleSpeedButtons=()=>{};
 return {e,timers};
}
test('budget yields after ticks, carries debt, and counts elapsed only once',()=>{
 const {e}=setup();e.now=100;e.gameLoop();assert.equal(e.count,2);assert.equal(e.state().pending,4);
 e.gameLoop();assert.equal(e.count,4);assert.equal(e.state().pending,2);
 assert(Math.abs(e.state().fraction-.6)<1e-8);
});
test('speed boundaries preserve fractional elapsed and queued old-speed ticks',()=>{
 const {e}=setup();e.now=25;e.setSpeed(2);e.now=50;e.setSpeed(4);e.now=75;e.accrueBattleTicks(e.now);
 assert.equal(e.state().pending,10);assert(Math.abs(e.state().fraction-.5)<1e-8);
 e.accrueBattleTicks(e.now);assert.equal(e.state().pending,10);
});
test('reset cancels old callback and debt, and immediate mode never advances normal playback',()=>{
 const {e,timers}=setup();e.resetBattlePlayback();const stale=[...timers.values()][0];e.now=100;e.accrueBattleTicks(e.now);e.resetBattlePlayback();assert.equal(e.state().pending,0);assert.equal(timers.size,1);
 stale();assert.equal(e.count,undefined);e.isImmediateBattleResolving=true;e.now=200;e.gameLoop();assert.equal(e.count,undefined);assert.equal(e.state().pending,0);
 e.isImmediateBattleResolving=false;e.isBattleRunning=false;e.resetBattlePlayback();e.now=300;e.gameLoop();assert.equal(e.count,undefined);assert.equal(timers.size,1);
 e.isBattleRunning=true;e.resetBattlePlayback();e.now+=100;e.gameLoop();assert.equal(e.count,2);
});
