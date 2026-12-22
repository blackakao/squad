// Preserve the complete skill definition; management edits only its prose and numbers.
const SKILL_NUMBER_LABELS = {cooldown:'재사용 (초)',castTime:'시전 (초)',duration:'지속 (초)',interval:'주기 (초)',stepCooldown:'연계 간격 (초)',value:'수치',area:'범위 (m)',fieldRadius:'영역 반경 (m)',rangeValue:'사정거리 (m)',uses:'횟수',maxStacks:'최대 중첩',count:'개수',limit:'최대 개수',chance:'발동 확률 (%)',coefficientPercent:'계수 보정 (%)',resourceCostPercent:'비용 보정 (%)',ultimateUsesAdd:'궁극기 추가 횟수',hpCeilingPercent:'HP 상한 (%)',threshold:'발동 기준',maxWeapons:'검 개수',attackPercent:'공격력 비율 (%)',magicPercent:'마력 비율 (%)',movementSpeedPercent:'이동속도 비율 (%)'};


Object.assign(SKILL_NUMBER_LABELS, {
 areaAdd:'범위 추가 (m)',areaPercent:'범위 보정 (%)',castTimePercent:'시전시간 보정 (%)',castTimeAdd:'시전시간 증감 (초)',rangeMultiplierPercent:'사거리 보정 (%)',fieldTimePercent:'영역 지속시간 보정 (%)',growthRecoveryPercent:'성장 회복량 보정 (%)',periodicDamagePercent:'주기 피해 보정 (%)',resourceDrainPercent:'자원 감소량 보정 (%)',consecutiveUses:'연속 사용 횟수',markMagicDamagePercent:'징표 마법 피해 보정 (%)',effectValuePercent:'효과 수치 보정 (%)',tortureFoodDamagePercent:'고문 추가 피해 보정 (%)',cooldownAdd:'재사용시간 증감 (초)',cooldownPercent:'재사용시간 보정 (%)',durationAdd:'지속시간 추가 (초)',resourceCostAdd:'자원 비용 증감',healCoefficientAdd:'회복 계수 추가',splashRadius:'추가 피해 반경 (m)',splashPercent:'추가 피해 비율 (%)',ultimateReuseSeconds:'궁극기 재사용 간격 (초)',channelDurationAdd:'채널링 지속시간 추가 (초)',channelIntervalAdd:'채널링 주기 증감 (초)',summonLimitAdd:'소환 한도 추가',summonCountAdd:'소환 개수 추가',targetHpBelow:'대상 HP 상한 (%)',targetHpAtLeast:'대상 HP 하한 (%)',fieldEffectDuration:'영역 효과 지속 (초)',fieldInterval:'영역 적용 주기 (초)',critical:'치명타 확률 (%)',penetration:'관통 (%)',maxTargets:'최대 대상 수',chainCount:'연쇄 횟수',distance:'이동 거리 (m)',hpPercent:'HP 비율 (%)',mpPercent:'MP 비율 (%)',stPercent:'ST 비율 (%)',delay:'대기시간 (초)',speedPercent:'이동속도 비율 (%)',bodyReceivedDamagePercent:'육신 받는 피해 (%)',returnHpPercent:'복귀 HP (%)',damagePercent:'피해 비율 (%)',healingPercent:'치유 비율 (%)',receivedHealingPercent:'받는 치유 비율 (%)',receivedDamagePercent:'받는 피해 비율 (%)',attackSpeed:'공격 간격 (초)',castSpeed:'시전시간 (초)',atk:'공격력',magic:'마력',defense:'방어력',resistance:'저항력',speed:'이동속도',attackRange:'사거리 (m)',maxHp:'최대 HP',maxMp:'최대 MP',maxSt:'최대 ST'
});

