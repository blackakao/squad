// Node 22+, local server.py on port 8000. No application file changes.
const {spawn} = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const {once} = require('node:events');
const sleep = require('node:timers/promises').setTimeout;

function measure(fixed) {
  let time=1700000000000;
  if(fixed){ Date.now=()=>time; scheduleBattlePlayback=()=>{}; clearTimeout(battleLoopTimer); }
  let seed = 12345;
  Math.random = () => (seed = (Math.imul(seed,1664525)+1013904223)>>>0) / 4294967296;
  randomizeBattleCharacters(10);
  gameSpeed = 1;
  const teams = structuredClone(duelCharacterIds);
  let result = null;
  battleResultSink = value => { result = value; };
  if(BATTLE_TICK_BUDGET_MS!==8) throw Error('Budget changed');
  const stats={};
  let phase='other', equipped=0,depth=0;
  const movement=moveUnit,combat=tryUseReadySkill,list=getEquippedSkills;
  moveUnit=function movementProbe(...args){phase='move';try{return movement(...args)}finally{phase='other'}};
  tryUseReadySkill=function actionProbe(...args){phase='act';try{return combat(...args)}finally{phase='other'}};
  getEquippedSkills=function(...args){equipped++;try{return list(...args)}finally{equipped--}};
  const select=getRuntimeSelectionSkill;
  getRuntimeSelectionSkill=function timeSelection(unit,skill){
    if(combatEventTick<570 || combatEventTick>734) return select(unit,skill);
    const key=equipped?phase:'other';
    const s=stats[key]??={calls:0,ms:0,outer:0};
    s.calls++;
    if(depth) return select(unit,skill);
    depth++;
    s.outer++;
    const t=performance.now();
    try{return select(unit,skill)}finally{s.ms+=performance.now()-t;depth--}
  };
  const visibility=[document.visibilityState];
  document.addEventListener('visibilitychange',()=>visibility.push(document.visibilityState));
  const common={teams,visibility,stats};
  if(fixed) return fixedTest(common,()=>{time=1700000000000+Math.round((combatEventTick+1)*1000/60)},()=>result,()=>[phase,equipped,depth]);
  const frames=[],marks=[],loop=gameLoop,paint=draw;
  draw=function(){frames.push(performance.now()-start);return paint()};
  gameLoop=function(){
    loop();
    const t=performance.now()-start;
    if(t>=10000+marks.length*5000 && marks.length<2) marks.push({t,k:combatEventTick,q:pendingBattleTicks});
    if(marks.length===2 && combatEventTick>=734 || !isBattleRunning){
      const [a,b]=marks,sec=(b.t-a.t)/1000;
      const f=frames.filter(x=>x>=a.t&&x<b.t);
      const g=f.slice(1).map((x,i)=>x-f[i]).sort((a,b)=>a-b);
      window.report={...common,marks,tps:(b.k-a.k)/sec,qps:(b.q-a.q)/sec,p95:g[Math.ceil(g.length*.95)-1]};
      gameLoop=loop;
      abortBattle();
    }
  };
  const start=performance.now();
  startBattle();draw();updateStatusUI();
}

async function main() {
  const profileDir = fs.mkdtempSync(path.join(require('node:os').tmpdir(),'tick-budget-'));
  const chrome = spawn(process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    ['--headless=new','--user-data-dir='+profileDir,'--remote-debugging-port=0','--no-first-run','--window-size=1440,900','about:blank'],
    {windowsHide:true,stdio:['ignore','ignore','inherit']});
  try {
    const portFile = path.join(profileDir,'DevToolsActivePort');
    for(let i=0;i<150 && !fs.existsSync(portFile);i++) await sleep(100);
    const port = fs.readFileSync(portFile,'utf8').split('\n')[0].trim();
    const targets = await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
    const ws = new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
    ws.onerror = e=>console.error(e.message); await once(ws,'open'); ws.onclose=e=>console.log('closed',e.code);
    let id=0;
    const send = (method,params={}) => new Promise((resolve,reject)=>{
      ws.onmessage = ({data})=>{
        const msg=JSON.parse(data);
        if(msg.id===id) msg.error ? reject(Error(msg.error.message)) : resolve(msg.result);
      };
      ws.send(JSON.stringify({id:++id,method,params}));
    });
    async function evaluate(expression) {
      const r=await send('Runtime.evaluate',{expression,returnByValue:true});
      if(r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    }
    const fixed=process.argv[2]==='fixed';
    const before=fs.readFileSync(path.join(__dirname,'before.js'),'utf8');
    const rows=[];
    for(const mode of fixed?'AB':'ABABAB'){
      await send('Page.navigate',{url:'http://127.0.0.1:8000/'});
      await sleep(1200);
      while(!await evaluate("typeof characterJson!=='undefined' && characterJson.length===43 && !window.report")) await sleep(200);
      const hash=require('node:crypto').createHash('sha256');
      for(const url of await evaluate("Array.from(document.scripts,s=>s.src).filter(Boolean)")) hash.update(await (await fetch(url)).text());
      const source=mode==='A'?before:await evaluate('getRuntimeSelectionSkill.toString()');
      // A global declaration keeps recursive combo calls observable in both arms.
      await evaluate(source+';void 0');
      let row;
      if(fixed){
        row=await require('./fixed.cjs')(send,evaluate,measure,mode,before);
      }else{
        await evaluate('('+measure+')(false)');
        await sleep(15000);
        while(!(row=await evaluate('window.report'))) await sleep(500);
      }
      row.hash=hash.digest('hex');
      row.mode=mode;
      rows.push(row);
      console.log(mode,row.tps,row.qps,row.p95,row.stats,row.hash);
      fs.writeFileSync(path.join(__dirname,fixed?'fixed.json':'real.json'),JSON.stringify(rows,null,2)+'\n');
    }
    ws.send(JSON.stringify({id:++id,method:'Browser.close'}));
    ws.close();
  } finally {
    await sleep(500);
    if(chrome.exitCode===null) chrome.kill();
  }
}
main().catch(e=>{console.error(e);process.exitCode=1});
