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
const vector=new T.Vector3();
const view=new T.PerspectiveCamera(42,1,0.5,12000);
const ray=new T.Raycaster();
const scene=new T.Scene();
let renderer, controls, forest, pins, selected, focusRing, dirty=false;
let visible=[], points=[], land=[], lakes=[], labels=[], landmarks=[], cfg;
const underground=()=>$('layer').value==='지하';
const origin=new T.Vector3();
const distance=()=>view.position.distanceTo(controls.target);
function frameTerrain(){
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
  view.aspect=innerWidth/innerHeight;
  view.updateProjectionMatrix();
  renderer.setSize(innerWidth,innerHeight,false);
  invalidate();
}
function invalidate(){
  if(!dirty){dirty=true;requestAnimationFrame(draw);}
}
function draw(){
  dirty=false;
  const d=distance(), below=underground();
  forest.visible=!below && d<cfg.frame[0]*1.16;
  view.updateMatrixWorld();
  const scale=T.MathUtils.clamp(d/430,.24,1.85);
  const matrix=new T.Matrix4();
  const bounds=[];
  const top=document.querySelector('header').getBoundingClientRect().bottom;
  const overview=!$('focusArea').value && d>480 && !$('country').value && !$('search').value && !$('issues').checked;
  pins.visible=!$('relief').checked;
  for(const item of landmarks){
    const el=item.el;
    el.hidden=true;
    if(underground() || !pins.visible || overview!==item.region || selected || $('issues').checked || $('search').value)continue;
    vector.copy(item.pos).project(view);
    const x=(vector.x+1)*innerWidth/2,y=(1-vector.y)*innerHeight/2;
    const w=el.textContent.length*7;
    if(Math.abs(vector.z)>1 || y<top+12 || y>innerHeight || x<0 || x>innerWidth ||
       bounds.some(([a,b,c])=>Math.abs(x-a)<w+c && Math.abs(y-b)<23))continue;
    el.style.left=x+'px';el.style.top=y+'px';el.hidden=false;
    bounds.push([x,y,w]);
  }
  let count=0;
  visible.forEach((p,i)=>{
    const size=scale*(p===selected ? 1.75 : p.capital ? 1.25 : overview ? .46 : .8);
    matrix.makeScale(size,size,size).setPosition(p.pos);
    pins.setMatrixAt(i,matrix);
    const label=labels[i];
    label.hidden=true;
    if(!pins.visible || count>85 || (p!==selected && (overview || (!p.capital && d>375 && visible.length>40))))return;
    vector.copy(p.pos);
    vector.y+=size*4.7;
    vector.project(view);
    const x=(vector.x+1)*innerWidth/2,y=(1-vector.y)*innerHeight/2;
    if(Math.abs(vector.z)>1 || y<top+22 || y>innerHeight || x<0 || x>innerWidth)return;
    const w=10+p.title.length*6;
    if(bounds.some(([a,b,c])=>Math.abs(x-a)<w+c && Math.abs(y-b)<25))return;
    bounds.push([x,y,w]);
    label.hidden=false;
    label.style.left=x+'px';
    label.style.top=y+'px';
    count++;
  });
  pins.instanceMatrix.needsUpdate=true;
  pins.boundingSphere=null;
  focusRing.visible=!!selected && pins.visible;
  if(selected){
    focusRing.position.copy(selected.pos);
    focusRing.position.y+=scale*8;
    focusRing.scale.setScalar(scale);
  }
  renderer.render(scene,view);
}

