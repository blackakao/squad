// Browser-only item editor UI. Loaded after equipment.js.
function renderItemModifiers(item) {
  document.getElementById('itemStatModifiers').innerHTML=CHARACTER_STAT_DEFS.map(({key,label})=>`<label>${escapeHtml(label)}<input type="number" step="any" data-stat-key="${key}" value="${Number(item?.statModifiers?.[key])||0}"></label>`).join('');
  document.getElementById('itemSkillModifiers').innerHTML='';
  normalizeItemSkillModifiers(item?.skillModifiers).forEach(addItemSkillModifierRow);
}
function addItemSkillModifierRow(modifier=null) {
  const row=document.createElement('div');row.className='item-skill-modifier';
  const skills=skillsJson.filter(skill=>isSkillExecutable(skill) && !isDefaultSkill(skill.id));
  row.innerHTML=`<label>스킬<select class="item-modifier-skill" onchange="updateItemModifierTargets(this.closest('.item-skill-modifier'))"><option value="">스킬 선택</option>${skills.map(skill=>`<option value="${escapeHtml(skill.id)}">${escapeHtml(skill.name)}</option>`).join('')}</select></label><label>대상 효과 · 보조 항목<select class="item-modifier-target"></select></label><label>보정값<input class="item-modifier-value" type="number" step="any" value="${modifier?.value ?? 0}"></label><button type="button" onclick="this.closest('.item-skill-modifier').remove()">보조 삭제</button>`;
  document.getElementById('itemSkillModifiers').appendChild(row);
  if(modifier && !skills.some(s=>s.id===modifier.skillId)) row.querySelector('select').add(new Option('삭제되거나 미지원인 스킬',modifier.skillId));
  row.querySelector('select').value=modifier?.skillId ?? '';
  updateItemModifierTargets(row,modifier);
}
function updateItemModifierTargets(row, modifier=null) {
  const targets=getItemSkillTargets(getSkillById(row.querySelector('.item-modifier-skill').value));
  row.modifierTargets=targets;
  const select=row.querySelector('.item-modifier-target');
  select.innerHTML='<option value="">보조 항목 선택</option>'+targets.map((target,i)=>`<option value="${i}">${escapeHtml(target.label)}</option>`).join('');
  if (modifier) {
    const index=targets.findIndex(t=>t.target===modifier.target && t.signature===modifier.signature);
    if(index>=0) select.value=String(index);
    else {select.add(new Option('대상 변경됨 · 다시 선택하거나 삭제하세요','stale'));select.value='stale';}
  }
}
function readItemModifiers() {
  const statModifiers=normalizeItemStatModifiers(Object.fromEntries([...document.querySelectorAll('#itemStatModifiers input')].map(input=>[input.dataset.statKey,Number(input.value)])));
  const skillModifiers=[...document.querySelectorAll('.item-skill-modifier')].map(row=>{
    const skillId=row.querySelector('.item-modifier-skill').value;
    const selection=row.querySelector('.item-modifier-target').value;
    const target=selection!=='' ? row.modifierTargets[Number(selection)] : null;
    const value=Number(row.querySelector('.item-modifier-value').value);
    if(!skillId || !target || !Number.isFinite(value) || !value) throw new Error('스킬 보조의 스킬·대상·0이 아닌 보정값을 확인하세요.');
    return {skillId,target:target.target,signature:target.signature,value};
  });
  return {...(Object.keys(statModifiers).length ? {statModifiers} : {}),...(skillModifiers.length ? {skillModifiers} : {})};
}

function changeItemSlotFilter(slotKey) {
  selectedItemSlotFilter = slotKey;
  renderItemPage();
}

