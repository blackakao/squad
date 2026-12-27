resizeCanvas();
window.addEventListener("resize", resizeCanvas);

async function initApp() {
  try {
    await Accounts.init();
    if (Accounts.player && !Accounts.data?.guild) return;
    loadLayoutSettings();
    log("앱 초기화를 시작합니다.", "main");
    await Promise.all([
      loadJsonFile("stRules").then(rows => { stRules = normalizeStRules(rows); }),
      loadJsonFile("baseStats").then(rows => { baseStats = normalizeBaseStats(rows); }),
      loadJsonFile("statRules").then(rows => { statRules = normalizeStatRules(rows); }),
      loadIconMappings(),
      loadMonsterJson(),
      loadFactionJson(),
      Accounts.player ? null : loadBattleRecordsJson(),
      loadCategoryJson()
    ]);
    if (!Accounts.player) await loadItemJson();
    await loadEntityJson();
    await loadSkillJson();
    await loadRuneJson();
    if (Accounts.player) {
      await loadSynergyJson();
      Accounts.start();
      gameLoop();
      return showPage("hub");
    }
    await loadCharacterJson();
    await loadTeamJson();
    await loadSynergyJson();

    initRoleOptions();
    refreshMonsterUI();
    refreshCharacterUI();
    renderBattleTeamButtons();
    renderBattleSelectionSummary();
    renderBattleRecords();
    renderItemPage();
    renderSkillPage();
    updateBattleButton();
    updateStatusUI();
    gameLoop();
    log("앱 초기화가 완료되었습니다.", "main");
  } catch (error) {
    logError("main", "앱 초기화 중 실패했습니다.", error);
    alert("앱 초기화 중 문제가 발생했습니다. 로그 페이지를 확인해주세요.");
  }
}

initApp();
