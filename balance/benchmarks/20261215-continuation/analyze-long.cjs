'use strict';
const assert=require('node:assert/strict');
const {hash,write}=require('./benchmark.cjs');
const tasks=require('./long12-tasks.json');
const run=require('./long12.json');
const reference=require('./hundred12.json');
const results=new Map(run.results.map(row=>[row.battleId,row]));
assert.equal(run.engineHash,reference.engineHash);
assert.equal(run.taskHash,hash(tasks.map(t=>({...t,trace:false,drive:'tick'}))));
assert.equal(results.size,1000);
assert.equal(run.results.length,1000);
assert.equal(run.workers,12);
const counts={},issues=[],replays=[];
for(const [index,task] of tasks.entries()) {
  const row=results.get(task.battleId);
  assert(row);
  for(const side of [task.teamA,task.teamB]) {
    assert.equal(side.length,10);
    assert.equal(new Set(side).size,10);
  }
  const outcome=row.winner??row.termination;
  counts[outcome]=(counts[outcome]??0)+1;
  if(row.diagnostic.logs || row.diagnostic.floating || row.ticks<=0 || row.ticks>36000 ||
     row.duration!==row.ticks/60 || !Number.isFinite(row.ms)) issues.push(task.battleId);
  if(index<100 || task.referenceId) {
    const prior=task.referenceId?results.get(task.referenceId):reference.results[index];
    assert.equal(prior.battleId,task.referenceId??task.battleId);
    if((row.replayHash??row.hash)!==prior.hash || row.rng!==prior.rng || row.ticks!==prior.ticks)
      issues.push(task.battleId);
    if(task.referenceId) replays.push([prior.worker,row.worker]);
  }
}
const round=x=>Math.round(x*100)/100;
const mib=x=>round(x/1048576);
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
const ordered=[...run.results].sort((a,b)=>a.finishedSeconds-b.finishedSeconds);
const windows=[];
for(let i=0;i<1000;i+=100) {
  const rows=ordered.slice(i,i+100);
  const start=ordered[i-1]?.finishedSeconds??0,end=rows.at(-1).finishedSeconds;
  const samples=run.samples.filter(s=>s.seconds>start && s.seconds<=end);
  windows.push({through:i+100,seconds:round(end-start),perMinute:round(6000/(end-start)),
    ticksPerSecond:round(rows.reduce((n,r)=>n+r.ticks,0)/(end-start)),
    cpuMsPerTick:round(mean(rows.map(r=>r.cpuMs/r.ticks))),
    rssMiB:mib(mean(samples.map(s=>s.rss))),peakMiB:mib(Math.max(...samples.map(s=>s.rss)))});
}
const workers=Array.from({length:12},(_,worker)=>{
  const rows=ordered.filter(row=>row.worker===worker);
  const heaps=rows.filter(row=>row.collected).map(row=>mib(row.heap));
  assert.equal(heaps.length,Math.floor(rows.length/10));
  return {worker,battles:rows.length,heaps,deltaMiB:round(heaps.at(-1)-heaps[0])};
});
const report={counts,issues,replays,seconds:run.wallSeconds,perMinute:run.battlesPerMinute,
  ticksPerSecond:run.ticksPerSecond,peakMiB:mib(run.rssMax),cpuCores:run.cpuMeanCores,
  estimate10000Seconds:run.wallSeconds*10,windows,workers};
write('long12-summary.json',report);
console.log(counts,issues,replays,report.seconds,report.perMinute,report.peakMiB);
console.table(windows);
console.table(workers.map(w=>[w.worker,w.battles,w.heaps[0],w.heaps.at(-1),w.deltaMiB]));
assert.deepEqual(issues,[]);
