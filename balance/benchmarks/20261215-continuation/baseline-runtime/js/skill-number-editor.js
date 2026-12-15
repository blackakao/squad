// Preserve the complete skill definition; management edits only its prose and numbers.
const SKILL_NUMBER_LABELS = {cooldown:'재사용 (초)',castTime:'시전 (초)',duration:'지속 (초)',interval:'주기 (초)',stepCooldown:'연계 간격 (초)',value:'수치',area:'범위 (m)',fieldRadius:'영역 반경 (m)',rangeValue:'사정거리 (m)',uses:'횟수',maxStacks:'최대 중첩',count:'개수',limit:'최대 개수',chance:'발동 확률 (%)',coefficientPercent:'계수 보정 (%)',resourceCostPercent:'비용 보정 (%)',ultimateUsesAdd:'궁극기 추가 횟수',hpCeilingPercent:'HP 상한 (%)',threshold:'발동 기준',maxWeapons:'검 개수',attackPercent:'공격력 비율 (%)',magicPercent:'마력 비율 (%)',movementSpeedPercent:'이동속도 비율 (%)'};


Object.assign(SKILL_NUMBER_LABELS, {
 areaAdd:'범위 추가 (m)',areaPercent:'범위 보정 (%)',castTimePercent:'시전시간 보정 (%)',castTimeAdd:'시전시간 증감 (초)',rangeMultiplierPercent:'사거리 보정 (%)',fieldTimePercent:'영역 지속시간 보정 (%)',growthRecoveryPercent:'성장 회복량 보정 (%)',periodicDamagePercent:'주기 피해 보정 (%)',resourceDrainPercent:'자원 감소량 보정 (%)',consecutiveUses:'연속 사용 횟수',markMagicDamagePercent:'징표 마법 피해 보정 (%)',effectValuePercent:'효과 수치 보정 (%)',tortureFoodDamagePercent:'고문 추가 피해 보정 (%)',cooldownAdd:'재사용시간 증감 (초)',cooldownPercent:'재사용시간 보정 (%)',durationAdd:'지속시간 추가 (초)',resourceCostAdd:'자원 비용 증감',healCoefficientAdd:'회복 계수 추가',splashRadius:'추가 피해 반경 (m)',splashPercent:'추가 피해 비율 (%)',ultimateReuseSeconds:'궁극기 재사용 간격 (초)',channelDurationAdd:'채널링 지속시간 추가 (초)',channelIntervalAdd:'채널링 주기 증감 (초)',summonLimitAdd:'소환 한도 추가',summonCountAdd:'소환 개수 추가',targetHpBelow:'대상 HP 상한 (%)',targetHpAtLeast:'대상 HP 하한 (%)',fieldEffectDuration:'영역 효과 지속 (초)',fieldInterval:'영역 적용 주기 (초)',critical:'치명타 확률 (%)',penetration:'관통 (%)',maxTargets:'최대 대상 수',chainCount:'연쇄 횟수',distance:'이동 거리 (m)',hpPercent:'HP 비율 (%)',mpPercent:'MP 비율 (%)',stPercent:'ST 비율 (%)',delay:'대기시간 (초)',speedPercent:'이동속도 비율 (%)',bodyReceivedDamagePercent:'육신 받는 피해 (%)',returnHpPercent:'복귀 HP (%)',damagePercent:'피해 비율 (%)',healingPercent:'치유 비율 (%)',receivedHealingPercent:'받는 치유 비율 (%)',receivedDamagePercent:'받는 피해 비율 (%)',attackSpeed:'공격 간격 (초)',castSpeed:'시전시간 (초)',atk:'공격력',magic:'마력',defense:'방어력',resistance:'저항력',speed:'이동속도',attackRange:'사거리 (m)',maxHp:'최대 HP',maxMp:'최대 MP',maxSt:'최대 ST'
});