Object.assign(SKILL_NUMBER_LABELS, {
  castReceivedDamagePercent:'시전 중 받는 피해 (%)',
  rangeMultiplier:'주무기 사거리 비율 (%)',
  temporaryReviveCastTimePercent:'임시 부활 시전시간 (%)',
  runeAdvanceSeconds:'룬 진행 시간 (초)',
  minimum:'최소 피해 비율 (%)',
  pathWidth:'경로 폭 (칸)',
  periodicCopies:'지속 피해 복제 수',
  ownerReceivedDamagePercent:'소환자 받는 피해 (%)',
  chainRange:'연쇄 사거리 (칸)',
  moveSpeed:'이동 속도',
  fieldWidth:'영역 너비 (칸)',
  fieldDistance:'영역 거리 (칸)',
  stackAmount:'1회 중첩량',
  echoHealPercent:'추가타 회복률 (%)',
  guardHits:'방어 횟수',
  nextCastTimePercent:'다음 시전시간 (%)',
  nextResourceCostPercent:'다음 자원 비용 (%)',
  nextCooldownPercent:'다음 재사용 시간 (%)',
  reflectPercent:'반사 비율 (%)',
  proxyPercent:'대신 받는 피해 (%)',
  proxyPriority:'피해 대리 우선순위',
  hitThreshold:'필요 적중 횟수',
  movementStCostPercent:'이동 기력 소모 (%)',
  minRange:'최소 사거리 (칸)',
  targetCooldown:'대상별 재사용 시간 (초)',
  percent:'적용 비율 (%)',
  alternatingDamagePercent:'교대 피해 비율 (%)',
  rollbackPercent:'되돌림 비율 (%)',
  range:'사거리 (칸)',
  curseMultiplier:'저주 배율',
  healingCurseDuration:'치유 저주 지속시간 (초)',
  hp:'체력',
  mp:'마나',
  st:'기력',
  commandHealRadius:'명령 회복 반경 (칸)',
  commandHealPercent:'명령 회복률 (%)',
  minStacks:'최소 중첩',
  window:'판정 시간 (초)',
  attackerResistanceAdd:'공격자당 저항력 증감',
  storedDamagePercent:'피해 저장 비율 (%)',
  shareCasterDefensePercent:'시전자 방어력 공유 (%)',
  effectDurationAdd:'효과 지속시간 추가 (초)',
  finalAttackPercent:'최종 공격력 (%)',
  attackAdd:'공격력 추가',
  radius:'반경 (칸)',
  limitAdd:'한도 추가',
  movementBasePercent:'기본 이동 비율 (%)',
  attackIntervalAdd:'공격 간격 증감 (초)',
  hpAdd:'체력 추가',
  focusAttackPercent:'집중 공격 비율 (%)',
  atkAdd:'공격력 증가',
  growthPercent:'주기당 증가율 (%)',
  movementTriggerDistance:'발동 이동 거리 (칸)',
  movementTriggerDuration:'이동 발동 효과 지속시간 (초)',
  ownedDebuffDamagePercent:'자신의 약화 효과당 피해 (%)',
  stationaryTargetBonusPercent:'정지 대상 추가 피해 (%)',
  protectOwnerPercent:'소환자 피해 대신 받기 (%)',
  protectOwnerPriority:'소환자 보호 우선순위',
  damageReduction:'피해 감소량',
  expiryBarrierMagicPercent:'만료 보호막 마력 계수 (%)',
  countAdd:'개수 추가',
  summonExpiryRefundPercent:'소환 만료 환급률 (%)',
  bodySizePercent:'몸 크기 (%)',
  initialTargetHpBelow:'최초 대상 체력 상한 (%)',
  coefficientSelfHpBelow:'계수 변경 시 자신의 체력 상한 (%)',
  damageMultiplierPercent:'피해 배율 (%)',
  step:'거리 구간 (칸)',
  radialKnockback:'방사형 넉백 거리 (칸)',
  dispelLimit:'해제 개수 한도',
  bowlingPercent:'충돌 피해 계수 (%)',
  multiplier:'배율',
  hpPerSecond:'초당 체력',
  fieldMovementStCostCenter:'영역 중심 이동 기력 소모',
  fieldMovementStCostFalloff:'거리당 이동 기력 소모 감소량',
  fieldMovementStCostMinimum:'최소 이동 기력 소모',
  heal:'회복량',
  cloth:'천 갑옷',
  leather:'가죽 갑옷',
  chain:'사슬 갑옷',
  plate:'판금 갑옷',
  stateDurationExtension:'상태 지속시간 연장 (초)',
  movingFieldSpeedPercent:'영역 이동속도 (%)',
  distanceFalloffMinimum:'거리 감쇠 하한 (%)',
  fieldSelfHpCostPercent:'영역 체력 비용 (%)',
  aloneRadius:'고립 판정 반경 (칸)',
  aloneLossDamagePercent:'고립 해제 피해 (%)',
  selfHpAtMost:'자신의 체력 상한 (%)',
  runeCount:'룬 개수',
  repeatInterval:'반복 주기 (초)',
  noDamageSeconds:'피해를 받지 않은 시간 (초)',
  fieldStoreHpPercent:'영역 저장 체력 (%)',
  fieldRadiusAdd:'영역 반경 추가 (칸)',
  perNStacks:'적용 중첩 단위',
  nearbyEnemyRadius:'주변 적 판정 반경 (칸)',
  revivalDelayAdd:'부활 지연 증감 (초)',
  seconds:'시간 (초)',
  knockbackDistanceAdd:'넉백 추가 거리 (칸)',
  transformDamageMinRange:'변신 피해 최소 거리 (칸)',
  transformDamagePercent:'변신 피해 비율 (%)',
  transformHealPercent:'변신 회복 비율 (%)',
  stMultiplier:'기력 배율',
  maxUses:'최대 사용 횟수',
  castRangeAdd:'시전 사거리 추가 (칸)',
  repeatIntervalAdd:'반복 주기 증감 (초)',
  summonCostAdd:'소환 비용 증감',
  instantCastHpPerTenth:'즉시 시전 0.1초당 체력 비용',
  channelReceivedDamagePercent:'집중 중 받는 피해 (%)',
  every:'발동 주기 (회)',
  basicAttackEvery:'기본 공격 발동 주기 (회)',
  maxTargetsAdd:'최대 대상 수 추가',
  guardHpAdd:'방어 체력 추가',
  defenseIgnoreFlat:'방어력 무시량',
  reviveHpPercent:'부활 체력 (%)',
  reviveMpPercent:'부활 마나 (%)',
  reviveStPercent:'부활 기력 (%)',
  reviveInvulnerable:'부활 무적 시간 (초)',
  barrierBreakRecreatePercent:'파괴 후 보호막 재생 (%)',
  temporaryReviveDuration:'임시 부활 지속시간 (초)',
  targetCooldownAdd:'대상 재사용 시간 증감 (초)',
  temporaryReviveAttackRatePercent:'임시 부활 공격속도 (%)',
  bonusPercent:'추가 비율 (%)',
  markHealingLinkPercent:'징표 치유 연동률 (%)',
  basicAttackMpGain:'기본 공격 마나 회복량',
  fixedAttackInterval:'고정 공격 간격 (초)',
  immunityUsesAdd:'피해 무시 횟수 추가',
  basicPercent:'기본 공격 계수 (%)',
  attackMpCost:'공격 마나 비용',
  weaponReserveCount:'대기 무기 수',
  weaponHitHeal:'무기 적중 회복량',
  weaponHitFixedDamage:'무기 적중 고정 피해',
  extraControlledWeapons:'추가 제어 무기 수',
  delayedRepeatDelay:'재발동 대기시간 (초)',
  delayedRepeatDuration:'재발동 지속시간 (초)',
  requiredWeaponCount:'필요 무기 수',
  exhaustionBonusPercent:'탈진 추가 효과 (%)',
  moveMeters:'이동 거리 (칸)',
  cost:'소모량',
  gain:'획득량',
  healDamagePercent:'피해 대비 회복률 (%)',
  periodicMpTransfer:'주기당 마나 이전량',
  damageHealPercent:'피해 회복률 (%)',
  fieldTickHpCost:'영역 주기당 체력 비용',
  maxStacksAdd:'최대 중첩 추가',
  initialStacks:'초기 중첩',
  inheritStatPercent:'능력치 계승률 (%)',
  basicAttackDamagePercent:'기본 공격 피해 (%)',
  stRecover:'기력 회복량',
  hpRecoverPercent:'체력 회복률 (%)',
  areaCountOverride:'범위 인원 지정',
  recognizedTargetMp:'대상 마나 판정값',
  tortureAttackGrowth:'고문 공격력 증가량',
  advancePerSecond:'초당 진행량',
  runeCountAdd:'룬 개수 추가',
  unifiedRuneIntervalReduction:'통합 룬 주기 단축 (초)',
  costReduction:'비용 감소량',
  cooldownReduction:'재사용 시간 단축 (초)',
  basicAttackBonusPercent:'기본 공격 추가 피해 (%)',
  fieldDamageStorePercent:'영역 피해 저장률 (%)',
  castPercent:'시전시간 (%)',
  firstExhaustionPercent:'최초 탈진 비율 (%)',
  moveCap:'이동 상한',
  attackDiscount:'공격 비용 할인량',
  reflectDamagePercent:'반사 피해 비율 (%)',
  growthInterval:'성장 주기 (초)',
  growthValue:'성장량',
  breakDamagePercent:'해제 피해 기준 (%)',
  damageTakenPercent:'받는 피해 (%)',
  moveCapPercent:'이동 상한 (%)'
});

