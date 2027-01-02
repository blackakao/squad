// Browser page navigation and form option initialization. Loaded after ui.js.
// The player navigation replaces these developer-only disclosures.
document.addEventListener("click", event => {
  const open = document.querySelector(".dev-menu[open]");
  if (open && !open.contains(event.target)) open.open = false;
});
document.addEventListener("keydown", event => {
  if (event.key !== "Escape") return;
  const open = document.querySelector(".dev-menu[open]");
  if (!open) return;
  open.open = false;
  open.querySelector("summary").focus();
});
document.querySelectorAll(".dev-menu").forEach(menu => {
  menu.addEventListener("focusout", event => {
    if (event.relatedTarget && !menu.contains(event.relatedTarget)) menu.open = false;
  });
});

async function showPage(pageName) {
  document.querySelectorAll(".dev-menu[open]").forEach(menu => { menu.open = false; });
  if (!Accounts.allowed(pageName)) return;
  const catalog = document.getElementById("catalogPage");
  catalog.classList.toggle("hidden", pageName !== "catalog");
  if (pageName === "catalog" && !catalog.childElementCount) renderUiCatalog(catalog);
  const custom = ["users","bag"].includes(pageName);
  document.getElementById("usersPage").classList.toggle("hidden", !custom);
  RegionPage.open(pageName);
  document.getElementById("runePage")?.classList.toggle("hidden",pageName !== "rune");
  if (pageName === "rune") {await loadSkillJson();await loadRuneJson();await loadEntityJson();renderRunePage();renderExternalResources();}
  document.getElementById("synergyPage")?.classList.toggle("hidden", pageName !== "synergy");
  document.getElementById("simulationPage")?.classList.toggle("hidden", pageName !== "simulation");
  document.getElementById("iconPage").classList.toggle("hidden", pageName !== "icon");
  battlePageEl.classList.toggle("hidden", pageName !== "battle");
  monsterPageEl.classList.toggle("hidden", pageName !== "monster");
  characterPageEl.classList.toggle("hidden", pageName !== "character");
  factionPageEl.classList.toggle("hidden", pageName !== "faction");
  statsPageEl.classList.toggle("hidden", pageName !== "stats");
  recordPageEl.classList.toggle("hidden", pageName !== "record");
  equipmentPageEl.classList.toggle("hidden", pageName !== "equipment");
  itemPageEl.classList.toggle("hidden", pageName !== "item");
  categoryPageEl.classList.toggle("hidden", pageName !== "category");
  skillPageEl.classList.toggle("hidden", pageName !== "skill");
  imagePageEl.classList.toggle("hidden", pageName !== "image");
  layoutPageEl.classList.toggle("hidden", pageName !== "layout");
  logPageEl.classList.toggle("hidden", pageName !== "log");

  document.getElementById("dungeonPage").classList.toggle("hidden",pageName !== "dungeon");
  if (pageName === "dungeon") return Dungeon.open();
  if (custom) return Accounts.open(pageName);
  if (Accounts.player && ["character","stats","equipment"].includes(pageName)) {
    await Accounts.request("sync");
    if (pageName === "character") return renderCharacterTable();
    return pageName === "stats" ? renderStatsPage() : renderEquipmentPage();
  }
  if (pageName === "synergy") {
    await loadFactionJson();
    await loadSynergyJson();
    renderSynergyPage();
  } else if (pageName === "simulation") {
    await SimulationPage.open();
  } else if (pageName === "icon") {
    await renderIconPage();
  } else if (pageName === "monster") {
    if (!await MonsterManager.load()) return;
    enemySquad = [];
    refreshMonsterUI();
    updateStatusUI();
  } else if (pageName === "character") {
    await loadFactionJson();
    await loadSkillJson();
    await loadCharacterJson();
    playerSquad = [];
    selectedBattleCharacterIds.clear();
    refreshCharacterUI();
  } else if (pageName === "faction") {
    await loadFactionJson();
    await loadCharacterJson();
    renderFactionPage();
  } else if (pageName === "stats") {
    await loadCharacterJson();
    renderStatsPage();
  } else if (pageName === "record") {
    await loadBattleRecordsJson();
    renderBattleRecords();
  } else if (pageName === "equipment") {
    await loadCategoryJson();
    await loadSkillJson();
    await loadItemJson();
    await loadCharacterJson();
    renderEquipmentPage();
  } else if (pageName === "item") {
    await loadCategoryJson();
    await loadSkillJson();
    await loadItemJson();
    renderItemPage();
  } else if (pageName === "category") {
    await loadCategoryJson();
    await loadSkillJson();
    await loadItemJson();
    renderCategoryPage();
  } else if (pageName === "skill") {
    await loadSkillJson();
    await loadCharacterJson();
    await loadItemJson();
    renderSkillPage();
  } else if (pageName === "image") {
    renderImageGeneratorPage();
  } else if (pageName === "layout") {
    renderLayoutSettingsPage();
  } else if (pageName === "log") {
    renderLogPage();
  }

  if (pageName === "battle") {
    await loadSynergyJson();
    renderBattleEnemyControls();
    resizeCanvas();
  }
}

function initRoleOptions() {
  const roleOptions = ROLES.map(role => `<option value="${role}">${getRoleLabel(role)}</option>`).join("");
  characterRoleEl.innerHTML = roleOptions;
  itemSlotEl.innerHTML = EQUIPMENT_SLOTS.map(slot => `<option value="${slot.key}">${slot.label}</option>`).join("");
  renderCategoryOptions();
  if (itemSlotFilterEl) {
    itemSlotFilterEl.innerHTML = `<option value="all">전체</option>${EQUIPMENT_SLOTS.map(slot => `<option value="${slot.key}">${slot.label}</option>`).join("")}`;
  }
  renderCharacterFactionOptions();
}

function renderCharacterFactionOptions() {
  characterFactionEl.innerHTML = factionsJson.map(faction => `<option value="${escapeHtml(faction)}">${escapeHtml(faction)}</option>`).join("");
}

