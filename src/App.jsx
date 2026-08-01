import React, { useEffect, useMemo, useRef, useState } from "react";

const STORAGE_KEY = "dnd-initiative-canvas-v2";

const CONDITIONS = {
  Blinded: "Cannot see. Attacks against you have advantage; your attacks have disadvantage.",
  Charmed: "Cannot attack the charmer. Charmer has advantage on social checks.",
  Frightened: "Disadvantage while source is visible. Cannot willingly move closer.",
  Grappled: "Speed is 0.",
  Incapacitated: "No actions, bonus actions, or reactions.",
  Invisible: "Attacks against you have disadvantage; your attacks have advantage.",
  Paralyzed: "Incapacitated. Cannot move or speak. Melee hits crit.",
  Poisoned: "Disadvantage on attacks and ability checks.",
  Prone: "Own attacks disadvantage. Melee attacks against you advantage.",
  Restrained: "Speed 0. Attacks against you advantage. Dex saves disadvantage.",
  Stunned: "Incapacitated. Cannot move. Auto-fail Str and Dex saves.",
  Unconscious: "Incapacitated, prone, drops held items. Melee hits crit.",
  Blessed: "+1d4 to attacks and saves.",
  Hasted: "+2 AC, advantage Dex saves, extra action, doubled speed.",
  Slowed: "Half speed, minus 2 AC and Dex saves, limited actions."
};

const CLASS_META = {
  druid: { label: "Druid", mark: "🌿", tint: "#ecfdf5", fg: "#166534", ring: "#bbf7d0" },
  paladin: { label: "Paladin", mark: "🛡", tint: "#eff6ff", fg: "#1e40af", ring: "#bfdbfe" },
  cleric: { label: "Cleric", mark: "✚", tint: "#fefce8", fg: "#854d0e", ring: "#fde68a" },
  warlock: { label: "Warlock", mark: "◉", tint: "#f5f3ff", fg: "#5b21b6", ring: "#ddd6fe" },
  rogue: { label: "Rogue", mark: "🗡", tint: "#f8fafc", fg: "#334155", ring: "#cbd5e1" }
};

const ROLE_META = {
  standard: { label: "Std", long: "Standard", mark: "◆", tint: "#f8fafc", fg: "#475569", ring: "#cbd5e1" },
  minion: { label: "Min", long: "Minion", mark: "•", tint: "#f0fdf4", fg: "#166534", ring: "#bbf7d0" },
  elite: { label: "Elite", long: "Elite", mark: "⬢", tint: "#fffbeb", fg: "#92400e", ring: "#fde68a" },
  boss: { label: "Boss", long: "Boss", mark: "★", tint: "#fef2f2", fg: "#991b1b", ring: "#fecaca" }
};

const CONDITION_TONES = {
  red: ["Paralyzed", "Stunned", "Unconscious", "Incapacitated"],
  amber: ["Blinded", "Charmed", "Frightened", "Grappled", "Poisoned", "Prone", "Restrained", "Slowed"],
  green: ["Blessed", "Hasted"],
  violet: ["Invisible"]
};

const STARTER_PARTY = [
  { name: "Orryn", cls: "druid", kind: "pc", role: "standard", ac: 15, maxHP: 38, initMod: 2, notes: "Urban druid. Watch concentration.", traits: "Flexible control and utility. Use terrain, animals, weather, and people as leverage.", actions: "Produce Flame, Thorn Whip, Healing Word, control spell." },
  { name: "Sigurd", cls: "paladin", kind: "pc", role: "standard", ac: 17, maxHP: 46, initMod: 1, notes: "Paladin front line. Protects allies.", traits: "Anchor the line. Smite when the hit matters. Keep a reaction in mind.", actions: "Attack, Divine Smite, Lay on Hands, hold the line." },
  { name: "Aelith", cls: "cleric", kind: "pc", role: "standard", ac: 16, maxHP: 36, initMod: 1, notes: "Cleric support. Watch healing and buffs.", traits: "Stabilise the party, maintain buffs, punish clustered enemies.", actions: "Bless, Healing Word, Sacred Flame, Spiritual Weapon." },
  { name: "Ingvi", cls: "rogue", kind: "pc", role: "standard", ac: 16, maxHP: 41, initMod: 3, notes: "Skirmisher.", traits: "Use cover, mobility and advantage. Mark likely Sneak Attack target.", actions: "Strike, disengage, hide, pressure priority target." },
  { name: "Astra", cls: "warlock", kind: "pc", role: "standard", ac: 14, maxHP: 34, initMod: 2, notes: "Warlock. Strong ranged pressure.", traits: "Short-rest resource pressure. Track Hex or concentration spell.", actions: "Eldritch Blast, Hex, invocation utility." }
];

const STARTER_LIBRARY = [
  { name: "Goblin", kind: "monster", role: "minion", ac: 15, maxHP: 7, initMod: 2, notes: "Nimble Escape. Cowardly unless led.", traits: "Nimble Escape. Morale breaks quickly if isolated or leader drops.", actions: "Scimitar +4, 1d6+2. Shortbow +4, 1d6+2. Bonus: Hide or Disengage." },
  { name: "Hobgoblin Captain", kind: "monster", role: "elite", ac: 17, maxHP: 39, initMod: 1, notes: "Commander. Uses allies well.", traits: "Leadership. Martial Advantage if allies threaten the target.", actions: "Longsword +5. Leadership. Martial Advantage +2d6 once per turn." },
  { name: "Dire Wolf", kind: "monster", role: "standard", ac: 14, maxHP: 37, initMod: 2, notes: "Pack Tactics. Bite can knock prone.", traits: "Pack Tactics. Hunts wounded or isolated targets.", actions: "Bite +5, 2d6+3. DC 13 STR or prone." },
  { name: "Bandit", kind: "monster", role: "minion", ac: 12, maxHP: 11, initMod: 1, notes: "Generic low morale enemy.", traits: "Will run, bargain, or surrender if the fight turns.", actions: "Scimitar +3, 1d6+1. Light crossbow +3, 1d8+1." }
];

const STARTER_CLOCKS = [
  { id: "reinforcements", label: "Reinforcements", value: 1, max: 3 },
  { id: "alarm", label: "Alarm spreads", value: 0, max: 4 }
];

function uid() {
  return Math.random().toString(36).slice(2, 9);
}

function d20() {
  return Math.floor(Math.random() * 20) + 1;
}

function rollInit(mod = 0) {
  return d20() + (Number(mod) || 0);
}

function concentrationDC(damage) {
  return Math.max(10, Math.floor(Math.abs(Number(damage) || 0) / 2));
}

function parseHPInput(raw) {
  const value = String(raw || "").trim();
  if (!value) return null;
  if (/^[+-]?\d+$/.test(value)) return Number(value);
  if (!/^[\d+\-\s]+$/.test(value)) return null;

  let total = 0;
  let current = "";
  let sign = 1;

  for (let i = 0; i <= value.length; i += 1) {
    const ch = value[i] || "+";
    if (ch === "+" || ch === "-") {
      if (current.trim()) total += sign * Number(current.trim());
      sign = ch === "-" ? -1 : 1;
      current = "";
    } else {
      current += ch;
    }
  }

  return Number.isFinite(total) ? total : null;
}

function applyHPMath(c, delta) {
  let hp = Number(c.hp) || 0;
  let tempHP = Number(c.tempHP) || 0;
  const maxHP = Math.max(1, Number(c.maxHP) || 1);

  if (delta < 0) {
    let damage = Math.abs(delta);
    const absorbed = Math.min(tempHP, damage);
    tempHP -= absorbed;
    damage -= absorbed;
    hp = Math.max(0, hp - damage);
  } else if (delta > 0) {
    hp = Math.min(maxHP, hp + delta);
  }

  return { hp, tempHP };
}

function baseName(name) {
  return String(name || "Creature").replace(/\s+(A|B|C|D|E|F|\d+)$/i, "");
}

function safeWindowSize() {
  if (typeof window === "undefined") return { width: 1200, height: 800 };
  return { width: window.innerWidth, height: window.innerHeight };
}