// Keep generated placeholders out of the summary, not the configured values.
function isSkillNumberRelevant(key,value,path,parent) {
  switch (key) {
    case 'remainingTicks': case 'nextPeriodicTick': return false;
    case 'rangeMultiplier': return value.rangeMode==='mainWeapon' && value.target!=='self';
    case 'rangeValue': return value.rangeMode==='custom';
    case 'castReceivedDamagePercent': return value.castTime!==0 || value[key]!==100;
    case 'receivedDamagePercent': return value[key]!==100 || ['channel','transform','damageStorage','puppetRule','ruleOverride'].includes(path.at(-1));
    case 'temporaryReviveCastTimePercent': return value.temporaryReviveDuration>0 || value[key]!==100;
    case 'runeAdvanceSeconds': return value.type==='advance_runes' || value[key]!==1;
    case 'pathWidth': return value.summonCommand==='relocate' || value[key]!==1;
    case 'periodicCopies': return value.effect?.periodic?.type==='damage' || value[key]!==1;
    case 'ownerReceivedDamagePercent': return value[key]!==100 || value.type==='summon_entity';
    case 'chainRange': return value.chainCount>0 || value[key]!==3;
    case 'moveSpeed': return value.moveType==='Dash' && value.type==='move' || value[key]!==1;
    case 'fieldWidth': return value.type==='create_field' && value.fieldShape==='line';
    case 'fieldDistance': return value.type==='create_field' && value.fieldEffect==='move';
    case 'stackAmount': case 'maxStacks': return value.stackMode==='stack' || value[key]!==1;
    case 'echoHealPercent': return value.mode==='basic_echo';
    case 'guardHits': return value.mode==='attached_guard';
    case 'nextCastTimePercent': case 'nextResourceCostPercent': case 'nextCooldownPercent': return value.mode==='next_skill_modifier';
    case 'reflectPercent': return value.mode==='damage_reflect';
    case 'proxyPercent': case 'proxyPriority': return value.mode==='damage_proxy';
    case 'hitThreshold': case 'movementSpeedPercent': case 'movementStCostPercent': return parent?.type==='add_state' || value[key] !== (key==='hitThreshold'?1:100);
    case 'fieldMovementStCostMinimum': return value.fieldMovementStCostCenter>0;
    case 'targetHpBelow': return value[key]!==100 || value.targetHpStrict;
    default: return true;
  }
}

