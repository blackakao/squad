'use strict';
const {diagnosticEngine,hash,write,ROOT}=require('./benchmark.cjs');
const assert=require('node:assert/strict');
const tasks=require('./tasks.json');
const reference=require('./beforeTrace.json').results;
async function verify() {
  const reports=[];
  for(const drive of ['tick',1,2,4,'instant']) {
    const engine=diagnosticEngine(ROOT,'trace');
    const task=tasks[4];
    const result=await engine.runBattle({...task,trace:true,drive});
    assert.equal(hash(result),reference[2].hash,String(drive));
    reports.push({drive,hash:hash(result),ticks:result.ticks,winner:result.winner,
      draws:result.draws.length,events:result.events.length,units:result.state.length});
  }
  const engine=diagnosticEngine(ROOT,'trace');
  const heaps=[];
  for(const i of [4,5,6,4,5,6,4,5,6]) {
    const result=await engine.runBattle({...tasks[i],trace:true,drive:'tick'});
    assert.equal(hash(result),reference[i-2].hash);
    global.gc();
    heaps.push(process.memoryUsage().heapUsed);
  }
  console.log(reports,heaps);
  write('verification-closed.json',{reports,heaps});
}
verify().catch(error=>{console.error(error);process.exitCode=1;});