function makeCombatant(template, suffix = "") {
  const maxHP = Number(template.maxHP) || 1;
  const groupName = template.group || baseName(template.name);

  return {
    id: uid(),
    name: template.name + suffix,
    group: groupName,
    kind: template.kind || "monster",
    role: template.role || "standard",
    cls: template.cls || "",
    ac: Number(template.ac) || 10,
    hp: maxHP,
    maxHP,
    tempHP: Number(template.tempHP) || 0,
    initMod: Number(template.initMod) || 0,
    initiative: template.initiative == null ? rollInit(Number(template.initMod) || 0) : Number(template.initiative),
    notes: template.notes || "",
    traits: template.traits || "",
    actions: template.actions || template.notes || "",
    conditions: Array.isArray(template.conditions) ? template.conditions : [],
    concentrating: Boolean(template.concentrating),
    reactionUsed: Boolean(template.reactionUsed)
  };
}

function toneStyle(tone) {
  if (tone === "red") return { bg: "#fef2f2", fg: "#991b1b", ring: "#fecaca" };
  if (tone === "amber") return { bg: "#fffbeb", fg: "#92400e", ring: "#fde68a" };
  if (tone === "green") return { bg: "#f0fdf4", fg: "#166534", ring: "#bbf7d0" };
  if (tone === "violet") return { bg: "#f5f3ff", fg: "#5b21b6", ring: "#ddd6fe" };
  return { bg: "#f8fafc", fg: "#475569", ring: "#cbd5e1" };
}

function conditionTone(condition) {
  for (const tone of Object.keys(CONDITION_TONES)) {
    if (CONDITION_TONES[tone].includes(condition)) return tone;
  }
  return "neutral";
}

function healthState(combatant) {
  const hp = Number(combatant.hp) || 0;
  const maxHP = Math.max(1, Number(combatant.maxHP) || 1);
  const pct = hp / maxHP;

  if (hp <= 0) return { label: "Down", style: styles.healthDown };
  if (pct <= 0.25) return { label: "Critical", style: styles.healthCritical };
  if (pct <= 0.5) return { label: "Bloodied", style: styles.healthBloodied };
  return null;
}

function buildGroups(combatants) {
  const groups = {};
  combatants.forEach((c) => {
    if (c.kind === "pc") return;
    const key = c.group || baseName(c.name);
    if (!groups[key]) groups[key] = { key, total: 0, alive: 0, down: 0 };
    groups[key].total += 1;
    if (c.hp > 0) groups[key].alive += 1;
    if (c.hp <= 0) groups[key].down += 1;
  });
  return Object.values(groups).sort((a, b) => a.key.localeCompare(b.key));
}

function runTests() {
  console.assert(parseHPInput("5") === 5, "plain HP input parses");
  console.assert(parseHPInput("-7") === -7, "negative HP input parses");
  console.assert(parseHPInput("5+3-2") === 6, "simple HP arithmetic parses");
  console.assert(parseHPInput("5d8") === null, "dice expressions are rejected");

  const fullTempDamage = applyHPMath({ hp: 20, maxHP: 20, tempHP: 5 }, -8);
  console.assert(fullTempDamage.hp === 17 && fullTempDamage.tempHP === 0, "damage removes temp HP first");

  const partialTempDamage = applyHPMath({ hp: 20, maxHP: 20, tempHP: 5 }, -3);
  console.assert(partialTempDamage.hp === 20 && partialTempDamage.tempHP === 2, "partial damage reduces temp HP only");

  const healResult = applyHPMath({ hp: 17, maxHP: 20, tempHP: 2 }, 10);
  console.assert(healResult.hp === 20 && healResult.tempHP === 2, "healing caps at max and preserves temp HP");

  console.assert(concentrationDC(28) === 14 && concentrationDC(6) === 10, "concentration DC calculation works");
}

export default function App() {
  useEffect(() => {
    runTests();
  }, []);

  const [round, setRound] = useState(1);
  const [combatants, setCombatants] = useState(() => [
    ...STARTER_PARTY.map((p) => makeCombatant(p)),
    makeCombatant(STARTER_LIBRARY[0], " A"),
    makeCombatant(STARTER_LIBRARY[0], " B"),
    makeCombatant(STARTER_LIBRARY[2])
  ]);
  const [activeId, setActiveId] = useState(null);
  const [tab, setTab] = useState("add");
  const [selectedId, setSelectedId] = useState(null);
  const [sheetId, setSheetId] = useState(null);
  const [conditionOpenId, setConditionOpenId] = useState(null);
  const [query, setQuery] = useState("");
  const [history, setHistory] = useState([]);
  const [lastHit, setLastHit] = useState(null);
  const [encounterNote, setEncounterNote] = useState("Goal: survive and identify enemy intent. Clock: reinforcements on round 3.");
  const [clocks, setClocks] = useState(STARTER_CLOCKS);
  const [collapsedGroups, setCollapsedGroups] = useState({});
  const [backupText, setBackupText] = useState("");
  const [status, setStatus] = useState("");

  const sorted = useMemo(() => {
    return [...combatants].sort((a, b) => b.initiative - a.initiative || a.name.localeCompare(b.name));
  }, [combatants]);

  const visibleSorted = useMemo(() => {
    return sorted.filter((c) => {
      if (c.kind === "pc") return true;
      if (c.id === activeId) return true;
      return !collapsedGroups[c.group || baseName(c.name)];
    });
  }, [sorted, collapsedGroups, activeId]);

  const groups = useMemo(() => buildGroups(combatants), [combatants]);
  const selected = combatants.find((c) => c.id === selectedId) || null;
  const sheet = combatants.find((c) => c.id === sheetId) || null;
  const active = sorted.find((c) => c.id === activeId) || sorted[0] || null;
  const activeIndex = sorted.findIndex((c) => c.id === (active ? active.id : activeId));

  useEffect(() => {
    if (!activeId && sorted[0]) setActiveId(sorted[0].id);
  }, [activeId, sorted]);

  function pushHistory(label) {
    setHistory((h) => [...h.slice(-14), { round, combatants, activeId, encounterNote, clocks, collapsedGroups, label }]);
  }

  function undo() {
    setHistory((h) => {
      const last = h[h.length - 1];
      if (last) {
        setRound(last.round);
        setCombatants(last.combatants);
        setActiveId(last.activeId);
        setEncounterNote(last.encounterNote || "");
        setClocks(Array.isArray(last.clocks) ? last.clocks : STARTER_CLOCKS);
        setCollapsedGroups(last.collapsedGroups || {});
        setLastHit(null);
        setStatus(`Undid ${last.label}`);
      }
      return h.slice(0, -1);
    });
  }

  function patch(id, data, options = {}) {
    if (options.history) pushHistory(options.label || "Edit");
    setCombatants((items) => items.map((c) => (c.id === id ? { ...c, ...data } : c)));
  }

  function applyDamageOrHeal(id, rawDelta, label = "HP") {
    const delta = Number(rawDelta) || 0;
    if (delta === 0) return;
    pushHistory(label);
    setCombatants((items) => items.map((c) => (c.id === id ? { ...c, ...applyHPMath(c, delta) } : c)));
    const target = combatants.find((c) => c.id === id);

    if (target && delta < 0) {
      setLastHit({
        id,
        damage: Math.abs(delta),
        dc: concentrationDC(delta),
        concentrating: target.concentrating
      });
    } else {
      setLastHit(null);
    }
  }

  function remove(id) {
    pushHistory("Remove");
    setCombatants((items) => items.filter((c) => c.id !== id));
    if (selectedId === id) setSelectedId(null);
    if (sheetId === id) setSheetId(null);
  }

  function addTemplate(template, count = 1) {
    const n = Math.max(1, Number(count) || 1);
    pushHistory("Add");
    setCombatants((items) => [
      ...items,
      ...Array.from({ length: n }, (_, i) => makeCombatant(template, n > 1 ? ` ${i + 1}` : ""))
    ]);
  }

  function nextTurn() {
    if (!sorted.length) return;
    pushHistory("Next turn");
    const next = activeIndex < 0 ? 0 : (activeIndex + 1) % sorted.length;
    if (activeIndex >= 0 && next === 0) setRound((r) => r + 1);

    const nextC = sorted[next];
    setCombatants((items) => items.map((c) => (c.id === nextC.id ? { ...c, reactionUsed: false } : c)));
    setActiveId(nextC.id);
    setSelectedId(nextC.id);
    setLastHit(null);
  }

  function prevTurn() {
    if (!sorted.length) return;
    pushHistory("Previous turn");
    const prev = activeIndex <= 0 ? sorted.length - 1 : activeIndex - 1;
    if (activeIndex === 0) setRound((r) => Math.max(1, r - 1));
    setActiveId(sorted[prev].id);
    setSelectedId(sorted[prev].id);
    setLastHit(null);
  }

  function rollAll() {
    pushHistory("Roll all");
    setCombatants((items) => items.map((c) => ({ ...c, initiative: rollInit(c.initMod) })));
  }

  function clearEncounter() {
    pushHistory("End encounter");
    setCombatants([]);
    setRound(1);
    setActiveId(null);
    setSelectedId(null);
    setSheetId(null);
    setLastHit(null);
    setStatus("Encounter cleared");
  }

  function toggleGroup(key) {
    setCollapsedGroups((current) => ({ ...current, [key]: !current[key] }));
  }

  function updateClock(id, delta) {
    pushHistory("Clock");
    setClocks((items) => items.map((clock) => (
      clock.id === id ? { ...clock, value: Math.max(0, Math.min(clock.max, clock.value + delta)) } : clock
    )));
  }

  function addClock(label, max) {
    const cleanLabel = String(label || "").trim();
    if (!cleanLabel) return;
    pushHistory("Add clock");
    setClocks((items) => [...items, { id: uid(), label: cleanLabel, value: 0, max: Math.max(1, Number(max) || 4) }]);
  }

  function removeClock(id) {
    pushHistory("Remove clock");
    setClocks((items) => items.filter((clock) => clock.id !== id));
  }

  function makeSnapshot() {
    return {
      version: 2,
      round,
      combatants,
      activeId,
      selectedId,
      encounterNote,
      clocks,
      collapsedGroups
    };
  }

  function exportSnapshot() {
    const json = JSON.stringify(makeSnapshot(), null, 2);
    setBackupText(json);
    setStatus("Export JSON created");
  }

  function saveBrowser() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(makeSnapshot()));
      setStatus("Saved in this browser");
    } catch (error) {
      setStatus("Could not save to browser storage");
    }
  }

  function loadBrowser() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) {
        setStatus("No browser save found");
        return;
      }
      importSnapshot(saved, "Loaded browser save");
    } catch (error) {
      setStatus("Could not load browser save");
    }
  }

  function importSnapshot(raw, successMessage = "Imported encounter") {
    try {
      const parsed = JSON.parse(String(raw || ""));
      if (!Array.isArray(parsed.combatants)) {
        setStatus("Import failed: combatants array missing");
        return;
      }
      pushHistory("Import");
      setRound(Math.max(1, Number(parsed.round) || 1));
      setCombatants(parsed.combatants);
      setActiveId(parsed.activeId || (parsed.combatants[0] ? parsed.combatants[0].id : null));
      setSelectedId(parsed.selectedId || null);
      setSheetId(null);
      setEncounterNote(parsed.encounterNote || "");
      setClocks(Array.isArray(parsed.clocks) ? parsed.clocks : []);
      setCollapsedGroups(parsed.collapsedGroups || {});
      setLastHit(null);
      setStatus(successMessage);
    } catch (error) {
      setStatus("Import failed: invalid JSON");
    }
  }

  return (
    <div style={styles.app}>
      <TopBar
        round={round}
        combatantCount={combatants.length}
        historyLabel={history.length ? history[history.length - 1].label : ""}
        status={status}
        onPrev={prevTurn}
        onNext={nextTurn}
        onRollAll={rollAll}
        onEnd={clearEncounter}
        onUndo={history.length ? undo : undefined}
        onSave={saveBrowser}
        onLoad={loadBrowser}
      />

      <ActiveStrip
        active={active}
        note={encounterNote}
        setNote={setEncounterNote}
        clocks={clocks}
        updateClock={updateClock}
        removeClock={removeClock}
        patch={patch}
        openSheet={setSheetId}
        lastHit={lastHit}
      />

      <main style={styles.main}>
        <section style={styles.tableWrap}>
          <GroupBar groups={groups} collapsedGroups={collapsedGroups} toggleGroup={toggleGroup} />
          <CombatTable
            sorted={visibleSorted}
            active={active}
            selectedId={selectedId}
            conditionOpenId={conditionOpenId}
            setSelectedId={setSelectedId}
            setConditionOpenId={setConditionOpenId}
            setSheetId={setSheetId}
            patch={patch}
            remove={remove}
            applyDamageOrHeal={applyDamageOrHeal}
          />
        </section>

        <Drawer
          tab={tab}
          setTab={setTab}
          query={query}
          setQuery={setQuery}
          addTemplate={addTemplate}
          addClock={addClock}
          backupText={backupText}
          setBackupText={setBackupText}
          exportSnapshot={exportSnapshot}
          importSnapshot={importSnapshot}
          saveBrowser={saveBrowser}
          loadBrowser={loadBrowser}
        />
      </main>

      {sheet && <Sheet combatant={sheet} close={() => setSheetId(null)} patch={patch} setActiveId={setActiveId} />}
    </div>
  );
}

