'use strict';
// Resumable, exclusive measurement campaign; immutable source checkpoints only.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{spawnSync}=require('node:child_process');
const DIR=__dirname,ROOT=path.resolve(DIR,'../../..');
const read=name=>JSON.parse(fs.readFileSync(path.join(DIR,name+'.json'),'utf8'));
function compare(a,b) {
  const select=run=>run.results.map(r=>[r.battleId,r.hash,r.rng]);
  if(read(a).taskHash && read(b).taskHash)assert.equal(read(a).taskHash,read(b).taskHash,'Fixture settings changed');
  assert.deepEqual(select(read(a)),select(read(b)),a+' differs from '+b);
  console.log('IDENTICAL',a,b);
}
function run(label,root,count,workers=1,mode='plain',offset=0,limit,group='all') {
  if(fs.existsSync(path.join(DIR,label+'.json'))){console.log('RESUME',label);return;}
  console.log('START',label,new Date().toISOString());
  const result=spawnSync(process.execPath,['--expose-gc',path.join(ROOT,'balance/simulator/optimization-benchmark.cjs'),label,root,String(count),String(workers),mode,String(offset),...(limit===undefined&&group==='all'?[]:[String(limit??600),group])],{cwd:ROOT,stdio:'inherit'});
  if(result.status!==0)throw new Error(label+' exited '+result.status);
}
function tests() {
  const file=path.join(DIR,'final-tests.txt');
  if(!fs.existsSync(file)) {
    const result=spawnSync(process.execPath,['--test','--test-reporter=spec','tests/skill-engine.test.cjs','tests/balance-simulator.test.cjs','tests/simulation-pool.test.cjs','tests/simulation-storage.test.cjs','tests/simulation-focus.test.cjs'],{cwd:ROOT,encoding:'utf8',maxBuffer:20*1024*1024});
    fs.writeFileSync(file,result.stdout+result.stderr,{flag:'wx'});
  }
  const content=fs.readFileSync(file,'utf8'),names=[...new Set([...content.matchAll(/^✖ (.+) \([\d.]+ms\)/gm)].map(x=>x[1]))].sort();
  assert.match(content,/tests \d+/);
  assert.deepEqual(names,read('existing-failures').names.slice().sort(),'Changed test failure set');
  console.log('TESTS: no new failures; original failure set preserved');
}
const phase=process.argv[2] || 'hundred';
if(phase==='hundred') {
  tests();
  run('baseline-100','baseline-runtime',100,4);
  run('final-100','stage4-runtime',100,4);
  compare('baseline-100','final-100');
} else if(phase==='stages') {
  for(const stage of ['baseline','stage1','stage2','stage3','stage4']) {
    run(stage+'-plain',stage+'-runtime',4,1,'plain',2);
    if(stage!=='baseline')compare('baseline-plain',stage+'-plain');
  }
  for(const stage of ['baseline','stage1','stage2','stage3','stage4']) {
    run(stage+'-profile-clean',stage+'-runtime',2,1,'profile',4);
    if(stage!=='baseline')compare('baseline-profile-clean',stage+'-profile-clean');
  }
  for(const stage of ['baseline','stage1','stage2','stage4']) {
    run(stage+'-calls',stage+'-runtime',1,1,'calls',5);
    if(stage!=='baseline')compare('baseline-calls',stage+'-calls');
  }
  for(const stage of ['baseline','stage4'])run(stage+'-memory',stage+'-runtime',8,1,'memory');
  compare('baseline-memory','stage4-memory');
} else if(phase==='workers') {
  for(const workers of [1,2,4,6,8,12,16]) {
    run('workers-'+workers,'stage4-runtime',16,workers,'plain',0,600,'ten');
    if(workers!==1)compare('workers-1','workers-'+workers);
  }
} else if(phase==='thousand') {
  run('baseline-1000','baseline-runtime',1000,4);
  run('final-1000','stage4-runtime',1000,4);
  compare('baseline-1000','final-1000');
} else if(phase==='soak') {
  // Short-battle reuse/memory stress, explicitly NOT 1,000 completed 600s-limit battles.
  run('baseline-soak1000-1s','baseline-runtime',1000,1,'soak',0,1);
  run('final-soak1000-1s','stage4-runtime',1000,1,'soak',0,1);
  compare('baseline-soak1000-1s','final-soak1000-1s');
} else throw new Error('Unknown phase');
console.log('CAMPAIGN PHASE COMPLETE',phase,new Date().toISOString());
