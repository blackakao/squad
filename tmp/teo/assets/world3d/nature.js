// Use the launcher's tab-scoped session for same-origin editor requests.
const mapFetch=window.frameElement?.worldData?.request ?? window.fetch.bind(window);
const labelOf=r=>r.name||r.sourceLabel||'미지정';
const colors={하천:'#80dcff',호수:'#99e6ff',오아시스:'#95edff',숲:'#b0ef9e',늪지:'#afe3bc',사막:'#ffce76',바다:'#a5cde3',해협:'#a5cde3'};

export function natureLayer(db,project,focus,redraw){
  let current,placing=false,form,targets=[];
  const rows=db.rows.sort((a,b)=>b.priority-a.priority);
  function pathOf(r){
    const {shape,points,radius,clusters,spans}=r.proxy;
    const path=new Path2D();
    const push=([x,y],first)=>{const p=project(x,y);if(p)path[first?'moveTo':'lineTo'](...p);};
    if(shape==='oval'){
      for(const [x,y,w,h] of clusters||[[...points[0],...radius]]){
        for(let j=0;j<40;j++){
          const a=j*Math.PI/20;
          push([x+w*Math.cos(a),y+h*Math.sin(a)],!j);
        }
        path.closePath();
      }
    }else if(shape==='cells'){
      for(const [y,x,end] of spans){
        push([x,y],true);push([end,y]);push([end,y+1]);push([x,y+1]);path.closePath();
      }
    }else{
      points.forEach((p,j)=>push(p,!j));
      if(shape==='polygon')path.closePath();
    }
    return path;
  }
  // Reuse projected proxies until the camera moves, even on metadata changes.
  let cameraKey;
  const shapes=new WeakMap();
  function draw(ctx,zoom,editing,labels,claim,key){
    const changed=key!==cameraKey;cameraKey=editing?key:null;
    targets=[];
    for(const r of rows){
      const active=r===current;
      const [x,y]=r.center;
      const center=project(x,y);
      if(editing&&center){
        const line=r.proxy.shape==='line';
        const path=(!changed&&shapes.get(r))||pathOf(r);shapes.set(r,path);
        const edge=project(x+(line?r.proxy.radius:0),y);
        const width=Math.max(13,edge?2*Math.hypot(edge[0]-center[0],edge[1]-center[1]):0);
        targets.push({r,path,line,width});
        if(active||zoom===3&&r.kind!=='바다'){
          ctx.save();ctx.lineJoin='round';
          ctx.strokeStyle=active?'#ffdf78':'#e3ffff65';
          ctx.fillStyle=active?'#ffd56b48':'#c6efff12';
          ctx.lineWidth=line?width:active?2:1;
          if(!line)ctx.fill(path);
          if(r.proxy.shape!=='cells'||active){if(line)ctx.globalAlpha=active?.68:.22;ctx.stroke(path);}
          ctx.restore();
        }
      }
      if(!labels||(!active&&(!r.visible||zoom<r.minZoom||!(r.name||r.sourceLabel))))continue;
      const p=project(...r.label);if(!p)continue;
      const text=labelOf(r),w=text.length*6.6;
      if(!claim(p[0],p[1],w)&&!active)continue;
      ctx.save();ctx.translate(...p);
      const pts=r.proxy.points;
      if(r.proxy.shape==='line'&&pts.length>1){
        const a=project(...pts[0]),b=project(...pts.at(-1));
        if(a&&b)ctx.rotate(Math.atan((b[1]-a[1])/(b[0]-a[0]||.001)));
      }
      ctx.textAlign='center';ctx.font='bold 13px system-ui';ctx.lineJoin='round';
      ctx.lineWidth=3.5;ctx.strokeStyle='#102636e8';ctx.fillStyle=colors[r.kind]||'#fffbe7';
      ctx.strokeText(text,0,0);ctx.fillText(text,0,0);ctx.restore();
    }
  }
  function hit(ctx,x,y){
    ctx.save();ctx.resetTransform();
    const hits=[];
    for(const t of targets){
      ctx.lineWidth=t.width;
      if(t.line?ctx.isPointInStroke(t.path,x,y):ctx.isPointInPath(t.path,x,y))hits.push(t.r);
    }
    ctx.restore();return hits;
  }
  function panel({box,field,button,multiple,hubs,message}){
    const country=[...new Map([...hubs.values()].map(h=>[h.region,h.country]))];
    const search=field('자연지형 검색','natureSearch');
    const kind=field('지형 종류','natureKind',[['','전체 종류'],...db.types.map(t=>[t,t])]);
    const picker=field('자연지형 목록','natureList',[]);
    const info=document.createElement('p');box.append(info);
    const title=field('명칭','natureName'),desc=field('설명','natureDescription');
    title.maxLength=100;desc.maxLength=4000;
    const countries=multiple('관련 국가','natureCountries',country);countries.size=4;
    const district=field('소속 지역','natureDistrict');
    const position=field('표시 좌표','labelPosition');
    const place=field('지도로 위치 지정','labelPick',null,false);
    const visible=field('명칭 표시','labelVisible',null,true);
    const min=field('최소 확대 단계','minZoom',['전체','국가','지역','상세'].map((v,i)=>[i,v]));
    const priority=field('우선순위 0–100','priority');priority.type='number';
    place.onchange=()=>{placing=place.checked;redraw();};
    function list(){
      const q=search.value.trim().toLowerCase();
      picker.replaceChildren(new Option('선택하세요',''));
      for(const r of rows)if((!kind.value||r.kind===kind.value)&&[r.id,r.name,r.sourceLabel,r.region,r.kind,r.district].join(' ').toLowerCase().includes(q))
        picker.add(new Option(r.kind+' · '+labelOf(r)+' / '+r.id,r.id));
      picker.value=current?.id||'';
    }
    function load(r,center=false){
      current=r;placing=place.checked=false;list();
      for(const el of [title,desc,countries,district,position,place,visible,min,priority])el.disabled=!r;
      if(!r){info.textContent='지도 영역 또는 목록에서 지형을 선택하세요.';redraw();return;}
      if(picker.selectedIndex<0){kind.value=search.value='';list();}
      info.textContent=r.id+' · '+r.kind+' · '+r.region+'\n중심 '+r.center.join(', ')+' · '+r.ref+(r.sourceLabel?'\n기존 설명명: '+r.sourceLabel:'');
      title.value=r.name;title.placeholder=r.sourceLabel||'미지정';
      desc.value=r.description;district.value=r.district||'';
      for(const o of countries.options)o.selected=r.countries.includes(o.value);
      position.value=JSON.stringify(r.label);visible.checked=r.visible;min.value=r.minZoom;priority.value=r.priority;
      if(center)focus(r.center);
      redraw();
    }
    search.oninput=kind.onchange=list;
    picker.onchange=()=>load(rows.find(r=>r.id===picker.value),true);
    form={load,position,place};
    button('지형 저장',async()=>{
      if(!current)throw Error('자연지형을 선택하세요.');
      const value={id:current.id,name:title.value.trim(),description:desc.value.trim(),countries:Array.from(countries.selectedOptions,o=>o.value),
        district:district.value.trim(),label:JSON.parse(position.value),visible:visible.checked,minZoom:+min.value,priority:+priority.value};
      const res=await mapFetch('/api/world-navigation',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'nature',version:db.version,value})});
      const result=await res.json();if(!res.ok)throw Error(result.error);
      db.version=result.version;Object.assign(rows.find(r=>r.id===value.id),result.row);rows.sort((a,b)=>b.priority-a.priority);
      if(current?.id===value.id){load(current);message.textContent='지형 정보 저장 완료';}
    });
    button('편집 취소',()=>load(current));
    load(current);
  }
  return {draw,hit,panel,select:r=>form?.load(r),clear:()=>{current=null;placing=false;form=null;},
    placing:()=>placing,place:p=>{form.position.value=JSON.stringify(p);form.place.checked=placing=false;redraw();}};
}
