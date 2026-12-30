// Browser battle presentation. Loaded after ui.js.
function renderBattleWeaponStacks(unit) {
  const weapons = unit?.weaponAttacks ?? [];
  return weapons.map(weapon => {
    const id = weapon.attackSkillId;
    const skill = getSkillById(id);
    // Match prepareWeaponCycle: cycle settings now live in the skill data.
    const cycle = skill?.tuning;
    if (!cycle?.every) return "";
    const shield = isShieldGuard(id);
    const guard = shield && unit.activeEffects?.find(effect => effect.id === "weapon_shield_guard" && effect.remainingTicks > 0);
    const angle = guard ? Math.min(360, 360 * guard.remainingTicks / guard.initialDurationTicks) : 0;
    const state = guard ? `가드 중 · 남은 ${(guard.remainingTicks / BASE_ATTACK_COOLDOWN).toFixed(1)}초 · ${guard.usesRemaining}회\n` : "";
    // Single attacks omit _weaponSlot; independent attacks count per slot.
    const key = shield ? "shieldHits" : id + ":" + (weapons.length > 1 ? weapon.slot : "single");
    const count = unit.basicAttackCounts?.[key] ?? 0;
    const icon = safeCategoryIcon(skill?.icon);
    const name = weapon.name || skill?.name || id;
    const tooltip = escapeHtml(`${state}${name} · ${shield ? "직접 피격 " : ""}스택 ${count}/${cycle.every} · ${cycle.every - count}회 후 발동\n${skill?.description || ""}`.trim());
    return `<span class="battle-skill-tooltip" data-status-key="weapon:${escapeHtml(weapon.slot)}" data-tooltip="${tooltip}" tabindex="0" aria-label="${tooltip}">
      <span class="battle-skill-icon" aria-hidden="true">
        ${icon ? `<img src="${escapeHtml(icon)}" alt="">` : `<span class="battle-skill-placeholder">${escapeHtml(weapon.weaponCategory ? getWeaponCategory(weapon.weaponCategory)?.label || name : name)}</span>`}
        ${guard ? `<span class="battle-skill-cooldown" style="--cooldown-angle:${angle}deg"></span><span class="battle-guard-label">가드</span>` : ""}
        <span class="battle-skill-count">${count}/${cycle.every}</span>
      </span>
    </span>`;
  }).join("");
}