function openItemModal(index = "") {
  if (itemMutationPending) return;
  const item = itemsJson[index];
  if (item?.baseItemId) return openItemModal(itemsJson.findIndex(i=>i.id===item.baseItemId));
  const circle = document.getElementById("itemCircle");
  circle.value = item?.requiredCircle ?? 5;
  circle.disabled = !!item?.id.startsWith("item_basic_");
  itemModalTitleEl.innerText = item ? "아이템 수정" : "아이템 추가";
  itemEditIndexEl.value = item ? index : "";
  itemNameEl.value = item?.name ?? "";
  itemSlotEl.value = item?.slot ?? EQUIPMENT_SLOTS[0].key;
  renderCategoryOptions();
  itemWeaponCategoryEl.value = item?.weaponCategory || getWeaponCategories()[0]?.key || "";
  itemArmorCategoryEl.value = item?.armorCategory || getArmorCategories()[0]?.key || "";
  itemHpEl.value = item?.hp ?? 0;
  itemMpEl.value = item?.mp ?? 0;
  itemStEl.value = item?.st ?? 0;
  itemAtkEl.value = item?.atk ?? 0;
  itemMagicEl.value = item?.magic ?? 0;
  itemSpeedEl.value = item?.speed ?? 0;
  itemAttackSpeedEl.value = item?.attackSpeed ?? 0;
  itemCastSpeedEl.value = item?.castSpeed ?? 0;
  itemDefenseEl.value = item?.defense ?? 0;
  itemResistanceEl.value = item?.resistance ?? 0;
  itemAttackRangeEl.value = item?.attackRange ?? 0;
  syncItemWeaponFields(item?.attackSkillId ?? "");
  renderItemModifiers(item);
  document.getElementById("itemDeleteButton").classList.toggle("hidden", !item);
  itemModalEl.classList.remove("hidden");
}

function closeItemModal() {
  if (itemMutationPending) return;
  itemModalEl.classList.add("hidden");
  itemFormEl.reset();
}


// Equipment page and character selection rendering.
let inspectedSlot = "";
let showAllGearStats = false;

function renderEquipmentPage() {
  endEquipmentDrag();
  inspectedSlot = selectedInventoryItemId = "";
  if (!characterJson.length) {
    selectedEquipmentCharacterIndex = "";
  } else if (selectedEquipmentCharacterIndex === "" || !characterJson[selectedEquipmentCharacterIndex]) {
    selectedEquipmentCharacterIndex = characterEntriesByName()[0][0];
  }

  renderEquipmentCharacterButtons();
  renderEquipmentSetControls();
  renderEquipmentSlots();
  initEquipmentFilters();
  renderEquipmentItemTable();
}

function renderEquipmentCharacterButtons() {
  equipmentCharacterButtonsEl.innerHTML = characterEntriesByName().map(([index,character]) => `
    <button
      type="button"
      class="stat-character-button ${Number(selectedEquipmentCharacterIndex) === index ? "selected" : ""}"
      onclick="selectEquipmentCharacter(${index})"
    >
      ${renderBattleCharacterButtonContent(character)}
    </button>
  `).join("");
}

let selectedInventoryItemId = "";
let equipmentDragState = null;

function equipmentItemIcon(item, slotKey = "") {
  const icon = item?.icon && safeCategoryIcon(item.icon);
  if (icon) {
    return `<span class="equipment-icon"><span class="category-icon"><img src="${escapeHtml(icon)}" alt="${escapeHtml(item.name)}"></span></span>`;
  }
  return `<span class="equipment-icon">${equipmentCategoryIcon(item, slotKey)}</span>`;
}

function equipmentCategoryIcon(item, slotKey = "") {
  const group = item?.weaponCategory ? "weapon" : item?.armorCategory ? (item.slot === "bottom" ? "armorBottom" : "armor") : "slot";
  const key = item?.weaponCategory || item?.armorCategory || item?.slot || slotKey;
  const label = group === "weapon" ? getWeaponCategoryLabel(key) : item?.armorCategory ? `${getArmorCategoryLabel(key)} ${getSlotLabel(item.slot)}` : getSlotLabel(key);
  return renderCategoryIcon(group, key, label);
}

// Equipment slots and set control rendering.
function renderEquipmentSlots() {
  const character = characterJson[selectedEquipmentCharacterIndex];
  if (!character) {
    equipmentSlotGridEl.innerHTML = `<div class="empty-text">캐릭터를 선택하세요.</div>`;
    return;
  }

  const equipment = createEquipmentSlots(character.equipment, character);
  const rules = getEffectiveEquipmentRules(character);
  equipmentSlotGridEl.innerHTML = `<div class="equipment-rule-summary">현재 ${circleInfo(character.growth).circle}서클</div>` + (isDualWielding(character) ? `<div class="equipment-rule-summary">${dualWieldSummary()}</div>` : "") + (rules.robotModeWeapons ? `<div class="equipment-rule-summary">모드별 주무기 4칸 · 현재 모드의 무기만 적용 · 방어구 공용</div>` : `<div class="equipment-rule-summary">추가 무기 ${rules.extraWeaponSlots}칸 · 양손 무기 ${rules.twoHandSingleSlot ? "단일 슬롯" : "두 슬롯 점유"} · 집중 감산 ${rules.sameTargetWeaponPenaltyPercent}%</div>`) + getCharacterEquipmentSlots(character).map(slot => {
    const item = getItemById(equipment[slot.key]);
    return `
      <div class="equipment-slot ${item ? "occupied" : ""}" data-slot="${slot.key}" ondragover="allowEquipmentDrop(event)" ondragleave="this.classList.remove('drop-hover')" ondrop="dropEquipmentItem(event, '${slot.key}')">
        <button type="button" class="equipment-slot-target" title="${escapeHtml(slot.label + ' · ' + (item?.name || '비어 있음'))}" onclick="selectEquipmentSlot('${slot.key}')" ${item ? `draggable="true" data-item-id="${escapeHtml(item.id)}" ondragstart="dragEquipmentItem(event, this.dataset.itemId, '${slot.key}')" ondragend="endEquipmentDrag()"` : ""}>
          ${equipmentItemIcon(item,slot.key)}
          <span class="gear-caption"><small>${escapeHtml(slot.label)}</small><strong>${escapeHtml(item?.name || "비어 있음")}</strong></span>
        </button>
        <button type="button" class="equipment-unequip" aria-label="${escapeHtml(slot.label)} 해제" onclick="unequipItem('${slot.key}')" ${item ? "" : "disabled"} title="해제">×</button>
      </div>
    `;
  }).join("");
}

