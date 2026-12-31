async function loadMonsterJson() {
  const rawJson = await loadJsonFile("monsters", DEFAULT_MONSTER_JSON);
  monsterJson = normalizeCombatJson(rawJson, DEFAULT_MONSTER_JSON, "label");
}

async function saveMonsterJson() {
  await saveJsonFile("monsters", monsterJson);
  log("몬스터 데이터가 저장되었습니다.");
}

function refreshMonsterUI() {
  if (battleMode !== "monster") {
    renderBattleEnemyControls();
  } else {
    renderEnemyButtons();
  }
  renderMonsterTable();
}

function renderEnemyButtons() {
  enemyButtonsEl.innerHTML = monsterJson.map((monster, index) => (
    `<button onclick="selectEnemy(${index})">${escapeHtml(monster.label)}</button>`
  )).join("");
  renderBattleSelectionSummary();
}

function renderMonsterTable() {
  monsterTableBodyEl.innerHTML = monsterJson.map((monster, index) => `
    <tr>
      <td><input type="checkbox" class="monster-check" value="${index}"></td>
      <td>${renderPortraitCell(monster.portrait, monster.label)}</td>
      <td title="${escapeHtml([monster.pattern,monster.appearanceHint].filter(Boolean).join(' · '))}">${escapeHtml(monster.label)}${monster.test?' [테스트]':''}${monster.rank==='final'?' · 최종 보스':monster.rank==='boss'?' · 보스':''}</td>
      <td>${monster.hp}</td>
      <td>${monster.mp}</td>
      <td>${monster.st}</td>
      <td>${monster.atk}</td>
      <td>${monster.magic}</td>
      <td>${monster.speed}</td>
      <td>${monster.attackSpeed}</td>
      <td>${monster.castSpeed}</td>
      <td>${monster.defense}</td>
      <td>${monster.resistance}</td>
      <td>${monster.attackRange}</td>
      <td>${renderCategoryIcon("role", normalizeRole(monster.role), getRoleLabel(monster.role))}</td>
      <td>${(monster.skillIds ?? []).map(id => escapeHtml(getSkillById(id)?.name ?? "없는 스킬")).join(", ") || "없음"}</td>
      <td><button onclick="openMonsterModal(${index})">수정</button></td>
    </tr>
  `).join("");
}

function openMonsterModal(index = "") {
  const monster = monsterJson[index];

  document.getElementById("monsterRank").value=monster?.rank||"normal";
  document.getElementById("monsterLevel").value=monster?.level??"";
  document.getElementById("monsterTest").checked=!!monster?.test;
  Dungeon.references([monster?.id]).then(refs=>document.getElementById("monsterRefs").textContent=refs.join(", "));
  monsterModalTitleEl.innerText = monster ? "몬스터 수정" : "몬스터 추가";
  monsterEditIndexEl.value = monster ? index : "";
  monsterLabelEl.value = monster?.label ?? "";
  resetPortraitDraft("monster", monster?.portrait ?? "");
  monsterHpEl.value = monster?.hp ?? 2000;
  monsterMpEl.value = monster?.mp ?? DEFAULT_RESOURCE_VALUE;
  monsterStEl.value = monster?.st ?? DEFAULT_RESOURCE_VALUE;
  monsterAtkEl.value = monster?.atk ?? 10;
  monsterMagicEl.value = monster?.magic ?? getDefaultAbility(monster?.role ?? "melee", "magic");
  monsterSpeedEl.value = monster?.speed ?? 1;
  monsterAttackSpeedEl.value = monster?.attackSpeed ?? getDefaultAbility(monster?.role ?? "melee", "attackSpeed");
  monsterCastSpeedEl.value = monster?.castSpeed ?? getDefaultAbility(monster?.role ?? "melee", "castSpeed");
  monsterDefenseEl.value = monster?.defense ?? getDefaultAbility(monster?.role ?? "melee", "defense");
  monsterResistanceEl.value = monster?.resistance ?? getDefaultAbility(monster?.role ?? "melee", "resistance");
  monsterAttackRangeEl.value = monster?.attackRange ?? getDefaultAbility(monster?.role ?? "melee", "attackRange");
  monsterRoleEl.value = monster?.role ?? "melee";
  document.getElementById("monsterEntityGrade").value=monster?.entityGrade ?? 2;
  monsterSkillsEl.innerHTML = getCharacterSkillOptionsHtml(monster?.skillIds ?? []);
  renderCustomResourceEditor(monsterCustomResourcesEl, monster?.customResources);
  monsterModalEl.classList.remove("hidden");
}

function closeMonsterModal() {
  monsterModalEl.classList.add("hidden");
  monsterFormEl.reset();
  resetPortraitDraft("monster");
}