function renderBattleSkillRow(unit) {
  if (typeof getSkillById !== "function") return "";
  const transform = (unit?.activeEffects ?? []).find(effect => effect.kind === "transform");
  const ids = [...(transform?.skillIds?.length ? transform.skillIds : unit?.skillIds ?? []),...(unit?.companionFusion?.beast.skillIds ?? [])];
  const candidates = [
    ...(Array.isArray(ids) ? ids.map(getSkillById).filter(Boolean).map(skill=>{const form=getFormSkill(unit,skill);return form.copyChoice ? getRuntimeSelectionSkill(unit,form) : form;}) : []),
    ...(Array.isArray(unit?.runtimeCopiedSkills) ? unit.runtimeCopiedSkills : [])
  ].filter(skill => skill && !isDefaultSkill(skill.id) && ["passive", "active", "ultimate"].includes(skill.slot) && (!skill.robotMode || (typeof getRobotModeId === "function" && skill.robotMode===getRobotModeId(unit))));
  const uniqueSkills = candidates.filter((skill, index) => candidates.findIndex(candidate => candidate.id === skill.id) === index);
  // Presentation only: one passive, three actives, then one ultimate.
  // Keep equipped order within each category; optional/choice skills stay active in combat.
  const skills = [
    ...uniqueSkills.filter(skill => skill.slot === "passive" && !isUltimateSkill(skill)).slice(0, 1),
    ...uniqueSkills.filter(skill => skill.slot === "active" && !isUltimateSkill(skill)).slice(0, 3),
    ...uniqueSkills.filter(isUltimateSkill).slice(0, 1)
  ];
  const weaponStacks = renderBattleWeaponStacks(unit);
  if (!skills.length && !weaponStacks) return "";
  return `<div class="battle-skill-row" aria-label="${escapeHtml(unit.name)} 무기 및 장착 스킬">${weaponStacks}${skills.map(skill => {
    let remaining = Math.max(0, Number(unit.skillCooldowns?.[skill.id]) || 0);
    let total = Math.max(remaining, Number(unit.skillCooldownTotals?.[skill.id]) || 0);
    if (skill.basicAttackSkillId && getBasicAttackReplacement(unit)?.id === skill.basicAttackSkillId) {
      total = getAttackCooldown(unit);
      const casting = unit.pendingAction?.type === "attack" && unit.pendingAction.skill?.id === skill.basicAttackSkillId && unit.castTimer > 0;
      remaining = Math.max(0, casting ? total - ((unit.castDuration || 0) - unit.castTimer) : Number(unit.attackCooldown) || 0);
      total = Math.max(total, remaining);
    }
    const angle = total > 0 ? Math.max(0, Math.min(360, remaining / total * 360)) : 0;
    const seconds = remaining > 0 ? Math.ceil(remaining / BASE_ATTACK_COOLDOWN * 10) / 10 : 0;
    const icon = recordImagePath(skill.icon);
    const effortResource=skill.id === "skill_class_guardian_endurance" ? unit.customResources?.effort_magic : null;
    const storage=unit.damageStorage?.skillId === skill.id ? unit.damageStorage : null;
    const effortText=storage ? ` · 저장 피해 ${Math.round(storage.amount*10)/10} · ${storage.phase === "ready" ? "일격 준비" : `${Math.ceil(storage.remainingTicks/BASE_ATTACK_COOLDOWN*10)/10}초`}` : effortResource ? ` · 노력[마법] ${Math.round((Number(effortResource.current) || 0)*10)/10}` : "";
    const combo=typeof normalizeSkillCombo === "function" ? normalizeSkillCombo(skill.combo) : null;
    const comboIndex=combo ? Math.max(0,Math.min(combo.stages.length-1,Math.floor(Number(unit.skillComboStages?.[skill.id]) || 0))) : 0;
    const comboText=combo ? ` · ${combo.stages[comboIndex].name} (${comboIndex+1}/${combo.stages.length})` : "";
    const conversion=skill.passiveConversions?.stat;
    const conversionState=unit.passiveStatConversionState;
    const convertedAttack=conversion?.target === "atk" && conversionState?.source === conversion.source && conversionState?.target === conversion.target
      ? Math.max(0,(Number(conversionState.sourceValue) || 0)*(Number(conversion.percent) || 0)/100) : null;
    const conversionText=convertedAttack == null ? "" : `\n추가된 공격력: ${Math.round(convertedAttack*10)/10}`;
    const weaponCount=skill.weaponControl ? getAvailableControlledWeapons(unit).length : null;
    const weaponText=weaponCount == null ? "" : ` · 공격 가능한 검 ${weaponCount}자루`;
    const activationText=skill.lethalActivation ? ` · 전투 ${ULTIMATE_UNLOCK_SECONDS}초 이후 치명 피해 시 자동 시전` : "";
    const ultimate=isUltimateSkill(skill);
    const ultimateLimit=ultimate ? getUltimateUseLimit(unit,skill) : 1;
    const ultimateRemaining=Math.max(0,ultimateLimit-(unit.skillUseCounts?.[skill.id] || 0));
    const spent=ultimate && ultimateRemaining===0 && !(skill.killChain && isKillChainOpen(unit,skill));
    const ultimateText=spent ? " · 궁극기 사용 완료" : ultimateLimit>1 ? ` · 남은 사용 ${ultimateRemaining}/${ultimateLimit}` : "";
    const reload=getReloadCastInfo(unit,skill);
    const reloadText=reload ? ` · 장전 ${unit.reloadCharges?.[skill.id] ?? 0}초 · 다음 시전 ${reload.seconds.toFixed(1)}초${reload.free ? " · MP 무료" : reload.bonus ? " · 추가 즉시시전" : ""}` : "";
    const chainText=skill.killChain ? isKillChainOpen(unit,skill) ? ` · 재처형 ${Math.ceil((unit.killChainWindows.get(skill.id)-combatEventTick)/BASE_ATTACK_COOLDOWN*10)/10}초 · HP 제한 없음` : (unit.skillUseCounts?.[skill.id] || 0)>0 ? " · 재사용 종료" : ` · 대상 HP ${skill.killChain.initialTargetHpBelow}% 미만` : "";
    const tooltip = `${skill.name}${chainText}${ultimateText}${reloadText}${conversionText}${comboText}${effortText}${weaponText}${activationText}${remaining > 0 ? ` · ${seconds}초` : ""}`;
    return `<span class="battle-skill-tooltip" data-status-key="skill:${escapeHtml(skill.id)}" data-tooltip="${escapeHtml(tooltip)}" tabindex="0" aria-label="${escapeHtml(tooltip)}">
      <span class="battle-skill-icon" aria-hidden="true">
        ${icon ? `<img src="${escapeHtml(icon)}" alt="" onerror="this.hidden=true">` : `<span class="battle-skill-placeholder">${escapeHtml(String(skill.name).slice(0, 1))}</span>`}
        ${spent ? '<span class="battle-skill-cooldown" style="background:rgba(0,0,0,.8)"></span>' :
          remaining > 0 ? `<span class="battle-skill-cooldown" style="--cooldown-angle:${angle}deg"></span><span class="battle-skill-time">${seconds}</span>` : ""}
        ${ultimateLimit>1 ? `<span class="battle-skill-count">${ultimateRemaining}</span>` : ""}
        ${weaponCount == null ? "" : `<span class="battle-skill-count">${weaponCount}</span>`}
      </span>
    </span>`;
  }).join("")}</div>`;
}