function renderEquipmentSetControls() {
  const character = characterJson[selectedEquipmentCharacterIndex];
  if (!character) {
    document.getElementById("gearOwner").textContent = "";
    equipmentSetControlsEl.innerHTML = "";
    return;
  }
  document.getElementById("gearOwner").textContent = character.name;
  const normalized = normalizeCharacterEquipmentSets(character);
  character.equipmentSets = normalized.equipmentSets;
  character.activeEquipmentSet = normalized.activeEquipmentSet;
  equipmentSetControlsEl.innerHTML = `<label>장비 세트 <select aria-label="장비 세트" onchange="activateEquipmentSet(this.value)">${normalized.equipmentSets.map((set, index) => `<option value="${index}" ${index === normalized.activeEquipmentSet ? "selected" : ""}>${escapeHtml(set.name)}</option>`).join("")}</select></label><button type="button" onclick="copyActiveEquipmentSet()" ${normalized.equipmentSets.length >= 3 ? "disabled" : ""}>복제</button><button type="button" onclick="deleteActiveEquipmentSet()" ${normalized.equipmentSets.length <= 1 ? "disabled" : ""}>삭제</button>`;
}


// Equipment inventory list and detail rendering.
function renderEquipmentItemTable() {
  const query = document.getElementById("equipmentItemSearch").value.trim().toLocaleLowerCase();
  const filteredItems = getFilteredItems(selectedEquipmentItemSlotFilter).filter(({item}) => item.name.toLocaleLowerCase().includes(query));
  if (!filteredItems.some(({item})=>item.id===selectedInventoryItemId) && selectedInventoryItemId) inspectedSlot = selectedInventoryItemId = "";
  document.getElementById("equipmentItemCount").textContent = `${filteredItems.length}개`;
  equipmentItemTableBodyEl.innerHTML = filteredItems.map(({ item }) => `
    <button type="button" class="inventory-item ${selectedInventoryItemId === item.id ? 'selected' : ''}" draggable="true" data-item-id="${escapeHtml(item.id)}"
      aria-pressed="${selectedInventoryItemId === item.id}" title="${escapeHtml(item.name + '\n' + getSlotLabel(item.slot) + '\n' + getItemStatSummary(item))}"
      onclick="selectInventoryItem(this.dataset.itemId)" ondragstart="dragEquipmentItem(event, this.dataset.itemId)" ondragend="endEquipmentDrag()">
      ${equipmentItemIcon(item)}<span class="inventory-item-name">${item.requiredCircle}서클 · ${escapeHtml(item.name)}</span>
    </button>
  `).join("") || `<p class="empty-text">조건에 맞는 아이템이 없습니다.</p>`;
  renderInventoryItemDetail();
}

function selectEquipmentSlot(key) {
  const character = characterJson[selectedEquipmentCharacterIndex];
  const item = getItemById(selectedInventoryItemId);
  if (item && canEquipItemToSlot(item,key,character)) return equipSelectedInventoryItem(key);
  selectedInventoryItemId = "";
  inspectedSlot = key;
  renderEquipmentItemTable();
}

function selectInventoryItem(itemId) {
  const character = characterJson[selectedEquipmentCharacterIndex];
  const item = getItemById(itemId);
  const slots = character ? getCharacterEquipmentSlots(character).filter(s=>canEquipItemToSlot(item,s.key,character) && hasEquipmentCopy(item,character,s.key)) : [];
  inspectedSlot = (slots.find(s=>s.key===inspectedSlot) || slots.find(s=>!character.equipment[s.key]) || slots[0])?.key || "";
  selectedInventoryItemId = itemId;
  renderInventoryItemDetail();
}

