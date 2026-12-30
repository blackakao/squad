const RECORDS_PER_PAGE = 10;
let recordPage = 1;

function normalizeRecordEvents(events) {
  if (!Array.isArray(events)) return [];
  const unit=entry=>entry ? {id:Number(entry.id) || 0,name:String(entry.name ?? ""),side:String(entry.side ?? ""),isSummon:Boolean(entry.isSummon),
    ...(entry.isSummon ? {summonType:entry.summonType === "persistent" ? "persistent" : "temporary",ownerId:entry.ownerId ?? null,ownerEventId:Number(entry.ownerEventId) || null,entityId:entry.entityId ?? null} : {})} : null;
  return events.slice(-1000).map(event=>({
    id:Number(event?.id) || 0,tick:Math.max(0,Number(event?.tick) || 0),type:String(event?.type ?? ""),
    source:unit(event?.source),target:unit(event?.target),skillId:event?.skillId == null ? null : String(event.skillId),skillName:String(event?.skillName ?? ""),
    actionUsageCounted:event?.actionUsageCounted === true,
    amount:Number(event?.amount) || 0,hpDamage:Number(event?.hpDamage) || 0,barrierDamage:Number(event?.barrierDamage) || 0,
    damageType:event?.damageType == null ? null : String(event.damageType),resource:event?.resource == null ? null : String(event.resource),
    moveType:event?.moveType == null ? null : String(event.moveType),periodic:Boolean(event?.periodic),triggered:Boolean(event?.triggered),
    reason:event?.reason == null ? null : String(event.reason),depth:Math.max(0,Number(event?.depth) || 0)
  })).filter(event=>event.type);
}

function normalizeRecordJson(records) {
  if (!Array.isArray(records)) {
    return [];
  }

  const normalizeMember = member => {
    if (typeof member === "string") {
      return { name: member, role: "", hp: 0, maxHp: 0, mp: 0, maxMp: 0, st: 0, maxSt: 0, dps: 0 };
    }

    return {
      name: String(member.name ?? "").trim(),
      role: String(member.role ?? "").trim(),
      ...(member.portrait !== undefined ? { portrait: normalizePortrait(member.portrait) } : {}),
      hp: Number(member.hp) || 0,
      maxHp: Number(member.maxHp) || 0,
      mp: Number(member.mp) || 0,
      maxMp: Number(member.maxMp) || 0,
      st: Number(member.st) || 0,
      maxSt: Number(member.maxSt) || 0,
      dps: Number(member.dps) || 0,
      hps: Number(member.hps ?? member.contribution?.total?.hps) || 0,
      ...(member.contribution ? {eventId:member.eventId,contribution:structuredClone(member.contribution),
        damageDealt:Number(member.damageDealt)||0,healingDone:Number(member.healingDone)||0,kills:Number(member.kills)||0} : {})
    };
  };

  return records
    .map(record => ({
      contributionVersion:Number(record.contributionVersion) || 0,
      battleAt: String(record.battleAt ?? "").trim(),
      result: String(record.result ?? "").trim(),
      playerMembers: Array.isArray(record.playerMembers) ? record.playerMembers.map(normalizeMember) : [],
      monsterMembers: Array.isArray(record.monsterMembers) ? record.monsterMembers.map(normalizeMember) : [],
      durationSeconds: Number(record.durationSeconds) || 0,
      activeSynergies: structuredClone(record.activeSynergies || {player:[], enemy:[]}),
      events: normalizeRecordEvents(record.events)
    }))
    .filter(record => record.battleAt && record.result);
}

async function loadBattleRecordsJson() {
  const rawJson = await loadJsonFile("records", []);
  battleRecordsJson = normalizeRecordJson(rawJson);
  recordPage = 1;
}

async function saveBattleRecordsJson() {
  await saveJsonFile("records", battleRecordsJson);
  log("전투 기록이 저장되었습니다.");
}

function formatMemberResource(current, max) {
  return max > 0 ? `${Math.floor(current)} / ${max}` : "-";
}

function sortMembersByDps(members) {
  return [...members].sort((a, b) => (Number(b.dps) || 0) - (Number(a.dps) || 0));
}

