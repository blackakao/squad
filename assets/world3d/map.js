import {screenMap} from './screen-map.js';
import {natureLayer} from './nature.js';
import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

const $ = id=>document.getElementById(id);
const status=$('status'), panel=document.querySelector('aside');
const read=async path=>{
  const res=await fetch(path,{cache:'no-store'});
  if(!res.ok) throw Error(path+' · '+res.status);
  return res.json();
};
const descriptions={ok:'지형 위',sea:'바다 · 좌표 검토',steep:'급경사 · 좌표 검토',lake:'호수 · 좌표 검토'};
const ink=screenMap(invalidate),vector=new T.Vector3();
let nature,dev=false,heights;
const flags={};
const layerNames={terrain:'지형',forest:'식생',pins:'거점 마커',names:'거점 명칭',roads:'경로',nature:'자연지형 명칭',countries:'국가·세력 명칭',borders:'국경'};
const presets=[Object.keys(layerNames),['pins','names'],['roads'],['pins','names','roads'],['terrain','forest','nature'],['terrain']];
function syncLayers(){
  for(const el of $('layerList').querySelectorAll('input')){
    if(!dev&&['roads','borders'].includes(el.value))el.disabled=true;
    flags[el.value]=el.checked&&!el.disabled;
  }
  editor?.show(flags.roads);invalidate();
}
function buildLayers(){
  for(const [key,title] of Object.entries(layerNames)){
    const el=document.createElement('input'),label=document.createElement('label');
    el.type='checkbox';el.value=key;el.onchange=syncLayers;label.append(el,title);$('layerList').append(label);
  }
  $('viewMode').onchange=()=>{
    for(const el of $('layerList').querySelectorAll('input'))el.checked=presets[$('viewMode').selectedIndex].includes(el.value);
    syncLayers();
  };
  $('viewMode').onchange();
  $('fullscreen').hidden=!document.fullscreenEnabled;
  $('fullscreen').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();
  new ResizeObserver(()=>document.documentElement.style.setProperty('--top',Math.ceil(document.querySelector('header').getBoundingClientRect().bottom+9)+'px')).observe(document.querySelector('header'));
}
let viewportWidth,viewportHeight;
function screen(x,y,z){
  const h=z??((heights?.[Math.floor(y)]?.[Math.floor(x)]||0)/4+1);
  vector.set(x-cfg.frame[0]/2,h,y-cfg.frame[1]/2).project(view);
  return Math.abs(vector.z)>1?null:[(vector.x+1)*viewportWidth/2,(1-vector.y)*viewportHeight/2];
}
function focus([x,y]){
  vector.subVectors(view.position,controls.target).setLength(Math.min(distance(),125));
  controls.target.set(x-cfg.frame[0]/2,0,y-cfg.frame[1]/2);
  view.position.copy(controls.target).add(vector);controls.update();invalidate();
}
const view=new T.PerspectiveCamera(42,1,0.5,12000);
const ray=new T.Raycaster();
const scene=new T.Scene();
let terrain,renderer, controls, forest, pins, selected, focusRing, dirty=false;
let visible=[], points=[], land=[], lakes=[], labels=[], landmarks=[], cfg;
const underground=()=>$('layer').value==='지하';
const origin=new T.Vector3();
const distance=()=>view.position.distanceTo(controls.target);
function frameTerrain(){
  if($('country').value){
    $('country').value='';
    filter();
    editor?.show(flags.roads);
  }
  const sacred=cfg.features.find(f=>f.type==='SACRED_TREE');
  const area={
    main:[416,165,855,345,'Main'],neutral:[64,247,160,120,'Neutral'],
    holy:[86,78,145,106,'Main'],north:[498,65,264,132,'Main'],
    seal:[289,33,180,95,'Seal'],lilm:[335,256,163,116,'LilmCentral'],
    shu:[767,256,170,148,'ShuCentral'],
    south:[285,389,515,218,'South'],nurea:[784,392,472,230,'Nurea'],
    kingdom:[941,344,126,135,'NureaEast'],teo:[907,145,192,214,'Tepetlan'],
    tree:[...sacred.point,90,90,sacred.land]
  }[$('focusArea').value];
  pick(null);
  if(!area)return reset();
  const [x,y,w,h,land]=area, [dx,dy]=cfg.offsets[land];
  const d=Math.max(h,w/view.aspect)*.57/Math.tan(T.MathUtils.degToRad(view.fov/2));
  const tree=$('focusArea').value==='tree';
  controls.target.set(x+dx-cfg.frame[0]/2,tree?sacred.height*.56:0,y+dy-cfg.frame[1]/2);
  view.position.copy(controls.target).add(tree?new T.Vector3(d*.24,d*.34,d*.6):new T.Vector3(0,d*.9,d*.48));
  controls.update();
  invalidate();
}
function frameCountry(){
  const region=$('country').value;
  $('focusArea').value='';
  if(!region)return reset();
  const all=points.filter(p=>!p.reserved&&p.region===region);
  const layer=all.filter(p=>(p.layer==='지하')===underground());
  const members=layer.length?layer:all;
  if(!members.length)return reset();
  const capital=members.find(p=>p.profile?.type==='수도')||members.find(p=>p.capital);
  const center=capital?.pos.clone()||members.reduce((sum,p)=>sum.add(p.pos),new T.Vector3()).divideScalar(members.length);
  // Fit each point in the tilted camera's perspective, keeping the capital fixed.
  const back=new T.Vector3(0,.9,.48).normalize();
  const up=new T.Vector3(0,back.z,-back.y);
  const halfW=innerWidth/2,halfH=innerHeight/2;
  const left=$('tools').getBoundingClientRect().right;
  const right=$('inspector').getBoundingClientRect().width;
  const top=document.querySelector('header').getBoundingClientRect().bottom;
  const focal=halfH/Math.tan(T.MathUtils.degToRad(view.fov/2));
  let distance=55;
  for(const p of members){
    const delta=p.pos.clone().sub(center), y=delta.dot(up);
    const w=Math.max(halfW*.55,halfW-(delta.x<0?left:right)-36);
    const h=Math.max(halfH*.45,halfH-(y>0?top:42)-32);
    distance=Math.max(distance,delta.dot(back)+focal*Math.max(Math.abs(delta.x)/w,Math.abs(y)/h));
  }
  controls.target.copy(center);
  view.position.copy(center).addScaledVector(back,distance*1.06);
  controls.update();invalidate();
}
function reset(){
  $('focusArea').value='';
  const [w,h]=cfg.frame;
  const d=Math.max(h*1.12,w*1.08/view.aspect)/2/Math.tan(T.MathUtils.degToRad(view.fov/2));
  controls.maxDistance=Math.max(w*1.5,d*1.35);
  view.far=controls.maxDistance+2*w;
  view.updateProjectionMatrix();
  controls.target.copy(origin);
  view.position.set(0,d*.925,d*.41);
  controls.update();
  invalidate();
}
function clampPan(){
  const [w,h]=cfg.frame;
  const target=controls.target;
  const x=T.MathUtils.clamp(target.x,-w/2,w/2);
  const z=T.MathUtils.clamp(target.z,-h/2,h/2);
  view.position.x+=x-target.x;
  view.position.z+=z-target.z;
  target.set(x,target.y,z);
  invalidate();
}
function resize(){
  viewportWidth=innerWidth;viewportHeight=innerHeight;
  view.aspect=innerWidth/innerHeight;
  view.updateProjectionMatrix();
  renderedView=null;
  renderer.setSize(innerWidth,innerHeight,false);
  invalidate();
}
function invalidate(){
  if(!dirty){dirty=true;requestAnimationFrame(draw);}
}
const frustum=new T.Frustum(),cameraMatrix=new T.Matrix4();
let renderedView;
function draw(){
  dirty=false;
  const innerWidth=viewportWidth,innerHeight=viewportHeight;
  const d=distance(), below=underground();
  forest.visible=flags.forest&&!below&&d<cfg.frame[0]*1.16;
  view.updateMatrixWorld();
  const scale=T.MathUtils.clamp(d/430,.24,1.85);
  const matrix=new T.Matrix4();
  const bounds=[];
  const top=document.querySelector('header').getBoundingClientRect().bottom;
  const zoom=d>600?0:d>240?1:d>90?2:3;
  const overview=zoom===0;
  const force=editor?.force()||$('country').value||$('search').value||$('hubFilter').value||$('issues').checked||below;
  const natural=editor?.mode()===9;
  terrain.visible=flags.terrain;
  pins.visible=flags.pins&&!dev;
  ink.begin();
  if(editor){
    frustum.setFromProjectionMatrix(cameraMatrix.multiplyMatrices(view.projectionMatrix,view.matrixWorldInverse));
    editor.paint(zoom,frustum);
  }
  const claim=(x,y,w)=>{
    if(y<top+8||y>innerHeight||x<0||x>innerWidth||bounds.some(([a,b,c])=>Math.abs(x-a)<w+c&&Math.abs(y-b)<22))return false;
    bounds.push([x,y,w]);return true;
  };
  if(dev&&overview&&flags.pins)for(const p of visible){
    if(!(force||p.capital||p.profile?.type==='수도'||p.endpoint||p===selected))continue;
    vector.copy(p.pos).project(view);
    bounds.push([(vector.x+1)*viewportWidth/2,(1-vector.y)*viewportHeight/2,17]);
  }
  const placements=new Map();
  for(const item of landmarks){
    const el=item.el;
    if(below||!flags.countries||!overview||!item.region||$('search').value)continue;
    vector.copy(item.pos).project(view);
    const x=(vector.x+1)*innerWidth/2,y=(1-vector.y)*innerHeight/2;
    const w=el.textContent.length*7;
    if(Math.abs(vector.z)>1)continue;
    const dy=[0,-26,26,-49,49].find(offset=>claim(x,y+offset,w));
    if(dy===undefined)continue;
    placements.set(el,[x,y+dy]);
  }
  let count=0;
  visible.forEach((p,i)=>{
    const important=p.departure||p.endpoint||p===selected;
    const type=p.profile?.type;
    const major=p.capital||type==='수도';
    const show=important||force||zoom>=2||major||zoom===1&&['대도시','소도시','성','요새'].includes(type);
    const label=labels[i];
    if(!dev){
      const size=scale*(p.departure?2:p===selected?1.75:p.capital?1.25:overview?.46:.8);
      pins.setMatrixAt(i,matrix.makeScale(size,size,size).setPosition(p.pos));
    }
    if(dev&&!show)return;
    vector.copy(p.pos).project(view);
    let x=(vector.x+1)*innerWidth/2,y=(1-vector.y)*innerHeight/2;
    if(Math.abs(vector.z)>1||y<0||y>innerHeight||x<0||x>innerWidth)return;
    const size=dev&&flags.pins?ink.pin(p,x,y,p===selected):8;
    if(!flags.names||!important&&(count>90||overview&&!force||(!dev&&!major&&d>375&&visible.length>40)))return;
    const w=10+label.textContent.length*6;
    y-=size/2+4;
    if(!claim(x,y-10,w)){
      if(!important)return;
      y+=size+31;
    }
    placements.set(label,[x,y]);count++;
  });
  const key=[...view.matrixWorld.elements,...view.projectionMatrix.elements,innerWidth,innerHeight,forest.visible,flags.terrain].join(',');
  ink.nature(nature,zoom,natural,flags.nature&&!below,claim,key);
  editor?.markers();
  // Batch DOM writes after canvas text measurement to avoid forcing style
  // resolution for every marker on densely populated maps.
  for(const el of [...landmarks.map(item=>item.el),...labels]){
    const pos=placements.get(el);
    if(!pos){if(!el.hidden)el.hidden=true;continue;}
    el.style.left=pos[0]+'px';el.style.top=pos[1]+'px';el.hidden=false;
  }
  $('status').dataset.level=['전체','국가','지역','상세'][zoom];
  pins.instanceMatrix.needsUpdate=true;
  pins.boundingSphere=null;
  focusRing.visible=!!selected && pins.visible;
  if(selected){
    focusRing.position.copy(selected.pos);
    focusRing.position.y+=scale*8;
    focusRing.scale.setScalar(scale);
  }
  // Editing overlays and moving the test token do not invalidate the GLB.
  if(!dev||renderedView!==key){
    renderer.render(scene,view);renderedView=key;
  }
}