function renderInventoryItemDetail() {
  const character = characterJson[selectedEquipmentCharacterIndex];
  const slots = character ? getCharacterEquipmentSlots(character) : [];
  const slot = slots.find(s=>s.key===inspectedSlot);
  const candidate = getItemById(selectedInventoryItemId);
  const item = candidate || getItemById(character?.equipment?.[inspectedSlot]);
  const compatible = slots.filter(s=>canEquipItemToSlot(item,s.key,character));
  const available = compatible.filter(s=>hasEquipmentCopy(item,character,s.key));
  const detail = document.getElementById("equipmentItemDetail");
  equipmentItemTableBodyEl.querySelectorAll("[data-item-id]").forEach(el=>{
    const selected = el.dataset.itemId===selectedInventoryItemId;
    el.classList.toggle("selected",selected);
    el.setAttribute("aria-pressed",String(selected));
  });
  equipmentSlotGridEl.querySelectorAll("[data-slot]").forEach(el=>{
    el.classList.toggle("compatible",!!candidate && available.some(s=>s.key===el.dataset.slot));
    el.classList.toggle("inspected",el.dataset.slot===inspectedSlot);
    el.querySelector("button").setAttribute("aria-pressed",String(el.dataset.slot===inspectedSlot));
  });
  renderEquipmentAbilityPreview(candidate,slot);
  if (!item) {
    detail.innerHTML = `<div class="gear-hint"><strong>${slot ? escapeHtml(slot.label)+" · 비어 있음" : "아이템 정보"}</strong>
      <span>장비 슬롯이나 인벤토리의 아이템을 선택하세요.</span>
      <span>아이콘을 슬롯으로 끌면 장착하고, 인벤토리로 끌면 해제합니다.</span></div>`;
    return;
  }
  const stats = ABILITY_ROWS.filter(([,key])=>Number(item[key])).map(([label,key])=>
    `<span>${label} <b>${formatSignedValue(item[key])}</b></span>`).join("");
  const extras = getItemExtraDetails({...item,...Object.fromEntries(ITEM_SECONDARY_STATS.map(([,key])=>[key,0]))});
  const skill = getSkillById(item.attackSkillId);
  const type = [getItemCategoryLabel(item), ...(isWeaponItem(item) ? [getHandTypeLabel(item.handType),getWeaponAttackTypeLabel(getWeaponCategory(item.weaponCategory)?.attackType)] : [])].join(" · ");
  if (candidate && available.length && !available.includes(slot)) {
    inspectedSlot = available[0].key;
    return renderInventoryItemDetail();
  }
  const same = slot && character.equipment[slot.key]===item.id;
  detail.innerHTML = `<div class="gear-info">
    <div class="gear-heading">${equipmentItemIcon(item)}<div><strong>${escapeHtml(item.name)}</strong><div>${escapeHtml(type)}</div></div></div>
    <div class="gear-values">${stats || "기본 능력치 없음"}</div>
    <div>요구 ${item.requiredCircle}서클 · 현재 ${character ? circleInfo(character.growth).circle+"서클" : "선택 없음"}</div>
    <div>${available.length ? "착용 가능 · "+escapeHtml(available.map(s=>s.label).join(", ")) :
      !character ? "캐릭터를 선택하세요" : circleInfo(character.growth).circle < item.requiredCircle ? "착용 불가 · 서클 부족" : compatible.length ? "착용 불가 · 보유 수량 모두 착용 중" : "착용 불가 · 직업 또는 부위 제한"}</div>
    ${item.description ? `<p>${escapeHtml(item.description)}</p>` : ""}
    ${skill || extras.length ? `<div class="gear-effects"><b>특수 효과</b> ${[skill?.name,skill?.description,...extras].filter(Boolean).map(escapeHtml).join("<br>")}</div>` : ""}
    ${renderWeaponDpsPreview(character,item)}
    </div><div class="gear-actions">
    ${candidate && available.length ? `<select aria-label="장착 위치" onchange="inspectedSlot=this.value;renderInventoryItemDetail()">${available.map(s=>`<option value="${s.key}" ${s===slot?"selected":""}>${escapeHtml(s.label)} · ${escapeHtml(getItemById(character.equipment[s.key])?.name || "비어 있음")}</option>`).join("")}</select>
      <button class="gear-apply" type="button" onclick="equipSelectedInventoryItem(inspectedSlot)" ${same?"disabled":""}>${same?"장착 중":character.equipment[inspectedSlot]?"교체":"장착"}</button>` :
      candidate ? "<span>장착 불가</span>" : `<strong>${escapeHtml(slot.label)} · 장착 중</strong>`}
    ${same ? '<button class="gear-remove" type="button" onclick="unequipItem(inspectedSlot)">해제</button>' : ""}
    <button type="button" onclick="inspectedSlot='';selectInventoryItem('')">닫기</button></div>`;
}

