let statDraftCharacterIndex = "";
let statDraftAttributes = null;

function getSelectedStatCharacter() {
  return characterJson[selectedStatCharacterIndex];
}

function syncStatDraftAttributes() {
  const character = getSelectedStatCharacter();
  if (!character) {
    statDraftCharacterIndex = "";
    statDraftAttributes = null;
    return;
  }

  const selectedKey = String(selectedStatCharacterIndex);
  if (statDraftCharacterIndex !== selectedKey || !statDraftAttributes) {
    statDraftCharacterIndex = selectedKey;
    statDraftAttributes = createCharacterAttributes(character.attributes);
  }
}

function renderStatsPage() {
  if (!characterJson.length) {
    selectedStatCharacterIndex = "";
  } else if (selectedStatCharacterIndex === "" || !characterJson[selectedStatCharacterIndex]) {
    selectedStatCharacterIndex = characterEntriesByName()[0][0];
  }

  syncStatDraftAttributes();
  renderStatCharacterButtons();
  renderStatEditor();
  renderStatAbilityPreview();
}

function renderStatCharacterButtons() {
  statCharacterButtonsEl.innerHTML = characterEntriesByName().map(([index,character]) => `
    <button
      type="button"
      class="stat-character-button ${Number(selectedStatCharacterIndex) === index ? "selected" : ""}"
      onclick="selectStatCharacter(${index})"
    >
      ${renderBattleCharacterButtonContent(character)}
    </button>
  `).join("");
}

function renderStatEditor() {
  const character = getSelectedStatCharacter();

  if (!character) {
    statSelectedNameEl.innerText = "캐릭터를 선택하세요";
    statPointSummaryEl.innerText = `0 / ${CHARACTER_STAT_TOTAL}`;
    statPointSummaryEl.classList.remove("over");
    statRowsEl.innerHTML = "";
    return;
  }

  syncStatDraftAttributes();
  const usedPoints = getAttributeTotal(statDraftAttributes);

  statSelectedNameEl.innerHTML = renderBattleCharacterButtonContent(character);
  statPointSummaryEl.innerText = `${usedPoints} / ${CHARACTER_STAT_TOTAL}` +
    (globalThis.Accounts?.player ? ` · 남은 포인트 ${CHARACTER_STAT_TOTAL-usedPoints}` : "");
  statPointSummaryEl.classList.toggle("over", usedPoints > CHARACTER_STAT_TOTAL);
  statRowsEl.innerHTML = CHARACTER_STAT_DEFS.map(stat => {
    const value = statDraftAttributes[stat.key] ?? 0;
    const canDecrease = value >= CHARACTER_STAT_STEP;
    const canIncrease = value + CHARACTER_STAT_STEP <= CHARACTER_STAT_MAX
      && usedPoints + CHARACTER_STAT_STEP <= CHARACTER_STAT_TOTAL;

    return `
      <div class="stat-row">
        ${globalThis.Accounts?.player ? `<span class="stat-label">${stat.label}</span>` :
          `<button type="button" class="stat-label" onclick="openStatRules('${stat.key}')" title="공통 능력치 변동값 편집">${stat.label} <small>편집</small></button>`}
        <button type="button" onclick="changeCharacterStat('${stat.key}', -${CHARACTER_STAT_STEP})" ${canDecrease ? "" : "disabled"}>-</button>
        <div class="stat-value">${value}</div>
        <button type="button" onclick="changeCharacterStat('${stat.key}', ${CHARACTER_STAT_STEP})" ${canIncrease ? "" : "disabled"}>+</button>
      </div>
    `;
  }).join("");
}

// 대기 회복은 설정창에서만 초 단위로 표시하고 저장 시 틱 단위로 환산한다.
const ST_RULE_TICKS_PER_SECOND = 60;

function fillStRules(rules) {
  const form = document.querySelector("#stRulesDialog form");
  for (const key of Object.keys(DEFAULT_ST_RULES)) {
    form.elements[key].value = key === "idlePerTick"
      ? Number((rules[key] * ST_RULE_TICKS_PER_SECOND).toPrecision(15))
      : rules[key];
  }
}

function openBaseStats() {
  renderBaseStats(baseStats);
  document.getElementById("baseStatsDialog").showModal();
}