function getSkillNumberFields(skill) {
  const fields=[];
  const modifierDefaults=normalizeSelectionModifier({});
  // Preserve intentionally neutralized values without displaying every unused default.
  const edited=new Set(skill.editedNumberPaths ?? []);
  for (const [key,[fallback,label,min=0,step='any',max]] of Object.entries(SKILL_TUNING[skill.id] ?? {})) {
    fields.push({path:['tuning',key],value:skill.tuning?.[key] ?? fallback,label,min,step,max});
  }
  function visit(value,path=[],trail=[],parent=null) {
    if (!value || typeof value!=='object') return;
    for (const [key,number] of Object.entries(value)) {
      const next=[...path,key];
      const pinned=edited.has(next.join('.'));
      // Normalization inserts neutral modifiers (100%, one use, etc.). They are not skill effects.
      if(!pinned && (path.at(-1)==='selectionModifier' || path.at(-2)==='skillModifiers') && typeof number==='number' && number===modifierDefaults[key]) continue;
      if(skill.slot==='optional' && (path.length===0 && ['cooldown','castTime'].includes(key) || path.length===0 && ['resourceCosts','channel'].includes(key))) continue;
      if(key==='editedNumberPaths' || key==='tuning' || key==='distanceFalloff' && !(number?.step>0) && !edited.has(next.join('.')+'.step')) continue;
      if(key==='channel' && !(value.channel?.duration>0) && !edited.has(next.join('.')+'.duration')) continue;
      if(key==='value' && path.at(-1)==='periodic' && value.coefficient) continue;
      if(['fieldEffectDuration','fieldInterval'].includes(key) && value.type!=='create_field') continue;
      if(key==='coefficients' && ['add_buff','add_state'].includes(value.type) && (value.effect?.mode!=='barrier' || value.effect.barrierMode!=='coefficient')) continue;
      if (typeof number==='number' && Number.isFinite(number)) {
        if (key==='value' && path.at(-1)==='effect' && (parent?.type==='add_state' || value.mode==='barrier' && value.barrierMode==='coefficient' || ['damage_immunity','immunity','damage_proxy','next_skill_modifier','damage_reflect','attached_guard','stealth','disguise','melee_reaction','periodic'].includes(value.mode))) continue;
        const essential=pinned || path.length===0 && ['cooldown','castTime'].includes(key) || key==='value' && (path.includes('coefficients') || path.includes('resourceCosts') || path.includes('pulseResourceCosts')) || key==='stepCooldown';
        const modifier=path.at(-1)==='selectionModifier' || path.at(-2)==='skillModifiers';
        if (!essential && !modifier && !isSkillNumberRelevant(key,value,path,parent)) continue;
        if (!essential && !modifier && number===0 && !(
          key==='value' && (value.stat || value.field || value.type==='fixed') ||
          key==='duration' && ['add_buff','add_state','transform','create_field'].includes(value.type) ||
          key==='uses' && value.mode==='damage_immunity' ||
          ['rangeMultiplier','castReceivedDamagePercent','receivedDamagePercent','movementSpeedPercent','movementStCostPercent'].includes(key)
        )) continue;
        const modeLabel=({received_damage_percent:'받는 피해 (%)',received_healing_percent:'받는 치유량 (%)',attack_rate_percent:'공격속도 증감 (%)',cast_time_flat:'시전시간 증감 (초)',cast_time_percent:'시전시간 증감 (%)',priority_attack_damage:'최우선 피해 공격력 배율',barrier:value.barrierMode==='fixed' ? '보호막 흡수량' : '최대 체력 대비 보호막 (%)',basic_echo:'추가타 피해 (%)',damage_recovery:'피해 회복률 (%)',hp_floor:'최소 체력',damage_pool:'저장 피해 (%)'})[value.mode];
        const leaf=key==='value' && value.type==='fixed' ? '고정량' : key==='step' && path.at(-1)==='reload' ? '시전시간 누적 단축 (초)' : key==='value' && modeLabel ? modeLabel : key==='value' ? (value.resource ? `${getResourceLabel(value.resource)} ${value.mode==='maxPercent' ? '최대값 비용 (%)' : '소모/회복'}` : value.field ? `${COEFFICIENT_FIELD_LABELS?.[value.field] ?? '능력치'} ${value.calc==='percent' ? '계수 (%)' : '수치'}` : value.stat ? `${BUFF_STAT_LABELS[value.stat] ?? '능력치'} ${value.mode==='percent' ? '(%)' : ''}` : '수치') : SKILL_NUMBER_LABELS[key] ?? '추가 수치';
        fields.push({step:['uses','count','limit','maxStacks','ultimateUsesAdd','maxWeapons'].includes(key) ? 1 : 'any',min:['cooldown','duration','castTime','stepCooldown','interval','uses','count','limit','maxStacks','chance'].includes(key) ? 0 : null,path:next,label:[...trail,leaf].filter(Boolean).join(' · '),value:number});
      } else if (number && typeof number==='object') {
        const group=Array.isArray(value) ? ((/[가-힣]/.test(number.name || number.effect?.name || '') ? number.name || number.effect?.name : number.effect?.state && STATE_LABELS[number.effect.state] ? STATE_LABELS[number.effect.state] : `${Number(key)+1}번째`)) : ({actions:'효과',resourceCosts:'자원',coefficients:'계수',combo:'연계',stages:'단계',channel:'채널링',selectionModifier:'선택 스킬',passiveTrigger:'패시브',transform:'상태 전환',periodic:'지속 효과',counterActions:'반격',additionalActions:'추가 효과',distanceFalloff:'거리 감쇠',armorMultipliers:'방어구별 피해 배율',distanceByArmor:'방어구별 이동 거리',passiveStatEffects:'상시 능력치',stackBonuses:'중첩 보너스',auraActions:'오라 효과',pulseResourceCosts:'집중 주기별 비용',resourceDrains:'자원 감소',damageStorage:'피해 저장',weaponControl:'무기 제어',specialEquipment:'특수 장비',choice:'선택',options:'선택지',ruleOverride:'규칙 변경',basicAttackCycle:'기본 공격 강화',revival:'부활',lethalTransformation:'치명상 변신'}[key] || '');
        visit(number,next,[...trail,group].filter(Boolean),value);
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
  const options=field.kind==='cost' ? [['none','없음'],['ST','기력 (ST)'],['MP','마나 (MP)']] : [['physical','물리'],['magic','마법'],...(field.value==='fixed'?[['fixed','고정 피해 (현재)']]:[])];
  return `<fieldset class="skill-type-field" data-type-path="${escapeHtml(JSON.stringify(field.path))}" data-type-kind="${field.kind}"><legend title="${escapeHtml(field.label)}">${field.label}${fields.filter(f=>f.kind===field.kind).length>1 ? ` · ${index+1}` : ''}</legend><div class="skill-type-segments">${options.map(([value,label])=>`<label title="${label}"><input type="radio" name="skill-type-${index}" value="${value}" ${field.value===value?'checked':''} onchange="updateSkillCostSegment(this)"><span>${label}</span></label>`).join('')}</div>${field.kind==='cost'?`<label class="skill-cost-amount">소모값${field.mode==='maxPercent'?' (%)':''}<input type="number" min="0" step="any" value="${field.amount}" data-cost-amount ${field.value==='none'?'disabled':''}></label>`:''}</fieldset>`;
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
  panel.innerHTML=`<p class="skill-number-help">설명·수치·피해 및 소모 유형을 수정할 수 있습니다. 대상·발동 방식은 유지됩니다.</p><label class="skill-number-description">스킬 설명<textarea id="skillNumberDescription" rows="4">${escapeHtml(skill.description || '')}</textarea></label>${types.length ? `<h5>유형 설정</h5><div class="skill-number-grid">${renderSkillTypeFields(types)}</div>` : ''}<h5>수치 요약</h5><div class="skill-number-grid">${fields.map(field=>`<label title="${escapeHtml(field.label)}"><span>${escapeHtml(field.label)}</span><input type="number" step="${field.step ?? 'any'}" ${field.min!==null ? `min="${field.min}"` : ""} ${field.max!=null ? `max="${field.max}"` : ""} data-number-path="${escapeHtml(JSON.stringify(field.path))}" value="${field.value}" ${field.optional ? "" : "required"}></label>`).join('') || '<p>직접 수정할 수 있는 수치가 없습니다.</p>'}</div>`;
}

async function saveSkillNumberEditor(event) {
  event?.preventDefault?.();
  if(document.getElementById("skillSaveButton").disabled) return;
  const index=Number(skillEditIndexEl.value),previous=skillsJson[index];
  if(!previous || skillEditIndexEl.value==='') return;
  const changed={...structuredClone(previous),...normalizeSkillTuning(previous)};
  for(const input of document.querySelectorAll('#skillNumberEditor [data-number-path]')) {
    if(input.value.trim()==="" && input.dataset.numberPath===JSON.stringify(["castTime"])) {changed.castTime=null;continue;}
    if(input.value.trim()==='' || !Number.isFinite(Number(input.value)) || !input.checkValidity()) {input.focus();alert('수치는 유효한 숫자로 입력해 주세요.');return;}
    const path=JSON.parse(input.dataset.numberPath);let target=changed;
    for(const key of path.slice(0,-1)) target=target[key];
    const key=path.at(-1),amount=Number(input.value);
    if (path[0]!=='tuning' && target[key]!==amount) {
      const paths=new Set(changed.editedNumberPaths ?? []);
      paths.add(path.join('.'));
      changed.editedNumberPaths=[...paths];
    }
    target[key]=amount;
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
  if(!isSkillExecutable(changed) && !(previous.internal && !isSkillExecutable(previous))) {alert('실행할 수 없는 수치 조합입니다. 횟수·확률·주기 등을 확인해 주세요.');return;}
  const button=document.getElementById('skillSaveButton');button.disabled=true;
  skillsJson[index]=changed;
  invalidateSkillIdIndex();
  try {await saveSkillJson();renderSkillPage();renderItemPage();skillFormInitialState=captureSkillFormState();await closeSkillModal(true);}
  catch(error) {skillsJson[index]=previous;invalidateSkillIdIndex();logError('skill','스킬 수치 저장 실패',error);alert('저장하지 못했습니다. 입력값을 유지했습니다.');}
  finally {button.disabled=false;}
}