let editor;
function pick(point,center=true){
  if(point)editor?.pick(point);
  if(point)$('relief').checked=false;
  selected=point;
  panel.hidden=!point;
  if(point){
    panel.querySelector('small').textContent=point.country+' / '+point.layer;
    panel.querySelector('h2').textContent=point.title;
    panel.querySelector('p').textContent=[point.kind,point.description].filter(Boolean).join(' · ');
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
function filter(){
  const term=$('search').value.trim().toLowerCase();
  visible=points.filter(p=>(p.layer==='지하')===underground() && (!p.reserved || $('reserved').checked)
    && (!$('country').value || p.region===$('country').value)
    && (!$('issues').checked || p.status!=='ok'||p.issue)
    && (p.title+' '+p.id).toLowerCase().includes(term));
  if(!visible.includes(selected)){selected=null;panel.hidden=true;}
  const rank=p=>p===selected?0:p.capital?1:2;
  visible.sort((a,b)=>rank(a)-rank(b)||a.title.localeCompare(b.title,'ko'));
  pins.count=visible.length;
  $('places').replaceChildren(new Option('거점 선택 ('+visible.length+')',''));
  $('labels').replaceChildren(...landmarks.map(item=>item.el));
  labels=visible.map((p,i)=>{
    pins.setColorAt(i,new T.Color(p===selected?0xff763b:p.reserved?0xd598ff:(p.status!=='ok'||p.issue)?0xff7e73:p.capital?0xffcf42:0xfffada));
    $('places').add(new Option(p.title,p.id,false,p===selected));
    const el=document.createElement('button');
    el.hidden=true;
    el.textContent=p.title;
    el.classList.toggle('active',p===selected);
    el.onclick=()=>pick(p);
    $('labels').append(el);
    return el;
  });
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
async function init(){
  const source=window.frameElement?.worldData || await read('../../data/regions.json');
  const [gltf,coordinates,settings]=await Promise.all([
    new GLTFLoader().loadAsync('world.glb'),read('settlements.json'),read('terrain.json')]);
  cfg=settings;
  const canvas=document.querySelector('canvas');
  renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));
  renderer.setClearColor(0x125577);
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
  const cache=new Map(coordinates.points.map(p=>[p.id,p]));
  const countries=new Map(source.rows.filter(r=>r.type==='region').map(r=>[r.id,r.name]));
  for(const [id,name] of countries)$('country').add(new Option(name,id));
  const dev=!!window.frameElement?.worldData?.developer;
  $('dev').hidden=!dev;
  const rows=source.rows.filter(r=>r.type==='hub');
  if(dev)rows.push(...source.reservations);
  points=rows.filter(r=>Number.isFinite(r.x)&&Number.isFinite(r.y)).map(r=>{
    const reserved=r.status==='reserved';
    return {...r,...project(r,cache.get(r.id)),reserved,country:countries.get(r.region),
      title:reserved?'예약 '+r.id:r.name,capital:!reserved&&(/수도|중심도시/.test(r.kind)||r.name==='한성')};
  });
  function localPoint(x,y,land){
    const [dx,dy]=cfg.offsets[land];
    return project({x:(x+dx)/cfg.frame[0],y:(y+dy)/cfg.frame[1]}).pos;
  }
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
  for(const [name,[x,y]] of Object.entries({...cfg.summits,...cfg.lakes,'마법사 성역':cfg.sanctuary})){
    const point=localPoint(x,y,"Main");
    point.y+=4;
    landmark(name,point);
  }
  for(const feature of cfg.features.filter(f=>f.landmark)){
    const [x,y]=feature.point || feature.area || feature.path[Math.floor(feature.path.length/2)];
    const point=localPoint(x,y,feature.land);
    point.y+=(feature.height || 0)+3;
    landmark(feature.name,point);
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
  controls.minDistance=18;
  controls.maxPolarAngle=Math.PI*.46;
  controls.screenSpacePanning=false;
  controls.addEventListener('change',clampPan);
  resize();reset();filter();
  addEventListener('resize',resize);
  let down;
  canvas.addEventListener('pointerdown',e=>{down=[e.clientX,e.clientY];});
  canvas.addEventListener('click',e=>{
    if(!pins.visible||!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>5)return;
    ray.setFromCamera({x:e.clientX/innerWidth*2-1,y:1-e.clientY/innerHeight*2},view);
    const hit=ray.intersectObject(pins,false)[0];
    if(editor?.placing()){
      const target=ray.intersectObjects(land,false)[0]?.point || ray.ray.intersectPlane(new T.Plane(new T.Vector3(0,1,0),0),new T.Vector3());
      if(target)editor.place([+(target.x+cfg.frame[0]/2).toFixed(3),+(target.z+cfg.frame[1]/2).toFixed(3)]);
    }else if(hit)pick(visible[hit.instanceId],false);
  });
  for(const key of ['layer','country','reserved','issues'])$(key).onchange=()=>{filter();if(key==='layer')reset();};
  $('search').oninput=filter;
  $('relief').onchange=()=>{pick(null);};
  $('places').onchange=e=>pick(visible.find(p=>p.id===e.target.value));
  $('focusArea').onchange=frameTerrain;
  $('reset').onclick=()=>{pick(null);reset();};
  $('close').onclick=()=>pick(null);
  if(dev)import('./editor.js').then(module=>{
    editor=module.start({frame:cfg.frame,points,scene,invalidate,filter,move:source.move});
  }).catch(error=>status.textContent=error.message);
  $('north').onclick=()=>{const d=distance();view.position.copy(controls.target).add(new T.Vector3(0,d,.001));controls.update();};
  for(const [id,mult] of [['plus',.7],['minus',1.4]])$(id).onclick=()=>{
    view.position.sub(controls.target).multiplyScalar(mult).add(controls.target);controls.update();
  };
}
init().catch(error=>{status.textContent='3D 지도 오류: '+error.message+' · WebGL 2 지원을 확인하세요.';});
