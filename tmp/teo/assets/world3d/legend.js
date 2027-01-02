import {stroke} from './screen-map.js';
﻿const $=id=>document.getElementById(id);
export function legend(refresh){
  const hidden=new Set(),panel=$('legend'),list=$('legendRows');
  const source=$('legendSource'),status=$('legendStatus');
  let kinds=[];
  panel.hidden=false;
  const update=()=>{
    for(const cb of list.querySelectorAll('input'))cb.checked=!hidden.has(cb.value);
    refresh();
  };
  $('allRoutes').onclick=()=>{hidden.clear();update();};
  $('noRoutes').onclick=()=>{kinds.forEach(k=>hidden.add(k));update();};
  source.onchange=status.onchange=refresh;
  function load(data){
    kinds=Object.keys(data.routeTypes);
    list.replaceChildren();
    const counts=new Map();
    for(const e of data.routes)counts.set(e.kind,1+(counts.get(e.kind)||0));
    for(const k of [...kinds].sort((a,b)=>data.routeTypes[b].width-data.routeTypes[a].width)){
      const t=data.routeTypes[k],row=document.createElement('div'),label=document.createElement('label');
      const cb=document.createElement('input');cb.type='checkbox';cb.value=k;cb.checked=!hidden.has(k);
      cb.onchange=()=>{if(cb.checked)hidden.delete(k);else hidden.add(k);refresh();};
      const swatch=document.createElement('canvas');swatch.width=40;swatch.height=14;
      const path=new Path2D();path.moveTo(3,7);path.lineTo(37,7);
      stroke(swatch.getContext('2d'),path,t);
      label.append(cb,swatch,t.name);label.title=t.width+'px · '+t.color;
      const count=document.createElement('small');count.textContent=counts.get(k)||0;
      const only=document.createElement('button');only.textContent='단독';only.title=t.name+'만 표시';
      only.onclick=()=>{hidden.clear();for(const key of kinds)if(key!==k)hidden.add(key);update();};
      row.append(label,count,only);list.append(row);
    }
  }
  return {load,allows:(e,state)=>!hidden.has(e.kind)&&(!source.value||source.value===(e.source==='manual'?'수동':'자동'))
    &&(!status.value||status.value===state)};
}
