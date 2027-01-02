// node tools/circle_sim.cjs [handoff.zip|-] [filter] [seed]
const {loadData,createEngine}=require('../balance/simulator/engine.cjs');
const vm=require('node:vm'), assert=require('node:assert/strict');
const [source='-',filter='',seed='12345']=process.argv.slice(2);
const extra=JSON.parse(require('node:child_process').execFileSync('python',['-X','utf8','-c',`
import json,sys,growth
from tools.seed_circle import ROOT,RegionStore,build,zipfile
g=RegionStore(ROOT)
c=growth.settings(g)
d=build(json.loads(zipfile.ZipFile(sys.argv[1]).read('jushin_circle_dungeons_data.json')))[0] if sys.argv[1]!='-' else dict(dungeons=g.read('dungeons',[]),monsters=g.read('monsters',[]),skills=[])
print(json.dumps(dict(**d,config=c,items=growth.equipment_catalog(g.read('items',[]),c))))
`,source],{maxBuffer:32e6}));
async function simulate(definition){
  const data=loadData(), circle=definition.circle, rule=extra.config.circles[circle-1];
  data.items=extra.items;
  data.skills=data.skills.filter(s=>!extra.skills.some(x=>x.id===s.id)).concat(extra.skills);
  const party=definition.limit===1?[process.env.SOLO||'1']:definition.limit===3?['1','4','5']:
    definition.limit===10?Array.from({length:10},(_,i)=>String(i)):['1','0','3','4','5'];
  for(const id of party){
    const c=data.characters[id], novice=party.length===3&&id!=='1';
    const level=rule.level, points=extra.config.initialPoints+(level-1)*extra.config.pointsPerLevel;
    const gear=Object.fromEntries(Object.entries(c.equipment).map(([k,v])=>[k,!novice&&v?.startsWith('item_basic_')?(circle===5?v:v+':c'+circle):'']));
    const total=Object.values(c.attributes).reduce((a,b)=>a+b,0);
    for(const k in c.attributes)c.attributes[k]=novice?0:Math.floor(points*c.attributes[k]/Math.max(total,1));
    Object.assign(c,{growth:{circle,circlePercent:rule.percent,level},equipment:gear,equipmentSets:[{name:'1',equipment:gear}],activeEquipmentSet:0});
    if(novice)c.skillIds=c.skillIds.filter(s=>!data.skills.some(x=>x.id===s&&x.slot==='optional'));
  }
  let audit;
  const monsters=extra.monsters.filter(m=>definition.waves.some(w=>w.packs.some(p=>p.id===m.id)));
  const run={id:'test',allyId:'test:rabbit',definition,party,monsters,results:[],current:1};
  const engine=createEngine(data,{dungeonMonsters:monsters,dungeonSeed:+seed,observeDungeon(ctx){
    ctx.renderBattleEventLogs=()=>{};
    ctx.auditSample=()=>audit.sample;
    ctx.sample=value=>audit.sample=value;
    ctx.measure=amount=>audit.peak=Math.max(audit.peak||0,Math.round(amount*10)/10);
    ctx.previous=()=>run.results.at(-1)?.allies;
    ctx.check=(ok,msg)=>assert.ok(ok,msg);
    ctx.observe=(key,n=1)=>audit[key]=(audit[key]||0)+n;
    vm.runInContext(`
      const portion=applyDamagePortion,tick=runBattleTick,prepare=prepareBattleSession;
      prepareBattleSession=function(options){
        const init=options.hunt.initialize;
        options.hunt.initialize=units=>{
          init(units);
          for(const u of units){
            const prior=previous()?.find(a=>a.instanceId===u.dungeonMemberId);
            if(previous())check(prior && u.hp===Math.min(u.maxHp,Math.max(0,prior.hp)) && u.mp===Math.min(u.maxMp,Math.max(0,prior.mp)) && u.alive===prior.alive,u.name+' carry '+JSON.stringify([u.hp,u.mp,u.alive,prior?.hp,prior?.mp,prior?.alive]));
          }
          for(const u of enemySquad)if(u.combatRules?.locked){
            moveUnitWithCollision(u,u.x-25,u.y);
            moveUnitWithCollision(u,u.x+25,u.y);
            check(u.x===u.battleStartX&&u.y===u.battleStartY,'displacement');
          }
        };
        return prepare(options);
      };
      const effect=applyTimedEffectAction;
      applyTimedEffectAction=function(s,t,a,...args){
        const result=effect(s,t,a,...args);
        if(s.isDungeonAlly&&a.type==='add_buff'&&t!==s)observe('rabbitSupport');
        if(t.isDungeonAlly&&a.type==='add_buff'&&s!==t)observe('rabbitBuff');
        return result;
      };
      applyDamagePortion=function(s,t,a,...args){
        const r=portion(s,t,a,...args);
        if(s.combatRules && r.actual>0){
          check(!s.combatRules.damage||s.combatRules.damage===a.damageType,s.name+' damage');
          if(s.combatRules.contact)check(r.context.melee&&(!args[2]||distance(s,t)<=getUnitCollisionDistance(s,t)+.01),s.name+' contact '+JSON.stringify([r.context.melee,distance(s,t),args[2],a.contactRange,t.name]));
          if(t.isDungeonAlly && (a.area>0||a._areaContact||a.battlefieldArea))observe('rabbitAoe');
          observe(a.damageType);observe('taken',r.actual);measure(r.actual);
          if(!auditSample())sample([combatEventTick,s.name,t.name,a.damageType,Math.round(r.actual*10)/10]);
        }
        return r;
      };
      runBattleTick=function(...args){
        for(const u of enemySquad){
          if(u.combatRules?.locked)check(u.x===u.battleStartX&&u.y===u.battleStartY,'fixed');
          if(u.combatRules?.contact&&u.moveDistanceTotal>0)observe('moving');
        }
        return tick(...args);
      };
    `,ctx);
  }});
  const times={normal:[],boss:[]};
  for(const w of definition.waves){
    audit={};
    if(process.env.DEAD_RABBIT && w.order===2 && definition.ally){
      const rabbit=run.results[0].allies.find(u=>u.instanceId===run.allyId);
      Object.assign(rabbit,{alive:false,hp:0,mp:7});
    }
    const r=await engine.simulateDungeonWave(run);
    if(definition.ally){
      const rabbit=r.allies.find(u=>u.instanceId===run.allyId);
      // A priest may legitimately revive the NPC during a boss fight; only the entry state is fixed.
      if(run.results.at(-1)?.allies.some(a=>a.instanceId===run.allyId&&!a.alive)&&rabbit.alive){
        const revive=r.events.find(e=>e.type==='revive'&&e.target?.name===rabbit.name);
        assert.ok(revive,'NPC revived without a skill');
        audit.revive=revive.skillName;
      }
      audit.rabbit=[rabbit.hp,rabbit.mp,rabbit.alive];
      audit.rabbitEvents=[...new Set(r.events.filter(e=>e.target?.name===rabbit.name).map(e=>e.type))];
    }
    assert.equal(r.allies.length,party.length+Number(!!definition.ally));
    if(definition.ally)assert.ok(r.allies.some(a=>a.instanceId===run.allyId));
    run.results.push(r);
    times[w.kind==='normal'?'normal':'boss'].push(r.durationSeconds);
    const sum=k=>Math.round(r.allies.reduce((n,u)=>n+(u[k]||0),0));
    console.log(definition.name,w.order,r.result,r.durationSeconds.toFixed(2),sum('hp'),sum('mp'),sum('healingDone'),JSON.stringify(audit));
    if(r.result!=='승리')break;
    run.current++;
  }
  console.log('summary',definition.name,run.current-1,...Object.values(times).map(v=>v.length?(v.reduce((a,b)=>a+b,0)/v.length).toFixed(1):'-'));
}
(async()=>{for(const d of extra.dungeons)if(d.id.startsWith('dungeon_jushin_')&&d.id.includes(filter)&&d.circle)await simulate(d)})().catch(e=>{console.error(e);process.exitCode=1});