let editor;
function pick(point,center=true){
  if(point)editor?.pick(point);
  if(!point)editor?.reset();
  selected=point;
  panel.hidden=!point||!!editor&&!editor.detail();
  if(!dev||point?.reserved){$('properties').hidden=!point;$('properties').open=true;}
  if(point){
    panel.querySelector('small').textContent=point.country+' / '+point.layer;
    panel.querySelector('h2').textContent=point.title;
    detail(point);
    window.frameElement?.worldData?.showActions?.($('hubActions'),point);
    panel.querySelector('output').textContent=point.id+' · '+(point.issue||descriptions[point.status])+' · Y '+point.pos.y.toFixed(2);
    if(center){
      vector.subVectors(view.position,controls.target).setLength(Math.min(distance(),145));
      controls.target.copy(point.pos);
      view.position.copy(point.pos).add(vector);
      controls.update();
    }
  }
  filter();
}
function detail(point){
  const info=panel.querySelector('p');
  info.style.whiteSpace='pre-wrap';
  info.style.overflowWrap='anywhere';
  info.textContent=[point.category?.name||point.kind,point.description,point.features?.join(' · ')].filter(Boolean).join(' · ');
  if(!point.reserved)info.textContent+='\n특징 · '+(point.traits?.trim()||'미등록');
}
function refreshProfile(types){
  const el=$('hubFilter'),old=el.value;
  el.hidden=false;el.replaceChildren(new Option('모든 거점 종류',''));
  for(const [id,t] of Object.entries(types))el.add(new Option(t.icon+' '+t.name,id));
  el.value=old;
  if(selected)detail(selected);
}
function filter(){
  const term=$('search').value.trim().toLowerCase();
  visible=points.filter(p=>p.departure||p.endpoint||(p.layer==='지하')===underground() && (!p.reserved || $('reserved').checked)
    && (!$('hubFilter').value||p.profile?.type===$('hubFilter').value)
    && (!$('country').value || p.region===$('country').value)
    && (!$('issues').checked || p.status!=='ok'||p.issue)
    && (p.title+' '+p.id).toLowerCase().includes(term));
  if(!visible.includes(selected)){selected=null;panel.hidden=true;}
  const rank=p=>p.departure==='origin'?-2:p.departure?-1:p.endpoint?0:p===selected?1:p.capital||p.profile?.type==='수도'?2:p.profile?.type==='대도시'?3:['소도시','성','요새'].includes(p.profile?.type)?4:5;
  visible.sort((a,b)=>rank(a)-rank(b)||a.title.localeCompare(b.title,'ko'));
  pins.count=visible.length;
  const options=[new Option('거점 선택 ('+visible.length+')','')];

  labels=visible.map((p,i)=>{
    pins.setColorAt(i,new T.Color(p.departure==='origin'?0xffb02e:p.departure?0x28ffcb:p.endpoint==='A'?0x34ffce:p.endpoint==='B'?0xff8844:p===selected?0xff763b:p.reserved?0xd598ff:(p.status!=='ok'||p.issue)?0xff7e73:p.capital?0xffcf42:0xfffada));
    options.push(new Option(p.title,p.id,false,p===selected));
    const el=document.createElement('button');
    el.hidden=true;
    el.textContent=(p.endpoint?p.endpoint+' · ':'')+(p.category?.icon||'')+p.title;
    if(p.endpoint)el.dataset.endpoint=p.endpoint;
    if(p.departure){
      el.dataset.departure=p.departure;
      el.textContent=(p.departure==='origin'?'현재 · ':'→ ')+p.title+
        ((p.layer==='지하')!==underground()?' ('+p.layer+')':'');
    }
    el.classList.toggle('active',p===selected);
    el.onclick=()=>pick(p);

    return el;
  });
  $('places').replaceChildren(...options);
  $('labels').replaceChildren(...landmarks.map(item=>item.el),...labels);
  if(pins.instanceColor)pins.instanceColor.needsUpdate=true;
  status.textContent=visible.length+'개 · 검토 '+visible.filter(p=>p.status!=='ok').length+'개'+(underground()?' · 지하 투시':'');
  pins.material.depthTest=!underground();
  pins.renderOrder=underground()?5:0;
  invalidate();
}

