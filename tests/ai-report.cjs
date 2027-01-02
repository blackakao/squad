// node tests/ai-report.cjs [run ID] — saved runs are never modified.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ai=require('../js/ai-report.js');
const base=path.join(__dirname,'../data/users/ai');
const id=process.argv[2]||'20261231-213406-464207';
const read=(run,file)=>JSON.parse(fs.readFileSync(path.join(base,run,file+'.json'),'utf8'));
const raw=read(id,'report'), status=read(id,'status');
const original=JSON.stringify(raw);
const catalog=Object.fromEntries(read(id,'data/regions').rows.map(r=>[r.id,r]));
const model=ai.analyze(raw,status,catalog);
assert.deepEqual(model.metrics.map(r=>r[1]),[5,0,0,13,0]);
assert.deepEqual(model.users.map(u=>u.row[3]),[3240,924,1968,2160,924]);
assert.deepEqual(model.users.map(u=>u.row[8]),[582,700,594,388,700]);
assert.equal(model.users.flatMap(u=>u.chars).length,9);
assert.equal(model.users.flatMap(u=>u.log).length,292);
assert.equal(model.users.flatMap(u=>u.starts).length,55);
for(const u of model.users){
  assert.equal(u.equation,true);
  assert.equal(new Set(u.chars.map(r=>r[0])).size,u.chars.length);
  for(const [,start,end,xp,subtotal,points,used] of u.chars){
    assert.deepEqual([start,end,xp,points,used],[1,7,subtotal,18,0]);
  }
  const groups=u.details.find(s=>s.title.startsWith('거점 활동')).rows;
  assert.equal(groups.reduce((s,r)=>s+r[2]+r[3]+r[4],0),11);
  for(const p of u.problems)assert.ok(p.reason && p.refs.length && p.refs.every(i=>u.log[i]));
}
assert.equal(model.users[1].row[6],null);
assert.deepEqual(model.distribution.rows[1].slice(1),[5,1843.2,1968,924,3240]);
const md=ai.markdown(model);
for(const phrase of ['민물고기','## 종합 분석','| 캐릭터 |','| 경로 합 |','## 부록'])assert.ok(md.includes(phrase));
assert.equal(original,JSON.stringify(raw));
const altered=structuredClone(raw);
altered.bots[0].income++;
delete Object.values(altered.bots[0].initial.owned)[0].growth;
const partial=ai.analyze(altered,status).users[0];
assert.equal(partial.equation,false);
assert.equal(partial.row[3],null);
assert.ok(partial.problems.some(p=>p.title==='골드 불일치'));
for(const run of fs.readdirSync(base)){
  if(!fs.existsSync(path.join(base,run,'report.json')))continue;
  const data=read(run,'report');
  assert.equal(ai.analyze(data,read(run,'status')).users.length,data.bots.length);
}
console.log('AI report audit passed:',id);

