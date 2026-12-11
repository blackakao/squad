'use strict';
const fs=require('node:fs'),path=require('node:path');
const DIR=__dirname,analysis=JSON.parse(fs.readFileSync(path.join(DIR,'analysis.json'),'utf8')),runs=analysis.runs;
const report=path.resolve(DIR,'../../../docs/balance/PERFORMANCE_OPTIMIZATION_20261211.md');
const number=(v,d=2)=>Number.isFinite(v)?v.toFixed(d):'미측정';
const mib=v=>number(v/1048576),pct=v=>number(v)+'%';
const rows=[];
const line=s=>rows.push(s),table=(headers,values)=>{
  line('| '+headers.join(' | ')+' |');line('| '+headers.map(()=>'---').join(' | ')+' |');
  for(const valuesRow of values)line('| '+valuesRow.join(' | ')+' |');line('');
};
line('## 실측 결과표');line('');
line('아래 표는 `analysis.json`과 각 실행의 원시 JSON/CPU profile에서 생성했다. 시간은 초, 별도 표기한 전투 지연은 ms다. `plain`은 CPU sampling/함수별 타이머를 끈 실행이며 결과 해시·난수 호출 카운터·자원 샘플링은 유지한다.');line('');
const stages=['baseline','stage1','stage2','stage3','stage4'].filter(s=>runs[s+'-plain']);
table(['단계 (동일 10:10 4개, Worker 1)','전체 초','평균 ms','중앙값 ms','P95 ms','최대 ms','분당 전투'],stages.map(s=>{const r=runs[s+'-plain'];return [s,number(r.wallSeconds),number(r.meanMs),number(r.medianMs),number(r.p95Ms),number(r.maxMs),number(r.battlesPerMinute)];}));
if(runs['baseline-plain']&&runs['stage4-plain'])line(`같은 4개 전투에서 전체 시간 감소율은 **${pct((1-runs['stage4-plain'].wallSeconds/runs['baseline-plain'].wallSeconds)*100)}**다. 작은 단일 표본이므로 세부 단계의 작은 시간 차이를 일반적인 개선율로 단정하지 않는다.\n`);
const comparison=['baseline-100','final-100'].filter(s=>runs[s]);
table(['100회 혼합 편성, Worker 4','원본','최적화'],[
  ['전체 시간 (초)',...comparison.map(s=>number(runs[s].wallSeconds))],
  ['처리량 기준 초/전투',...comparison.map(s=>number(runs[s].wallSeconds/runs[s].count))],
  ['실행 중 개별 전투 평균/중앙/P95/최대 (ms)',...comparison.map(s=>{const r=runs[s];return [r.meanMs,r.medianMs,r.p95Ms,r.maxMs].map(x=>number(x)).join(' / ');})],
  ['초당 틱 / 가상시간 가속배율',...comparison.map(s=>number(runs[s].ticksPerSecond)+' / '+number(runs[s].virtualSpeed)+'×')],
  ['분당 전투',...comparison.map(s=>number(runs[s].battlesPerMinute))],
  ['프로세스 CPU 시간 (초)',...comparison.map(s=>number(runs[s].cpuSeconds))],
  ['논리 CPU 기준 평균/최대 사용률',...comparison.map(s=>pct(runs[s].cpuMeanCores/analysis.environment.cpus.length*100)+' / '+pct(runs[s].cpuMaxCores/analysis.environment.cpus.length*100))],
  ['RSS 평균/샘플 최대 (MiB)',...comparison.map(s=>mib(runs[s].rssMean)+' / '+mib(runs[s].rssMax))],
  ['Worker GC 횟수/시간 (ms)',...comparison.map(s=>runs[s].gcCount+' / '+number(runs[s].gcMs))]
]);
line('CPU/RSS 최대는 250ms 간격 샘플의 최대이며 OS 전체 사용률이 아니다. GC는 Worker 관찰값 합계이며 초기화 GC를 포함하고 부모 프로세스 GC는 제외한다. 개별 전투 지연과 전체 경과시간/전투 수는 병렬 실행에서 서로 다른 지표다.');line('');
line('### CPU sampling (동일 전투 2개)');line('');
table(['inclusive 비율, 서로 중복될 수 있음',...stages],['getMimicCandidates','getMimicCandidateById','structuredClone','getRuntimeSelectionSkill','hasSharedSkillData','getSelectedSkillModifiers','(garbage collector)'].map(name=>[name,...stages.map(s=>{const p=analysis.profiles[s+'-profile-clean-worker0.cpuprofile'];return p?pct(p.inclusive[name]):'미측정';})]));
line('초기 조사용 profile은 다른 검증과 겹칠 수 있어 보존만 하고, 최종 비교에는 순차 실행한 `*-profile-clean-worker0.cpuprofile`을 사용한다.');line('');
line('### 호출 계측 (동일 소환/복제 포함 10:10 1개)');line('');
table(['단계','전체 후보 조회 횟수/시간 ms','선택 ID 조회 횟수/시간 ms','VM structuredClone 횟수/시간 ms','복제 크기 표본 수'],['baseline','stage1','stage2','stage4'].filter(s=>runs[s+'-calls']).map(s=>{const c=runs[s+'-calls'].calls;return [s,c.candidates.count+' / '+number(c.candidates.ms),c.selected.count+' / '+number(c.selected.ms),c.clone.count+' / '+number(c.clone.ms),c.clone.samples.length];}));
line('호출 타이머는 계측 오버헤드를 포함하므로 plain 실행 시간과 혼합하지 않는다. VM 초기화 이전 복제·호스트의 결과 복제는 이 호출 카운터 범위 밖이다. 복제 크기는 표본의 V8 직렬화 바이트이며 힙 점유량 자체가 아니다. 호출 위치와 크기 표본은 각 `*-calls.json` 및 `clone-inventory.json`을 참조한다.');line('');
line('### 메모리 및 동일 시드 검증');line('');
table(['검증','횟수','결과·난수 호출 수 동일'],analysis.comparisons.map(c=>[c.baseline+' → '+c.optimized,c.count,c.equal?'일치':'불일치']));
table(['동일 VM 순차 실행/강제 GC','전투 수','첫/마지막 heap MiB','마지막 표시 로그 수','직렬화 로그 바이트'],['baseline-memory','stage4-memory','baseline-soak1000-1s','final-soak1000-1s'].filter(s=>runs[s]).map(s=>{const r=runs[s],m=r.retention[0];return [s,r.count,mib(m.firstHeap)+' / '+mib(m.lastHeap),m.lastLogs,m.lastLogBytes??'미측정'];}));
line('강제 GC 실행은 메모리 관찰용이고 일반 처리량으로 해석하지 않는다. 1초 제한 soak가 있다면 1,000회 VM 재사용·초기 상태/난수/메모리 검증이며, 600초 제한 완결 전투 1,000회의 대체 실측이 아니다.');line('');
line('### Worker 재측정');line('');
const workerRuns=[1,2,4,6,8,12,16].map(w=>runs['workers-'+w]).filter(Boolean);
table(['Workers','동일 10:10 전투 수','전체 초','분당 전투','P95 ms','RSS 최대 MiB','CPU 평균/최대 %'],workerRuns.map(r=>[r.workers,r.count,number(r.wallSeconds),number(r.battlesPerMinute),number(r.p95Ms),mib(r.rssMax),pct(r.cpuMeanCores/analysis.environment.cpus.length*100)+' / '+pct(r.cpuMaxCores/analysis.environment.cpus.length*100)]));
if(workerRuns.length){const fastest=Math.max(...workerRuns.map(r=>r.battlesPerMinute)),recommended=workerRuns.filter(r=>r.battlesPerMinute>=fastest*.95).sort((a,b)=>a.workers-b.workers)[0];
  line(`이번 표본의 최고 처리량 대비 95% 이상인 조건 중 가장 적은 **Worker ${recommended.workers}개**를 잠정 권장한다. 단일 16개 목록이라 12/16개는 워밍업·마지막 전투 편차의 영향이 크다. 운영 상한 8과 자동 선택 로직은 수정하지 않았다.\n`);
  table(['10:10 처리량 기반 추정, 실측 아님','100회 초','1,000회 초','10,000회 초'],[[`Worker ${recommended.workers}`, ...[100,1000,10000].map(n=>number(recommended.estimatesTenSeconds[n]))]]);
  line('추정은 동일 편성 분포·동일 장비·동일 전투 제한·동일 CPU 조건에서 처리량이 선형 유지된다고 가정한다. 실제 10,000회 실행이나 운영 저널/대형 보고서 저장 시간까지 검증한 수치가 아니다.');line('');
}
const text=fs.readFileSync(report,'utf8').split('## 실측 결과표')[0].trimEnd();
fs.writeFileSync(report,text+'\n\n'+rows.join('\n')+'\n');
console.log('Report tables written');