// The source map is normalized left-to-right, top-to-bottom. Reproject edited
// or newly created hubs against terrain, never against trees or water meshes.
function project(row,cache){
  const [w,h]=cfg.frame;
  const x=row.x*w-w/2,z=row.y*h-h/2;
  if(cache && cache.uv[0]===row.x && cache.uv[1]===row.y && cache.layer===row.layer)
    return {pos:new T.Vector3(...cache.position),status:cache.status};
  ray.set(new T.Vector3(x,160,z),new T.Vector3(0,-1,0));
  const hit=ray.intersectObjects(land,false)[0];
  const lake=ray.intersectObjects(lakes,false).length>0 || Object.values(cfg.lakes).some(([a,b,r,s])=>((row.x*w-cfg.offsets.Main[0]-a)/r)**2+((row.y*h-cfg.offsets.Main[1]-b)/s)**2<1);
  const state=!hit?'sea':lake?'lake':hit.face.normal.y<Math.cos(cfg.slopeLimit*Math.PI/180)?'steep':'ok';
  return {pos:new T.Vector3(x,(hit?.point.y||0)-(row.layer==='지하'?cfg.undergroundDepth:0),z),status:state};
}
function showDepartures(selection){
  const origin=points.find(p=>p.id===selection.origin);
  if(!origin){
    status.textContent='현재 거점에 지도 좌표가 없습니다. 거점 활동의 경로 목록을 이용하세요.';
    return;
  }
  origin.departure='origin';
  const targets=points.filter(p=>selection.targets.includes(p.id));
  for(const p of targets)p.departure='target';
  function locate(id){
    const target=targets.find(p=>p.id===id);
    $('layer').value=origin.layer==='지하'?'지하':'지상';
    $('country').value=$('search').value=$('hubFilter').value=$('focusArea').value='';
    $('issues').checked=false;
    const radius=Math.max(18,...targets.map(p=>p.pos.distanceTo(origin.pos)));
    const distance=radius*(1+1.45/(Math.tan(T.MathUtils.degToRad(view.fov/2))*Math.min(view.aspect,1)));
    controls.target.copy(origin.pos);
    view.position.set(0,.925,.41).setLength(distance).add(origin.pos);
    controls.update();
    pick(target||null,false);
    if(id&&!target)status.textContent='목적지 좌표가 없습니다. 거점 활동의 경로 목록을 이용하세요.';
  }
  locate();
  selection.ready(locate);
}
function showJourney(journey){
  const a=points.find(p=>p.id===journey.from), b=points.find(p=>p.id===journey.destination);
  if(!a||!b)return;
  const [w,h]=cfg.frame;
  const endpoint=p=>[p.x*w,p.y*h,p.pos.y+1];
  const route=[endpoint(a),...(journey.path||[]).map(([x,y])=>
    [x,y,project({x:x/w,y:y/h,layer:a.layer}).pos.y+1]),endpoint(b)];
  const lengths=[0];
  for(let i=1;i<route.length;i++){
    const [x,y]=route[i], [u,v]=route[i-1];
    lengths.push(lengths[i-1]+Math.hypot(x-u,y-v));
  }
  const total=lengths.at(-1);
  focus([(a.x+b.x)*w/2,(a.y+b.y)*h/2]);
  view.position.sub(controls.target).setLength(Math.max(90,total*2/Math.min(view.aspect,1))).add(controls.target);
  controls.update();invalidate();
  // Project onto a separate layer so advancing the marker doesn't redraw the terrain.
  const overlay=document.createElement('canvas');
  overlay.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
  $('labels').after(overlay);
  const ctx=overlay.getContext('2d');
  function drawJourney(){
    if(!overlay.isConnected)return;
    if(overlay.width!==viewportWidth)overlay.width=viewportWidth;
    if(overlay.height!==viewportHeight)overlay.height=viewportHeight;
    ctx.clearRect(0,0,overlay.width,overlay.height);
    const fraction=Math.min(1,Math.max(0,(Date.now()+journey.offset-journey.start)/Math.max(1,journey.end-journey.start)));
    const d=total*fraction;
    let i=1;
    while(i<route.length-1&&lengths[i]<d)i++;
    const t=(d-lengths[i-1])/(lengths[i]-lengths[i-1]||1);
    const current=route[i-1].map((v,k)=>v+t*(route[i][k]-v));
    ctx.beginPath();
    let connected=false;
    for(const point of route){
      const xy=screen(...point);
      if(xy)connected?ctx.lineTo(...xy):ctx.moveTo(...xy);
      connected=!!xy;
    }
    ctx.strokeStyle='#173651';ctx.lineWidth=6;ctx.stroke();
    ctx.strokeStyle='#ffda77';ctx.lineWidth=3;ctx.stroke();
    const pos=screen(...current);
    if(pos){
      ctx.beginPath();ctx.arc(...pos,8,0,2*Math.PI);
      ctx.fillStyle='#ef7925';ctx.fill();ctx.strokeStyle='white';ctx.stroke();
    }
    if(fraction<1)setTimeout(drawJourney,80);
  }
  requestAnimationFrame(drawJourney);
}
async function init(){
  const source=window.frameElement?.worldData || await read('../../data/regions.json');
  const [gltf,coordinates,settings]=await Promise.all([
    new GLTFLoader().loadAsync('world.glb'),read('settlements.json'),read('terrain.json')]);
  cfg=settings;
  const canvas=document.querySelector('canvas');
  renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false});
  canvas.addEventListener('webglcontextrestored',()=>{renderedView=null;invalidate();});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));
  renderer.setClearColor(0x125577);
  terrain=gltf.scene;
  scene.add(gltf.scene,new T.HemisphereLight(0xfff9eb,0xc2cde8,1.68));
  const sun=new T.DirectionalLight(0xfff6d9,1.93);
  sun.position.set(-350,680,230);
  scene.add(sun);
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse(o=>{
    if(o.isMesh&&o.name.startsWith('Land_'))land.push(o);
    if(o.isMesh && o.name.startsWith('Water_') &&
       cfg.features.some(f=>f.id===o.name.slice(6) && ['L','Q'].includes(f.rule)))lakes.push(o);
    if(o.name==='Detail_Forest')forest=o;
  });
  if(!forest||!land.length)throw Error('지형 레이어 누락');
  scene.attach(forest);
  const cache=new Map(coordinates.points.map(p=>[p.id,p]));
  const countries=new Map(source.rows.filter(r=>r.type==='region').map(r=>[r.id,r.name]));
  for(const [id,name] of countries)$('country').add(new Option(name,id));
  dev=!!window.frameElement?.worldData?.developer;
  $('dev').hidden=!dev;
  $('properties').append(panel);
  const db=await read('../../data/world-nature.json').catch(()=>null);
  if(db)nature=natureLayer(db,screen,focus,invalidate);
  else nature={draw(){},hit:()=>[],placing:()=>false,clear(){},panel:({box})=>box.append('자연지형 데이터를 읽을 수 없습니다.')};
  const rows=source.rows.filter(r=>r.type==='hub');
  if(dev)rows.push(...(source.reservations||[]));
  points=rows.filter(r=>Number.isFinite(r.x)&&Number.isFinite(r.y)).map(r=>{
    const reserved=r.status==='reserved';
    return {...r,...project(r,cache.get(r.id)),reserved,country:countries.get(r.region),
      title:reserved?'예약 '+r.id:r.name,capital:!reserved&&(/수도|중심도시/.test(r.kind)||r.name==='한성' || (r.kind==='대도시' && /^(수도|쥬신 수도|공동수도|지하 수도|수도 및 대성당)$/.test(r.traits)))};
  });
  function landmark(title,pos,region=false){
    const el=document.createElement('span');
    el.className=region?'region':'feature';
    el.textContent=title;
    el.hidden=true;
    landmarks.push({el,pos,region});
  }
  for(const [id,name] of countries){
    const members=points.filter(p=>p.region===id&&!p.reserved&&p.layer!=='지하');
    if(!members.length)continue;
    const center=members.reduce((v,p)=>v.add(p.pos),new T.Vector3()).divideScalar(members.length);
    center.y+=7;
    landmark(name,center,true);
  }
  const geometry=new T.OctahedronGeometry(1.6);
  geometry.scale(1,1.38,1).translate(0,2.3,0);
  pins=new T.InstancedMesh(geometry,new T.MeshBasicMaterial(),Math.max(1,points.length));
  pins.frustumCulled=false;
  scene.add(pins);
  focusRing=new T.Mesh(new T.RingGeometry(4,4.65,32),new T.MeshBasicMaterial({color:0xffdd67,side:T.DoubleSide,depthTest:false}));
  focusRing.rotation.x=-Math.PI/2;
  focusRing.renderOrder=10;
  scene.add(focusRing);
  controls=new OrbitControls(view,canvas);
  controls.mouseButtons={LEFT:null,MIDDLE:T.MOUSE.ROTATE,RIGHT:T.MOUSE.PAN};
  controls.minDistance=18;
  controls.maxPolarAngle=Math.PI*.46;
  controls.screenSpacePanning=false;
  controls.addEventListener('change',clampPan);
  buildLayers();resize();reset();filter();
  if(source.journey)showJourney(source.journey);
  else if(source.selection)showDepartures(source.selection);
  addEventListener('resize',resize);
  let down,hoverRequest,hoverPoint;
  const pointers=new Set();
  const cursor=()=>canvas.style.cursor=editor?.placing()?'crosshair':'default';
  function targets(x,y){
    if(dev){
      const hits=ink.hit(x,y,nature);
      return [1,2,5,6].includes(editor?.mode())?hits.filter(item=>item.hub):hits;
    }
    if(!pins.visible)return [];
    ray.setFromCamera({x:x/innerWidth*2-1,y:1-y/innerHeight*2},view);
    const hit=ray.intersectObject(pins,false)[0];
    return hit?[{hub:visible[hit.instanceId]}]:[];
  }
  canvas.addEventListener('pointerdown',e=>{
    canvas.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId);pointers.add(e.pointerId);ink.clearHover();$('mapChoices').hidden=true;
    down={x:e.clientX,y:e.clientY,button:e.button,drag:pointers.size>1};
    if(e.button===1)e.preventDefault();
  },true);
  canvas.addEventListener('pointermove',e=>{
    if(down&&e.buttons){
      if(Math.hypot(e.clientX-down.x,e.clientY-down.y)>5)down.drag=true;
      if(down.drag)canvas.style.cursor=down.button===2?'move':down.button===1?'all-scroll':'default';
      return;
    }
    hoverPoint=[e.clientX,e.clientY];
    if(!hoverRequest)hoverRequest=requestAnimationFrame(()=>{
      hoverRequest=0;
      if(!hoverPoint||pointers.size)return;
      const [x,y]=hoverPoint;
      const item=editor?.placing()?null:targets(x,y)[0];
      ink.over(x,y,item);if(item)canvas.style.cursor='pointer';else cursor();
    });
  });
  canvas.addEventListener('pointerleave',()=>{hoverPoint=null;ink.clearHover();cursor();});
  canvas.addEventListener('pointercancel',e=>{pointers.delete(e.pointerId);down=null;cursor();});
  canvas.addEventListener('pointerup',e=>{
    pointers.delete(e.pointerId);
    const start=down;down=null;cursor();
    if(!start||start.button!==0||e.button!==0||start.drag||Math.hypot(e.clientX-start.x,e.clientY-start.y)>5)return;
    const x=e.clientX,y=e.clientY;
    if(editor?.placing()){
      ray.setFromCamera({x:x/innerWidth*2-1,y:1-y/innerHeight*2},view);
      const target=ray.intersectObjects(land,false)[0]?.point||ray.ray.intersectPlane(new T.Plane(new T.Vector3(0,1,0),0),new T.Vector3());
      if(target)editor.place([+(target.x+cfg.frame[0]/2).toFixed(3),+(target.z+cfg.frame[1]/2).toFixed(3)]);
      cursor();return;
    }
    ink.select(targets(x,y),x,y,item=>item.hub?pick(item.hub,false):editor?.select(item));
  });
  window.addEventListener('keydown',e=>{
    if(e.key==='Escape'){
      down=null;ink.clearHover();$('mapChoices').hidden=true;$('layers').open=false;
      pick(null);cursor();
    }
  });
  for(const key of ['layer','country','reserved','issues'])$(key).onchange=()=>{
    filter();
    if(key==='country'||key==='layer')frameCountry();
  };
  $('search').oninput=filter;
  $('hubFilter').onchange=filter;

  if(!dev){
    for(const i of [2,3])$('viewMode').options[i].disabled=true;
  }
  $('places').onchange=e=>pick(visible.find(p=>p.id===e.target.value));
  $('focusArea').onchange=frameTerrain;
  $('reset').onclick=()=>{$('country').value='';pick(null);reset();};
  $('close').onclick=()=>pick(null);
  if(dev)import('./editor.js').then(module=>{
    editor=module.start({frame:cfg.frame,points,invalidate,filter,move:source.move,refreshProfile,nature,ink,focus,project:screen,flags,setHeight:value=>{heights=value;},
      clearSelection:()=>{selected=null;panel.hidden=true;filter();},
      follow:pos=>{view.position.sub(controls.target).add(pos);controls.target.copy(pos);controls.update();}});
    syncLayers();
  }).catch(error=>status.textContent=error.message);
  $('north').onclick=()=>{const d=distance();view.position.copy(controls.target).add(new T.Vector3(0,d,.001));controls.update();};
  for(const [id,mult] of [['plus',.7],['minus',1.4]])$(id).onclick=()=>{
    view.position.sub(controls.target).multiplyScalar(mult).add(controls.target);controls.update();
  };
}
init().catch(error=>{status.textContent='3D 지도 오류: '+error.message+' · WebGL 2 지원을 확인하세요.';});
