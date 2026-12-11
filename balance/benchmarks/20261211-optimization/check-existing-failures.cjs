const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process');
const bytes=fs.readFileSync(path.join(__dirname,'baseline-tests.txt'));
const text=bytes.toString(bytes[0]===255?'utf16le':'utf8');
const names=[...new Set([...text.matchAll(/^✖ (.+) \([\d.]+ms\)/gm)].map(x=>x[1]))];
const pattern=names.map(x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|');
const run=spawnSync(process.execPath,['--test','--test-name-pattern',pattern,'tests/skill-engine.test.cjs','tests/balance-simulator.test.cjs'],{cwd:path.join(__dirname,'baseline-runtime'),encoding:'utf8',maxBuffer:10*1024*1024});
fs.writeFileSync(path.join(__dirname,'original-failures-rechecked.txt'),run.stdout+run.stderr,{flag:'wx'});
fs.writeFileSync(path.join(__dirname,'existing-failures.json'),JSON.stringify({names,exitCode:run.status},null,2),{flag:'wx'});
console.log('Frozen original:',names.length,'previously failing tests; exit',run.status);