function getSkillNumberFields(skill) {
  const fields=[];
  const modifierDefaults=normalizeSelectionModifier({});
  const ignored=new Set(['rangeMultiplier','castReceivedDamagePercent','receivedDamagePercent','nextCastTimePercent','nextResourceCostPercent','nextCooldownPercent','reflectPercent','proxyPercent','hitThreshold','movementStCostPercent','periodicCopies','fieldWidth','fieldDistance','moveSpeed','chainRange','distanceFalloff','remainingTicks','temporaryReviveCastTimePercent','runeAdvanceSeconds','minimum','pathWidth','ownerReceivedDamagePercent','stackAmount','echoHealPercent','guardHits','proxyPriority','nextPeriodicTick','fieldMovementStCostMinimum','reflectDamagePercent','movementSpeedPercent']);
  function visit(value,path=[],trail=[]) {
    if (!value || typeof value!=='object') return;
    for (const [key,number] of Object.entries(value)) {
      const next=[...path,key];
      // Normalization inserts neutral modifiers (100%, one use, etc.). They are not skill effects.
      if((path.at(-1)==='selectionModifier' || path.at(-2)==='skillModifiers') && typeof number==='number' && number===modifierDefaults[key]) continue;
      if(skill.slot==='optional' && (path.length===0 && ['cooldown','castTime'].includes(key) || path.length===0 && ['resourceCosts','channel'].includes(key))) continue;
      if(key==='rangeValue' && path.includes('additionalActions')) continue;
      if(key==='channel' && !(value.channel?.duration>0)) continue;
      if(key==='targetHpBelow' && number===100) continue;
      if(['fieldEffectDuration','fieldInterval'].includes(key) && value.type!=='create_field') continue;
      if(key==='coefficients' && ['add_buff','add_state'].includes(value.type) && value.effect?.mode!=='barrier') continue;
      if (typeof number==='number' && Number.isFinite(number)) {
        const essential=path.length===0 && ['cooldown','castTime'].includes(key) || key==='value' && (path.includes('coefficients') || path.includes('resourceCosts') || path.includes('pulseResourceCosts')) || key==='stepCooldown';
        if (!essential && (number===0 || ignored.has(key) || key==='maxStacks' && number===1)) continue;
        if (key==='rangeValue' && value.rangeMode!=='custom') continue;
        if (key==='duration' && number===0 && !essential) continue;
        const leaf=key==='value' ? (value.resource ? `${getResourceLabel(value.resource)} ${value.mode==='maxPercent' ? '최대값 비용 (%)' : '소모/회복'}` : value.field ? `${COEFFICIENT_FIELD_LABELS?.[value.field] ?? '능력치'} ${value.calc==='percent' ? '계수 (%)' : '수치'}` : value.stat ? `${BUFF_STAT_LABELS[value.stat] ?? '능력치'} ${value.mode==='percent' ? '(%)' : ''}` : '수치') : SKILL_NUMBER_LABELS[key] ?? '추가 수치';
        fields.push({step:['uses','count','limit','maxStacks','ultimateUsesAdd','maxWeapons'].includes(key) ? 1 : 'any',min:['cooldown','duration','castTime','stepCooldown','interval','uses','count','limit','maxStacks','chance'].includes(key) ? 0 : null,path:next,label:[...trail,leaf].filter(Boolean).join(' · '),value:number});
      } else if (number && typeof number==='object') {
        const group=Array.isArray(value) ? ((/[가-힣]/.test(number.name || number.effect?.name || '') ? number.name || number.effect?.name : number.effect?.state && STATE_LABELS[number.effect.state] ? STATE_LABELS[number.effect.state] : `${Number(key)+1}번째`)) : ({actions:'효과',resourceCosts:'자원',coefficients:'계수',combo:'연계',stages:'단계',channel:'채널링',selectionModifier:'선택 강화',passiveTrigger:'패시브',transform:'상태 전환',periodic:'지속 효과',counterActions:'반격'}[key] || '');
        visit(number,next,[...trail,group].filter(Boolean));
      }
    }
  }
  visit(skill);
  if(skill.slot!=='optional' && skill.castTime == null) fields.unshift({path:["castTime"],label:"시전 (초) · 빈칸: 캐릭터 기본값",value:"",min:0,optional:true});
  return fields;
}

function getSkillTypeFields(skill) {
  const result=[];
  function walk(value,path=[]) {
    if(!value || typeof value!=='object')return;
    for(const [key,entry] of Object.entries(value)) {
      const next=[...path,key];
      if(key==='damageType' && (value.type==='deal_damage' || value.type==='damage' || value.type==='create_field' && value.fieldEffect==='deal_damage')) {
        result.push({kind:'damage',path:next,value:entry,label:value.type==='damage'?'지속 피해 유형':'피해 유형'});
      } else if(['resourceCosts','pulseResourceCosts'].includes(key) && Array.isArray(entry) && skill.slot!=='optional') {
        const active=entry.filter(cost=>Number(cost.value)!==0);
        if(entry.length<=1 && entry.every(cost=>['ST','MP'].includes(cost.resource))) result.push({kind:'cost',path:next,value:active[0]?.resource || 'none',amount:entry[0]?.value || 0,mode:entry[0]?.mode || 'fixed',label:key==='pulseResourceCosts'?'채널링 매회 소모':'자원 소모'});
      } else if(entry && typeof entry==='object')walk(entry,next);
    }
  }
  walk(skill);return result;
}
function renderSkillTypeFields(fields) {
 return fields.map((field,index)=>{
  const options=field.kind==='cost' ? [['none','없음'],['ST','ST'],['MP','MP']] : [['physical','물리'],['magic','마법'],...(field.value==='fixed'?[['fixed','고정 피해 (현재)']]:[])];
  return `<fieldset class="skill-type-field" data-type-path="${escapeHtml(JSON.stringify(field.path))}" data-type-kind="${field.kind}"><legend title="${escapeHtml(field.path.join('.'))}">${field.label}${fields.filter(f=>f.kind===field.kind).length>1 ? ` · ${index+1}` : ''}</legend><div class="skill-type-segments">${options.map(([value,label])=>`<label title="${value}"><input type="radio" name="skill-type-${index}" value="${value}" ${field.value===value?'checked':''} onchange="updateSkillCostSegment(this)"><span>${label}</span></label>`).join('')}</div>${field.kind==='cost'?`<label class="skill-cost-amount">소모값${field.mode==='maxPercent'?' (%)':''}<input type="number" min="0" step="any" value="${field.amount}" data-cost-amount ${field.value==='none'?'disabled':''}></label>`:''}</fieldset>`;
 }).join('');
}
function updateSkillCostSegment(input) {
 const field=input.closest('[data-type-kind="cost"]');if(!field)return;
 field.querySelector('[data-cost-amount]').disabled=input.value==='none';
}