function renderMemberTable(members, renderResources = null) {
  const sortedMembers = sortMembersByDps(members);

  return `
    <table class="member-table">
      <thead>
        <tr>
          <th>이름</th>
          <th>계열</th>
          <th title="막대는 잔여 HP 비율, DPS와 HPS는 소환수의 피해·치유 기여도를 포함합니다.">HP / DPS / HPS</th>
        </tr>
      </thead>
      <tbody>
        ${sortedMembers.map(member => `
          <tr>
            <td>${member.contribution
              ? `<button type="button" class="record-member-identity record-contribution-toggle" aria-haspopup="dialog" onclick="toggleRecordContribution(this)">${renderRecordPortrait(member)}<span>▶ ${escapeHtml(member.name)}</span></button>`
              : `<div class="record-member-identity">${renderRecordPortrait(member)}<span>${escapeHtml(member.name)}</span></div>`}</td>
            <td>${member.role ? renderCategoryIcon('role', normalizeRole(member.role), getRoleLabel(member.role)) : '-'}</td>
            <td>${renderRecordHpBar(member)}${renderResources ? renderResources(member) : ''}</td>
          </tr>
          ${member.contribution ? `<tr class="record-contribution-row" hidden><td colspan="3">${renderMemberContribution(member)}</td></tr>` : ''}
        `).join("")}
      </tbody>
    </table>
  `;
}

function renderRecordPortrait(member) {
  const definition = member.portrait === undefined
    ? characterJson.find(character => character.name === member.name)
      || monsterJson.find(monster => monster.label === member.name.replace(/-\d+$/, ''))
    : null;
  const portrait = normalizePortrait(member.portrait ?? definition?.portrait);
  return `<span class="record-member-portrait">${portrait
    ? renderPortraitCell(portrait, member.name)
    : `<span class="skill-class-placeholder">${escapeHtml(member.name.slice(0, 1) || '?')}</span>`}</span>`;
}

function renderRecordHpBar(member) {
  const maxHp = Number(member.maxHp) || 0;
  const percent = maxHp > 0 ? Math.min(100, Math.max(0, (Number(member.hp) || 0) / maxHp * 100)) : 0;
  return `<div class="record-hp-bar${percent === 0 ? ' record-hp-empty' : ''}" role="meter" aria-label="${escapeHtml(member.name)} 잔여 HP" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent}" aria-valuetext="${maxHp > 0 ? `${percent.toFixed(1)}%` : '정보 없음'}">
    <span class="record-hp-fill" style="width:${percent}%"></span>
    <span class="record-hp-label"><span>${maxHp <= 0 ? 'HP 정보 없음' : percent === 0 ? 'HP 소진' : 'HP'}</span><span>DPS ${(Number(member.dps) || 0).toFixed(1)}</span><span>HPS ${(Number(member.hps ?? member.contribution?.total?.hps) || 0).toFixed(1)}</span></span>
  </div>`;
}

function renderMemberContribution(member) {
  const c = member.contribution;
  if (!c) return '';
  const line = (label,part) => `<div><strong>${escapeHtml(label)}</strong> · ${renderContributionSummary(part,1,!!c.direct.blockedBySkill)}</div>${renderContributionActions(part,1,!!c.direct.blockedBySkill)}`;
  const total = c.summonOrigins ? SimulationAnalysis.actionSections(c)[0][1] : c.total;
  const summons = c.groups.map(g=>line(`${g.name} ×${g.count} (${g.summonType === 'persistent' ? '영구' : '임시'})`,g)).join('');
  return `<div class="record-contribution">${line('총 기여',total)}
    ${c.summonOrigins ? '<small>자율 행동은 소환 스킬에, 명령 공격은 명령 스킬에 합산합니다. 횟수는 주인 기준입니다.</small>' : ''}
    ${line('직접',c.direct)}
    ${summons ? `<details><summary>소환수별 실제 행동 보기</summary>${line('소환수',c.summon)}${summons}</details>` : ''}</div>`;
}

function contributionAverage(value, battles) {
  return ((Number(value) || 0) / battles).toLocaleString('ko-KR',{maximumFractionDigits:2});
}

function renderContributionSummary(part, battles, hasBlocked) {
  const avg = value => contributionAverage(value,battles);
  return `피해 ${avg(part.damageDealt)} · DPS ${avg(part.dps)} · 치유 ${avg(part.healingDone)} · HPS ${avg(part.hps)} · 막은 피해 ${hasBlocked ? avg(part.damageBlocked) : '—'} · 처치 ${avg(part.kills)}`;
}

