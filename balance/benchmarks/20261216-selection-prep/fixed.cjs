const assert=require('node:assert/strict');
const hash=x=>require('node:crypto').createHash('sha256').update(JSON.stringify(x)).digest('hex');
let reference;

function fixedTest(common,advance,result,context){
  const events=[],casts=[],targets=[];
  const unsubscribe=subscribeBattleEvent('*',e=>events.push(e));
  const ids=new WeakMap();
  let serial=0;
  function id(o){if(!o)return null;if(!ids.has(o))ids.set(o,++serial);return ids.get(o)}
  const cast=startCast,resolve=resolveSkillTarget;
  startCast=function(u,a){
    casts.push([combatEventTick,id(u),a.type,a.skill?.id,id(a.target)]);
    return cast(u,a);
  };
  resolveSkillTarget=function(u,s,...args){
    const t=resolve(u,s,...args);
    targets.push([combatEventTick,id(u),s.id,id(t)]);
    return t;
  };
  const changes={pairs:0,sameInput:0,modified:0,sharedModified:0,mutated:0,sameModifiers:0};
  const seen=new Map();
  const runtime=getRuntimeSelectionSkill;
  getRuntimeSelectionSkill=function compareState(u,s){
    const [phase,equipped,depth]=context();
    if(depth||!equipped || phase==='other'||combatEventTick<570||combatEventTick>734)return runtime(u,s);
    const key=[combatEventTick,id(u),s.id].join('/');
    const state={
      hp:[u.hp,u.maxHp],resources:[u.mp,u.st,u.maxMp,u.maxSt,u.customResources],
      effects:(u.activeEffects??[]).map(e=>[id(e),e.id,e.kind,e.stacks,e.value,e.remainingTicks,e.skillModifiers]),
      form:[id(getUnitBattleForm(u)),s.formVariantId],
      copies:[(u.runtimeCopiedSkills??[]).map(x=>[id(x),x.id,x.copiedFrom]),s.mimicOriginal,s.copiedFrom],
      uses:u.skillUseCounts?.[s.id],modifiers:getSelectedSkillModifiers(u,s).map(id)
    };
    for(const k in state) state[k]=JSON.stringify(state[k]);
    const prior=selectionPreparations.get(u)?.get(s);
    const out=runtime(u,s);
    const entry=selectionPreparations.get(u)?.get(s);
    if(phase==='move') seen.set(key,{s,state,out,json:JSON.stringify(out)});
    else if(seen.has(key)){
      const old=seen.get(key);
      seen.delete(key);
      changes.pairs++;
      if(entry && prior===entry) changes.sameEntry=(changes.sameEntry||0)+1;
      if(old.s===s) changes.sameInput++;
      if(old.out!==old.s){
        changes.modified++;
        if(old.out===out)changes.sharedModified++;
      }
      if(old.state.modifiers===state.modifiers)changes.sameModifiers++;
      if(old.json!==JSON.stringify(old.out))changes.mutated++;
      for(const k in state)changes[k]=(changes[k]||0)+Number(old.state[k]!==state[k]);
    }
    return out;
  };
  startBattle();
  window.untilTick=n=>{
    while(isBattleRunning&&combatEventTick<n){advance();runBattleTick(1)}
    return combatEventTick;
  };
  window.finishTest=()=>{
    untilTick(20000);
    if(isBattleRunning)throw Error('No natural end');
    unsubscribe();
    const damage=events.filter(e=>e.type==='damaged'||e.type==='hit').map(e=>[e.tick,e.source?.id,e.target?.id,e.amount,e.hpDamage,e.barrierDamage]);
    return {...common,changes,events,casts,damage,targets,tick:combatEventTick,result:result()};
  };
  untilTick(569);
}