let battleSkillTooltipEl = null;
let battleSkillTooltipTarget = null;

function hideBattleSkillTooltip() {
  battleSkillTooltipTarget = null;
  if (battleSkillTooltipEl) battleSkillTooltipEl.hidden = true;
}

function showBattleSkillTooltip(target, clientX, clientY) {
  const label = target?.dataset?.tooltip;
  if (!label) return hideBattleSkillTooltip();
  battleSkillTooltipTarget = target;
  if (!battleSkillTooltipEl) {
    battleSkillTooltipEl = document.createElement("div");
    battleSkillTooltipEl.className = "battle-skill-floating-tooltip";
    battleSkillTooltipEl.setAttribute("role", "tooltip");
    document.body.appendChild(battleSkillTooltipEl);
  }
  battleSkillTooltipEl.textContent = label;
  battleSkillTooltipEl.hidden = false;
  const gap = 10;
  const bounds = battleSkillTooltipEl.getBoundingClientRect();
  battleSkillTooltipEl.style.left = `${Math.max(gap, Math.min(window.innerWidth - bounds.width - gap, clientX + gap))}px`;
  battleSkillTooltipEl.style.top = `${Math.max(gap, Math.min(window.innerHeight - bounds.height - gap, clientY + gap))}px`;
}

document.addEventListener("pointermove", event => {
  const target = event.target.closest?.(".battle-skill-tooltip");
  if (target) showBattleSkillTooltip(target, event.clientX, event.clientY);
  else hideBattleSkillTooltip();
});
document.addEventListener("pointerleave", hideBattleSkillTooltip);
document.addEventListener("focusin", event => {
  const target = event.target.closest?.(".battle-skill-tooltip");
  if (!target) return;
  const bounds = target.getBoundingClientRect();
  showBattleSkillTooltip(target, bounds.right, bounds.top);
});
document.addEventListener("focusout", event => {
  if (event.target.closest?.(".battle-skill-tooltip")) hideBattleSkillTooltip();
});

// Presentation-only classification; summon lifetimes and combat rules stay independent.
const MAIN_SUMMON_STATUS_ENTITY_IDS = new Set([
  'knight_magic_horse',
  'star_companion', 'legacy_4ac380c5973655c4', 'puppet_doll',
  'demon_brute'
]);

const battleStatusUnitKeys = new WeakMap();
let nextBattleStatusUnitKey = 0;
function getBattleStatusUnitKey(unit) {
  if (!battleStatusUnitKeys.has(unit)) battleStatusUnitKeys.set(unit, ++nextBattleStatusUnitKey);
  return battleStatusUnitKeys.get(unit);
}