function renderContributionActions(part, battles, hasBlocked) {
  const fields = ['skillUsage','damageBySkill','healingBySkill','blockedBySkill'];
  const ids = [...new Set(fields.flatMap(key=>Object.keys(part[key] ?? {})))];
  if (!ids.length) return '';
  const forms = new Map();
  if (ids.some(id => id.startsWith('skill_class_soul_reaper_'))) {
    const cycle = skillsJson.find(skill => skill.soulRole === 'cycle');
    for (const pair of cycle?.passiveTrigger?.lethalTransformation?.transform?.skillReplacements ?? []) {
      // Older records could merge both forms under the body slot.
      const mixed = part.skillNames?.[pair.skillId] === getSkillById(pair.replacementSkillId)?.name && part.skillNames?.[pair.skillId];
      forms.set(pair.skillId, mixed ? '구분 불가' : '육신');
      forms.set(pair.replacementSkillId, '영혼');
    }
  }
  const showForm = ids.some(id => forms.has(id));
  const rows = ids.map(id => {
    const cells = fields.map(key => key === 'blockedBySkill' && !hasBlocked
      ? '—' : contributionAverage(part[key]?.[id],battles));
    // The basic slot also contains triggered reactions, so check attack assignments.
    const basicAttack = id !== DEFAULT_HEAL_SKILL_ID && !isShieldGuard(id) && (
      isDefaultSkill(id) || Object.values(WEAPON_BASIC_SKILLS).includes(id) ||
      skillsJson.some(skill => skill.basicAttackSkillId === id) ||
      entitiesJson.some(entity => entity.attackSkillId === id)
    );
    const badge = basicAttack ? ' <small class="record-basic-attack">기본공격</small>' : '';
    return `<tr><td>${renderActionSkillName(id,part.skillNames?.[id])}${badge}</td>${showForm ? `<td>${forms.get(id) ?? '—'}</td>` : ''}${cells.map(value=>`<td>${value}</td>`).join('')}</tr>`;
  }).join('');
  return `<table class="data-table"><thead><tr><th>행동</th>${showForm ? '<th>상태</th>' : ''}<th>횟수</th><th>피해</th><th>치유</th><th>막은 피해</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function toggleRecordContribution(button) {
  const row = button.closest('tr').nextElementSibling;
  let modal = document.getElementById('recordContributionModal');
  if (!modal) {
    modal = document.createElement('dialog');
    modal.id = 'recordContributionModal';
    modal.setAttribute('aria-labelledby', 'recordContributionTitle');
    modal.innerHTML = '<header><h4 id="recordContributionTitle"></h4><button type="button" autofocus>닫기</button></header><div class="record-contribution-content"></div>';
    modal.querySelector('button').onclick = () => modal.close();
    modal.addEventListener('click', event => {
      const rect = modal.getBoundingClientRect();
      if (event.target === modal && (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom)) modal.close();
    });
    document.body.appendChild(modal);
  }
  modal.querySelector('h4').textContent = `${button.lastElementChild.textContent.replace(/^[▶▼]\s*/, '')} · 전투 세부 기록`;
  modal.querySelector('.record-contribution-content').replaceChildren(row.querySelector('.record-contribution').cloneNode(true));
  modal.showModal();
}

function formatBattleAt(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return escapeHtml(value).slice(0, 16).replace("T", " ");
  }

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");

  return `${year}-${month}-${day} ${hours}:${minutes}`;
}

function getRecordPageCount() {
  return Math.max(1, Math.ceil(battleRecordsJson.length / RECORDS_PER_PAGE));
}

function renderBattleRecords() {
  const pageCount = getRecordPageCount();
  recordPage = Math.min(Math.max(1, recordPage), pageCount);

  const startIndex = (recordPage - 1) * RECORDS_PER_PAGE;
  const visibleRecords = battleRecordsJson.slice(startIndex, startIndex + RECORDS_PER_PAGE);

  recordTableBodyEl.innerHTML = visibleRecords.map((record, index) => {
    const originalIndex = startIndex + index;

    return `
    <tr>
      <td><input type="checkbox" class="record-check" value="${originalIndex}"></td>
      <td>${formatBattleAt(record.battleAt)}</td>
      <td>${escapeHtml(record.result)}</td>
      <td>${!record.contributionVersion ? '<small class="record-legacy-note">이전 기록 · 소유자별 기여도 정보 없음</small>' : ''}${renderMemberTable(record.playerMembers)}</td>
      <td>${renderMemberTable(record.monsterMembers)}</td>
      <td>${record.durationSeconds.toFixed(1)}초</td>
      <td>${renderRecordEvents(record.events)}</td>
    </tr>
    `;
  }).join("");

  renderRecordPagination(pageCount);
}

function renderRecordEvents(events = []) {
  if (!events.length) return "-";
  return `<details class="record-events"><summary>${events.length}건 보기</summary><div class="record-event-list">${events.map(event => {
    const label=BATTLE_EVENT_LABELS[event.type] ?? event.type;
    const amount=["hit","damaged","heal","resource_drain","resource_refund","damage_redirect","forced_move"].includes(event.type) ? ` · ${event.amount.toFixed(1)}${event.resource ? ` ${escapeHtml(event.resource)}` : ""}` : "";
    return `<div><time>${(event.tick/60).toFixed(2)}s</time> ${escapeHtml(label)} · ${escapeHtml(event.source?.name || "환경")} → ${escapeHtml(event.target?.name || "-")}${event.skillName ? ` · ${escapeHtml(event.skillName)}` : ""}${amount}${event.reason ? ` · ${escapeHtml(event.reason)}` : ""}</div>`;
  }).join("")}</div></details>`;
}

function renderRecordPagination(pageCount = getRecordPageCount()) {
  recordPaginationEl.innerHTML = `
    <button onclick="setRecordPage(${recordPage - 1})" ${recordPage <= 1 ? "disabled" : ""}>이전</button>
    <span>${recordPage} / ${pageCount}</span>
    <button onclick="setRecordPage(${recordPage + 1})" ${recordPage >= pageCount ? "disabled" : ""}>다음</button>
  `;
}

function setRecordPage(page) {
  recordPage = Math.min(Math.max(1, page), getRecordPageCount());
  renderBattleRecords();
}

async function deleteSelectedBattleRecords() {
  const checkedIndexes = [...document.querySelectorAll(".record-check:checked")]
    .map(input => Number(input.value))
    .sort((a, b) => b - a);

  if (checkedIndexes.length === 0) {
    alert("삭제할 전투 기록을 선택해주세요.");
    return;
  }

  checkedIndexes.forEach(index => battleRecordsJson.splice(index, 1));
  recordPage = Math.min(recordPage, getRecordPageCount());

  try {
    await saveBattleRecordsJson();
    renderBattleRecords();
  } catch (error) {
    logError("record", "전투 기록 삭제 처리 중 실패했습니다.", error);
    alert("전투 기록을 저장하지 못했습니다.");
  }
}

async function clearBattleRecords() {
  battleRecordsJson = [];
  recordPage = 1;
  try {
    await saveBattleRecordsJson();
    renderBattleRecords();
  } catch (error) {
    logError("record", "전투 기록 전체 삭제 처리 중 실패했습니다.", error);
    alert("전투 기록을 저장하지 못했습니다.");
  }
}

function createRecordMembers(units, durationSeconds) {
  return sortMembersByDps(units.filter(unit => !unit.isSummon).map(unit => {
    const contribution = getBattleContribution(unit,durationSeconds);
    const maxMp = Math.max(0, Number(unit.maxMp ?? DEFAULT_RESOURCE_VALUE));
    const maxSt = Math.max(0, Number(unit.maxSt ?? DEFAULT_RESOURCE_VALUE));

    return {
      name: unit.name,
      role: unit.role,
      portrait: normalizePortrait(unit.portrait),
      hp: Math.max(0, Math.floor(Number(unit.hp) || 0)),
      maxHp: Number(unit.maxHp) || 0,
      mp: Math.max(0, Math.floor(Number(unit.mp) || 0)),
      maxMp,
      st: Math.max(0, Math.floor(Number(unit.st) || 0)),
      maxSt,
      eventId:snapshotEventUnit(unit).id,
      contribution,
      damageDealt:contribution.total.damageDealt,
      healingDone:contribution.total.healingDone,
      kills:contribution.total.kills,
      dps:contribution.total.dps,
      hps:contribution.total.hps
    };
  }));
}

function createBattleRecord(result) {
  const durationSeconds = combatEventTick / 60;

  return {
    contributionVersion:4,
    battleAt: battleStartedAtText || new Date().toISOString(),
    result,
    playerMembers: createRecordMembers(getOriginalBattleSquad("player"), durationSeconds),
    monsterMembers: createRecordMembers(getOriginalBattleSquad("enemy"), durationSeconds),
    durationSeconds,
    activeSynergies: typeof activeBattleSynergies === "undefined" ? {player:[], enemy:[]} : structuredClone(activeBattleSynergies),
    events:normalizeRecordEvents(getBattleEvents())
  };
}