function renderBaseStats(values) {
  const table = document.getElementById("baseStatsTable");
  table.innerHTML = `<thead><tr><th>능력치</th><th>전체</th>${ROLES.map(role =>
    `<th scope="col">${getRoleLabel(role)}</th>`).join("")}</tr></thead>
    <tbody>${ABILITY_ROWS.map(([label,key]) => {
      const limits = `type="number" min="${BASE_STAT_MIN[key] ?? 0}" step="${key === 'speed' ? 0.1 : 'any'}"`;
      return `<tr><th scope="row">${label}</th>
        <td><input ${limits} aria-label="전체 ${label}" placeholder="일괄 입력" oninput="copyBaseStat(this)"></td>
        ${ROLES.map(role => `<td><input ${limits} required name="${role}-${key}" aria-label="${getRoleLabel(role)} ${label}"
          value="${values[role][key]}" oninput="this.closest('tr').querySelector('input').value=''"></td>`).join("")}</tr>`;
    }).join("")}</tbody>`;
}

function copyBaseStat(input) {
  if (input.value === "") return;
  input.closest("tr").querySelectorAll("input[name]").forEach(field => { field.value = input.value; });
}

async function saveBaseStats(event) {
  event.preventDefault();
  if (isBattleRunning) return alert("전투 종료 후 저장해주세요.");
  const form = event.currentTarget;
  const dialog = form.closest("dialog");
  const fields = form.querySelector("fieldset");
  const rows = ROLES.map(role => ({role, ...Object.fromEntries(ABILITY_ROWS.map(([,key]) =>
    [key,form.elements.namedItem(`${role}-${key}`).valueAsNumber]))}));
  fields.disabled = true;
  dialog.oncancel = e => e.preventDefault();
  try {
    await saveJsonFile("baseStats",rows);
    baseStats = normalizeBaseStats(rows);
  } catch (error) {
    logError("stats","기본 스탯 저장 실패",error);
    alert("기본 스탯을 저장하지 못했습니다.");
    return;
  } finally {
    fields.disabled = false;
    dialog.oncancel = null;
  }
  dialog.close();
  refreshStatCharacters();
}

function openStRules() {
  fillStRules(stRules);
  document.getElementById("stRulesDialog").showModal();
}

async function saveStRules(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const next = {};
  for (const key of Object.keys(DEFAULT_ST_RULES)) next[key] = form.elements[key].valueAsNumber;
  next.idlePerTick /= ST_RULE_TICKS_PER_SECOND;
  const fields = form.querySelector("fieldset");
  fields.disabled = true;
  try {
    await saveJsonFile("stRules", [next]);
    stRules = next;
    form.closest("dialog").close();
  } catch {
    alert("ST 설정을 저장하지 못했습니다. 서버 연결을 확인하세요.");
  } finally {
    fields.disabled = false;
  }
}

function openStatRules(stat) {
  const dialog = document.getElementById("statRulesDialog");
  dialog.dataset.stat = stat;
  document.getElementById("statRulesTitle").textContent =
    CHARACTER_STAT_DEFS.find(row => row.key === stat).label + " · 능력치 변동값";
  renderStatRuleRows(statRules[stat]);
  dialog.showModal();
}

function resetStatRules() {
  renderStatRuleRows(DEFAULT_STAT_RULES[document.getElementById("statRulesDialog").dataset.stat]);
}

function renderStatRuleRows(effects) {
  document.getElementById("statRuleRows").replaceChildren();
  effects.forEach(effect => addStatRule(effect));
}

function addStatRule(effect) {
  const rows = document.getElementById("statRuleRows");
  const used = new Set([...rows.querySelectorAll("select")].map(select => select.value));
  const [key, step, value] = effect ?? [ABILITY_ROWS.find(([,field]) => !used.has(field))?.[1], 1, 1];
  if (!key || rows.children.length >= ABILITY_ROWS.length) {
    alert("모든 능력치가 추가되었습니다.");
    return;
  }
  rows.insertAdjacentHTML("beforeend", `
    <div class="stat-rule-grid">
      <select aria-label="능력치">${ABILITY_ROWS.map(([label, field]) =>
        `<option value="${field}" ${key === field ? "selected" : ""}>${label}</option>`).join("")}</select>
      <input aria-label="적용 포인트 간격" type="number" required min="1" step="1" value="${step}">
      <input aria-label="증감값" type="number" required step="any" value="${value}">
      <button type="button" onclick="this.parentElement.remove()">삭제</button>
    </div>`);
}

