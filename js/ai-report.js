// Read-only projection of saved runs. Never fill absent measurements with sample values.
const AiReport = (() => {
  const na='판단 불가', num=Number.isFinite, sum=a=>a.reduce((s,v)=>s+v,0);
  const total=a=>a.length && a.every(num)?sum(a):null;
  const diff=(a,b)=>num(a)&&num(b)?a-b:null;
  const fmt=x=>num(x)?Number(x.toFixed(2)).toLocaleString('ko-KR'):x??na;
  const time=ms=>num(ms)?[Math.floor(ms/3600000),Math.floor(ms/60000)%60,Math.floor(ms/1000)%60].map(n=>String(n).padStart(2,'0')).join(':'):na;
  const labels={sync:'동기화',civic:'관공서',start:'시작',claim:'정산',travel:'이동',dungeon:'던전',list:'목록',enter:'입장',next:'다음 층',result:'전투',training:'훈련',physical:'육체노동',mental:'정신노동',gather:'수집',patrol:'치안',buy:'구매',sell:'판매',hunt:'사냥',lodging:'휴식',inn:'휴식',won:'웨이브 승리',ready:'준비',failed:'실패',clear:'완주'};
  const label=k=>k==='customize'?'장비·스탯 변경':labels[k]??k;
  const limits={idle:60,repeat:5,combat:1,economy:1,points:1,identical:2,loop:3};
  const section=(title,headers,rows)=>({title,headers,rows});
  const columns=['유저명','성향','평균 Lv.','획득 XP','거점 활동','전투','승률 %','던전 진행','순골드','오류','경고'];
  function analyze(data,run,catalog={},rules=limits){
    const {settings}=data;
    const name=id=>catalog[id]?.name||id;
    const users=data.bots.map((b,index)=>{
      const events=b.events||[], initial=b.initial||{}, final=b.final||{}, problems=[];
      const add=(level,title,reason,refs=[])=>problems.push({level,title,reason,index,refs});
      const warn=(...args)=>add('확인 필요',...args);
      const error=(...args)=>add('오류',...args);
      const find=fn=>events.flatMap((e,i)=>fn(e)?[i]:[]);
      const starts=find(e=>e.op==='start'), moves=find(e=>e.op==='travel'), dg=find(e=>e.op==='dungeon');
      const claims=find(e=>e.op==='claim'), last=events.length-1;
      const locations=new Map(b.visits?.map((id,i)=>[id,b.places?.[i]||name(id)]));
      const hub=id=>locations.get(id)||name(id);
      const action=e=>e.activity||label(e.args?.action||e.op);
      const outcome=e=>e.result||e.args?.result||(e.op==='start'?'접수':e.op==='travel'?'출발':'처리');
      const log=events.map((e,i)=>[i+1,time(e.ms),label(e.op),action(e),outcome(e),hub(e.hub),e.gold]);
      const before=initial.state?.gold, after=final.state?.gold, net=diff(after,before);
      const ledger=new Map(), inventory=[], groups=new Map(), sources=new Map();
      const earned=total(events.map(e=>num(e.gold)?Math.max(0,e.gold):null));
      const spent=total(events.map(e=>num(e.gold)?Math.max(0,-e.gold):null));
      const equation=[before,b.income,b.expense,after].every(num)?before+b.income-b.expense===after:null;
      const goldRefs=find(e=>e.gold!==0);
      if(equation===false || num(earned)&&num(b.income)&&earned!==b.income || num(spent)&&num(b.expense)&&spent!==b.expense)
        warn('골드 불일치',fmt(before)+' + '+fmt(b.income)+' − '+fmt(b.expense)+' → '+fmt(after)+' / 로그 수입 '+fmt(earned)+'·지출 '+fmt(spent),goldRefs);
      if(after<0)error('음수 잔액',after+' G',goldRefs);
      for(const e of events)if(e.gold){
        const k=action(e), row=ledger.get(k)||[k,0,0];
        row[e.gold>0?1:2]+=Math.abs(e.gold); ledger.set(k,row);
      }
      for(const [type,a,z,steps] of [['가방',initial.state?.bag,final.state?.bag,events.map(e=>e.bag)],['보유 장비',initial.items,final.items,[]]]){
        if(!a||!z)continue;
        const ids=new Set([a,...steps,z].flatMap(x=>Object.keys(x||{})));
        for(const id of ids){
          const changes=steps.every(Boolean)?steps.map((x,i)=>(x[id]??0)-((i?steps[i-1]:a)[id]??0)):[];
          inventory.push([type,name(id),a[id]??0,changes.length?sum(changes.filter(v=>v>0)):null,
            changes.length?-sum(changes.filter(v=>v<0)):null,z[id]??0,id]);
        }
      }
      const chars=[], ids=new Set(), intervals=[], characterSources=[];
      let duplicate=0, unused=0, missingSources=false;
      for(const [n,c] of Object.entries(final.owned||{})){
        if(c.instanceId && ids.has(c.instanceId)){duplicate++;continue;}
        ids.add(c.instanceId);
        const a=initial.owned?.[n]?.growth, g=c.growth;
        const xp=diff(g?.total,a?.total), points=diff(g?.points,a?.points), used=diff(g?.used,a?.used);
        if(points>=rules.points && used===0)unused++;
        const parts=Object.entries(g?.byActivity||{}).map(([k,v])=>{
          const value=diff(v.xp,a?.byActivity?.[k]?.xp??0);
          if(num(value)){
            sources.set(k,(sources.get(k)||0)+value);
            characterSources.push([n,label(k),value,xp>0?100*value/xp:null]);
          }
          return value;
        });
        const subtotal=total(parts);
        if(!num(subtotal))missingSources=true;
        if(num(xp)&&num(subtotal)&&xp!==subtotal)warn('XP 합계 불일치',n+' '+xp+' XP / 경로 합 '+subtotal,claims);
        if(xp<0)warn('누적 XP 감소',n+' '+xp+' XP',claims);
        chars.push([n,a?.level,g?.level,xp,subtotal,points,used,g?.unused,a?.circle,g?.circle,g?.circlePercent]);
        if(g?.history && a?.history && !a.history.length && num(a.started) && num(xp) &&
           sum(g.history.map(h=>h.xp))===xp && num(b.elapsedMs)){
          const times=[0,...g.history.filter(h=>h.xp>0).map(h=>h.at-a.started),b.elapsedMs];
          const gaps=times.slice(1).map((end,i)=>[times[i],end,end-times[i]]).sort((x,y)=>y[2]-x[2]);
          if(gaps[0])intervals.push([n,time(gaps[0][0]),time(gaps[0][1]),fmt(gaps[0][2]/60000)]);
        }
      }
      const xp=total(chars.map(r=>r[3])), levels=total(chars.map(r=>r[2]));
      if(duplicate)warn('중복 캐릭터 제외',duplicate+'개 인스턴스 ID 중복',[]);
      if(unused){
        const edits=find(e=>e.op==='customize');
        warn('포인트 미사용',unused+'/'+chars.length+'명 · 획득 ≥ '+rules.points+'P, 사용 변화 0P · 길드 잔여 '+
          fmt(total(chars.map(r=>r[7])))+'P · 장비·스탯 변경 명령 '+edits.length+'회'+
          (b.statPolicy?' · 항목별 상한 및 실행 중단 확인':' · 자동 투자 도입 전 기록'),
          [...claims,...edits].sort((a,b)=>a-b));
      }
      if(chars.length>=rules.identical && num(xp)&&num(levels)&&new Set(chars.map(r=>r[2]+':'+r[3])).size===1){
        const together=starts.filter(i=>chars.every(([n])=>events[i].args?.party?.includes(n)));
        const reason=together.length && together.length===starts.length?
          '전원 공동 참여 '+together.length+'/'+starts.length+'회 · 같은 시간제 활동은 개인별 동일 기준으로 XP 지급':'개별 참여·보상 내역 확인';
        warn('동일 성장',chars.length+'명 모두 Lv.'+chars[0][2]+' / '+chars[0][3]+' XP · '+reason,starts);
      }
      const battles=b.battles, count=battles?.length, wins=battles?.filter(x=>x.result==='승리').length;
      const runs=final.dungeonRuns||[];
      const cleared=runs.filter(r=>r.status==='clear').length;
      const complete=b.stopped? '중단':b.errors?.length?'실패':Array.isArray(b.errors)&&b.elapsedMs===settings.hours*3600000?'완료':na;
      const dungeon=b.dungeon?.replace(/(won|ready|failed|clear)$/,label);
      for(const msg of b.errors||[])error('실행 실패',msg,find(e=>msg.startsWith(e.ms+'ms')));
      if(b.stall && !b.errors?.includes(b.stall) && (!num(b.idleMs)||b.idleMs>=rules.idle*60000))
        warn('진행 정체',hub(final.state?.hub)+' · '+b.stall+
          (b.stall.includes('미방문')?' (봇은 방문지 복귀 제외, 현지 선호 활동 없음)':'')+
          ' · 대기 '+(num(b.idleMs)?fmt(b.idleMs/60000)+'분':na)+' · 잔액 '+fmt(after)+' G',events.slice(-4).map((_,i)=>Math.max(0,last-3)+i));
      if(b.stall && after===0)warn('자금 부족 가능성','잔액 0 G · '+b.stall+' · 대체 행동 비용 미기록',goldRefs);
      const types=starts.map(i=>catalog[events[i].args?.id]?.type);
      if(!types.every(Boolean))add(na,'행동 분류 누락',types.filter(t=>!t).length+'/'+starts.length+'건 · 실행 당시 정의 미확인',starts);
      let repeated=[];
      for(let i=0;i<events.length;i++){
        const e=events[i], prev=events[i-1];
        if(!prev || e.ms!==prev.ms || e.version!==prev.version || e.op!==prev.op ||
          JSON.stringify(e.args)!==JSON.stringify(prev.args))repeated=[];
        repeated.push(i);
        if(repeated.length===rules.loop)warn('루프 의심',time(e.ms)+' · '+action(e)+' 동일 시각·버전 '+rules.loop+'회',repeated.slice());
      }
      const trades=find(e=>['buy','sell'].includes(e.op));
      const econ=types.filter(t=>t==='gather').length+trades.length;
      if(complete==='완료' && b.style==='전투형' && count<rules.combat)warn('전투 부족',count+'전 / 기준 '+rules.combat+'전 미만',dg);
      if(complete==='완료' && b.style==='경제형' && types.every(Boolean) && econ<rules.economy)
        warn('수집·거래 부족',econ+'회 / 기준 '+rules.economy+'회 미만 · 노동 우선 정책 확인',starts);
      const done=new Map();
      for(const i of claims){
        const id=events[i].job;
        if(id && done.has(id))warn('정산 중복 기록',id+' 2회 이상',[done.get(id),i]);
        if(id)done.set(id,i);
      }
      let streak=[], longest=[], travelMs=0, arrived=0;
      for(const i of starts){
        const e=events[i], end=events[done.get(e.job)], key=action(e);
        const row=groups.get(key)||[key,0,0,0,0,0];
        row[1]++;
        if(end){
          row[/실패|패배|중단/.test(end.result)?3:2]++;
          row[5]+=end.ms-e.ms;
        }else row[4]++;
        groups.set(key,row);
        if(streak.length && action(events[streak[0]])!==key)streak=[];
        streak.push(i);
        if(streak.length>longest.length)longest=streak.slice();
      }
      if(longest.length>=rules.repeat)warn('동일 활동 반복',action(events[longest[0]])+' 연속 '+longest.length+'회 / 기준 '+rules.repeat+'회',longest);
      for(const i of moves){
        const e=events[i], next=events[i+1];
        if(next && next.hub!==e.hub){arrived++;travelMs+=next.ms-e.ms;}
        else if(next && num(e.arrival) && num(e.ms) && num(final.state?.travel?.start) &&
          final.state.travel.route===e.args.id && final.state.travel.start+next.ms-e.ms>=e.arrival)
          warn('도착 미반영',time(next.ms)+' · 이동 후 거점 동일',[i,i+1]);
      }
      for(const i of dg){
        const e=events[i];
        if(e.args?.action==='result' && e.runs?.some(([id,w,s])=>id===e.args.id&&w===e.args.wave&&s==='ready'))
          warn('전투 후 상태 미갱신',e.args.wave+'층 결과 제출 후 ready',[i]);
      }
      const notUsed=['training','physical','gather','patrol'].filter(t=>!types.includes(t)).map(label);
      const route=b.visits?.map((id,i)=>[i+1,hub(id),id])||[];
      const bars=[...sources].map(([k,v])=>[label(k),v,!missingSources&&xp>0?v*100/xp:null]);
      const allocations=events.flatMap(e=>e.investments||[]);
      const details=[
        section('캐릭터 성장',['캐릭터','시작 Lv.','종료 Lv.','획득 XP','경로 합','획득 P','사용 ΔP','잔여 P','시작 서클','종료 서클','기본값 %'],chars),
        ...(b.statPolicy?[section('자동 투자 · 초기 포인트 포함 / 최종 기본 스탯',
          ['캐릭터','투자 횟수','투자 P','STR','VIT','AGI','FOCUS','INT','WIS'],chars.map(([n])=>{
            const edits=allocations.filter(x=>x.name===n);
            return [n,edits.length,sum(edits.map(x=>x.spent)),...['str','vit','agi','focus','int','wis'].map(k=>final.owned[n].attributes[k])];
          }))]:[]),
        section('경험치 경로',['활동','XP','비중 %'],bars),
        section('최장 XP 미획득 구간 · 활동 대기 포함',['캐릭터','시작','종료','분'],intervals),
        section('거점 활동 · 시작 기준',['활동','시작','성공','실패','미정산','정산 소요(분)'],[...groups.values()].map(r=>[...r.slice(0,5),r[5]/60000])),
        section('행동 해석',['항목','근거'],[['최장 연속',longest.length?action(events[longest[0]])+' '+longest.length+'회':'없음'],['미선택 (가용 여부 별도)',types.every(Boolean)?notUsed.join(', ')||'없음':na],['실패 사유',[...(b.errors||[]),...events.filter(e=>/실패|패배|중단/.test(e.result)).map(e=>e.activity+' '+e.result),...(battles||[]).map(x=>x.cause).filter(Boolean)].join(' / ')||'기록 없음']]),
        section('골드 수지',['시작','수입','지출','종료','순증감','검산'],[[before,b.income,b.expense,after,net,equation==null?na:equation?'일치':'불일치']]),
        section('수입원과 지출처',['행동','수입','지출'],[...ledger.values()]),
        section('인벤토리 · 보유와 착용은 별개',['구분','표시명','시작','획득','소비','종료','원본 ID'],inventory),
        section('지역과 던전',['방문','출발','도착','이동(분)','수집','치안','입장','완주'],[[b.visits?.length,moves.length,arrived,travelMs/60000,...['gather','patrol'].map(t=>types.every(Boolean)?types.filter(v=>v===t).length:null),dg.filter(i=>events[i].args.action==='enter').length,cleared]]),
        section('던전 진행',['던전','웨이브','결과','진행 근거'],runs.map(r=>[r.definition?.name,r.current,label(r.status),r.status==='failed'?battles?.at(-1)?.cause||na:r.status==='won'&&r.current===2?'봇 2웨이브 제한':b.stopped?'실행 중단':r.status==='clear'?'완주':na])),
        section('방문 순서',['순서','거점','원본 ID'],route),
        section('캐릭터별 XP 경로',['캐릭터','경로','XP','개인 비중 %'],characterSources),
        section('웨이브 전투 · 월드 시간과 별도',['웨이브','결과','전투 시간(초)'],dg.map(i=>events[i].args).filter(a=>a.action==='result').map(a=>[a.wave,a.result,a.durationSeconds]))
      ];
      const errors=problems.filter(p=>p.level==='오류').length;
      return {b,index,complete,details,problems,chars,log,cleared,claims,starts,equation,missingSources,
        row:[b.guild,b.style,num(levels)?levels/chars.length:null,xp,starts.length,count,count?wins*100/count:null,dungeon,net,errors,problems.filter(p=>p.level==='확인 필요').length]};
    });

    const chars=users.flatMap(u=>u.chars), issues=users.flatMap(u=>u.problems);
    const stats=(title,values)=>{
      const a=values.filter(num).sort((x,y)=>x-y), n=a.length;
      return [title,n,n?sum(a)/n:null,n?(a[Math.floor((n-1)/2)]+a[Math.floor(n/2)])/2:null,a[0],a.at(-1)];
    };
    const ok=users.filter(u=>u.complete==='완료').length;
    const failed=users.filter(u=>u.complete==='실패').length;
    const warnings=issues.filter(p=>p.level==='확인 필요').length;
    const totalBattles=total(users.map(u=>u.row[5]));
    const wins=sum(users.map(u=>u.b.battles?.filter(x=>x.result==='승리').length||0));
    const match=chars.filter(r=>num(r[3])&&r[3]===r[4]).length;
    const checked=chars.filter(r=>num(r[3])&&num(r[4])).length;
    const balances=users.filter(u=>u.equation===true).length;
    const all=users.flatMap(u=>u.b.events||[]);
    const unused=['buy','sell','hire','customize','arena'].filter(k=>!all.some(e=>e.op===k));
    const notes=[
      ['정상','기록 범위',all.length+'개 명령 · 거점 시작 '+sum(users.map(u=>u.starts.length))+'회 / 정산 '+sum(users.map(u=>u.claims.length))+'회 · 이동 '+all.filter(e=>e.op==='travel').length+'회'],
      [balances===users.length?'정상':balances===users.filter(u=>u.equation!=null).length?na:'확인 필요','골드 검산',balances+'/'+users.length+'길드 일치 · 시작 + 수입 − 지출 = 종료'],
      [match===chars.length && match?'정상':match===checked?na:'확인 필요','성장 검산',match+'/'+chars.length+'명 XP 경로 합 일치 · 검증 가능 '+checked+'명'],
      [totalBattles?'정상':na,'전투 관측',totalBattles?wins+'/'+totalBattles+'승 · '+fmt(100*wins/totalBattles)+'% (웨이브 기준, 밸런스 판정 아님)':'승률 표본 없음'],
      [na,'미사용 기능',unused.map(k=>({hire:'고용',customize:'장비·스탯 변경',arena:'투기장'}[k]||label(k))).join(', ')+' · '+all.length+'건 중 0건 · 봇 정책 밖, 이용 가능 여부 미기록'],
      [na,'착용·자금 부족','보유 장비 '+sum(users.map(u=>Object.keys(u.b.final?.items||{}).length))+'종(길드별 합) · 착용 가능 조건과 탈락 후보 비용 미기록']
    ];
    const summary=section('종합 요약',['실행 ID','상태','저장 / 설정','기간','성향','시드','코드 버전'],[[run.id,run.status,users.length+' / '+settings.count,settings.hours+'시간',settings.style,settings.seed,run.commit||data.commit||na]]);
    const metrics=[['정상 완료',ok],['실행 실패',failed],['중단·미판정',users.length-ok-failed],['확인 필요',warnings],['던전 완주 길드',users.filter(u=>u.cleared).length]];
    const distribution=section('분포 · 유효 표본 기준',['지표','표본 수','평균','중앙값','최소','최대'],[
      ...[2,3,4,5,6,8].map(i=>stats('길드 · '+columns[i],users.map(u=>u.row[i]))),
      stats('캐릭터 · 최종 Lv.',chars.map(r=>r[2])),stats('캐릭터 · 획득 XP',chars.map(r=>r[3]))]);
    const basis='실행 완료 = 설정 시간 도달 및 오류·중단 없음. 목표 달성은 별도 지표(일반 목표 미기록). 활동은 거점 시작 1건, 전투는 웨이브 1건. 길드 Lv.은 소속 평균, XP는 누적 차이의 합. 무전투 승률 제외. 시간은 경과 시:분:초. 경고는 길드별 규칙 적중 건수.';
    return {users,issues,notes,summary,metrics,distribution,basis,columns};
  }
  const logHeaders=['#','경과','명령','행동','결과','거점','Δ 골드'];
  function markdown(model){
    const m=model,lines=['# AI 플레이 분석 보고서'];
    function table({title,headers,rows}){
      const row=values=>'| '+values.map(x=>String(fmt(x)).replaceAll('|','\\|').replace(/\r?\n/g,' ')).join(' | ')+' |';
      lines.push('','### '+title,'');
      if(!rows.length){lines.push('기록 없음');return;}
      lines.push(row(headers),row(headers.map(()=>'---')),...rows.map(row));
    }
    table(m.summary);
    table(section('실행과 게임 진행',m.metrics.map(x=>x[0]),[m.metrics.map(x=>x[1])]));
    lines.push('',m.basis,'','## 종합 분석');
    table(section('검산과 관측',['판정','항목','근거'],m.notes));
    table(section('진단',['판정','길드','항목','근거','로그 번호'],m.issues.map(p=>[p.level,m.users[p.index].b.guild,p.title,p.reason,p.refs.map(i=>i+1).join(', ')||'상태 참조'])));
    table(m.distribution);
    table(section('유저 비교',columns,m.users.map(u=>u.row)));
    for(const u of m.users){
      lines.push('','## '+u.b.guild+' · '+u.complete);
      u.details.forEach(table);
    }
    lines.push('','## 부록 · 상세 실행 로그');
    for(const u of m.users)table(section(u.b.guild,logHeaders,u.log));
    return lines.join('\n');
  }
  return {analyze,markdown,limits,logHeaders,fmt};
})();
if(typeof module!=='undefined')module.exports=AiReport;