function renderEquipmentAbilityPreview(candidate,slot) {
  const character = characterJson[selectedEquipmentCharacterIndex];
  const power = document.getElementById("equipmentCombatPower");
  if (!character) {
    equipmentAbilityPreviewEl.innerHTML = power.innerHTML = "";
    return;
  }
  // Simulate on a fresh slot map; never touch the active set or save from a preview.
  const changing = slot && (candidate || character.equipment[slot.key]);
  const before = changing ? character : {...character,equipment:{}};
  const after = {...character,equipment:createEquipmentSlots(character.equipment,character)};
  if (changing) {
    if (candidate) equipItemToSlot(after.equipment,candidate,slot.key,character);
    else removeEquipmentFromSlot(after,slot.key);
  }
  const labels = changing ? ["현재",candidate?"장착 후":"해제 후"] : ["무장비","현재"];
  const from = getCharacterStatPreview(before), to = getCharacterStatPreview(after);
  const current = getCharacterCombatPower(before), next = getCharacterCombatPower(after);
  power.innerHTML = renderCombatPowerComparison(current,next,labels);
  if (changing && isDualWielding(before) !== isDualWielding(after)) {
    power.insertAdjacentHTML("beforeend", `<small>${labels[1]}: ${isDualWielding(after) ? dualWieldSummary() : "쌍수 해제"}</small>`);
  }
  power.querySelector('[data-cp="delta"]').className = gearDeltaClass(next.total-current.total);
  const rows = ABILITY_ROWS.map(([label,key])=>({label,key,delta:Math.round((to[key]-from[key])*100)/100}));
  const main = ["atk","magic","defense","resistance","hp","attackRange"];
  const ordered = [...rows].sort((a,b)=>Number(!!b.delta)-Number(!!a.delta) || Number(main.includes(b.key))-Number(main.includes(a.key)));
  equipmentAbilityPreviewEl.innerHTML = `<div class="gear-stat-title"><strong>능력치 변화 <small>${labels[0]} → ${labels[1]}</small></strong>
    <button type="button" aria-expanded="${showAllGearStats}" onclick="showAllGearStats=!showAllGearStats;renderInventoryItemDetail()">${showAllGearStats?"주요 능력치":"전체 보기"} ${showAllGearStats?"▴":"▾"}</button></div>
    <div class="gear-stat-list ${showAllGearStats?"expanded":""}">${(showAllGearStats ? rows : ordered.slice(0,6)).map(({label,key,delta})=>
    `<div><b>${label}</b><span aria-label="${labels[0]}">${from[key]}</span> → <strong aria-label="${labels[1]}">${to[key]}</strong><em class="${gearDeltaClass(delta)}">${delta ? formatSignedValue(delta) : "—"}</em></div>`).join("")}</div>`;
}

function gearDeltaClass(delta) {
  return delta>0 ? "gear-up" : delta<0 ? "gear-down" : "";
}

function selectEquipmentCharacter(index) {
  selectedEquipmentCharacterIndex = index;
  renderEquipmentPage();
}


// Drag-and-drop presentation handlers. Equipment mutations stay in equipment.js.
function dragEquipmentItem(event, itemId, sourceSlot = "") {
  endEquipmentDrag();
  const item = getItemById(itemId);
  if (!item) { event.preventDefault(); return; }
  inspectedSlot = sourceSlot;
  selectInventoryItem(itemId);
  const preview = event.currentTarget.querySelector('.equipment-icon').cloneNode(true);
  preview.classList.add('equipment-drag-preview');
  preview.querySelectorAll('img').forEach(img => img.removeAttribute('data-icon-background'));
  document.body.appendChild(preview);
  equipmentDragState = {itemId, sourceSlot, source: event.currentTarget, preview};
  event.dataTransfer.setData("text/plain", itemId);
  event.dataTransfer.effectAllowed = 'copyMove';
  event.dataTransfer.setDragImage(preview, 34, 34);
  event.currentTarget.classList.add('is-dragging');
  const character = characterJson[selectedEquipmentCharacterIndex];
  equipmentSlotGridEl.querySelectorAll('[data-slot]').forEach(el => {
    const allowed = !!character && canEquipItemToSlot(item, el.dataset.slot, character);
    el.classList.toggle('drop-allowed', allowed);
    el.classList.toggle('drop-blocked', !allowed);
  });
}

