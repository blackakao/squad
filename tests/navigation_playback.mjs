// Sample real paths without advancing the clock or modifying any user state.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {itinerary} from '../assets/world3d/travel.js';
const results=JSON.parse(execFileSync('python',['-c',`
from navigation import ROOT, Graph, load
import json
g=Graph(load(ROOT/'data/regions.json'),load(ROOT/'data/world-navigation.json'))
g.build()
print(json.dumps([g.search(dict(a=a,b=b,review=True)) for a,b in [
    ('JUS-034','JUS-040'),('JUS-034','JUS-022'),('JUS-022','JUS-034'),('IRON-012','IRON-020')]]))
`],{encoding:'utf8'}));
for(const plan of results){
  const sample=itinerary(plan);
  let elapsed=0;
  for(const [i,leg] of plan.legs.entries()){
    const start=sample(elapsed);
    assert.equal(start.index,i);
    assert.deepEqual(start.point,leg.points[0]);
    let length=0;
    const lengths=leg.points.map(([x,y],j,p)=>{
      if(j)length+=Math.hypot(x-p[j-1][0],y-p[j-1][1]);
      return length;
    });
    for(const [j,[x,y]] of leg.points.entries()){
      const p=sample(elapsed+leg.seconds*(lengths[j]/length));
      assert(Math.hypot(p.point[0]-x,p.point[1]-y)<1e-6);
    }
    elapsed+=leg.seconds;
  }
  const arrival=sample(plan.seconds+1);
  assert(arrival.done&&Math.abs(arrival.distance-plan.distance)<1e-6);
}
console.log('Playback OK: adjacent, 10-leg land + sea in both directions, underground, all waypoints and arrivals.');