function TopBar({ round, combatantCount, historyLabel, status, onPrev, onNext, onRollAll, onEnd, onUndo, onSave, onLoad }) {
  return (
    <header style={styles.topbar}>
      <div style={styles.logo}>d20</div>
      <strong>Initiative</strong>
      <div style={styles.divider} />
      <span style={styles.mutedCaps}>Round</span>
      <strong style={styles.round}>{round}</strong>
      <button style={styles.button} onClick={onPrev}>Prev</button>
      <button style={styles.primaryButton} onClick={onNext}>Next turn</button>
      <button style={styles.button} onClick={onRollAll}>Roll all</button>
      <button style={styles.button} onClick={onSave}>Save</button>
      <button style={styles.button} onClick={onLoad}>Load</button>
      <button style={styles.button} onClick={onEnd}>End</button>
      <button style={onUndo ? styles.button : styles.disabledButton} onClick={onUndo}>
        Undo{historyLabel ? ` ${historyLabel}` : ""}
      </button>
      <div style={{ flex: 1 }} />
      {status && <span style={styles.status}>{status}</span>}
      <span style={styles.subtle}>{combatantCount} combatant{combatantCount === 1 ? "" : "s"}</span>
    </header>
  );
}

function ActiveStrip({ active, note, setNote, clocks, updateClock, removeClock, patch, openSheet, lastHit }) {
  if (!active) {
    return <section style={styles.activeStrip}><span style={styles.subtle}>No active combatant.</span></section>;
  }

  const defeated = active.hp <= 0;

  return (
    <section style={styles.activeStrip}>
      <div style={styles.activeMain}>
        <div style={styles.activeTitle}>
          <span style={defeated ? styles.downPill : styles.nowPill}>Now</span>
          <ClassBadge cls={active.cls} />
          <RoleBadge role={active.role} />
          <strong style={styles.activeName}>{active.name}</strong>
          <HealthBadge combatant={active} />
          <span style={styles.statPill}>AC {active.ac}</span>
          <span style={styles.statPill}>HP {active.hp}/{active.maxHP}{active.tempHP ? ` +${active.tempHP}` : ""}</span>
          {active.concentrating && <span style={styles.concPill}>Concentration</span>}
          {active.reactionUsed ? <span style={styles.reactionUsedPill}>Reaction used</span> : <span style={styles.reactionReadyPill}>Reaction ready</span>}
        </div>
        <div style={styles.activeNote}><strong>Likely action:</strong> {active.actions || active.notes || "No action notes yet."}</div>
        <div style={styles.activeNote}><strong>Encounter:</strong> <input style={styles.inlineInput} value={note} onChange={(event) => setNote(event.target.value)} /></div>
        <ClockRow clocks={clocks} updateClock={updateClock} removeClock={removeClock} />
      </div>

      <div style={styles.activeTools}>
        <button
          style={active.concentrating ? { ...styles.toggleButton, ...styles.concOn } : styles.toggleButton}
          onClick={() => patch(active.id, { concentrating: !active.concentrating }, { history: true, label: "Concentration" })}
        >
          Conc
        </button>
        <button
          style={active.reactionUsed ? { ...styles.toggleButton, ...styles.rxnOn } : styles.toggleButton}
          onClick={() => patch(active.id, { reactionUsed: !active.reactionUsed }, { history: true, label: "Reaction" })}
        >
          Rxn
        </button>
        <button style={styles.button} onClick={() => openSheet(active.id)}>Sheet</button>
      </div>

      {lastHit && lastHit.id === active.id && lastHit.concentrating && (
        <div style={styles.concentrationPrompt}>Concentration check: DC {lastHit.dc} after {lastHit.damage} damage.</div>
      )}
    </section>
  );
}