function allowEquipmentDrop(event) {
  if (!equipmentDragState) return;
  event.preventDefault();
  const allowed = event.currentTarget.classList.contains('drop-allowed');
  event.dataTransfer.dropEffect = allowed ? 'copy' : 'none';
  event.currentTarget.classList.toggle('drop-hover', allowed);
}

function endEquipmentDrag() {
  equipmentDragState?.preview.remove();
  equipmentDragState?.source.classList.remove('is-dragging');
  equipmentDragState = null;
  equipmentSlotGridEl.querySelectorAll('[data-slot]').forEach(el => el.classList.remove('drop-allowed', 'drop-blocked', 'drop-hover'));
  document.querySelector('.equipment-inventory')?.classList.remove('drop-hover');
}

function allowInventoryReturn(event) {
  if (!equipmentDragState?.sourceSlot) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = 'move';
  event.currentTarget.classList.add('drop-hover');
}

function returnEquipmentItem(event) {
  if (!equipmentDragState?.sourceSlot) return;
  event.preventDefault();
  const slot = equipmentDragState.sourceSlot;
  endEquipmentDrag();
  return unequipItem(slot);
}

function changeEquipmentItemSlotFilter(slotKey) {
  selectedEquipmentItemSlotFilter = selectedEquipmentItemSlotFilter === slotKey ? "all" : slotKey;
  for (const button of equipmentItemSlotFilterEl.children) {
    button.setAttribute("aria-pressed", String(button.dataset.slot === selectedEquipmentItemSlotFilter));
  }
  renderEquipmentItemTable();
}

// Item table sorting and rendering.
function sortItemTable(key) {
  if (!ITEM_TABLE_COLUMNS.some(([k])=>k===key)) return;
  itemTableSort={key,direction:itemTableSort.key===key ? -itemTableSort.direction : 1};
  renderItemPage();
}
function renderItemPage() {
  if (!itemTableBodyEl) return;
  initEquipmentFilters();
  const header=document.getElementById('itemTableHeader');
  if (!header.children.length) header.innerHTML=ITEM_TABLE_COLUMNS.map(([key,label])=>`<th scope="col" data-sort-key="${key}" onclick="sortItemTable('${key}')"><button type="button" class="item-sort-button">${label}<span aria-hidden="true"></span></button></th>`).join('')+'<th scope="col">요구 서클 · 구분</th><th scope="col">수정</th>';
  header.querySelectorAll('[data-sort-key]').forEach(th=>{
    const active=th.dataset.sortKey===itemTableSort.key;
    th.setAttribute('aria-sort',active ? itemTableSort.direction===1 ? 'ascending' : 'descending' : 'none');
    th.querySelector('span').textContent=active ? itemTableSort.direction===1 ? ' ↑' : ' ↓' : '';
  });
  const circle=Number(document.getElementById("itemCircleFilter").value);
  const items=getFilteredItems(selectedItemSlotFilter).filter(({item})=>!circle || item.requiredCircle===circle);
  if (itemTableSort.key) items.sort((a,b)=>{
    const x=getItemSortValue(a.item,itemTableSort.key), y=getItemSortValue(b.item,itemTableSort.key);
    return (typeof x==='number' ? x-y : x.localeCompare(y,'ko',{numeric:true}))*itemTableSort.direction || a.index-b.index;
  });
  itemTableBodyEl.innerHTML=items.map(({item,index})=>{
    const details=getItemExtraDetails(item);
    const skillCount=normalizeItemSkillModifiers(item.skillModifiers).length;
    const statDetails=details.slice(0,details.length-skillCount);
    const summary=[...statDetails.slice(0,2),...(statDetails.length>2 ? [`외 ${statDetails.length-2}`] : []),...(skillCount ? [`스킬 보조 ${skillCount}`] : [])].join(' · ');
    return `<tr data-item-index="${index}">
      <td><div class="item-category"><span aria-hidden="true">${equipmentCategoryIcon(item)}</span>${escapeHtml(getItemCategoryLabel(item))}</div></td>
      <td><div class="item-identity">${equipmentItemIcon(item)}<strong>${escapeHtml(item.name)}</strong></div></td>
      <td>${isWeaponItem(item) ? item.handType==='twoHand' ? '양손' : '한손' : '-'}</td>
      ${['atk','magic','defense','resistance','attackRange'].map(key=>`<td class="item-number ${Number(item[key]) ? '' : 'item-zero'}">${Number(item[key])||'-'}</td>`).join('')}
      <td>${escapeHtml(getItemSortValue(item,'skill')||'-')}</td>
      <td>${details.length ? `<details class="item-extra"><summary>${escapeHtml(summary)}</summary><ul>${details.map(text=>`<li>${escapeHtml(text)}</li>`).join('')}</ul></details>` : '<span class="item-zero">-</span>'}</td>
      <td title="${escapeHtml(item.baseItemId || item.id)}">${item.requiredCircle}서클 · ${item.baseItemId ? "기본 자동 계산" : item.id.startsWith("item_basic_") ? "기본 원본" : "일반"}</td>
      <td><button type="button" onclick="openItemModal(${index})">${item.baseItemId ? "원본 수정" : "수정"}</button></td></tr>`;
  }).join('') || '<tr><td colspan="12">표시할 아이템이 없습니다.</td></tr>';
}


