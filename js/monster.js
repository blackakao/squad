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
  MonsterManager.refresh();
}

function renderEnemyButtons() {
  enemyButtonsEl.innerHTML = monsterJson.map((monster, index) => (
    `<button onclick="selectEnemy(${index})">${escapeHtml(monster.label)}</button>`
  )).join("");
  renderBattleSelectionSummary();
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
    combatRules: monster.combatRules,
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