function ClockRow({ clocks, updateClock, removeClock }) {
  if (!clocks.length) return null;

  return (
    <div style={styles.clockRow}>
      {clocks.map((clock) => (
        <div key={clock.id} style={clock.value >= clock.max ? styles.clockDone : styles.clockCard}>
          <button style={styles.clockStep} onClick={() => updateClock(clock.id, -1)}>−</button>
          <span style={styles.clockLabel}>{clock.label}</span>
          <ClockPips value={clock.value} max={clock.max} />
          <button style={styles.clockStep} onClick={() => updateClock(clock.id, 1)}>+</button>
          <button style={styles.clockRemove} onClick={() => removeClock(clock.id)}>×</button>
        </div>
      ))}
    </div>
  );
}

function ClockPips({ value, max }) {
  return (
    <span style={styles.pips}>
      {Array.from({ length: max }, (_, index) => (
        <span key={index} style={index < value ? styles.pipFilled : styles.pip} />
      ))}
    </span>
  );
}

function GroupBar({ groups, collapsedGroups, toggleGroup }) {
  if (!groups.length) return null;

  return (
    <div style={styles.groupBar}>
      <span style={styles.mutedCaps}>Groups</span>
      {groups.map((group) => {
        const collapsed = Boolean(collapsedGroups[group.key]);
        return (
          <button key={group.key} style={collapsed ? styles.groupCollapsed : styles.groupChip} onClick={() => toggleGroup(group.key)}>
            {collapsed ? "▸" : "▾"} {group.key} <strong>{group.alive}/{group.total}</strong>
          </button>
        );
      })}
    </div>
  );
}

function CombatTable(props) {
  return (
    <table style={styles.table}>
      <thead>
        <tr>
          <TableHeader />
          <TableHeader centre>Init</TableHeader>
          <TableHeader>Name</TableHeader>
          <TableHeader>HP</TableHeader>
          <TableHeader centre>AC</TableHeader>
          <TableHeader>Conditions</TableHeader>
          <TableHeader>Conc / Rxn</TableHeader>
          <TableHeader />
        </tr>
      </thead>
      <tbody>
        {props.sorted.length === 0 && (
          <tr><td colSpan={8} style={styles.empty}>No visible combatants. Add creatures, or expand a collapsed group.</td></tr>
        )}

        {props.sorted.map((c, index) => (
          <Row
            key={c.id}
            c={c}
            active={Boolean(props.active && c.id === props.active.id)}
            zebra={index % 2 === 0}
            selected={c.id === props.selectedId}
            setSelectedId={props.setSelectedId}
            setSheetId={props.setSheetId}
            patch={props.patch}
            remove={props.remove}
            applyDamageOrHeal={props.applyDamageOrHeal}
            conditionOpen={props.conditionOpenId === c.id}
            toggleCondition={() => props.setConditionOpenId((id) => (id === c.id ? null : c.id))}
          />
        ))}
      </tbody>
    </table>
  );
}

function TableHeader({ children = null, centre = false }) {
  return <th style={{ ...styles.th, textAlign: centre ? "center" : "left" }}>{children}</th>;
}

