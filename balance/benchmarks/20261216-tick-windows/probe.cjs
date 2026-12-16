// Node 22+, local server.py on port 8000. No application file changes.
const {spawn} = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const {once} = require('node:events');
const sleep = require('node:timers/promises').setTimeout;

function measure(profile) {
  let seed = 12345;
  Math.random = () => (seed = (Math.imul(seed,1664525)+1013904223)>>>0) / 4294967296;
  randomizeBattleCharacters(10);
  gameSpeed = 1;
  const teams = structuredClone(duelCharacterIds);
  let result = null;
  battleResultSink = value => { result = value; };
  if(BATTLE_TICK_BUDGET_MS!==8) throw Error('Budget changed');
  const now=()=>performance.now();
  const visibility=[], frames=[], loops=[];
  let beforeReset, active, scheduled, start;
  const reset=resetBattlePlayback, loop=gameLoop, paint=draw;
  resetBattlePlayback=function(){
    if(!isBattleRunning && active) beforeReset=pendingBattleTicks;
    return reset();
  };
  draw=function(...args){
    const t=now();
    frames.push(t-start);
    const value=paint(...args);
    if(profile && active) active.canvas+=now()-t;
    return value;
  };
  if(profile){
    const tick=runBattleTick, ui=updateStatusUI, schedule=scheduleBattlePlayback;
    runBattleTick=function(...args){
      const t=now();
      const v=tick(...args);
      if(active) active.calc+=now()-t;
      return v;
    };
    updateStatusUI=function(...args){
      const t=now();
      const v=ui(...args);
      if(active) active.ui+=now()-t;
      return v;
    };
    scheduleBattlePlayback=function(delay){
      scheduled={at:now()-start,delay:delay??BATTLE_FRAME_MS};
      return schedule(delay);
    };
  }
  const visible=()=>{
    const state=document.visibilityState;
    if(visibility.at(-1)?.state!==state) visibility.push({ms:now()-start,state});
  };
  document.addEventListener('visibilitychange',visible);
  gameLoop=function(){
    const at=now()-start;
    visible();
    active=profile ? {at,scheduled,calc:0,canvas:0,ui:0} : {at};
    loop();
    loops.push({...active,end:now()-start,tick:combatEventTick,q:beforeReset??pendingBattleTicks});
    active=null;
    if(!isBattleRunning){
      window.report={teams,visibility,result,beforeReset,afterReset:pendingBattleTicks,start,loops,frames};
      gameLoop=loop;
    }
  };
  start=now();
  visible();
  startBattle();
  draw();
  updateStatusUI();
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
    const profile=process.argv[2]==='profile';
    const save=(name,data)=>fs.writeFileSync(path.join(__dirname,name),JSON.stringify(data)+'\n');
    for(let i=1;i<=3;i++){
      const name=(profile?'profile':'baseline')+i;
      await send('Page.navigate',{url:'http://127.0.0.1:8000/'});
      await sleep(1000);
      while(!await evaluate("typeof characterJson!=='undefined' && characterJson.length===43 && !window.report")) await sleep(200);
      const hash=require('node:crypto').createHash('sha256');
      const source=await evaluate("Array.from(document.scripts,s=>s.src).filter(Boolean)");
      for(const url of source) hash.update(await (await fetch(url)).text());
      if(profile){
        await send('Profiler.enable');
        await send('Profiler.setSamplingInterval',{interval:1500});
      }
      const t0=await evaluate('performance.now()');
      if(profile) await send('Profiler.start');
      const t1=await evaluate('performance.now()');
      await evaluate('('+measure+')('+profile+')');
      let row;
      do {await sleep(1000)} while(!(row=await evaluate('window.report')));
      row.hash=hash.digest('hex');
      row.profileStart=[t0,t1];
      if(profile){
        const {profile:cpu}=await send('Profiler.stop');
        save(name+'.cpuprofile',cpu);
        await send('Profiler.disable');
      }
      save(name+'.json',row);
      console.log(name,row.hash,row.result,row.loops.at(-1),row.visibility);
    }
    ws.send(JSON.stringify({id:++id,method:'Browser.close'}));
    ws.close();
  } finally {
    await sleep(500);
    if(chrome.exitCode===null) chrome.kill();
  }
}
main().catch(e=>{console.error(e);process.exitCode=1});
