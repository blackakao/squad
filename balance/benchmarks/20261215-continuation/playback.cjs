// Private local server and browser; intercept results before storage.
'use strict';
const {spawn}=require('node:child_process');
const fs=require('node:fs'), path=require('node:path');
const sleep=require('node:timers/promises').setTimeout;
const {once}=require('node:events');
const {seededRandom}=require('../../simulator/engine.cjs');
const task=require('./tasks.json')[4];

function replay(task,random) {
  Math.random=random(task.seed);
  selectedBattleTeamIds.clear();
  selectedBattleCharacterIds=new Set(task.teamA);
  selectedEnemyTeamIndex='';
  battleMode='team';
  enemySquad=createSquadFromCharacterIds(task.teamB,'enemy');
  gameSpeed=1;
  let frames=0, paintMs=0;
  const paint=draw;
  draw=function(...args) {
    const start=performance.now();
    paint(...args);
    paintMs+=performance.now()-start;
    frames++;
  };
  const start=performance.now();
  battleResultSink=winner=>{
    globalThis.measurement={winner,visibility:document.visibilityState,frames,paintMs,
      elapsedMs:performance.now()-start,ticks:combatEventTick};
  };
  startBattle();
  return isBattleRunning;
}

async function main() {
  const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'squad-play-'));
  const chrome=spawn(process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    ['--headless=new','--user-data-dir='+dir,'--remote-debugging-port=0','--no-first-run','--window-size=1440,900','about:blank'],
    {windowsHide:true,stdio:'ignore'});
  let socket;
  const server=spawn('python',['-B','server.py'],{cwd:path.resolve(__dirname,'../../..'),
    env:{...process.env,PORT:'18763'},windowsHide:true,stdio:'ignore'});
  try {
    const file=path.join(dir,'DevToolsActivePort');
    for(let i=0;i<100 && !fs.existsSync(file);i++) await sleep(100);
    const port=parseInt(fs.readFileSync(file,'utf8'));
    const targets=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
    socket=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
    await once(socket,'open');
    let id=0;
    const send=(method,params)=>new Promise((resolve,reject)=>{
      socket.onmessage=({data})=>{
        const msg=JSON.parse(data);
        if(msg.id===id) msg.error ? reject(Error(msg.error.message)) : resolve(msg.result);
      };
      socket.send(JSON.stringify({id:++id,method,params}));
    });
    async function evaluate(expression) {
      const r=await send('Runtime.evaluate',{expression,returnByValue:true});
      if(r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    }
    await sleep(1000);
    if(server.exitCode!==null) throw Error('Local server unavailable');
    await send('Page.navigate',{url:'http://127.0.0.1:18763/'});
    for(let i=0;i<100;i++) {
      await sleep(200);
      if(await evaluate("typeof characterJson!=='undefined' && characterJson.length===43")) break;
    }
    if(!await evaluate('('+replay+')('+JSON.stringify(task)+','+seededRandom+')')) throw Error('Battle not started');
    for(let i=0;i<600;i++) {
      await sleep(500);
      const result=await evaluate('globalThis.measurement');
      if(result) {
        console.log(result);
        fs.writeFileSync(path.join(__dirname,'playback.json'),JSON.stringify({task,result},null,2),{flag:'wx'});
        return;
      }
    }
    throw Error('Playback timeout');
  } finally {
    if(socket?.readyState===1) {
      socket.send(JSON.stringify({id:0,method:'Browser.close'}));
      socket.close();
      await sleep(500);
    }
    if(chrome.exitCode===null) chrome.kill();
    if(server.exitCode===null) server.kill();
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
