'use strict';
// Isolated, opt-in benchmark. Never writes jobs, results, user data or production settings.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),Module=require('node:module');
const {Worker,isMainThread,parentPort,workerData}=require('node:worker_threads');
const {performance,PerformanceObserver}=require('node:perf_hooks');
const crypto=require('node:crypto'),inspector=require('node:inspector');
const ROOT=path.resolve(__dirname,'../../..');
const DIR=path.join(ROOT,'balance/benchmarks/20261215-continuation');
const hash=value=>crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
const write=(name,value)=>fs.writeFileSync(path.join(DIR,name),JSON.stringify(value,null,2),{flag:'wx'});
function diagnosticEngine(root,mode) {
  const filename=path.join(root,'balance/simulator/engine.cjs');
  let source=fs.readFileSync(filename,'utf8');
  if(mode==='isolation') source=source.replace('return {runBattle,roster:', 'return {context,runBattle,roster:');
  // perf-3 finishes at tick 1622. Named stack frames separate logical thirds,
  // independent of changes in time spent per tick or profiler startup.
  if(mode==='profile' && process.env.PHASE_TICKS) {
    const end=Number(process.env.PHASE_TICKS);
    if(!Number.isSafeInteger(end) || end<3) throw Error('Invalid PHASE_TICKS');
    source=source.replace('let ticks = 0;',`let ticks = 0;
      function earlyPhase(){context.runBattleTick();}
      function middlePhase(){context.runBattleTick();}
      function latePhase(){context.runBattleTick();}`)
      .replace('else context.runBattleTick();',`else if(ticks<=${end}/3) earlyPhase();
        else if(ticks<=2*${end}/3) middlePhase(); else latePhase();`);
  }
  // Diagnostics are injected ONLY into this benchmark's module instance, equally for both revisions.
  source=source.replace('let random = seededRandom(0);','let random = seededRandom(0); let randomCalls=0;')
    .replace('math.random = () => random();','math.random = () => {randomCalls++;return random();};')
    .replace('random = seededRandom(seed);','random = seededRandom(seed);randomCalls=0;')
    .replace('return {runBattle,roster:',`return {diagnostic:()=>({randomCalls,...vm.runInContext('({logs:battleEventLogs.length,floating:battleFloatingNumbers.length,calls:globalThis.benchCalls ?? null})',context)}),
      logBytes:()=>require('node:v8').serialize(vm.runInContext('battleEventLogs',context)).length,
      instrument:()=>{ context.benchClock=()=>require('node:perf_hooks').performance.now(); context.benchSize=value=>require('node:v8').serialize(value).length; vm.runInContext(\`
        globalThis.benchCalls={clone:{count:0,ms:0,samples:[]},candidates:{count:0,ms:0},selected:{count:0,ms:0}};
        for(const [name,key] of [['structuredClone','clone'],['getMimicCandidates','candidates'],['getMimicCandidateById','selected']]) {
          const original=globalThis[name];if(!original)continue;globalThis[name]=function(...args){
            if(key==='clone' && benchCalls[key].count%2048===0 && benchCalls[key].samples.length<64)benchCalls[key].samples.push({bytes:benchSize(args[0]),site:new Error().stack.split(String.fromCharCode(10)).slice(2,5).join(' | ')});
            const start=benchClock();try{return original(...args);}finally{benchCalls[key].count++;benchCalls[key].ms+=benchClock()-start;}};
        }
      \`,context);},runBattle,roster:`);
  if(mode==='trace') source=source
    .replace('let randomCalls=0;', 'let randomCalls=0, draws=[];')
    .replace('randomCalls++;return random();','randomCalls++;const v=random();draws.push([time,v]);return v;')
    .replace('if (trace) result.events = events;',`if(trace){
      result.events=events;
      result.draws=draws; draws=[];
      result.state=context.simState().units.map(u=>[u.id,u.hp,u.mp,u.st,u.skillUseCounts]);
    }`);
  if(mode==='trace') source=source
    .replace('function runBattle({','async function runBattle({')
    .replace(/      \/\/ gameLoop is also[\s\S]*?      const timedOut =/, `
      const tick=context.runBattleTick;
      let frame=0;
      context.runBattleTick=(count=1)=>{
        if(count!==1) throw Error('Expected single logical tick');
        for(const [unit,row] of rows) if(unit.alive) row.survivalTime+=1/60;
        time=1700000000000+(++ticks*1000/60);
        tick(1);
        if(errors.length) throw Error(errors.join('\\n'));
      };
      try {
        if(drive==='tick') {
          while(context.simRunning() && ticks<maxTicks) context.runBattleTick();
        } else {
          vm.runInContext('draw=()=>{}; updateStatusUI=()=>{}; alert=()=>{}; scheduleBattlePlayback=()=>{};',context);
          if(drive==='instant') context.setTimeout=setImmediate;
          if(drive==='instant') await context.showImmediateBattleResult();
          else {
            vm.runInContext('gameSpeed='+Number(drive)+';lastGameLoopAt=0;',context);
            context.performance.now=()=>frame*1000/60;
            while(context.simRunning() && ticks<maxTicks && frame<maxTicks+2) {frame++;context.gameLoop();}
          }
        }
      } finally {context.runBattleTick=tick;}
      const timedOut =`);
  const mod=new Module(filename,module);mod.filename=filename;mod.paths=Module._nodeModulePaths(path.dirname(filename));mod._compile(source,filename);
  const e=mod.exports.createEngine(JSON.parse(fs.readFileSync(path.join(DIR,'input.json'),'utf8')));
  if(mode==='calls')e.instrument();
  return e;
}
async function workerMain() {
  const {root,mode,label,index}=workerData;
  if((mode==='memory'||mode==='soak') && typeof global.gc!=='function')throw new Error('Memory diagnostics require node --expose-gc');
  let gcCount=0,gcMs=0;
  const observer=new PerformanceObserver(list=>{for(const entry of list.getEntries()){gcCount++;gcMs+=entry.duration;}});observer.observe({entryTypes:['gc']});
  const engine=diagnosticEngine(root,mode),session=new inspector.Session();
  const post=method=>new Promise((resolve,reject)=>session.post(method,(e,r)=>e?reject(e):resolve(r)));
  if(mode==='profile'){session.connect();await post('Profiler.enable');await post('Profiler.start');}
  let completed=0;
  parentPort.on('message',async task=>{
    try {
      if(task===null) {
        if(mode==='profile'){const {profile}=await post('Profiler.stop');write(`${label}-worker${index}.cpuprofile`,profile);session.disconnect();}
        observer.disconnect();parentPort.postMessage({done:true});parentPort.close();return;
      }
      const start=performance.now(),cpu=process.threadCpuUsage();
      const result=await engine.runBattle(task),ms=performance.now()-start,used=process.threadCpuUsage(cpu);
      const diagnostic=engine.diagnostic();
      if(mode==='calls'||mode==='memory')diagnostic.logBytes=engine.logBytes();
      completed++;
      const collected=mode==='memory'||mode==='soak'||(mode==='long' && completed%10===0);
      if(collected && global.gc)global.gc();
      await new Promise(resolve=>setImmediate(resolve));
      const memory=process.memoryUsage();
      parentPort.postMessage({battleId:task.battleId,scenario:task.scenario,hash:hash(result),rng:diagnostic.randomCalls,ms,
        ticks:result.ticks,duration:result.duration,cpuMs:(used.user+used.system)/1000,heap:memory.heapUsed,rss:memory.rss,
        gcCount,gcMs,diagnostic,termination:result.termination,
        ...(mode==='long'?{completed,collected,winner:result.winner,
          replayHash:task.referenceId?hash({...result,battleId:task.referenceId}):undefined}:{})});
    } catch(error){parentPort.postMessage({error:error.stack});}
  });
  parentPort.postMessage({ready:true,engineHash:engine.engineHash});
}
function init() {
  const {loadData}=require('./engine.cjs'),{createSampler}=require('./runner.cjs');
  const input=loadData();write('input.json',input);
  const ordinary=input.characters.map((_,id)=>id).filter(id=>![1,6,21,25,31,32,37,38,39].includes(id));
  const samplers=new Map();
  const sample=(size,normal=false)=>{const key=size+':'+normal;if(!samplers.has(key))samplers.set(key,createSampler(normal?ordinary.length:input.characters.length,size,12345));const b=samplers.get(key)();if(normal){b.teamA=b.teamA.map(i=>ordinary[i]);b.teamB=b.teamB.map(i=>ordinary[i]);}return b;};
  const tasks=[];
  const scenarios=['ordinary1','ordinary5','ordinary10','mimic','mimicBoth','summons','buffs','random'];
  for(let i=0;i<1000;i++) {
    const scenario=scenarios[i%scenarios.length];let battle;
    if(scenario.startsWith('ordinary'))battle=sample(Number(scenario.slice(8)),true);
    else if(scenario==='random')battle=sample(10);
    else {
      battle={...sample(10),teamA:[25,32,37,38,39,1,4,6,11,22],teamB:[3,5,7,8,10,12,13,14,16,19]};
      // Preserve the originally measured eight pilot fixtures byte-for-byte.
      // Their slots 3/4 include star summoner (38); later targeted rows use mimic (39).
      if(scenario==='mimic')battle.teamA=[i<8?38:39,0,2,3,4,5,7,8,10,12];
      if(scenario==='mimicBoth')battle.teamB=[i<8?38:39,3,5,7,8,10,12,13,14,16];
      if(scenario==='buffs')battle={...sample(10,true)};
      if(i%16>=8)[battle.teamA,battle.teamB]=[battle.teamB,battle.teamA];
    }
    tasks.push({...battle,battleId:'perf-'+i,scenario,maxSeconds:600});
  }
  write('tasks.json',tasks);write('environment.json',{node:process.version,platform:process.platform,cpus:os.cpus(),memory:os.totalmem(),createdAt:new Date().toISOString(),dataHash:hash(input),tasksHash:hash(tasks)});
  console.log(input.characters.map((c,i)=>`${i}:${c.name}`).join(', '));
}
async function main() {
  const [label,rootArg='current',countArg='8',workersArg='1',mode='plain',offsetArg='0',limitArg,group='all']=process.argv.slice(2);
  if(label==='init'){init();return;}
  if(!/^[\w-]+$/.test(label))throw new Error('Invalid label');
  const count=Number(countArg),workers=Number(workersArg);
  if(!Number.isInteger(count)||count<1||count>1000||!Number.isInteger(workers)||workers<1||workers>16||!['plain','trace','profile','calls','loop','memory','soak','long'].includes(mode))throw new Error('Invalid arguments');
  if(fs.existsSync(path.join(DIR,label+'.json')))throw new Error('Label already used');
  const root=rootArg==='current'?ROOT:path.join(DIR,rootArg);
  const offset=Number(offsetArg);
  if(!Number.isInteger(offset)||offset<0||offset+count>1000)throw new Error('Invalid task offset');
  const limit=limitArg===undefined?null:Number(limitArg);
  if(limit!==null && (!Number.isFinite(limit)||limit<=0||limit>600))throw new Error('Invalid diagnostic duration limit');
  if(!['all','ten'].includes(group))throw new Error('Invalid fixture group');
  const sourceTasks=JSON.parse(fs.readFileSync(path.join(DIR,'tasks.json'),'utf8')).filter(t=>group==='all'||t.teamA.length===10);
  if(mode==='long') {
    if(!global.gc || group!=='ten' || count!==1000 || sourceTasks.length!==750) throw Error('Expected --expose-gc and 750 preserved 10v10 fixtures');
    const sample=require('../../simulator/runner.cjs').createSampler(require('./input.json').characters.length,10,20261216);
    for(let i=0;i<238;i++) sourceTasks.push({...sample(),battleId:'perf-'+(1000+i),scenario:'extended',maxSeconds:600});
    for(const t of sourceTasks.slice(0,12)) sourceTasks.push({...t,referenceId:t.battleId,battleId:'perf-'+(1000+sourceTasks.length-750),scenario:'replay'});
    if(sourceTasks.some(t=>t.teamA.length!==10 || t.teamB.length!==10)) throw Error('Invalid team size');
    write(label+'-tasks.json',sourceTasks);
  }
  if(offset+count>sourceTasks.length)throw new Error('Not enough fixtures in group');
  const tasks=sourceTasks.slice(offset,offset+count).map(t=>({...t,...(limit===null?{}:{maxSeconds:limit}),trace:mode==='trace',drive:mode==='loop'?'loop':'tick'}));
  const results=[],pool=[],samples=[];let next=0,engineHash;
  const start=performance.now(),cpuStart=process.cpuUsage();let previousCpu=cpuStart,previousTime=start;
  const timer=setInterval(()=>{const now=performance.now(),cpu=process.cpuUsage();samples.push({seconds:(now-start)/1000,rss:process.memoryUsage().rss,cpuCores:(cpu.user+cpu.system-previousCpu.user-previousCpu.system)/1000/(now-previousTime)});previousCpu=cpu;previousTime=now;},250);
  try {await Promise.all(Array.from({length:Math.min(workers,count)},(_,index)=>new Promise((resolve,reject)=>{
    const worker=new Worker(__filename,{workerData:{root,mode,label,index}});pool.push(worker);
    worker.on('error',reject);worker.on('exit',code=>{if(code)reject(new Error('worker exit '+code));});
    worker.on('message',message=>{
      if(message.error){reject(new Error(message.error));return;}
      if(message.done){resolve();return;}
      if(message.ready)engineHash=message.engineHash;
      else {
        message.worker=index;
        if(mode==='long') message.finishedSeconds=(performance.now()-start)/1000;
        results.push(message);
        if(results.length%10===0||count<10)console.log(`${label} ${results.length}/${count} ${((performance.now()-start)/1000).toFixed(1)}s`);
      }
      worker.postMessage(next<tasks.length?tasks[next++]:null);
    });
  })));}finally{clearInterval(timer);for(const worker of pool)await worker.terminate();}
  const wallSeconds=(performance.now()-start)/1000,cpu=process.cpuUsage(cpuStart);
  results.sort((a,b)=>Number(a.battleId.slice(5))-Number(b.battleId.slice(5)));
  const ordered=results.map(r=>r.ms).sort((a,b)=>a-b),sum=key=>results.reduce((n,r)=>n+r[key],0);
  const summary={label,mode,count,workers,root,engineHash,group,maxSeconds:limit??600,taskHash:hash(tasks),wallSeconds,cpuSeconds:(cpu.user+cpu.system)/1e6,
    meanMs:sum('ms')/count,medianMs:ordered[Math.floor(count*.5)],p95Ms:ordered[Math.min(count-1,Math.ceil(count*.95)-1)],maxMs:ordered.at(-1),
    ticksPerSecond:sum('ticks')/wallSeconds,virtualSpeed:sum('duration')/wallSeconds,battlesPerMinute:60*count/wallSeconds,
    rssMean:samples.reduce((n,s)=>n+s.rss,0)/samples.length,rssMax:Math.max(...samples.map(s=>s.rss)),
    cpuMeanCores:(cpu.user+cpu.system)/1e6/wallSeconds,cpuMaxCores:Math.max(...samples.map(s=>s.cpuCores)),results,samples};
  write(label+'.json',summary);console.log(JSON.stringify({label,wallSeconds,meanMs:summary.meanMs,p95Ms:summary.p95Ms}));
}
if(!isMainThread) workerMain().catch(e=>{console.error(e);process.exitCode=1;});
else if(require.main===module) main().catch(e=>{console.error(e);process.exitCode=1;});
else module.exports={diagnosticEngine,hash,write,ROOT};
