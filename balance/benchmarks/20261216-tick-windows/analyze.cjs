const fs=require('node:fs');
const read=name=>JSON.parse(fs.readFileSync(require('node:path').join(__dirname,name)));
const round=x=>+x.toFixed(2);
function windows(row){
  const out=[];
  let a={end:0,tick:0,q:0}, boundary=5000;
  for(const b of row.loops){
    if(b.end<boundary && b!==row.loops.at(-1)) continue;
    const frames=row.frames.filter(t=>t>=a.end&&t<b.end);
    const gaps=frames.slice(1).map((t,i)=>t-frames[i]).sort((x,y)=>x-y);
    const sec=(b.end-a.end)/1000;
    out.push({from:a.end,to:b.end,first:a.tick+1,last:b.tick,ticks:b.tick-a.tick,
      tps:round((b.tick-a.tick)/sec),q0:a.q,q1:b.q,delta:b.q-a.q,
      rate:(b.q-a.q)/sec,p95:gaps[Math.ceil(gaps.length*.95)-1]??null});
    a=b;
    boundary+=5000;
  }
  return out;
}
const runs=[1,2,3].map(i=>read('baseline'+i+'.json'));
const tables=runs.map(windows);
const peak=tables.flat().sort((a,b)=>b.rate-a.rate)[0];
const index=tables.findIndex(t=>t.includes(peak));
console.log(index+1,peak);
function phases(row,i){
  const cpu=read('profile'+i+'.cpuprofile');
  const nodes=new Map(cpu.nodes.map(n=>[n.id,n]));
  for(const n of cpu.nodes) for(const id of n.children||[]) nodes.get(id).parent=n;
  const offset=(row.profileStart[0]+row.profileStart[1])/2-row.start;
  function analyze(a,b){
    const samples=row.loops.filter(x=>x.end>a&&x.end<=b);
    const sum=f=>samples.reduce((s,x)=>s+f(x),0);
    const calc=sum(x=>x.calc),canvas=sum(x=>x.canvas),ui=sum(x=>x.ui);
    const wait=sum(x=>x.at-x.scheduled.at);
    const between=sum(x=>x.at)-sum(x=>x.end)+b-a;
    const delay=sum(x=>x.scheduled.delay);
    const stacks={},self={},inclusive={};
    let t=offset,count=0,selection=0,movement=0,combat=0,tickSamples=0;
    for(const [j,id] of cpu.samples.entries()){
      t+=cpu.timeDeltas[j]/1000;
      if(t<a||t>=b) continue;
      count++;
      const stack=[];
      for(let n=nodes.get(id);n;n=n.parent){
        const f=n.callFrame;
        stack.unshift((f.functionName||'?')+':'+(f.lineNumber+1));
      }
      const add=(map,key)=>map[key]=(map[key]||0)+1;
      if(stack.includes('runBattleTick:2548')){
        tickSamples++;
        if(stack.includes('getEquippedSkills:1426') && stack.includes('getRuntimeSelectionSkill:1221')){
          selection++;
          if(stack.includes('getMovementSkills:997')) movement++;
          if(stack.includes('tryUseReadySkill:1214')) combat++;
        }
      }
      add(stacks,stack.join(' > '));
      add(self,stack.at(-1));
      for(const name of new Set(stack)) add(inclusive,name);
    }
    const top=obj=>Object.entries(obj).sort((x,y)=>y[1]-x[1]).slice(0,15);
    const before=row.loops.findLast(x=>x.end<=a)??{q:0,tick:0};
    const last=samples.at(-1);
    return {a,b,first:before.tick+1,last:last.tick,q0:before.q,q1:last.q,
      rate:round((last.q-before.q)*1000/(b-a)),calc,canvas,ui,wait,delay,between,other:b-a-calc-canvas-ui-between,
      tickSamples,selection,movement,combat,
      count,self:top(self),inclusive:top(inclusive),stacks:top(stacks)};
  }
  const wall=windows(row)[tables[index].indexOf(peak)];
  const a=row.loops.findLast(x=>x.tick<peak.first)?.end??0;
  const b=(row.loops.find(x=>x.tick>=peak.last)??row.loops.at(-1)).end;
  return {wall:analyze(wall.from,wall.to),ticks:analyze(a,b)};
}
const profiles=[];
for(let i=1;i<=3;i++){
  if(!fs.existsSync(require('node:path').join(__dirname,'profile'+i+'.json')))break;
  const row=read('profile'+i+'.json');
  profiles.push(phases(row,i));
}
fs.writeFileSync(require('node:path').join(__dirname,'summary.json'),JSON.stringify({tables,peak,profiles},(k,v)=>typeof v==='number'?round(v):v,2)+'\n');
