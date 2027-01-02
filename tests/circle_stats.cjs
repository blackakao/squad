const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const {loadData,SOURCES,ROOT}=require('../balance/simulator/engine.cjs');
const data=loadData();
const ctx=vm.createContext({structuredClone,data,assert,performance,
  document:{getElementById:()=>({getContext:()=>null}),addEventListener(){},removeEventListener(){}},
  addEventListener(){},removeEventListener(){},log(){},logWarn(){},logError(){}});
ctx.window=ctx;
for(const name of SOURCES)vm.runInContext(fs.readFileSync(ROOT+'/js/'+name+'.js','utf8'),ctx,{filename:name});
vm.runInContext(`
baseStats=normalizeBaseStats(data.baseStats);
statRules=normalizeStatRules(data.statRules);
categoriesJson=normalizeCategoryJson(data.categories);
itemsJson=normalizeItemJson(data.items);
const players=normalizeCombatJson(data.characters,[],'name');
assert(players.length>0);
const rootItem=itemsJson[0];
const low={...rootItem,id:rootItem.id+":c1",requiredCircle:1,atk:Math.floor(rootItem.atk/5)};
itemsJson.push(low);
for(let tier=1;tier<=5;tier++){
  const recruit={...players[0],growth:{circle:tier,circlePercent:20*tier},equipment:{}};
  for(let req=1;req<=5;req++)assert.equal(canEquipItemToSlot({...low,requiredCircle:req},"mainWeapon",recruit),req<=tier);
  const before=applyCharacterStatAbilities(recruit);
  if(tier<5)assert.equal(applyCharacterStatAbilities({...recruit,equipment:{mainWeapon:rootItem.id}}).atk,before.atk);
  const after=applyCharacterStatAbilities({...recruit,equipment:{mainWeapon:low.id}});
  assert.equal(after.atk-before.atk,low.atk);
}
for (const p of players) {
  const final=getBaseCharacterAbilities(p.role);
  const original=applyCharacterStatAbilities({...p,growth:undefined});
  const full=applyCharacterStatAbilities({...p,growth:{circlePercent:100}});
  for(const [,key] of ABILITY_ROWS)assert.equal(full[key],original[key]);
  for(const percent of [20,40,60,80,100]){
    const g={circlePercent:percent};
    const c=applyCharacterStatAbilities({...p,growth:g});
    const base=circleBase(p.role,percent);
    for(const key of Object.keys(CIRCLE_STATS)){
      assert.equal(base[key],Math.floor(final[key]*percent/100));
      const minimum=['hp','atk'].includes(key)?1:0;
      if(original[key]>minimum)assert.equal(c[key],Math.max(minimum,original[key]-final[key]+base[key]));
      assert.equal(applyCharacterStatAbilities(c)[key],c[key]);
    }
    for(const key of ['attackSpeed','speed','castSpeed','attackRange'])assert.equal(c[key],original[key]);
    for(const fatigueRate of [80,50]){
      const tired=applyCharacterStatAbilities({...c,fatigueRate});
      assert.equal(tired.atk,Math.max(1,Math.floor(c.atk*fatigueRate/100)));
      assert.equal(tired.magic,Math.floor(c.magic*fatigueRate/100));
      assert.equal(tired.hp,c.hp);
    }
  }
}
developerCircles=[1,11,21,31,41].map((level,i)=>({level,percent:20*(i+1)}));
for(let level=1;level<=50;level++) {
  const info=circleInfo({level,circlePercent:100});
  assert.equal(info.circle,Math.ceil(level/10));
  assert.equal(info.circlePercent,20*Math.ceil(level/10));
}
developerCircles[1]={level:12,percent:45};
assert.equal(circleInfo({level:11}).circle,1);
assert.equal(circleInfo({level:12}).circlePercent,45);
globalThis.count=players.length;
`,ctx);
console.log(ctx.count,'characters x 5 stages OK');
