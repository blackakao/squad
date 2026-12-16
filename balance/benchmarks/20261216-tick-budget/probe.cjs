// Node 22+, local server.py on port 8000. No application file changes.
const {spawn} = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const {once} = require('node:events');
const sleep = require('node:timers/promises').setTimeout;

function measure({mode, full}) {
  let seed = 12345;
  Math.random = () => (seed = (Math.imul(seed,1664525)+1013904223)>>>0) / 4294967296;
  randomizeBattleCharacters(10);
  gameSpeed = 1;
  const teams = structuredClone(duelCharacterIds);
  let result = null;
  battleResultSink = value => { result = value; };
  const frames = [], loops = [], visibility = [];
  const paint = draw;
  draw = function(...args) {
    frames.push(performance.now());
    return paint(...args);
  };
  let loop = gameLoop;
  if (mode === 'B') {
    const source = loop.toString()
      .replace('const started =', 'let count = 0; const budget = pendingBattleTicks > 1 ? 16 : BATTLE_TICK_BUDGET_MS; const started =')
      .replace('>= BATTLE_TICK_BUDGET_MS)', '>= budget || ++count >= 2)');
    if (!source.includes('++count')) throw Error('Unexpected loop');
    loop = eval('('+source+')');
  }
  const start = performance.now();
  function visible() {
    const state = document.visibilityState;
    if (visibility.at(-1)?.state !== state) visibility.push({ms:performance.now()-start,state});
  }
  document.addEventListener('visibilitychange',visible);
  visible();
  const marks = [{ms:0,tick:0,pending:0}];
  const p95 = a => a.sort((a,b)=>a-b)[Math.ceil(a.length*.95)-1] ?? null;
  function segment(a,b) {
    const within = t => t-start >= a.ms && t-start < b.ms;
    const times = frames.filter(within);
    const samples = loops.filter(x=>within(x.at));
    const durations = samples.map(x=>x.ms);
    const seconds = (b.ms-a.ms)/1000;
    return {seconds,tps:(b.tick-a.tick)/seconds,qps:(b.pending-a.pending)/seconds,
      canvasP95:p95(times.slice(1).map((t,i)=>t-times[i])),callbackP95:p95(durations),
      callbackMax:Math.max(...durations),frames:times.length,callbacks:samples.length,
      meanTicks:(b.tick-a.tick)/samples.length,maxTicks:Math.max(...samples.map(x=>x.ticks)),
      peakPending:Math.max(...samples.map(x=>x.pending))};
  }
  gameLoop = function() {
    visible();
    const k = combatEventTick, at = performance.now();
    loop();
    const end = performance.now();
    loops.push({at,ms:end-at,ticks:combatEventTick-k,pending:pendingBattleTicks});
    const ms = end-start;
    if (!isBattleRunning || (marks.length===1 && ms>=5000) ||
        (!full && marks.length===2 && ms>=marks[1].ms+10000)) {
      marks.push({ms,tick:combatEventTick,pending:pendingBattleTicks});
      if (isBattleRunning && marks.length===2) return;
      visible();
      window.report = {mode,full,teams,visibility,marks,result,
        initial:segment(marks[0],marks[1]),steady:segment(marks[1],marks[2]),
        total:segment(marks[0],marks[2])};
      gameLoop = loop;
      if (isBattleRunning) abortBattle();
    }
  };
  startBattle();
  draw();
  updateStatusUI();
}

async function main() {
  const profile = fs.mkdtempSync(path.join(require('node:os').tmpdir(),'tick-budget-'));
  const chrome = spawn(process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    ['--headless=new','--user-data-dir='+profile,'--remote-debugging-port=0','--no-first-run','--window-size=1440,900','about:blank'],
    {windowsHide:true,stdio:['ignore','ignore','inherit']});
  try {
    const portFile = path.join(profile,'DevToolsActivePort');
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
    const full = !!process.argv[2];
    const rows=[];
    for(const mode of full ? [process.argv[2]] : 'ABABAB') {
      await send('Page.navigate',{url:'http://127.0.0.1:8000/'});
      await sleep(1000);
      while(!await evaluate("typeof characterJson!=='undefined' && characterJson.length===43 && !window.report")) await sleep(200);
      await evaluate('('+measure+')('+JSON.stringify({mode,full})+')');
      await sleep(full?5000:15000);
      let row;
      while(!(row=await evaluate('window.report'))) await sleep(1000);
      rows.push(row);
      console.log(mode,row.teams,row.visibility,row.steady,row.result);
      fs.writeFileSync(path.join(__dirname,full?'natural.json':'summary.json'),JSON.stringify(rows,null,2)+'\n');
    }
    ws.send(JSON.stringify({id:++id,method:'Browser.close'}));
    ws.close();
  } finally {
    await sleep(500);
    if(chrome.exitCode===null) chrome.kill();
  }
}
main().catch(e=>{console.error(e);process.exitCode=1});

