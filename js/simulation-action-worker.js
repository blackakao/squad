// Read old runs off the UI thread, retaining only the per-class sums.
importScripts('simulation-analysis.js?v=20261218-actions');

self.onmessage = async ({data:{id, battles}}) => {
  try {
    const rows = Object.create(null);
    let count = 0;
    function collect(battle) {
      count++;
      for (const c of battle.characters) {
        SimulationAnalysis.addActions(rows[c.characterId] ??= {}, c.contribution);
      }
    }
    const base = '/api/simulations/' + encodeURIComponent(id);
    const response = await fetch(base + '/journal', {cache:'no-store'});
    if (response.ok) {
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let pending = '';
      while (true) {
        const {value, done} = await reader.read();
        if (done) break;
        const lines = (pending + value).split('\n');
        pending = lines.pop();
        for (const line of lines) if (line.trim()) collect(JSON.parse(line));
      }
      if (pending.trim()) collect(JSON.parse(pending));
    } else if (response.status === 404) {
      const raw = await fetch(base + '/json', {cache:'no-store'});
      if (!raw.ok) throw Error();
      for (const battle of (await raw.json()).results) collect(battle);
    } else throw Error();
    if (count !== battles) throw Error();
    self.postMessage({rows});
  } catch {
    self.postMessage({error:'이전 실행의 행동 기록을 온전히 읽지 못했습니다.'});
  }
};
