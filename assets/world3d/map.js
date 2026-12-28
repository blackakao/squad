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
const view=new T.PerspectiveCamera(42,1,0.5,4000);
const ray=new T.Raycaster();
const scene=new T.Scene();
let renderer, controls, forest, pins, selected, focusRing, dirty=false;
let visible=[], points=[], land=[], labels=[], landmarks=[], cfg;
const underground=()=>$('layer').value==='지하';
const origin=new T.Vector3();
const distance=()=>view.position.distanceTo(controls.target);
function reset(){
  const height=innerWidth<600?1.55:1.22;
  const d=Math.max(528*height,1060/view.aspect)/2/Math.tan(T.MathUtils.degToRad(view.fov/2));
  controls.maxDistance=Math.max(1600,d*1.35);
  controls.target.copy(origin);
  view.position.set(0,d*.925,d*.41);
  controls.update();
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
  forest.visible=!below && d<1050;
  view.updateMatrixWorld();
  const scale=T.MathUtils.clamp(d/430,.24,1.85);
  const matrix=new T.Matrix4();
  const bounds=[];
  const top=document.querySelector('header').getBoundingClientRect().bottom;
  const overview=d>480 && !$('country').value && !$('search').value && !$('issues').checked;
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
  const lake=Object.values(cfg.lakes).some(([a,b,r,s])=>((row.x*w-a)/r)**2+((row.y*h-b)/s)**2<1);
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
    const point=project({x:x/cfg.frame[0],y:y/cfg.frame[1]}).pos;
    point.y+=4;
    landmark(name,point);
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
  controls.addEventListener('change',invalidate);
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
      if(target)editor.place([+(target.x+500).toFixed(3),+(target.z+264).toFixed(3)]);
    }else if(hit)pick(visible[hit.instanceId],false);
  });
  for(const key of ['layer','country','reserved','issues'])$(key).onchange=()=>{filter();if(key==='layer')reset();};
  $('search').oninput=filter;
  $('relief').onchange=()=>{pick(null);};
  $('places').onchange=e=>pick(visible.find(p=>p.id===e.target.value));
  $('reset').onclick=()=>{pick(null);reset();};
  $('close').onclick=()=>pick(null);
  if(dev)import('./editor.js').then(module=>{
    editor=module.start({points,scene,invalidate,filter,move:source.move});
  }).catch(error=>status.textContent=error.message);
  $('north').onclick=()=>{const d=distance();view.position.copy(controls.target).add(new T.Vector3(0,d,.001));controls.update();};
  for(const [id,mult] of [['plus',.7],['minus',1.4]])$(id).onclick=()=>{
    view.position.sub(controls.target).multiplyScalar(mult).add(controls.target);controls.update();
  };
}
init().catch(error=>{status.textContent='3D 지도 오류: '+error.message+' · WebGL 2 지원을 확인하세요.';});
