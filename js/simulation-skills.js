// Loaded only by the fixed-catalog simulator. Editor definitions remain mutable.
function installSimulationSkillCache(catalog) {
  const definitions = new WeakSet(catalog);
  const stableSkills = new WeakSet(catalog);
  const combos = new WeakMap();
  const normalize = normalizeSkillCombo;
  normalizeSkillCombo = combo => {
    if (!combo || typeof combo !== "object") return null;
    if (!combos.has(combo)) combos.set(combo, normalize(combo));
    return combos.get(combo);
  };
  const executable = new WeakMap();
  const check = isSkillExecutable;
  isSkillExecutable = skill => {
    if (!stableSkills.has(skill)) return check(skill);
    if (!executable.has(skill)) executable.set(skill, check(skill));
    return executable.get(skill);
  };

  // Combat loadouts are replaced (summons/clones), not edited in place.
  const loadouts = new WeakMap();
  const limited = new WeakMap();
  const limit = limitOptionalSkillIds;
  limitOptionalSkillIds = ids => {
    if (!Array.isArray(ids)) return limit(ids);
    if (!limited.has(ids)) limited.set(ids, limit(ids));
    return limited.get(ids).slice();
  };
  const resolve = resolveSelectedSkillIds;
  resolveSelectedSkillIds = (ids, choices) => {
    if (!Array.isArray(ids)) return resolve(ids, choices);
    const prior = loadouts.get(ids);
    if (prior && prior.choices === choices) return prior.resolved.slice();
    const resolved = resolve(ids, choices);
    loadouts.set(ids, {choices, resolved});
    return resolved.slice();
  };

  const units = new WeakMap();
  const convert = getRuntimeSelectionSkill;
  getRuntimeSelectionSkill = (unit, skill) => {
    // Item/form variants and runtime copies are not catalog objects. Effect
    // modifiers, including nested modifiers, must be evaluated in live order.
    if (!unit || !definitions.has(skill) || skill.robotMode || skill.copyChoice ||
        skill.killChain || skill.className === "요정 사냥꾼" ||
        skill.id === "skill_class_taboo_attack" || skill.id === "skill_class_spellblade_strike" ||
        unit.activeEffects?.some(effect => effect.skillModifiers?.length)) {
      return convert(unit, skill);
    }
    let entry = units.get(unit);
    const melee = hasEquippedMeleeWeapon(unit);
    if (!entry || entry.ids !== unit.skillIds || entry.choices !== unit.skillSelections || entry.melee !== melee) {
      entry = {ids:unit.skillIds, choices:unit.skillSelections, melee, skills:new Map()};
      units.set(unit, entry);
    }
    if (!entry.skills.has(skill)) {
      const modifiers = getSelectedSkillModifiers(unit, skill);
      const dynamic = modifiers.some(m => m.coefficientSelfHpBelow || m.alternatingDamagePercent);
      const runtime = dynamic ? null : modifiers.length ? convert(unit, skill) : skill;
      if (runtime) stableSkills.add(runtime);
      entry.skills.set(skill, runtime);
    }
    return entry.skills.get(skill) ?? convert(unit, skill);
  };
}