// Equipment filter and item editor presentation helpers.
function getSlotLabel(slotKey) {
  return EQUIPMENT_SLOTS.find(slot => slot.key === slotKey)?.label ?? slotKey;
}

function getSlotOptionsHtml() {
  return `<option value="all">전체</option>${EQUIPMENT_SLOTS.map(slot => `<option value="${slot.key}">${slot.label}</option>`).join("")}`;
}

function initEquipmentFilters() {
  if (itemSlotFilterEl) {
    itemSlotFilterEl.innerHTML = getSlotOptionsHtml();
    itemSlotFilterEl.value = selectedItemSlotFilter;
  }

  if (equipmentItemSlotFilterEl) {
    equipmentItemSlotFilterEl.innerHTML = EQUIPMENT_SLOTS.map(({ key, label }) => {
      const name = ({ mainWeapon: "주장비", subWeapon: "보조장비" })[key] ?? label;
      return `<button type="button" data-slot="${key}" aria-label="${name}" aria-pressed="${selectedEquipmentItemSlotFilter === key}"
        title="${name} · 다시 누르면 전체 보기" onclick="changeEquipmentItemSlotFilter(this.dataset.slot)">
        ${renderCategoryIcon("slot", key, name)}</button>`;
    }).join("");
  }
}

function getItemSkillOptions(selected) {
  if (itemSlotEl.value !== "special") return getSkillOptionsHtml(selected);
  return '<option value="">없음</option>' + skillsJson.filter(skill => skill.specialEquipment)
    .map(keyedItemOption).join("");
}

function keyedItemOption(skill) {
  return `<option value="${escapeHtml(skill.id)}">${escapeHtml(skill.name)} · ${escapeHtml(skill.description)}</option>`;
}

function syncItemWeaponFields(selected = itemAttackSkillEl?.value ?? "") {
  const isAccessory = itemSlotEl.value === "accessory";
  itemAttackRangeEl.closest(".form-row").classList.toggle("hidden", isAccessory);
  if (isAccessory) itemAttackRangeEl.value = 0;
  const isSpecial = itemSlotEl.value === "special";
  if (itemAttackSkillEl) {
    itemAttackSkillEl.innerHTML = getItemSkillOptions(selected);
    itemAttackSkillEl.value = selected;
    if (itemAttackSkillEl.selectedIndex < 0) itemAttackSkillEl.value = "";
  }
  const isWeapon = isWeaponSlot(itemSlotEl.value);
  const isArmor = isArmorSlot(itemSlotEl.value);
  const weaponCategory = getWeaponCategory(itemWeaponCategoryEl.value);
  document.querySelectorAll(".item-weapon-field").forEach(row => {
    row.classList.toggle("hidden", !isWeapon && !(isSpecial && row.contains(itemAttackSkillEl)));
  });
  document.querySelectorAll(".item-armor-field").forEach(row => {
    row.classList.toggle("hidden", !isArmor);
  });
  if (isWeapon && weaponCategory) {
    if (itemAttackSkillEl) itemAttackSkillEl.value=getWeaponAttackSkillId(weaponCategory.key,itemAttackSkillEl.value);
    itemHandTypeEl.value = getHandTypeLabel(weaponCategory.handType);
    itemWeaponSlotTypeEl.value = getWeaponSlotTypeLabel(weaponCategory.slotType);
    itemAttackRangeEl.value = weaponCategory.attackRange;
    itemAttackSpeedEl.value = weaponCategory.attackSpeed;
    itemCastSpeedEl.value = weaponCategory.castSpeed;
    itemAttackRangeEl.disabled = true;
    itemAttackSpeedEl.disabled = true;
    itemCastSpeedEl.disabled = true;
    if (itemAttackSkillEl) {
      itemAttackSkillEl.disabled = false;
    }
  } else {
    itemHandTypeEl.value = "";
    itemWeaponSlotTypeEl.value = "";
    itemAttackRangeEl.disabled = isAccessory;
    itemAttackSpeedEl.disabled = false;
    itemCastSpeedEl.disabled = false;
    if (itemAttackSkillEl && !isSpecial) {
      itemAttackSkillEl.value = "";
      itemAttackSkillEl.disabled = true;
    }
  }
}