function renderStatus(units, colorResolver, summonRows = false) {
  return units.filter(unit => summonRows ? unit.isSummon : !unit.isSummon).map(unit => {
    const companions = summonRows ? [] : units.filter(summon => summon.isSummon && !summon.removed && !summon.fusedInto
      && (summon.owner ?? summon.summoner) === unit && ((battleEntitySnapshot ?? entitiesJson).find(entity => entity.entityId === summon.entityId)?.mainSummon ?? MAIN_SUMMON_STATUS_ENTITY_IDS.has(summon.entityId)));
    const hpRatio = Math.max(0, (unit.hp / unit.maxHp) * 100);
    const hpText = `${Math.floor(unit.hp)} / ${unit.maxHp}`;
    const maxMp = Math.max(0, Number(unit.maxMp ?? DEFAULT_RESOURCE_VALUE));
    const mp = Math.max(0, Number(unit.mp ?? maxMp));
    const mpRatio = maxMp > 0 ? Math.max(0, Math.min(100, (mp / maxMp) * 100)) : 0;
    const mpText = `${Math.floor(mp)} / ${maxMp}`;
    const maxSt = Math.max(0, Number(unit.maxSt ?? DEFAULT_RESOURCE_VALUE));
    const st = Math.max(0, Number(unit.st ?? maxSt));
    const stRatio = maxSt > 0 ? Math.max(0, Math.min(100, (st / maxSt) * 100)) : 0;
    const stText = `${Math.floor(st)} / ${maxSt}`;
    const bp = getUnitBarrierValue(unit);
    const maxBp = Math.max(bp, getUnitBarrierMax(unit));
    const bpRatio = maxBp > 0 ? Math.max(0, Math.min(100, (bp / maxBp) * 100)) : 0;
    const bpText = maxBp > 0 ? `${Math.floor(bp)} / ${maxBp}` : `${Math.floor(bp)}`;
    const isChanneling = Boolean(unit.channelAction);
    const castDuration = Math.max(0, Number(isChanneling ? unit.channelDuration : unit.castDuration ?? 0));
    const castTimer = Math.max(0, Number(isChanneling ? unit.channelTimer : unit.castTimer ?? 0));
    const isCasting = castDuration > 0 && castTimer > 0;
    const castRatio = isCasting ? Math.max(0, Math.min(100, ((castDuration - castTimer) / castDuration) * 100)) : 0;
    const castRemainingText = isCasting ? `${(castTimer / BASE_ATTACK_COOLDOWN).toFixed(1)}초` : "-";
    const waitingTicks = Math.max(0, Number(unit.entryTicks || unit.reviveTicks) || 0);
    const waitingLabel = unit.isReserve ? "예비대 대기" : unit.entryTicks > 0 ? "진입 대기" : unit.reviveTicks > 0 ? "부활 대기" : "";
    const castText = unit.isReserve ? waitingLabel : waitingLabel ? `${waitingLabel} ${(waitingTicks / BASE_ATTACK_COOLDOWN).toFixed(1)}초` : isCasting ? `${isChanneling ? "채널링 중" : "시전 중"} ${castRemainingText}` : "시전 대기";
    const exhaustedText = unit.exhausted ? " · 지침" : "";
    const defeatStateText=isBattleDefeatState(unit) ? " · 패배 판정을 받는 상태" : "";
    const formText=(typeof getRobotStatusLabel === "function" && getRobotStatusLabel(unit)) || getLifeCycleFormLabel(unit);
    const dpsText = `DPS ${getUnitDps(unit).toFixed(1)}`;
    const reviveProtectionText = unit.reviveInvulnerableTicks > 0 ? ` · 부활 무적 ${(unit.reviveInvulnerableTicks / BASE_ATTACK_COOLDOWN).toFixed(1)}초` : "";

    return `
      <div data-status-key="unit:${getBattleStatusUnitKey(unit)}" class="unit-status${summonRows ? ' main-summon-status' : ''}">
        <div>${summonRows ? `<span class="main-summon-label">↳ 주소환수 · ${escapeHtml((unit.owner ?? unit.summoner)?.name ?? '')}</span> ` : ''}${escapeHtml(unit.name)} (${getRoleLabel(unit.role)})${!unit.alive ? ' · 전투 불능' : unit.suspendedTicks>0 ? ' · 일시 비활성' : ''}${reviveProtectionText}${defeatStateText}${formText ? ` · ${escapeHtml(formText)}` : ""}</div>
        <div class="hp-track">
          <div class="hp-fill" style="width:${hpRatio}%; background:${colorResolver(unit)};"></div>
          <div class="hp-label">HP ${hpText} · ${dpsText}</div>
        </div>
        <div class="mp-track">
          <div class="mp-fill" style="width:${mpRatio}%;"></div>
          <div class="hp-label">MP ${mpText}</div>
        </div>
        <div class="st-track">
          <div class="st-fill" style="width:${stRatio}%;"></div>
          <div class="hp-label">ST ${stText}${exhaustedText}</div>
        </div>
        <div class="bp-track">
          <div class="bp-fill" style="width:${bpRatio}%;"></div>
          <div class="hp-label">BP ${bpText}</div>
        </div>
        <div class="cast-track${isCasting ? " casting" : ""}">
          <div class="cast-fill" style="width:${castRatio}%;"></div>
          <div class="hp-label">${castText}</div>
        </div>
        ${renderBattleSkillRow(unit)}
        ${companions.length ? `<div class="main-summon-group" aria-label="${escapeHtml(unit.name)}의 주소환수">${renderStatus(companions,colorResolver,true)}</div>` : ''}
      </div>
    `;
  }).join("");
}