async function saveMonsterFromForm(event) {
  event.preventDefault();

  const editIndex = monsterEditIndexEl.value;
  const previousMonster = editIndex !== "" ? monsterJson[Number(editIndex)] : null;
  const monster = {
    ...previousMonster,
    id:previousMonster?.id||crypto.randomUUID(),
    rank:document.getElementById("monsterRank").value,
    level:Number(document.getElementById("monsterLevel").value)||undefined,
    test:document.getElementById("monsterTest").checked,
    label: monsterLabelEl.value.trim(),
    hp: Number(monsterHpEl.value),
    mp: Number(monsterMpEl.value),
    st: Number(monsterStEl.value),
    atk: Number(monsterAtkEl.value),
    magic: Number(monsterMagicEl.value),
    speed: Number(monsterSpeedEl.value),
    attackSpeed: Number(monsterAttackSpeedEl.value),
    castSpeed: Number(monsterCastSpeedEl.value),
    defense: Number(monsterDefenseEl.value),
    resistance: Number(monsterResistanceEl.value),
    attackRange: Number(monsterAttackRangeEl.value),
    role: monsterRoleEl.value,
    entityGrade:Math.max(1,Math.min(10,Math.floor(Number(document.getElementById("monsterEntityGrade").value) || 2))),
    skillIds: [...monsterSkillsEl.selectedOptions].map(option => option.value),
    customResources: readCustomResourcesFromEditor(monsterCustomResourcesEl),
    portrait: await getPortraitForSave("monster", previousMonster?.portrait, monsterLabelEl.value.trim())
  };

  if (!monster.label || monster.hp < 1 || monster.mp < 0 || monster.st < 0 || monster.atk < 1 || monster.magic < 0 || monster.speed <= 0
    || monster.attackSpeed <= 0 || monster.castSpeed < 0 || monster.defense < 0 || monster.defense > 100
    || monster.resistance < 0 || monster.resistance > 100 || monster.attackRange < 1) {
    alert("몬스터 정보를 올바르게 입력해주세요.");
    return;
  }

  if (editIndex !== "") {
    monsterJson[Number(editIndex)] = monster;
  } else {
    monsterJson.push(monster);
  }

  try {
    await saveMonsterJson();
    if (editIndex !== "" && !isBattleRunning) {
      enemySquad.filter(unit => unit.sourceMonsterIndex === Number(editIndex)).forEach(unit => {
        unit.skillIds = [...monster.skillIds];
      });
    }
    refreshMonsterUI();
    closeMonsterModal();
  } catch (error) {
    logError("monster", "몬스터 저장 처리 중 실패했습니다.", error);
    alert("몬스터 데이터를 저장하지 못했습니다.");
  }
}

async function deleteSelectedMonsters() {
  const checkedIndexes = [...document.querySelectorAll(".monster-check:checked")]
    .map(input => Number(input.value))
    .sort((a, b) => b - a);

  if (checkedIndexes.length === 0) {
    alert("삭제할 몬스터를 선택해주세요.");
    return;
  }

  const refs=await Dungeon.references(checkedIndexes.map(i=>monsterJson[i].id));
  if(refs.length) return alert("던전에서 먼저 제거하세요: "+refs.join(", "));
  checkedIndexes.forEach(index => monsterJson.splice(index, 1));
  try {
    await saveMonsterJson();
    refreshMonsterUI();
    updateStatusUI();
    renderBattleSelectionSummary();
  } catch (error) {
    logError("monster", "몬스터 삭제 처리 중 실패했습니다.", error);
    alert("몬스터 데이터를 저장하지 못했습니다.");
  }
}

function createEnemy(monsterIndex) {
  const monster = monsterJson[monsterIndex];
  if (!monster) {
    return null;
  }

  const role = monster.role;
  const fieldWidth = canvas.width || 400;
  const fieldHeight = canvas.height || 300;

  return {
    id: enemySquad.length,
    side: "enemy",
    role,
    name: `${monster.label}-${enemySquad.length + 1}`,
    hp: monster.hp,
    maxHp: monster.hp,
    mp: monster.mp,
    maxMp: monster.mp,
    st: monster.st,
    maxSt: monster.st,
    customResources: createBattleCustomResources(monster.customResources),
    atk: monster.atk,
    magic: monster.magic,
    speed: monster.speed,
    attackSpeed: monster.attackSpeed,
    castSpeed: monster.castSpeed,
    attackType: monster.attackType,
    attackSkillId: monster.attackSkillId ?? "",
    skillIds: [...(monster.skillIds ?? [])],
    entityGrade:monster.entityGrade ?? 2,
    sourceMonsterIndex: monsterIndex,
    defense: monster.defense,
    resistance: monster.resistance,
    attackRange: monster.attackRange,
    portrait: monster.portrait,
    faction: "몬스터",
    x: fieldWidth * (0.7 + Math.random() * 0.25),
    y: fieldHeight * (0.15 + Math.random() * 0.7),
    vx: 0,
    vy: 0,
    attackCooldown: 0,
    alive: true,
    stats: createStats(),
    effectType: null,
    effectTimer: 0
  };
}

function selectEnemy(monsterIndex) {
  if (battleMode !== "monster") {
    return;
  }

  const enemy = createEnemy(monsterIndex);
  if (!enemy) {
    alert("존재하지 않는 몬스터입니다.");
    return;
  }

  enemySquad.push(enemy);
  updateStatusUI();
  renderBattleSelectionSummary();
  log(`${enemy.name} 추가됨`);
}