function variants(){
  const [a,b]=skillsJson.filter(s=>s.slot==='active'&&!s.internal&&!s.copyChoice&&!s.combo&&!s.killChain&&s.actions?.[0]?.type==='deal_damage'&&isSkillExecutable(s));
  const opt={id:'testOption',slot:'optional',selectionModifier:normalizeSelectionModifier({coefficientSelfHpBelow:50,coefficientPercent:200,alternatingDamagePercent:25,cooldownAdd:2})};
  const base={...structuredClone(a),id:'testBase',actions:[{type:'deal_damage',coefficients:[{type:'fixed',value:10}]}]};
  skillsJson=[...skillsJson,base,opt];
  const u={skillIds:[base.id,opt.id],activeEffects:[],skillUseCounts:{},hp:100,maxHp:100,skillCooldowns:{}};
  isBattleRunning=true;
  const run=()=>getRuntimeSelectionSkill(u,getFormSkill(u,base));
  const first=run(),second=run();
  first.actions[0].coefficients[0].value=999;
  const values=[second.actions[0].coefficients[0].value,run().actions[0].coefficients[0].value];
  u.hp=30;
  values.push(run().actions[0].coefficients[0].value);
  u.skillUseCounts[base.id]=1;
  values.push(run().actions[0].coefficients[0].value);
  const initial=run().cooldown;
  const effect=normalizeSelectionModifier({cooldownAdd:4});
  u.activeEffects=[{skillModifiers:[effect]}];
  values.push(run().cooldown-initial);
  effect.cooldownAdd=7;
  values.push(run().cooldown-initial);
  u.activeEffects=[{kind:'transform',skillReplacements:[{skillId:base.id,replacementSkillId:b.id}]}];
  const form=run();
  u.activeEffects=[];
  const reverted=run();
  const copy=copyUnitSkill(u,{skillIds:[a.id]},{copySlot:1});
  const copied=getRuntimeSelectionSkill(u,copy);
  const swap=copyUnitSkill(u,{skillIds:[b.id]},{copySlot:1});
  const replaced=getRuntimeSelectionSkill(u,swap);
  u.skillIds.pop();
  return {values,form,copy:copied,replaced,reverted,removed:run(),ok:form.formVariantId===b.id&&reverted.id===base.id&&copied.copiedFrom===a.id&&replaced.copiedFrom===b.id&&run().cooldown===base.cooldown};
}

module.exports=async(send,evaluate,measure,mode)=>{
  await evaluate('window.fixedTest='+fixedTest+';('+measure+')(true)');
  await send('Profiler.enable');
  await send('Profiler.setSamplingInterval',{interval:200});
  await send('Profiler.start');
  await evaluate('untilTick(734)');
  const {profile}=await send('Profiler.stop');
  await send('Profiler.disable');
  const map=new Map(profile.nodes.map(n=>[n.id,n]));
  for(const n of profile.nodes)for(const child of n.children??[])map.get(child).parent=n;
  const cpu={self:0,inclusive:0,helpers:0,samples:0};
  for(const [i,n] of profile.samples.entries()){
    const leaf=map.get(n),ms=profile.timeDeltas[i]/1000;
    let frame=leaf;
    while(frame&&frame.callFrame.functionName!=='getRuntimeSelectionSkill')frame=frame.parent;
    if(!frame)continue;
    cpu.samples++;
    cpu.inclusive+=ms;
    if(frame===leaf)cpu.self+=ms;
    if(['prepareSelectionSkill','applySelectionCoefficients'].includes(leaf.callFrame.functionName))cpu.helpers+=ms;
  }
  const row=await evaluate('finishTest()');
  const checks=await evaluate('('+variants+')()');
  assert.equal(checks.ok,true);
  assert.deepEqual(checks.values,[10,10,20,25,4,7]);
  const trace={tick:row.tick,result:row.result,checks};
  for(const k of ['events','casts','targets','damage']){
    trace[k]=row[k];
    row[k]={count:trace[k].length,hash:hash(trace[k])};
  }
  if(mode==='A')reference=trace;
  else for(const k of Object.keys(trace))assert.deepEqual(trace[k],reference[k],k);
  console.log(mode,row.changes,row.tick,row.result,cpu);
  return {...row,cpu,variantHash:hash(checks),values:checks.values};
};