// Patch only changed presentation values. Keys retain unit/skill identity when
// summons, forms or cooldown overlays change; no combat state is cached here.
function patchBattleStatusChildren(parent, desired) {
  const key = node => node.nodeType === 1
    ? node.getAttribute("data-status-key") || `${node.tagName}:${node.classList[0] || ""}`
    : `node:${node.nodeType}`;
  const old = Array.from(parent.childNodes);
  const used = new Set();
  let cursor = parent.firstChild;
  for (const next of Array.from(desired.childNodes)) {
    const match = old.find(node => !used.has(node) && node.nodeType === next.nodeType && key(node) === key(next));
    const node = match || next.cloneNode(true);
    if (match) {
      used.add(node);
      if (node.nodeType === 1) {
        for (const attr of Array.from(node.attributes)) {
          // Preserve the image error fallback until its source changes.
          if (attr.name === "hidden" && node.tagName === "IMG" && node.getAttribute("src") === next.getAttribute("src")) continue;
          if (!next.hasAttribute(attr.name)) node.removeAttribute(attr.name);
        }
        for (const attr of next.attributes) if (node.getAttribute(attr.name) !== attr.value) node.setAttribute(attr.name, attr.value);
        patchBattleStatusChildren(node, next);
      } else if (node.nodeValue !== next.nodeValue) node.nodeValue = next.nodeValue;
    }
    if (node !== cursor) parent.insertBefore(node, cursor);
    cursor = node.nextSibling;
  }
  for (const node of old) if (!used.has(node)) node.remove();
}

