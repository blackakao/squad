// Project once per map frame. Pointer hover paints only the transparent highlight canvas.
const sizes={수도:30,대도시:24,소도시:20,성:22,요새:20,'소규모 거점':14,야영지:12};
const $=id=>document.getElementById(id);
const cell=48;
function surface(id){
  const canvas=document.createElement('canvas');canvas.id=id;canvas.className='screenMap';
  $('labels').before(canvas);
  return canvas.getContext('2d');
}
function prepare(ctx){
  const ratio=Math.min(1.6,devicePixelRatio);
  const w=Math.round(innerWidth*ratio),h=Math.round(innerHeight*ratio);
  if(ctx.canvas.width!==w||ctx.canvas.height!==h){ctx.canvas.width=w;ctx.canvas.height=h;}
  ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,innerWidth,innerHeight);
}
export function stroke(ctx,path,style,active=false){
  ctx.lineCap='round';ctx.lineJoin='round';ctx.setLineDash(style.dashed?[6,5]:[]);
  ctx.strokeStyle=active?'#fff2a4':'#102735b0';ctx.lineWidth=style.width+(active?5:1.8);ctx.stroke(path);
  ctx.strokeStyle=style.color;ctx.lineWidth=style.width;ctx.stroke(path);ctx.setLineDash([]);
}
function distance(x,y,[a,b],[c,d]){
  const u=c-a,v=d-b,t=Math.min(1,Math.max(0,((x-a)*u+(y-b)*v)/(u*u+v*v||1)));
  return Math.hypot(x-a-t*u,y-b-t*v);
}
export function screenMap(invalidate){
  const dungeonIcons=new Map();
  function dungeonImage(id){
    const resolve=window.frameElement?.worldData?.dungeonIcon;
    if(!id||!resolve)return null;
    if(!dungeonIcons.has(id)){
      dungeonIcons.set(id,null);
      resolve(id).then(src=>{
        if(!src)return;
        const img=new Image();
        img.onload=()=>{dungeonIcons.set(id,img);invalidate();};
        img.src=src;
      }).catch(()=>{/* Keep the text marker when the mapping is unavailable. */});
    }
    return dungeonIcons.get(id);
  }
  const ctx=surface('mapInk'),hover=surface('mapHover'),token=surface('mapToken');
  const tip=$('mapTip'),menu=$('mapChoices');
  const index=new Map(),pins=[];
  let hovered=null,paths=[],activeNature=false,width,height;
  function clearHover(){
    if(hovered)hover.clearRect(0,0,innerWidth,innerHeight);
    hovered=null;tip.hidden=true;
  }
  function begin(){
    width=innerWidth;height=innerHeight;
    prepare(ctx);prepare(hover);prepare(token);clearHover();index.clear();pins.length=0;paths=[];
    menu.hidden=true;
  }
  function register(item,a,b){
    const x0=Math.max(0,Math.min(a[0],b[0])-7),y0=Math.max(0,Math.min(a[1],b[1])-7);
    const x1=Math.min(width,Math.max(a[0],b[0])+7),y1=Math.min(height,Math.max(a[1],b[1])+7);
    if(x0>x1||y0>y1)return false;
    const segment={item,a,b};
    for(let i=Math.floor(x0/cell);i<=x1/cell;i++)for(let j=Math.floor(y0/cell);j<=y1/cell;j++){
      const k=i+10000*j;
      if(!index.has(k))index.set(k,[]);
      index.get(k).push(segment);
    }
    return true;
  }
  function roads(lines,project,zoom,force,selected,frustum){
    for(const item of lines){
      if(!item.active&&!force&&zoom<item.minZoom)continue;
      if(item.bounds&&!frustum.intersectsBox(item.bounds))continue;
      const path=new Path2D();
      let last,visible=false;
      for(const point of item.points){
        const p=project(...point);
        if(p&&last){
          if(item.route?register(item,last,p):true)visible=true;
          path.lineTo(...p);
        }else if(p)path.moveTo(...p);
        last=p;
      }
      if(!visible)continue;
      item.path=path;paths.push(item);
    }
    paths.sort((a,b)=>Number(a.active)-Number(b.active)||a.style.width-b.style.width);
    for(const item of paths){
      ctx.globalAlpha=selected&&!item.active?.24:1;
      stroke(ctx,item.path,item.style,item.active);
      if(item.blocked){
        ctx.setLineDash([2,10]);ctx.strokeStyle='#ff2265';ctx.lineWidth=1.5;ctx.stroke(item.path);ctx.setLineDash([]);
      }
      if(zoom===3&&item.route){
        for(const [x,y] of item.active?item.route.via:[]){
          const p=project(x,y);if(!p)continue;
          ctx.fillStyle='#fff';ctx.fillRect(p[0]-2,p[1]-2,4,4);
        }
        for(const xy of item.crossings){
          const p=project(...xy);if(!p)continue;
          ctx.fillStyle='#122c40';ctx.fillRect(p[0]-6,p[1]-6,12,12);
          ctx.fillStyle='#fff';ctx.fillText('Ⅱ',p[0]-5,p[1]+4);
        }
      }
    }
    ctx.globalAlpha=1;
  }
  const sprites=new Map();
  function pin(p,x,y,selected){
    const type=p.profile?.type&&p.profile.type!=='미지정'?p.profile.type:p.capital?'수도':'미지정';
    const size=sizes[type]||14;
    const color=p.endpoint==='A'?'#48f7ce':p.endpoint==='B'?'#ff9758':p.issue||p.status!=='ok'?'#ff7474':type==='수도'?'#ffc745':p.reserved?'#c99afe':'#fff6e2';
    pins.push({p,x,y,r:Math.max(12,size/2+2)});
    const glyph=p.endpoint||p.category?.icon||(type==='수도'?'♛':'•');
    const key=[size,color,glyph,!!selected,devicePixelRatio].join(':');
    const w=size+12;
    if(!sprites.has(key)){
      const tile=document.createElement('canvas');
      tile.width=tile.height=Math.ceil(w*Math.min(2,devicePixelRatio));
      const ctx=tile.getContext('2d'),scale=tile.width/w;
      ctx.scale(scale,scale);ctx.translate(w/2,w/2);
      ctx.beginPath();ctx.arc(0,0,size/2,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
      ctx.lineWidth=2;ctx.strokeStyle='#102c40';ctx.stroke();
      if(selected||p.endpoint){
        ctx.beginPath();ctx.arc(0,0,size/2+3,0,Math.PI*2);ctx.strokeStyle=p.endpoint?color:'#ffef77';ctx.stroke();
      }
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#132f41';ctx.font='bold '+Math.round(size*.72)+'px system-ui';
      ctx.fillText(glyph,0,0,size-2);
      sprites.set(key,tile);
    }
    ctx.drawImage(sprites.get(key),Math.round(x-w/2),Math.round(y-w/2),w,w);
    return size;
  }
  function dungeon(pos,item){
    if(!pos)return;
    const [x,y]=pos;
    const icon=!item.entry&&dungeonImage(item.site.dungeon);
    pins.push({p:item,x,y,r:icon?18:15});
    ctx.save();ctx.translate(x,y);ctx.rotate(Math.PI/4);
    if(item.entry){
      ctx.fillStyle='#352207';ctx.strokeStyle='#ffca56';ctx.lineWidth=3;
      ctx.fillRect(-6,-6,12,12);ctx.strokeRect(-6,-6,12,12);
      ctx.restore();return;
    }
    ctx.fillStyle='#541b74';ctx.strokeStyle=item.active?'#ffe872':'#f7dcff';ctx.lineWidth=2.5;
    if(icon){
      ctx.beginPath();ctx.arc(0,0,16,0,Math.PI*2);ctx.fill();ctx.stroke();
    }else{
      ctx.fillRect(-10,-10,20,20);ctx.strokeRect(-10,-10,20,20);
    }
    ctx.rotate(-Math.PI/4);ctx.fillStyle='white';ctx.font='bold 13px system-ui';ctx.textAlign='center';
    if(icon){
      const scale=28/Math.max(icon.naturalWidth,icon.naturalHeight);
      const w=icon.naturalWidth*scale,h=icon.naturalHeight*scale;
      ctx.save();ctx.clip();ctx.drawImage(icon,-w/2,-h/2,w,h);ctx.restore();
    }else ctx.fillText('던',0,5);
    ctx.strokeStyle='#341145';ctx.lineWidth=4;ctx.strokeText(item.text,0,30);ctx.fillText(item.text,0,30);ctx.restore();
  }
  function hit(x,y,nature){
    if(activeNature)return nature.hit(ctx,x,y).map(feature=>({feature,text:(feature.name||feature.sourceLabel||feature.id)+' · '+feature.kind}));
    let nearest,dist=Infinity;
    for(const pin of pins){
      const d=Math.hypot(pin.x-x,pin.y-y);
      if(d<=pin.r&&d<dist){nearest=pin.p;dist=d;}
    }
    if(nearest)return [nearest.site?nearest:{hub:nearest}];
    const found=new Map();
    for(const {item,a,b} of index.get(Math.floor(x/cell)+10000*Math.floor(y/cell))||[]){
      const d=distance(x,y,a,b);
      if(d<=7)found.set(item,Math.min(found.get(item)??Infinity,d));
    }
    return [...found.keys()].sort((a,b)=>found.get(a)-found.get(b));
  }
  function over(x,y,item){
    if(hovered!==item){
      clearHover();
      if(item?.path)stroke(hover,item.path,item.style,true);
      hovered=item;
    }
    if(item?.text){
      tip.textContent=item.text;tip.hidden=false;
      tip.style.left=Math.max(4,Math.min(innerWidth-tip.offsetWidth-6,x+15))+'px';
      tip.style.top=Math.max(4,Math.min(innerHeight-tip.offsetHeight-6,y+15))+'px';
    }
  }
  function select(items,x,y,apply){
    menu.hidden=true;clearHover();
    if(items.length<2){if(items[0])apply(items[0]);return;}
    menu.replaceChildren();
    for(const item of items){
      const el=document.createElement('button');el.textContent=item.text;
      el.onclick=()=>{menu.hidden=true;apply(item);};menu.append(el);
    }
    menu.hidden=false;
    menu.style.left=Math.max(4,Math.min(innerWidth-menu.offsetWidth-6,x))+'px';
    menu.style.top=Math.max(4,Math.min(innerHeight-menu.offsetHeight-6,y))+'px';
  }
  let previous;
  function traveller(p){
    const ctx=token;
    if(previous)ctx.clearRect(previous[0]-12,previous[1]-12,24,24);
    previous=p;
    if(!p)return;
    ctx.beginPath();ctx.arc(...p,7,0,Math.PI*2);ctx.fillStyle='#00ffd5';ctx.fill();ctx.lineWidth=3;ctx.strokeStyle='#132639';ctx.stroke();
  }
  return {begin,roads,pin,dungeon,hit,over,select,clearHover,traveller,nature(layer,zoom,active,labels,claim,key){
    activeNature=active;layer?.draw(ctx,zoom,active,labels,claim,key);
  },stats:()=>({paths:paths.length,pins:pins.length,cells:index.size})};
}