function Row({ c, active, zebra, selected, setSelectedId, setSheetId, patch, remove, applyDamageOrHeal, conditionOpen, toggleCondition }) {
  const [hpDraft, setHpDraft] = useState("");
  const popRef = useRef(null);

  useEffect(() => {
    if (!conditionOpen) return undefined;

    const handler = (event) => {
      if (popRef.current && !popRef.current.contains(event.target)) {
        toggleCondition();
      }
    };

    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [conditionOpen, toggleCondition]);

  function applyHP(mode) {
    const parsed = parseHPInput(hpDraft);
    if (parsed == null) return;

    const delta = mode === "damage" ? -Math.abs(parsed) : mode === "heal" ? Math.abs(parsed) : parsed;
    applyDamageOrHeal(c.id, delta, mode === "heal" ? "Heal" : "Damage");
    setHpDraft("");
  }

  const pct = Math.max(0, Math.min(1, c.hp / Math.max(1, c.maxHP)));
  const hpColour = c.hp <= 0 ? "#64748b" : pct <= 0.25 ? "#dc2626" : pct <= 0.5 ? "#d97706" : "#16a34a";
  const kindColour = c.kind === "pc" ? "#2563eb" : c.kind === "ally" ? "#16a34a" : "#b91c1c";
  const defeated = c.hp <= 0;

  const rowStyle = {
    ...styles.row,
    background: active ? "#fff7cc" : defeated ? "#f8fafc" : zebra ? "#fff" : "#fafafa",
    opacity: defeated ? 0.68 : 1,
    outline: selected ? "2px solid #cbd5e1" : active ? "1px solid #facc15" : "none",
    boxShadow: active ? "inset 0 1px 0 #fde68a, inset 0 -1px 0 #fde68a" : "none"
  };

  function openRowSheet() {
    setSelectedId(c.id);
    setSheetId(c.id);
  }

  return (
    <tr style={rowStyle} onClick={openRowSheet}>
      <td style={styles.kindCell}>
        <span style={{ ...styles.kindDot, background: defeated ? "#94a3b8" : kindColour }} />
        {active && <span style={styles.activeBar} />}
      </td>

      <td style={styles.centerCell}>
        <input
          style={{ ...styles.inputPlain, ...styles.initInput }}
          type="number"
          value={c.initiative}
          onClick={(event) => event.stopPropagation()}
          onChange={(event) => patch(c.id, { initiative: Number(event.target.value) || 0 })}
        />
      </td>

      <td style={styles.cell}>
        <div style={styles.nameLine}>
          <ClassBadge cls={c.cls} compact />
          <RoleBadge role={c.role} compact />
          {active && <span style={styles.nowMini}>Now</span>}
          <input
            style={{ ...styles.inputPlain, ...styles.nameInput }}
            value={c.name}
            onClick={(event) => event.stopPropagation()}
            onChange={(event) => patch(c.id, { name: event.target.value, group: baseName(event.target.value) })}
          />
          <HealthBadge combatant={c} />
        </div>
        <div style={styles.noteLine}>{defeated ? "Defeated / at 0 HP" : c.notes}</div>
      </td>

      <td style={{ ...styles.cell, ...styles.hpCell }} onClick={(event) => event.stopPropagation()}>
        <div style={styles.hpLine}>
          <strong>{c.hp}</strong>
          <span style={styles.subtle}>/{c.maxHP}</span>
          {c.tempHP > 0 && <span style={styles.tempHP}>+{c.tempHP}</span>}
          <div style={styles.hpBar}><div style={{ ...styles.hpFill, width: `${pct * 100}%`, background: hpColour }} /></div>
        </div>
        <div style={styles.hpControls}>
          <input
            style={styles.hpInput}
            value={hpDraft}
            onChange={(event) => setHpDraft(event.target.value)}
            onKeyDown={(event) => { if (event.key === "Enter") applyHP("auto"); }}
            placeholder="±HP"
          />
          <button style={styles.damageButton} title="Apply as damage" onClick={() => applyHP("damage")}>−</button>
          <button style={styles.microButton} title="Apply as healing" onClick={() => applyHP("heal")}>+</button>
        </div>
      </td>

      <td style={styles.centerCell}>
        <input
          style={{ ...styles.inputPlain, ...styles.acInput }}
          type="number"
          value={c.ac}
          onClick={(event) => event.stopPropagation()}
          onChange={(event) => patch(c.id, { ac: Number(event.target.value) || 0 })}
        />
      </td>

      <td style={{ ...styles.cell, position: "relative" }} onClick={(event) => event.stopPropagation()}>
        <div style={styles.conditions}>
          {c.conditions.map((cond) => (
            <ConditionPill
              key={cond}
              condition={cond}
              onClick={() => patch(c.id, { conditions: c.conditions.filter((x) => x !== cond) }, { history: true, label: "Condition" })}
            />
          ))}
          <button style={styles.addCondition} onClick={toggleCondition}>+</button>
        </div>
        {conditionOpen && <ConditionPopover c={c} popRef={popRef} patch={patch} />}
      </td>

      <td style={styles.cell} onClick={(event) => event.stopPropagation()}>
        <button
          title="Concentration"
          style={c.concentrating ? { ...styles.flagButton, ...styles.flagConc } : styles.flagButton}
          onClick={() => patch(c.id, { concentrating: !c.concentrating }, { history: true, label: "Concentration" })}
        >
          C
        </button>
        <button
          title="Reaction used"
          style={c.reactionUsed ? { ...styles.flagButton, ...styles.flagRxn } : styles.flagButton}
          onClick={() => patch(c.id, { reactionUsed: !c.reactionUsed }, { history: true, label: "Reaction" })}
        >
          R
        </button>
      </td>

      <td style={styles.rightCell} onClick={(event) => event.stopPropagation()}>
        <button style={styles.sheetMiniButton} onClick={() => setSheetId(c.id)}>Sheet</button>
        <button style={styles.trashButton} onClick={() => remove(c.id)}>×</button>
      </td>
    </tr>
  );
}

function ConditionPopover({ c, popRef, patch }) {
  return (
    <div ref={popRef} style={styles.conditionPopover}>
      <div style={styles.popTitle}>Click to toggle · hover for full text</div>
      {Object.keys(CONDITIONS).map((cond) => {
        const has = c.conditions.includes(cond);
        const tone = toneStyle(conditionTone(cond));
        return (
          <button
            key={cond}
            title={CONDITIONS[cond]}
            style={{
              ...styles.conditionOption,
              background: has ? tone.bg : "transparent",
              color: has ? tone.fg : "#334155"
            }}
            onClick={() => patch(c.id, { conditions: has ? c.conditions.filter((x) => x !== cond) : [...c.conditions, cond] }, { history: true, label: "Condition" })}
          >
            <strong>{has ? "✓ " : ""}{cond}</strong>
            <span style={{ color: "#64748b" }}>{CONDITIONS[cond]}</span>
          </button>
        );
      })}
    </div>
  );
}

function Drawer({ tab, setTab, query, setQuery, addTemplate, addClock, backupText, setBackupText, exportSnapshot, importSnapshot, saveBrowser, loadBrowser }) {
  return (
    <aside style={styles.drawer}>
      <nav style={styles.tabs}>
        {[["add", "Add"], ["party", "Party"], ["library", "Library"], ["backup", "Backup"]].map(([key, label]) => (
          <button key={key} style={tab === key ? styles.activeTab : styles.tab} onClick={() => setTab(key)}>
            {label}
          </button>
        ))}
      </nav>

      <div style={styles.drawerBody}>
        {tab === "add" && <QuickAdd onAdd={addTemplate} addClock={addClock} />}
        {tab === "party" && (
          <TemplateList
            title="Party"
            templates={STARTER_PARTY}
            onAdd={addTemplate}
            addAll={() => STARTER_PARTY.forEach((p) => addTemplate(p))}
          />
        )}
        {tab === "library" && <LibraryPanel query={query} setQuery={setQuery} addTemplate={addTemplate} />}
        {tab === "backup" && (
          <BackupPanel
            backupText={backupText}
            setBackupText={setBackupText}
            exportSnapshot={exportSnapshot}
            importSnapshot={importSnapshot}
            saveBrowser={saveBrowser}
            loadBrowser={loadBrowser}
          />
        )}
      </div>
    </aside>
  );
}

function LibraryPanel({ query, setQuery, addTemplate }) {
  const filtered = STARTER_LIBRARY.filter((m) => m.name.toLowerCase().includes(query.toLowerCase()));

  return (
    <div>
      <h3 style={styles.sectionTitle}>Creature Library</h3>
      <input
        style={styles.fieldFull}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search creatures..."
      />
      <TemplateList templates={filtered} onAdd={addTemplate} />
    </div>
  );
}

function QuickAdd({ onAdd, addClock }) {
  const [draft, setDraft] = useState({
    name: "",
    kind: "monster",
    role: "standard",
    ac: 12,
    maxHP: 10,
    initMod: 0,
    count: 1,
    notes: "",
    traits: "",
    actions: ""
  });
  const [clockDraft, setClockDraft] = useState({ label: "", max: 4 });

  const update = (key, value) => setDraft((d) => ({ ...d, [key]: value }));

  const submit = () => {
    if (!draft.name.trim()) return;
    onAdd({ ...draft, name: draft.name.trim(), group: baseName(draft.name) }, Math.max(1, Number(draft.count) || 1));
    setDraft({ name: "", kind: "monster", role: "standard", ac: 12, maxHP: 10, initMod: 0, count: 1, notes: "", traits: "", actions: "" });
  };

  const submitClock = () => {
    addClock(clockDraft.label, clockDraft.max);
    setClockDraft({ label: "", max: 4 });
  };

  return (
    <div>
      <h3 style={styles.sectionTitle}>Quick Add</h3>
      <div style={styles.formGrid}>
        <input style={styles.field} placeholder="Name" value={draft.name} onChange={(event) => update("name", event.target.value)} />
        <select style={styles.field} value={draft.kind} onChange={(event) => update("kind", event.target.value)}>
          <option value="monster">Enemy</option>
          <option value="pc">PC</option>
          <option value="ally">Ally</option>
        </select>
        <select style={styles.field} value={draft.role} onChange={(event) => update("role", event.target.value)}>
          <option value="standard">Standard</option>
          <option value="minion">Minion</option>
          <option value="elite">Elite</option>
          <option value="boss">Boss</option>
        </select>
        <input style={styles.field} type="number" placeholder="Count" value={draft.count} onChange={(event) => update("count", Number(event.target.value))} />
        <input style={styles.field} type="number" placeholder="HP" value={draft.maxHP} onChange={(event) => update("maxHP", Number(event.target.value))} />
        <input style={styles.field} type="number" placeholder="AC" value={draft.ac} onChange={(event) => update("ac", Number(event.target.value))} />
        <input style={styles.field} type="number" placeholder="Init mod" value={draft.initMod} onChange={(event) => update("initMod", Number(event.target.value))} />
      </div>
      <textarea style={styles.textarea} placeholder="Row notes, behaviour, morale" value={draft.notes} onChange={(event) => update("notes", event.target.value)} />
      <textarea style={styles.textareaSmall} placeholder="Traits or passive reminders" value={draft.traits} onChange={(event) => update("traits", event.target.value)} />
      <textarea style={styles.textareaSmall} placeholder="Likely actions shown in active strip" value={draft.actions} onChange={(event) => update("actions", event.target.value)} />
      <button style={styles.drawerPrimary} onClick={submit}>Add to encounter</button>

      <div style={styles.drawerDivider} />
      <h3 style={styles.sectionTitle}>Encounter clock</h3>
      <div style={styles.formGrid}>
        <input style={styles.field} placeholder="Clock label" value={clockDraft.label} onChange={(event) => setClockDraft((d) => ({ ...d, label: event.target.value }))} />
        <input style={styles.field} type="number" min="1" placeholder="Segments" value={clockDraft.max} onChange={(event) => setClockDraft((d) => ({ ...d, max: Number(event.target.value) }))} />
      </div>
      <button style={styles.drawerSecondary} onClick={submitClock}>Add clock</button>
      <p style={styles.help}>Rows stay dense. Put behaviour in notes, active-turn prompts in actions, and slow-burn hazards in clocks.</p>
    </div>
  );
}

function TemplateList({ title, templates, onAdd, addAll }) {
  return (
    <div>
      {title && (
        <div style={styles.drawerHeader}>
          <h3 style={styles.sectionTitle}>{title}</h3>
          {addAll && <button style={styles.smallPrimary} onClick={addAll}>Add all</button>}
        </div>
      )}

      <div style={styles.templateList}>
        {templates.map((t) => (
          <div key={t.name} style={styles.templateCard}>
            <div>
              <div style={styles.templateName}>
                <ClassBadge cls={t.cls} compact />
                <RoleBadge role={t.role} compact />
                <strong>{t.name}</strong>
              </div>
              <div style={styles.noteLine}>HP {t.maxHP} · AC {t.ac} · init {Number(t.initMod) >= 0 ? "+" : ""}{t.initMod}</div>
            </div>
            <div style={styles.templateButtons}>
              <button style={styles.microButton} onClick={() => onAdd(t)}>+</button>
              <button style={styles.microButton} onClick={() => onAdd(t, 4)}>×4</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function BackupPanel({ backupText, setBackupText, exportSnapshot, importSnapshot, saveBrowser, loadBrowser }) {
  function copyBackup() {
    if (typeof navigator !== "undefined" && navigator.clipboard && backupText) {
      navigator.clipboard.writeText(backupText);
    }
  }

  return (
    <div>
      <h3 style={styles.sectionTitle}>Backup</h3>
      <div style={styles.backupButtons}>
        <button style={styles.drawerPrimary} onClick={saveBrowser}>Save browser</button>
        <button style={styles.drawerSecondary} onClick={loadBrowser}>Load browser</button>
      </div>
      <div style={styles.backupButtons}>
        <button style={styles.drawerSecondary} onClick={exportSnapshot}>Create JSON</button>
        <button style={styles.drawerSecondary} onClick={copyBackup}>Copy JSON</button>
      </div>
      <textarea
        style={styles.backupText}
        placeholder="Export appears here. Paste JSON here to import."
        value={backupText}
        onChange={(event) => setBackupText(event.target.value)}
      />
      <button style={styles.drawerPrimary} onClick={() => importSnapshot(backupText)}>Import pasted JSON</button>
      <p style={styles.help}>This is still Canvas-level persistence: local browser save plus portable JSON. Obsidian storage stays out of scope for now.</p>
    </div>
  );
}

function Sheet({ combatant, close, patch, setActiveId }) {
  const size = safeWindowSize();
  const [pos, setPos] = useState(() => ({ x: Math.max(24, size.width - 790), y: 118 }));
  const drag = useRef(null);

  function onDrag(event) {
    if (!drag.current) return;
    const currentSize = safeWindowSize();
    const nextX = drag.current.x + (event.clientX - drag.current.startX);
    const nextY = drag.current.y + (event.clientY - drag.current.startY);

    setPos({
      x: Math.max(8, Math.min(currentSize.width - 440, nextX)),
      y: Math.max(54, Math.min(currentSize.height - 120, nextY))
    });
  }

  function stopDrag() {
    drag.current = null;
    document.removeEventListener("mousemove", onDrag);
    document.removeEventListener("mouseup", stopDrag);
  }

  function startDrag(event) {
    const target = event.target;
    const tag = target.tagName ? target.tagName.toLowerCase() : "";
    if (tag === "button" || tag === "input" || tag === "textarea" || tag === "select") return;

    drag.current = {
      startX: event.clientX,
      startY: event.clientY,
      x: pos.x,
      y: pos.y
    };

    document.addEventListener("mousemove", onDrag);
    document.addEventListener("mouseup", stopDrag);
  }

  const classLabel = combatant.cls && CLASS_META[combatant.cls] ? CLASS_META[combatant.cls].label : combatant.cls;
  const roleLabel = combatant.role && ROLE_META[combatant.role] ? ROLE_META[combatant.role].long : "Standard";

  return (
    <aside style={{ ...styles.sheet, left: pos.x, top: pos.y }}>
      <div style={styles.sheetHead} onMouseDown={startDrag} title="Drag to move">
        <div style={styles.sheetTitleGroup}>
          <span style={styles.dragHandle}>⋮⋮</span>
          <div>
            <div style={styles.mutedCaps}>{combatant.kind}{classLabel ? ` · ${classLabel}` : ""} · {roleLabel}</div>
            <h2 style={styles.sheetTitle}><ClassBadge cls={combatant.cls} /><RoleBadge role={combatant.role} />{combatant.name}</h2>
            <div style={styles.sheetSource}>Source: Manual · Obsidian / D&D Beyond stub pending</div>
          </div>
        </div>

        <div style={styles.sheetHeadActions}>
          <button style={styles.sheetLink} onClick={() => setActiveId(combatant.id)}>Set active</button>
          <button style={styles.sheetLink} title="Future link target">Stub link</button>
          <button style={styles.trashButton} onClick={close}>×</button>
        </div>
      </div>

      <div style={styles.sheetBody}>
        <div style={styles.statGrid}>
          <span>AC</span><strong>{combatant.ac}</strong>
          <span>HP</span><strong>{combatant.hp}/{combatant.maxHP}{combatant.tempHP ? ` +${combatant.tempHP}` : ""}</strong>
          <span>Initiative</span><strong>{combatant.initiative} <small>({Number(combatant.initMod) >= 0 ? "+" : ""}{combatant.initMod})</small></strong>
          <span>State</span><strong><HealthBadge combatant={combatant} /> {combatant.concentrating ? "Concentrating" : "No concentration"}</strong>
        </div>

        <div style={styles.sheetConditionRow}>
          {combatant.conditions.length ? combatant.conditions.map((condition) => <ConditionPill key={condition} condition={condition} onClick={() => patch(combatant.id, { conditions: combatant.conditions.filter((x) => x !== condition) }, { history: true, label: "Condition" })} />) : <span style={styles.subtle}>No conditions</span>}
        </div>

        <label style={styles.label}>
          Likely actions
          <textarea
            style={styles.sheetText}
            value={combatant.actions || ""}
            onChange={(event) => patch(combatant.id, { actions: event.target.value })}
          />
        </label>

        <label style={styles.label}>
          Traits / passive reminders
          <textarea
            style={styles.sheetTextSmall}
            value={combatant.traits || ""}
            onChange={(event) => patch(combatant.id, { traits: event.target.value })}
          />
        </label>

        <label style={styles.label}>
          Notes
          <textarea
            style={styles.sheetTextSmall}
            value={combatant.notes}
            onChange={(event) => patch(combatant.id, { notes: event.target.value })}
          />
        </label>

        <div style={styles.sheetTwoCol}>
          <label style={styles.label}>
            Temporary HP
            <input
              style={styles.fieldFull}
              type="number"
              value={combatant.tempHP}
              onChange={(event) => patch(combatant.id, { tempHP: Number(event.target.value) || 0 })}
            />
          </label>
          <label style={styles.label}>
            Role marker
            <select
              style={styles.fieldFull}
              value={combatant.role || "standard"}
              onChange={(event) => patch(combatant.id, { role: event.target.value })}
            >
              <option value="standard">Standard</option>
              <option value="minion">Minion</option>
              <option value="elite">Elite</option>
              <option value="boss">Boss</option>
            </select>
          </label>
        </div>

        <p style={styles.help}>Use this as a floating reference window. It should not replace the table during live combat.</p>
      </div>
    </aside>
  );
}

function ClassBadge({ cls, compact = false }) {
  if (!cls || !CLASS_META[cls]) return null;
  const meta = CLASS_META[cls];

  return (
    <span
      title={meta.label}
      style={{
        ...styles.classBadge,
        background: meta.tint,
        color: meta.fg,
        borderColor: meta.ring,
        minWidth: compact ? 22 : 26
      }}
    >
      {meta.mark}
    </span>
  );
}

function RoleBadge({ role, compact = false }) {
  const meta = ROLE_META[role] || ROLE_META.standard;
  return (
    <span
      title={meta.long}
      style={{
        ...styles.roleBadge,
        background: meta.tint,
        color: meta.fg,
        borderColor: meta.ring,
        minWidth: compact ? 22 : 48
      }}
    >
      {compact ? meta.mark : `${meta.mark} ${meta.label}`}
    </span>
  );
}

function HealthBadge({ combatant }) {
  const state = healthState(combatant);
  if (!state) return null;
  return <span style={{ ...styles.healthBadge, ...state.style }}>{state.label}</span>;
}

function ConditionPill({ condition, onClick }) {
  const tone = toneStyle(conditionTone(condition));
  return (
    <button
      title={`${CONDITIONS[condition] || ""} Click to remove.`}
      style={{
        ...styles.conditionPill,
        background: tone.bg,
        color: tone.fg,
        borderColor: tone.ring
      }}
      onClick={onClick}
    >
      {condition}
    </button>
  );
}

const baseButton = {
  height: 30,
  padding: "0 10px",
  border: "1px solid #e2e8f0",
  background: "white",
  borderRadius: 7,
  cursor: "pointer",
  fontSize: 12,
  fontWeight: 650,
  color: "#334155"
};

const styles = {
  app: { height: "100vh", display: "flex", flexDirection: "column", fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif", background: "#f8fafc", color: "#0f172a" },
  topbar: { height: 52, display: "flex", alignItems: "center", gap: 8, padding: "0 14px", borderBottom: "1px solid #e2e8f0", background: "#fff", boxShadow: "0 1px 0 rgba(15,23,42,.03)", flexShrink: 0 },
  logo: { width: 34, height: 34, borderRadius: 10, background: "#0f172a", color: "white", display: "grid", placeItems: "center", fontSize: 11, fontWeight: 900, letterSpacing: 0.2 },
  divider: { width: 1, height: 24, background: "#e2e8f0", margin: "0 4px" },
  mutedCaps: { color: "#64748b", fontSize: 10, textTransform: "uppercase", letterSpacing: 0.75, fontWeight: 850 },
  round: { minWidth: 26, textAlign: "center", fontSize: 18 },
  subtle: { color: "#64748b", fontSize: 12 },
  status: { color: "#475569", background: "#f1f5f9", border: "1px solid #e2e8f0", borderRadius: 999, padding: "3px 8px", fontSize: 11, fontWeight: 700 },
  button: { ...baseButton },
  primaryButton: { ...baseButton, background: "#0f172a", borderColor: "#0f172a", color: "white" },
  disabledButton: { ...baseButton, opacity: 0.45, cursor: "default" },

  activeStrip: { position: "relative", display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 14, minHeight: 108, padding: "12px 16px", borderBottom: "1px solid #e2e8f0", background: "linear-gradient(180deg, #fff 0%, #f8fafc 100%)", flexShrink: 0 },
  activeMain: { minWidth: 0, flex: 1 },
  activeTitle: { display: "flex", alignItems: "center", gap: 7, minWidth: 0, flexWrap: "wrap" },
  activeName: { fontSize: 22, letterSpacing: -0.4, marginRight: 2 },
  nowPill: { background: "#0f172a", color: "white", borderRadius: 999, padding: "3px 8px", fontSize: 11, fontWeight: 900, textTransform: "uppercase", letterSpacing: 0.7 },
  downPill: { background: "#64748b", color: "white", borderRadius: 999, padding: "3px 8px", fontSize: 11, fontWeight: 900, textTransform: "uppercase", letterSpacing: 0.7 },
  statPill: { color: "#334155", background: "white", border: "1px solid #e2e8f0", fontSize: 12, fontWeight: 800, padding: "3px 7px", borderRadius: 999 },
  concPill: { color: "#5b21b6", background: "#f5f3ff", border: "1px solid #ddd6fe", fontSize: 12, fontWeight: 800, padding: "3px 7px", borderRadius: 999 },
  reactionReadyPill: { color: "#166534", background: "#f0fdf4", border: "1px solid #bbf7d0", fontSize: 12, fontWeight: 800, padding: "3px 7px", borderRadius: 999 },
  reactionUsedPill: { color: "#92400e", background: "#fffbeb", border: "1px solid #fde68a", fontSize: 12, fontWeight: 800, padding: "3px 7px", borderRadius: 999 },
  activeNote: { marginTop: 4, color: "#475569", fontSize: 12, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" },
  inlineInput: { width: "80%", border: "none", borderBottom: "1px dotted #cbd5e1", background: "transparent", color: "#475569", outline: "none" },
  activeTools: { display: "flex", alignItems: "center", gap: 6, paddingTop: 2 },
  toggleButton: { ...baseButton, height: 28, fontWeight: 850, color: "#64748b" },
  concOn: { borderColor: "#7c3aed", background: "#7c3aed", color: "white" },
  rxnOn: { borderColor: "#d97706", background: "#d97706", color: "white" },
  concentrationPrompt: { position: "absolute", right: 16, bottom: -24, zIndex: 5, background: "#fef2f2", color: "#991b1b", border: "1px solid #fecaca", borderRadius: 7, padding: "4px 8px", fontSize: 12, fontWeight: 800, boxShadow: "0 6px 18px rgba(15,23,42,.12)" },

  clockRow: { display: "flex", alignItems: "center", gap: 6, marginTop: 9, flexWrap: "wrap" },
  clockCard: { display: "flex", alignItems: "center", gap: 6, border: "1px solid #e2e8f0", background: "white", borderRadius: 999, padding: "3px 5px" },
  clockDone: { display: "flex", alignItems: "center", gap: 6, border: "1px solid #fecaca", background: "#fef2f2", borderRadius: 999, padding: "3px 5px" },
  clockLabel: { fontSize: 11, fontWeight: 800, color: "#475569" },
  pips: { display: "flex", gap: 2 },
  pip: { width: 8, height: 8, borderRadius: 999, border: "1px solid #cbd5e1", background: "white" },
  pipFilled: { width: 8, height: 8, borderRadius: 999, border: "1px solid #334155", background: "#334155" },
  clockStep: { width: 20, height: 20, border: "none", borderRadius: 999, background: "#f1f5f9", color: "#334155", cursor: "pointer", fontWeight: 900 },
  clockRemove: { width: 18, height: 18, border: "none", borderRadius: 999, background: "transparent", color: "#94a3b8", cursor: "pointer", fontWeight: 900 },

  main: { flex: 1, minHeight: 0, display: "grid", gridTemplateColumns: "minmax(0, 1fr) 330px" },
  tableWrap: { overflow: "auto" },
  groupBar: { position: "sticky", top: 0, zIndex: 4, display: "flex", alignItems: "center", gap: 6, padding: "8px 10px", background: "#f8fafc", borderBottom: "1px solid #e2e8f0" },
  groupChip: { border: "1px solid #cbd5e1", background: "white", borderRadius: 999, padding: "4px 8px", cursor: "pointer", fontSize: 11, color: "#334155" },
  groupCollapsed: { border: "1px solid #e2e8f0", background: "#f1f5f9", borderRadius: 999, padding: "4px 8px", cursor: "pointer", fontSize: 11, color: "#64748b" },
  table: { width: "100%", borderCollapse: "separate", borderSpacing: 0, fontSize: 13 },
  th: { position: "sticky", top: 42, zIndex: 3, padding: "8px 10px", borderBottom: "1px solid #e2e8f0", background: "#fafafa", color: "#64748b", fontSize: 10, letterSpacing: 0.7, textTransform: "uppercase" },
  row: { cursor: "pointer" },
  cell: { padding: "8px 10px", borderBottom: "1px solid #f1f5f9", verticalAlign: "middle" },
  centerCell: { padding: "8px 10px", borderBottom: "1px solid #f1f5f9", verticalAlign: "middle", textAlign: "center" },
  rightCell: { padding: "8px 10px", borderBottom: "1px solid #f1f5f9", verticalAlign: "middle", textAlign: "right", whiteSpace: "nowrap" },
  kindCell: { width: 26, padding: "8px 0 8px 10px", borderBottom: "1px solid #f1f5f9", position: "relative" },
  kindDot: { display: "inline-block", width: 9, height: 9, borderRadius: 3 },
  activeBar: { position: "absolute", left: 2, top: 8, bottom: 8, width: 4, borderRadius: 3, background: "#ca8a04" },
  inputPlain: { border: "none", background: "transparent", outline: "none", color: "#0f172a" },
  initInput: { width: 44, textAlign: "center", fontWeight: 850, fontSize: 15 },
  acInput: { width: 38, textAlign: "center" },
  nameLine: { display: "flex", alignItems: "center", gap: 6, minWidth: 0 },
  nameInput: { width: "100%", minWidth: 80, fontWeight: 750 },
  nowMini: { background: "#0f172a", color: "white", borderRadius: 999, padding: "2px 5px", fontSize: 9, fontWeight: 900, textTransform: "uppercase", letterSpacing: 0.5 },
  noteLine: { marginTop: 2, color: "#64748b", fontSize: 11, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: 270 },
  classBadge: { height: 22, minWidth: 26, padding: "0 5px", border: "1px solid", borderRadius: 7, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 13, lineHeight: 1, flexShrink: 0 },
  roleBadge: { height: 22, minWidth: 48, padding: "0 6px", border: "1px solid", borderRadius: 999, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 900, lineHeight: 1, flexShrink: 0 },
  healthBadge: { borderRadius: 999, padding: "2px 6px", fontSize: 10, fontWeight: 900, flexShrink: 0, border: "1px solid" },
  healthBloodied: { color: "#92400e", background: "#fffbeb", borderColor: "#fde68a" },
  healthCritical: { color: "#991b1b", background: "#fef2f2", borderColor: "#fecaca" },
  healthDown: { color: "#475569", background: "#f1f5f9", borderColor: "#cbd5e1" },
  hpCell: { minWidth: 230 },
  hpLine: { display: "flex", alignItems: "center", gap: 6 },
  hpBar: { height: 7, width: 82, borderRadius: 99, overflow: "hidden", background: "#e2e8f0" },
  hpFill: { height: "100%", transition: "width .2s" },
  hpControls: { marginTop: 4, display: "flex", gap: 4 },
  hpInput: { width: 56, height: 24, border: "1px solid #cbd5e1", borderRadius: 5, padding: "0 6px", textAlign: "center", fontSize: 12 },
  tempHP: { color: "#0284c7", fontSize: 11, fontWeight: 850 },
  microButton: { minWidth: 26, minHeight: 24, border: "1px solid #e2e8f0", borderRadius: 5, background: "white", cursor: "pointer", fontWeight: 850, padding: "0 7px" },
  damageButton: { minWidth: 26, minHeight: 24, border: "1px solid #fecaca", borderRadius: 5, background: "#fef2f2", color: "#991b1b", cursor: "pointer", fontWeight: 850, padding: "0 7px" },
  conditions: { display: "flex", alignItems: "center", gap: 4, flexWrap: "wrap", minWidth: 180 },
  conditionPill: { border: "1px solid #fde68a", background: "#fffbeb", color: "#92400e", borderRadius: 5, padding: "2px 7px", fontSize: 11, cursor: "pointer", fontWeight: 700 },
  addCondition: { border: "1px dashed #cbd5e1", background: "transparent", borderRadius: 5, height: 22, padding: "0 7px", color: "#64748b", cursor: "pointer" },
  conditionPopover: { position: "absolute", zIndex: 20, top: "100%", left: 10, width: 400, maxHeight: 340, overflowY: "auto", background: "white", border: "1px solid #e2e8f0", borderRadius: 10, padding: 7, boxShadow: "0 18px 45px rgba(15,23,42,.18)" },
  popTitle: { padding: "4px 6px 8px", color: "#64748b", fontSize: 10, textTransform: "uppercase", letterSpacing: 0.7, fontWeight: 850 },
  conditionOption: { width: "100%", border: "none", borderRadius: 6, padding: "6px 7px", display: "grid", gridTemplateColumns: "110px 1fr", gap: 8, textAlign: "left", cursor: "pointer", color: "#334155", fontSize: 12, background: "transparent" },
  flagButton: { minWidth: 25, height: 24, marginRight: 4, border: "none", borderRadius: 5, background: "#f1f5f9", color: "#94a3b8", fontWeight: 850, cursor: "pointer" },
  flagConc: { background: "#7c3aed", color: "white" },
  flagRxn: { background: "#d97706", color: "white" },
  trashButton: { border: "none", background: "transparent", color: "#64748b", fontSize: 22, cursor: "pointer", verticalAlign: "middle" },
  sheetMiniButton: { height: 24, border: "1px solid #e2e8f0", background: "white", color: "#475569", borderRadius: 6, padding: "0 8px", fontSize: 11, fontWeight: 750, cursor: "pointer" },
  empty: { padding: 60, textAlign: "center", color: "#94a3b8" },

  drawer: { borderLeft: "1px solid #e2e8f0", background: "white", minHeight: 0, display: "flex", flexDirection: "column" },
  tabs: { display: "grid", gridTemplateColumns: "repeat(4, 1fr)", borderBottom: "1px solid #e2e8f0" },
  tab: { padding: "11px 6px", border: "none", borderBottom: "2px solid transparent", background: "#f8fafc", color: "#64748b", cursor: "pointer", fontSize: 12, fontWeight: 750 },
  activeTab: { padding: "11px 6px", border: "none", borderBottom: "2px solid #0f172a", background: "white", color: "#0f172a", cursor: "pointer", fontSize: 12, fontWeight: 850 },
  drawerBody: { padding: 14, overflowY: "auto" },
  sectionTitle: { margin: "0 0 8px", color: "#64748b", fontSize: 11, textTransform: "uppercase", letterSpacing: 0.7 },
  drawerHeader: { display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 },
  drawerDivider: { height: 1, background: "#e2e8f0", margin: "16px 0 12px" },
  formGrid: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 7 },
  field: { height: 30, border: "1px solid #cbd5e1", borderRadius: 6, padding: "0 8px", background: "white", minWidth: 0 },
  fieldFull: { width: "100%", height: 32, border: "1px solid #cbd5e1", borderRadius: 6, padding: "0 8px", background: "white", marginTop: 6, marginBottom: 8, boxSizing: "border-box" },
  textarea: { width: "100%", minHeight: 58, border: "1px solid #cbd5e1", borderRadius: 6, padding: 8, marginTop: 7, resize: "vertical", boxSizing: "border-box" },
  textareaSmall: { width: "100%", minHeight: 44, border: "1px solid #cbd5e1", borderRadius: 6, padding: 8, marginTop: 7, resize: "vertical", boxSizing: "border-box" },
  drawerPrimary: { width: "100%", height: 34, border: "none", borderRadius: 7, background: "#0f172a", color: "white", fontWeight: 850, cursor: "pointer", marginTop: 8 },
  drawerSecondary: { width: "100%", height: 34, border: "1px solid #e2e8f0", borderRadius: 7, background: "white", color: "#334155", fontWeight: 800, cursor: "pointer", marginTop: 8 },
  smallPrimary: { border: "none", borderRadius: 6, background: "#0f172a", color: "white", fontSize: 11, padding: "5px 9px", cursor: "pointer" },
  help: { color: "#64748b", fontSize: 12, lineHeight: 1.45 },
  templateList: { display: "flex", flexDirection: "column", gap: 6 },
  templateCard: { display: "flex", alignItems: "center", gap: 8, justifyContent: "space-between", padding: "8px 9px", borderRadius: 8, background: "#f8fafc" },
  templateName: { display: "flex", alignItems: "center", gap: 6 },
  templateButtons: { display: "flex", gap: 4 },
  backupButtons: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 },
  backupText: { width: "100%", minHeight: 220, marginTop: 10, border: "1px solid #cbd5e1", borderRadius: 8, padding: 9, fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace", fontSize: 11, resize: "vertical", boxSizing: "border-box" },

  sheet: { position: "absolute", width: 430, maxHeight: "calc(100vh - 140px)", background: "white", border: "1px solid #cbd5e1", borderRadius: 12, boxShadow: "0 24px 70px rgba(15,23,42,.22)", zIndex: 30, display: "flex", flexDirection: "column", overflow: "hidden" },
  sheetHead: { padding: "12px 14px", borderBottom: "1px solid #e2e8f0", display: "flex", justifyContent: "space-between", alignItems: "flex-start", cursor: "move", background: "#f8fafc" },
  sheetTitleGroup: { display: "flex", alignItems: "flex-start", gap: 10, minWidth: 0 },
  dragHandle: { color: "#94a3b8", fontSize: 18, lineHeight: 1.1, letterSpacing: -5, paddingTop: 2, cursor: "grab" },
  sheetTitle: { margin: "2px 0 0", display: "flex", alignItems: "center", gap: 8, fontSize: 18 },
  sheetSource: { marginTop: 2, color: "#94a3b8", fontSize: 11 },
  sheetHeadActions: { display: "flex", alignItems: "center", gap: 8 },
  sheetLink: { border: "1px solid #e2e8f0", background: "white", color: "#475569", borderRadius: 7, padding: "4px 8px", fontSize: 11, fontWeight: 750, cursor: "pointer" },
  sheetBody: { padding: 18, overflowY: "auto" },
  statGrid: { display: "grid", gridTemplateColumns: "max-content 1fr", gap: "7px 14px", marginBottom: 14, alignItems: "center" },
  sheetConditionRow: { display: "flex", alignItems: "center", gap: 5, flexWrap: "wrap", minHeight: 26, padding: "8px 0", borderTop: "1px solid #f1f5f9", borderBottom: "1px solid #f1f5f9" },
  label: { display: "block", color: "#64748b", fontSize: 11, textTransform: "uppercase", letterSpacing: 0.6, fontWeight: 850, marginTop: 12 },
  sheetText: { display: "block", width: "100%", minHeight: 110, marginTop: 6, border: "1px solid #cbd5e1", borderRadius: 7, padding: 8, color: "#0f172a", resize: "vertical", boxSizing: "border-box" },
  sheetTextSmall: { display: "block", width: "100%", minHeight: 76, marginTop: 6, border: "1px solid #cbd5e1", borderRadius: 7, padding: 8, color: "#0f172a", resize: "vertical", boxSizing: "border-box" },
  sheetTwoCol: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }
};