const battleStatusPanelCache = new WeakMap();
function updateBattleStatusPanel(panel, html) {
  const tokens = html.match(/<[^>]+>|[^<]+/g) || [];
  const shape = token => token[0] !== "<" ? "text" : token.startsWith("</") ? token
    : `${token.match(/^<([^\s>]+)/)?.[1]}:${token.match(/data-status-key="([^"]*)"/)?.[1] || ""}:${token.match(/class="([^" ]*)/)?.[1] || ""}`;
  const previous = battleStatusPanelCache.get(panel);
  const template = document.createElement("template");
  if (previous && previous.tokens.length === tokens.length && tokens.every((token, i) => shape(token) === shape(previous.tokens[i]))) {
    const textDecoder = document.createElement("textarea");
    tokens.forEach((token, i) => {
      if (token === previous.tokens[i] || token.startsWith("</")) return;
      const node = previous.nodes[i];
      if (node.nodeType === 3) {
        textDecoder.innerHTML = token;
        if (node.nodeValue !== textDecoder.value) node.nodeValue = textDecoder.value;
      } else {
        template.innerHTML = token;
        const next = template.content.firstChild;
        for (const attr of Array.from(node.attributes)) {
          if (attr.name === "hidden" && node.tagName === "IMG" && node.getAttribute("src") === next.getAttribute("src")) continue;
          if (!next.hasAttribute(attr.name)) node.removeAttribute(attr.name);
        }
        for (const attr of next.attributes) if (node.getAttribute(attr.name) !== attr.value) node.setAttribute(attr.name, attr.value);
      }
    });
    previous.tokens = tokens;
    return;
  }
  template.innerHTML = html;
  patchBattleStatusChildren(panel, template.content);
  const walker = document.createTreeWalker(panel, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  const nodes = tokens.map(token => token.startsWith("</") ? null : walker.nextNode());
  battleStatusPanelCache.set(panel, {tokens, nodes});
}

const BATTLE_STATUS_REFRESH_MS = 100;
let lastBattleStatusRefreshAt = -Infinity;
function updateStatusUI(force = true) {
  const now = performance.now();
  // Only ordinary playback is rate limited. Lifecycle/UI callers stay immediate.
  if (!force && isBattleRunning && now - lastBattleStatusRefreshAt < BATTLE_STATUS_REFRESH_MS) return;
  lastBattleStatusRefreshAt = now;
  const timer = document.getElementById('battleElapsedTime');
  if (timer) {
    const seconds = Math.max(0, Math.floor(combatEventTick / 60));
    timer.textContent = `${String(Math.floor(seconds / 60)).padStart(2,'0')}:${String(seconds % 60).padStart(2,'0')}`;
  }
  updateBattleStatusPanel(playerStatusEl, renderStatus(playerSquad, unit => getRoleColor(unit.role)));
  updateBattleStatusPanel(enemyStatusEl, renderStatus(enemySquad, () => "red"));
  if (battleSkillTooltipTarget && battleSkillTooltipEl && !battleSkillTooltipEl.hidden) {
    if (!battleSkillTooltipTarget.isConnected) hideBattleSkillTooltip();
    else battleSkillTooltipEl.textContent = battleSkillTooltipTarget.dataset.tooltip;
  }
}


// Battle action log DOM rendering.
function renderBattleActionLogRow(event) {
  const blocked = event.type === 'shield_block';
  const healing = event.type === 'heal';
  const label = healing ? (event.resource && event.resource !== 'HP' ? `${event.resource} 회복` : '치유') : '피해';
  return `<div class="battle-event-log-row ${event.source?.side === 'enemy' ? 'enemy' : 'player'}">
    <span class="battle-event-log-time">${(event.tick / 60).toFixed(2)}s</span>
    <span>${escapeHtml(event.source?.name || '환경')} ${blocked ? '←' : '→'} ${escapeHtml(event.target?.name || '-')}</span>
    <span>${escapeHtml(blocked ? event.reason : event.skillName || (healing ? '회복' : '기본 공격'))}</span>
    <span class="battle-event-log-amount">${blocked ? '방패 방어 성공' : `${escapeHtml(label)} ${formatBattleEventValue(event.amount)}`}</span></div>`;
}

function renderBattleEventLogs() {
  if (!battleEventLogListEl) return;
  const list = battleEventLogListEl;
  const rendered = Number(list.dataset.renderedCount) || 0;
  if (!battleEventLogs.length || rendered > battleEventLogs.length) {
    list.innerHTML = '';
    list.dataset.renderedCount = '0';
    if (selectedBattleScreenTab === "log") list.scrollTop = 0;
  }
  // Keep event data current, but do not build hidden rows or force layout in
  // the combat tick. Opening the log tab calls this function to catch up.
  if (selectedBattleScreenTab !== "log") return;
  const count = Number(list.dataset.renderedCount) || 0;
  const pending = battleEventLogs.slice(count).reverse();
  if (!pending.length) return;
  const previousTop = list.scrollTop;
  const previousHeight = previousTop > 0 ? list.scrollHeight : 0;
  list.insertAdjacentHTML('afterbegin', pending.map(renderBattleActionLogRow).join(''));
  list.dataset.renderedCount = String(battleEventLogs.length);
  if (previousTop > 0) list.scrollTop = previousTop + list.scrollHeight - previousHeight;
}


// Battle screen tabs, canvas sizing and modal controls.
function showBattleScreenTab(tabName) {
  selectedBattleScreenTab = tabName === "log" ? "log" : "status";
  battleStatusTabBtnEl?.classList.toggle("active", selectedBattleScreenTab === "status");
  battleLogTabBtnEl?.classList.toggle("active", selectedBattleScreenTab === "log");
  battleStatusPanelEl?.classList.toggle("hidden", selectedBattleScreenTab !== "status");
  battleLogPanelEl?.classList.toggle("hidden", selectedBattleScreenTab !== "log");

  if (selectedBattleScreenTab === "status") {
    resizeCanvas();
  } else {
    renderBattleEventLogs();
  }
}

window.showBattleScreenTab = showBattleScreenTab;

function resizeCanvas() {
  if (!canvas?.parentElement) {
    return;
  }

  const rect = canvas.parentElement.getBoundingClientRect();
  canvas.width = rect.width;
  canvas.height = rect.height;
  scale = canvas.width / 400;
}

function openBattleScreenModal() {
  battleScreenModalEl.classList.remove("hidden");
  showBattleScreenTab(selectedBattleScreenTab);
  resizeCanvas();
  updateStatusUI();
  renderBattleEventLogs();
}

function closeBattleScreenModal() {
  if (isBattleRunning && battleResultSink?.onAbort) {
    if (isImmediateBattleResolving) return;
    abortBattle();
  }
  battleScreenModalEl.classList.add("hidden");
}