function renderSkillNumberEditor(skill) {
  let panel=document.getElementById('skillNumberEditor');
  if(!panel) {panel=document.createElement('section');panel.id='skillNumberEditor';skillFormEl.prepend(panel);}
  skillModalEl.classList.add('skill-number-only');
  skillModalTitleEl.textContent=skill.name;
  const types=getSkillTypeFields(skill);
  const fields=getSkillNumberFields(skill).filter(field=>!types.some(type=>type.kind==='cost' && field.path.slice(0,-2).join('.')===type.path.join('.')));
  panel.innerHTML=`<p class="skill-number-help">설명·수치·피해 및 소모 유형을 수정할 수 있습니다. 대상·발동 방식은 유지됩니다.</p><label class="skill-number-description">스킬 설명<textarea id="skillNumberDescription" rows="4">${escapeHtml(skill.description || '')}</textarea></label>${types.length ? `<h5>유형 설정</h5><div class="skill-number-grid">${renderSkillTypeFields(types)}</div>` : ''}<h5>수치 요약</h5><div class="skill-number-grid">${fields.map(field=>`<label title="${escapeHtml(field.path.join('.'))}"><span>${escapeHtml(field.label)}</span><input type="number" step="${field.step ?? 'any'}" ${field.min!==null ? `min="${field.min}"` : ""} data-number-path="${escapeHtml(JSON.stringify(field.path))}" value="${field.value}" ${field.optional ? "" : "required"}></label>`).join('') || '<p>직접 수정할 수 있는 수치가 없습니다.</p>'}</div>`;
}

async function saveSkillNumberEditor(event) {
  event?.preventDefault?.();
  if(document.getElementById("skillSaveButton").disabled) return;
  const index=Number(skillEditIndexEl.value),previous=skillsJson[index];
  if(!previous || skillEditIndexEl.value==='') return;
  const changed=structuredClone(previous);
  for(const input of document.querySelectorAll('#skillNumberEditor [data-number-path]')) {
    if(input.value.trim()==="" && input.dataset.numberPath===JSON.stringify(["castTime"])) {changed.castTime=null;continue;}
    if(input.value.trim()==='' || !Number.isFinite(Number(input.value)) || !input.checkValidity()) {input.focus();alert('수치는 유효한 숫자로 입력해 주세요.');return;}
    const path=JSON.parse(input.dataset.numberPath);let target=changed;
    for(const key of path.slice(0,-1)) target=target[key];
    target[path.at(-1)]=Number(input.value);
  }
  for(const field of document.querySelectorAll('#skillNumberEditor [data-type-path]')) {
    const path=JSON.parse(field.dataset.typePath);let target=changed;
    for(const key of path.slice(0,-1))target=target[key];
    const key=path.at(-1),selected=field.querySelector('input[type=radio]:checked')?.value;
    if(field.dataset.typeKind==='damage') {
      if(!['physical','magic','fixed'].includes(selected))return;
      target[key]=selected;
    } else {
      if(!['none','ST','MP'].includes(selected))return;
      const amount=field.querySelector('[data-cost-amount]');
      if(selected!=='none' && (amount.value.trim()==='' || !amount.checkValidity())) {amount.focus();alert('소모값은 0 이상의 숫자로 입력해 주세요.');return;}
      target[key]=selected==='none' ? [] : [{...(target[key][0] ?? {mode:'fixed'}),resource:selected,value:Number(amount.value)}];
    }
  }
  changed.description=document.getElementById('skillNumberDescription').value.trim();
  if(!isSkillExecutable(changed)) {alert('실행할 수 없는 수치 조합입니다. 횟수·확률·주기 등을 확인해 주세요.');return;}
  const button=document.getElementById('skillSaveButton');button.disabled=true;
  skillsJson[index]=changed;
  invalidateSkillIdIndex();
  try {await saveSkillJson();renderSkillPage();renderItemPage();skillFormInitialState=captureSkillFormState();await closeSkillModal(true);}
  catch(error) {skillsJson[index]=previous;invalidateSkillIdIndex();logError('skill','스킬 수치 저장 실패',error);alert('저장하지 못했습니다. 입력값을 유지했습니다.');}
  finally {button.disabled=false;}
}