// Item summary and filtered list view helpers.
function formatSignedValue(value) {
  const number = Number(value) || 0;
  return number > 0 ? `+${number}` : String(number);
}

function getItemStatSummary(item) {
  const weaponSummary = isWeaponItem(item)
    ? [`무기 카테고리 ${getWeaponCategoryLabel(item.weaponCategory)}`, `착용 방식 ${getHandTypeLabel(item.handType)}`, `착용 가능 슬롯 ${getWeaponSlotTypeLabel(getWeaponCategory(item.weaponCategory)?.slotType)}`, `공격 타입 ${getWeaponAttackTypeLabel(getWeaponCategory(item.weaponCategory)?.attackType)}`, `작동스킬 ${getSkillById(item.attackSkillId)?.name ?? "기본 공격"}`]
    : item.slot === "special" && item.attackSkillId ? [getSkillById(item.attackSkillId)?.description || ""] : [];
  const armorSummary = isArmorSlot(item.slot)
    ? [`방어구 카테고리 ${getArmorCategoryLabel(item.armorCategory)}`]
    : [];
  const statSummary = ABILITY_ROWS
    .map(([label, key]) => Number(item[key]) ? `${label} ${formatSignedValue(item[key])}` : "")
    .filter(Boolean);

  const modifierSummary = getItemExtraDetails({...item,...Object.fromEntries(ITEM_SECONDARY_STATS.map(([,key])=>[key,0]))});
  return [...weaponSummary, ...armorSummary, ...statSummary, ...modifierSummary].join("\n") || "능력치 없음";
}

function getFilteredItems(slotFilter) {
  return itemsJson
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => {
      if (slotFilter === "all") {
        return true;
      }

      if (isWeaponSlot(slotFilter)) {
        return isWeaponItem(item) && canEquipItemToSlot(item, slotFilter);
      }

      return item.slot === slotFilter;
    });
}


// Item table category, details and sorting values.
function getItemCategoryLabel(item) {
  return isWeaponItem(item) ? getWeaponCategoryLabel(item.weaponCategory) : isArmorSlot(item.slot) ? getArmorCategoryLabel(item.armorCategory) : getSlotLabel(item.slot);
}
function getItemExtraDetails(item) {
  const isWeapon = isWeaponItem(item);
  const extraStats = ITEM_SECONDARY_STATS.filter(([, key]) => {
    if (isWeapon && (key === 'attackSpeed' || key === 'castSpeed')) return false;
    return Number(item[key]);
  });
  return [...extraStats.map(([label,key])=>`${label} ${formatSignedValue(item[key])}`),
    ...CHARACTER_STAT_DEFS.filter(({key})=>Number(item.statModifiers?.[key])).map(({label,key})=>`${label} ${formatSignedValue(item.statModifiers[key])}`),
    ...normalizeItemSkillModifiers(item.skillModifiers).map(row=>{
      const skill=getSkillById(row.skillId);
      const target=getItemSkillTargets(skill).find(t=>t.target===row.target && t.signature===row.signature);
      return `${skill?.name ?? '삭제된 스킬'} · ${target?.label ?? '대상 변경됨 (미적용)'} ${formatSignedValue(row.value)}`;
    })];
}
function getItemSortValue(item,key) {
  if (['atk','magic','defense','resistance','attackRange'].includes(key)) return Number(item[key])||0;
  if (key==='category') return getItemCategoryLabel(item);
  if (key==='handType') return getHandTypeLabel(item.handType);
  if (key==='skill') return item.slot === 'special' ? getSkillById(item.attackSkillId)?.name ?? '' : isWeaponItem(item) ? getSkillById(item.attackSkillId)?.name ?? '기본 공격' : '';
  if (key==='extra') return getItemExtraDetails(item).join(' · ');
  return item.name;
}
