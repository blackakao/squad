'use strict';
const fs=require('node:fs'),path=require('node:path');
const DIR=__dirname,read=file=>JSON.parse(fs.readFileSync(path.join(DIR,file),'utf8'));
const tasks=new Map(read('tasks.json').map(t=>[t.battleId,t]));
function profile(file) {
  const p=read(file),nodes=new Map(p.nodes.map(n=>[n.id,n])),parents=new Map();
  for(const node of p.nodes)for(const child of node.children || [])parents.set(child,node.id);
  const self=new Map(),inclusive=new Map(),total=p.timeDeltas.reduce((a,b)=>a+b,0);
  p.samples.forEach((id,i)=>{
    const frame=nodes.get(id).callFrame,key=frame.functionName+' '+frame.url+':'+(frame.lineNumber+1),us=p.timeDeltas[i];
    self.set(key,(self.get(key)||0)+us);
    const names=new Set();for(let at=id;at!==undefined;at=parents.get(at))names.add(nodes.get(at).callFrame.functionName);
    for(const name of names)inclusive.set(name,(inclusive.get(name)||0)+us);
  });
  return {sampleMs:total/1000,self:[...self].sort((a,b)=>b[1]-a[1]).slice(0,35).map(([frame,us])=>({frame,ms:us/1000,percent:us/total*100})),
    inclusive:Object.fromEntries(['getMimicCandidates','getMimicCandidateById','getMimicCatalogIndex','dependent','structuredClone','getRuntimeSelectionSkill','hasSharedSkillData','getSelectedSkillModifiers','findClosestTarget','isSkillExecutable','getReducedDamage','updateBattleEffects','updateProjectiles','getEquippedSkills','(garbage collector)'].map(n=>[n,(inclusive.get(n)||0)/total*100]))};
}
function summary(run) {
  const workers=new Map();for(const row of run.results){const key=row.worker??0;if(!workers.has(key))workers.set(key,[]);workers.get(key).push(row);}
  let gcCount=0,gcMs=0;
  const retention=[...workers].map(([worker,rows])=>{
    gcCount+=Math.max(...rows.map(r=>r.gcCount));gcMs+=Math.max(...rows.map(r=>r.gcMs));
    const start=rows[0],last=rows.at(-1);
    return {worker,battles:rows.length,firstHeap:start.heap,lastHeap:last.heap,maxHeap:Math.max(...rows.map(r=>r.heap)),firstLogs:start.diagnostic.logs,lastLogs:last.diagnostic.logs,maxLogs:Math.max(...rows.map(r=>r.diagnostic.logs)),lastLogBytes:last.diagnostic.logBytes??null};
  });
  const ten=run.results.filter(r=>tasks.get(r.battleId).teamA.length===10),effectiveWorkers=run.results.reduce((n,r)=>n+r.ms,0)/1000/run.wallSeconds;
  const secondsPerTen=ten.reduce((n,r)=>n+r.ms,0)/Math.max(1,ten.length)/1000/effectiveWorkers;
  const {results,samples,...rest}=run;
  return {...rest,gcCount,gcMs,retention,tenBattles:ten.length,effectiveWorkers,
    estimatesTenSeconds:Object.fromEntries([100,1000,10000].map(n=>[n,n*secondsPerTen])),
    terminations:run.results.reduce((m,r)=>(m[r.termination]=(m[r.termination]||0)+1,m),{}),
    calls:run.mode==='calls'?results.at(-1).diagnostic.calls:undefined};
}
const output={generatedAt:new Date().toISOString(),environment:read('environment.json'),runs:{},profiles:{},comparisons:[]};
for(const file of fs.readdirSync(DIR)) {
  if(file.endsWith('.cpuprofile'))output.profiles[file]=profile(file);
  else if(file.endsWith('.json')) {
    if(file==='analysis.json')continue;
    const value=read(file);if(value?.label&&Array.isArray(value.results)&&value.results.length)output.runs[value.label]=summary(value);
  }
}
for(const [a,b] of [['baseline-smoke','stage1-smoke'],['baseline-smoke','stage2-smoke'],['baseline-smoke','stage3-smoke'],['baseline-smoke','stage4-final-smoke'],['baseline-100','final-100'],['baseline-1000','final-1000'],['baseline-soak1000-1s','final-soak1000-1s'],['baseline-memory','stage4-memory']]) {
  if(!output.runs[a]||!output.runs[b])continue;
  const first=read(a+'.json').results,last=read(b+'.json').results;
  const sameSettings=!output.runs[a].taskHash||!output.runs[b].taskHash||output.runs[a].taskHash===output.runs[b].taskHash;
  output.comparisons.push({baseline:a,optimized:b,count:first.length,equal:sameSettings&&first.length===last.length&&first.every((r,i)=>r.battleId===last[i].battleId&&r.hash===last[i].hash&&r.rng===last[i].rng)});
}
fs.writeFileSync(path.join(DIR,'analysis.json'),JSON.stringify(output,null,2));
console.log('Summarized',Object.keys(output.runs).length,'runs and',Object.keys(output.profiles).length,'profiles');
