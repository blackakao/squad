// Pure time → polyline position, independent of the map and the animation clock.
export function itinerary(result) {
  let elapsed=0, travelled=0;
  const segments=[];
  for(const [index,leg] of result.legs.entries()){
    let length=0;
    const lengths=leg.points.map(([x,y],i,points)=>{
      if(i)length+=Math.hypot(x-points[i-1][0],y-points[i-1][1]);
      return length;
    });
    for(let i=1;i<lengths.length;i++){
      if(lengths[i]===lengths[i-1])continue;
      const start=lengths[i-1]/length,end=lengths[i]/length;
      segments.push({index,a:leg.points[i-1],b:leg.points[i],
        from:elapsed+start*leg.seconds,to:elapsed+end*leg.seconds,
        distance:travelled+start*leg.distance,span:(end-start)*leg.distance});
    }
    elapsed+=leg.seconds;
    travelled+=leg.distance;
  }
  if(!segments.length)throw Error('이동할 구간이 없습니다.');
  return seconds=>{
    const t=Math.max(0,Math.min(seconds,elapsed));
    const s=segments.find(segment=>segment.to>t)||segments.at(-1);
    const f=t>=elapsed?1:(t-s.from)/(s.to-s.from);
    return {index:s.index,point:s.a.map((v,i)=>v+(s.b[i]-v)*f),
      distance:s.distance+s.span*f,seconds:t,done:t>=elapsed};
  };
}

export function playback({box,field,button,name,locate,emphasize}){
  const bar=document.createElement('progress'),summary=document.createElement('p'),readout=document.createElement('output');
  summary.className='routeCard';
  summary.hidden=true;
  bar.max=1;
  box.append(summary,bar,readout);
  const speed=field('이동 배속','rate',[1,2,5,10].map(v=>[v,v+'×']));
  const follow=field('카메라 추적','follow',null,false);
  let result,sample,frame,last,seconds=0,index=-1,status='대기';
  function show(){
    if(!sample)return;
    const pos=sample(seconds);
    const leg=result.legs[pos.index];
    if(pos.done){status='도착';cancelAnimationFrame(frame);}
    if(index!==pos.index){index=pos.index;emphasize(result.ids);}
    locate(pos.point,follow.checked,leg);
    bar.value=pos.done?1:seconds/result.seconds;
    readout.textContent=status+' · '+(bar.value*100).toFixed(1)+'%\n'+(index+1)+' / '+result.legs.length+'  '+name(leg.a)+' → '+name(leg.b)+' · '+leg.kind+
      '\n현재 '+pos.distance.toFixed(2)+' / '+result.distance.toFixed(2)+' · 남은 거리 '+Math.max(0,result.distance-pos.distance).toFixed(2)+
      '\n남은 시간 '+Math.max(0,result.seconds-seconds).toFixed(1)+'초';
  }
  let rate=Number(speed.value);
  function advance(now){
    seconds=Math.min(result.seconds,seconds+Math.max(0,now-last)*rate/1000);
    last=now;
  }
  speed.onchange=()=>{if(status==='이동 중')advance(performance.now());rate=Number(speed.value);};
  function tick(now){
    advance(now);show();
    if(status==='이동 중')frame=requestAnimationFrame(tick);
  }
  function run(resume){
    if(!sample)throw Error('먼저 경로를 탐색하세요.');
    if(resume&&status!=='일시정지')return;
    cancelAnimationFrame(frame);
    if(!resume)seconds=0;
    rate=Number(speed.value);
    last=performance.now();status='이동 중';show();frame=requestAnimationFrame(tick);
  }
  function clear(){
    cancelAnimationFrame(frame);sample=null;seconds=0;index=-1;status='대기';
    bar.value=0;summary.hidden=true;summary.textContent=readout.textContent='';locate(null);
    emphasize([]);
  }
  button('이동 시작',()=>run(false));
  button('일시정지',()=>{if(status==='이동 중'){cancelAnimationFrame(frame);advance(performance.now());status='일시정지';show();}});
  button('이동 재개',()=>run(true));
  button('이동 중단',()=>{if(sample){cancelAnimationFrame(frame);status='중단';show();locate(null);emphasize([]);index=-1;}});
  button('초기화',clear);
  return {clear,load(value){
    clear();result=value;sample=itinerary(value);
    summary.hidden=false;
    summary.textContent=[
      '필요 통행증·조건: '+(result.permits.join(', ')||'없음'),
      '총 통행료: '+result.fee.toLocaleString('ko-KR')+' G',
      ...result.reputation.map(r=>'필요 평판: '+r.name+' '+r.minimum+' 이상'),
      ...(result.modes.length?['구간별 허용 수단: '+result.modes.join(' / ')]:[]),
      result.legs.length+'구간 · '+result.distance.toFixed(2)+' 단위 · '+result.seconds.toFixed(1)+'초',
      result.path.map(name).join(' → ')
    ].join('\n');
    show();
  }};
}