async function saveStatRules(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const dialog = form.closest("dialog");
  const fieldset = form.querySelector("fieldset");
  if (fieldset.disabled) return;
  if (isBattleRunning) {
    alert("진행 중인 전투를 종료한 뒤 공통 규칙을 저장하세요.");
    return;
  }
  const effects = [...form.querySelectorAll("#statRuleRows .stat-rule-grid")].map(row => {
    const [ability, step, value] = row.children;
    return [ability.value, step.valueAsNumber, value.valueAsNumber];
  });
  if (new Set(effects.map(([key]) => key)).size !== effects.length) {
    alert("같은 능력치는 한 번만 추가할 수 있습니다.");
    return;
  }
  const rows = Object.entries({...statRules, [dialog.dataset.stat]: effects})
    .map(([stat, effects]) => ({stat, effects}));
  fieldset.disabled = true;
  dialog.oncancel = e => e.preventDefault();
  try {
    const next = normalizeStatRules(rows);
    await saveJsonFile("statRules", rows);
    statRules = next;
  } catch (error) {
    logError("stats", "스탯 규칙 저장 실패", error);
    alert("능력치와 적용 간격을 확인하세요. 변동값을 저장하지 못했습니다.");
    return;
  } finally {
    fieldset.disabled = false;
    dialog.oncancel = null;
  }
  dialog.close();
  refreshStatCharacters();
}

function refreshStatCharacters() {
  characterJson = characterJson.map(character => applyCharacterStatAbilities(character));
  rebuildPlayerSquadFromSelection();
  if (battleMode === "duel") enemySquad = createDuelSquad("enemy");
  refreshCharacterUI();
  renderStatsPage();
}

function formatAbilityDelta(currentValue, previewValue) {
  const delta = Math.round((previewValue - currentValue) * 100) / 100;
  if (delta === 0) {
    return "-";
  }

  return delta > 0 ? `+${delta}` : String(delta);
}

function renderStatAbilityPreview() {
  const character = getSelectedStatCharacter();

  if (!character) {
    statAbilityPreviewEl.innerHTML = "";
    return;
  }

  syncStatDraftAttributes();
  const currentCharacter = getCharacterStatPreview(character);
  const previewCharacter = getCharacterStatPreview({
    ...character,
    attributes: statDraftAttributes
  });
  const abilityRows = ABILITY_ROWS;

  statAbilityPreviewEl.innerHTML = renderCombatPowerComparison(
    getCharacterCombatPower(character),
    getCharacterCombatPower({...character, attributes: statDraftAttributes})
  ) + `
    <table class="stat-ability-table">
      <thead>
        <tr>
          <th>능력치</th>
          <th>현재</th>
          <th>예상</th>
          <th>변동</th>
        </tr>
      </thead>
      <tbody>
        ${abilityRows.map(([label, key]) => `
          <tr>
            <th>${label}</th>
            <td>${currentCharacter[key]}</td>
            <td>${previewCharacter[key]}</td>
            <td>${formatAbilityDelta(currentCharacter[key], previewCharacter[key])}</td>
          </tr>
        `).join("")}
      </tbody>
    </table>
  `;
}

function selectStatCharacter(index) {
  selectedStatCharacterIndex = index;
  statDraftCharacterIndex = "";
  statDraftAttributes = null;
  renderStatsPage();
}

function changeCharacterStat(statKey, delta) {
  const character = getSelectedStatCharacter();
  if (!character) {
    return;
  }

  syncStatDraftAttributes();
  const currentValue = statDraftAttributes[statKey] ?? 0;
  const nextValue = Math.max(0, Math.min(CHARACTER_STAT_MAX, currentValue + delta));
  const nextTotal = getAttributeTotal(statDraftAttributes) - currentValue + nextValue;

  if (nextTotal > CHARACTER_STAT_TOTAL) {
    return;
  }

  statDraftAttributes[statKey] = nextValue;
  renderStatEditor();
  renderStatAbilityPreview();
}

function resetSelectedCharacterStats() {
  const character = getSelectedStatCharacter();
  if (!character) {
    return;
  }

  statDraftAttributes = createCharacterAttributes();
  renderStatEditor();
  renderStatAbilityPreview();
}

async function saveSelectedCharacterStats() {
  const character = getSelectedStatCharacter();
  if (!character) {
    alert("스탯을 적용할 캐릭터를 선택해주세요.");
    return;
  }

  try {
    statDraftAttributes = createCharacterAttributes(statDraftAttributes);
    characterJson[Number(selectedStatCharacterIndex)] = applyCharacterStatAbilities({
      ...character,
      attributes: statDraftAttributes
    });
    await saveCharacterJson();
    playerSquad = [];
    refreshCharacterUI();
    statDraftCharacterIndex = "";
    renderStatsPage();
  } catch (error) {
    logError("stats", "캐릭터 스탯 저장 처리 중 실패했습니다.", error);
    alert("캐릭터 스탯을 저장하지 못했습니다.");
  }
}
