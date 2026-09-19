"use strict";

const STORAGE_KEY = "afternoonState_v2";
const REPS_TO_COMPLETE = 3;
const OPEN_WINDOW_SIZE = 3;
const TASK_COUNT_BY_TIME = { short: 1, medium: 2, long: 3 };
const HEBREW_ORDINALS = { 1: "הראשונה", 2: "השנייה", 3: "השלישית" };

let content = null;
let state = null;

// session-only navigation context (not persisted)
let currentWorldId = null;
let currentAbilityId = null;

// session-only daily plan (time available + world choice) - re-asked every app entry, never persisted
let dayPlanStep = 0;
let dayPlanAnswers = { timeAvailable: null, worldChoice: null };

// world queued up for the reveal screen, shown every time a domain is picked
let pendingWorldId = null;

const WORLD_THEME_ICONS = { forest: "🌲" };
const DEFAULT_WORLD_ICON = "✨";

// session-only daily play queue (built fresh each time a world is entered, never persisted)
let daySessionQueue = [];
let daySessionIndex = 0;
let playingFromDaySession = false;

const AVATAR_OPTIONS = ["🦊", "🐻", "🐰", "🐢", "🦁", "🐧", "🐨", "🦋"];
let selectedAvatar = AVATAR_OPTIONS[0];

function generateId(prefix) {
  return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

function loadState() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw) {
    try {
      return JSON.parse(raw);
    } catch (e) {
      // fall through to fresh state
    }
  }
  return { children: [], activeChildId: null, progress: {}, badges: {} };
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function getWorld(worldId) {
  return content.worlds.find((w) => w.id === worldId);
}

function getWorldAbilities(world, child) {
  if (!world.ageWindows) return world.abilities || [];
  const windows = world.ageWindows.slice().sort((a, b) => a.ageWindowMonths - b.ageWindowMonths);
  let chosen = windows[0];
  windows.forEach((w) => {
    if (child.ageMonths >= w.ageWindowMonths) chosen = w;
  });
  return chosen.abilities;
}

function getAbility(worldId, abilityId) {
  const world = getWorld(worldId);
  const pool = world.ageWindows ? world.ageWindows.flatMap((w) => w.abilities) : world.abilities || [];
  return pool.find((a) => a.id === abilityId);
}

function getChildProgress(childId, worldId) {
  if (!state.progress[childId]) state.progress[childId] = {};
  if (!state.progress[childId][worldId]) {
    state.progress[childId][worldId] = {
      mapped: false,
      mappingStep: 0,
      mappingAnswers: {},
      abilities: {},
    };
  }
  return state.progress[childId][worldId];
}

function getEarnedBadges(childId) {
  return state.badges[childId] || [];
}

function shuffle(arr) {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// how many of a world's abilities (in fixed order) are currently open to play:
// the world starts with the first OPEN_WINDOW_SIZE abilities open; each full completion
// opens the next one in line, so the open window slides forward and shrinks near the end.
function getOpenedCount(abilities, progress) {
  const completedCount = abilities.filter((a) => progress.abilities[a.id].completedLevels.includes(5)).length;
  return Math.min(OPEN_WINDOW_SIZE + completedCount, abilities.length);
}

// ---------- navigation ----------

function navigateTo(screenName) {
  document.querySelectorAll(".screen").forEach((el) => {
    el.classList.toggle("active", el.dataset.screen === screenName);
  });
  const bottomNav = document.getElementById("bottom-nav");
  bottomNav.style.display = [
    "child-select",
    "day-plan",
    "world-reveal",
    "mapping",
    "day-summary",
    "play",
    "day-complete",
  ].includes(screenName)
    ? "none"
    : "flex";

  if (screenName === "child-select") renderChildSelect();
  else if (screenName === "day-plan") renderDayPlan();
  else if (screenName === "world-reveal") renderWorldReveal();
  else if (screenName === "home") renderHome();
  else if (screenName === "mapping") renderMapping();
  else if (screenName === "world") renderWorld();
  else if (screenName === "day-summary") renderDaySummary();
  else if (screenName === "play") renderPlay();
  else if (screenName === "activity") renderActivity();
  else if (screenName === "badges") renderBadges();
}

// ---------- child select ----------

function renderChildSelect() {
  const list = document.getElementById("child-list");
  list.innerHTML = "";
  const form = document.getElementById("add-child-form");
  const toggleBtn = document.getElementById("add-child-toggle-btn");
  if (state.children.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = "עוד לא נוספו ילדים. הוסיפו ילד/ה כדי להתחיל.";
    list.appendChild(empty);
    form.style.display = "flex";
    toggleBtn.style.display = "none";
  } else {
    form.style.display = "none";
    toggleBtn.style.display = "block";
  }
  state.children.forEach((child) => {
    const card = document.createElement("div");
    card.className = "child-card";
    card.innerHTML = `
      <div class="child-avatar">${child.avatar || child.name.charAt(0)}</div>
      <div class="child-info">
        <div class="child-name">${child.name}</div>
        <div class="child-age">גיל ${child.ageMonths} חודשים</div>
      </div>
    `;
    card.addEventListener("click", () => {
      state.activeChildId = child.id;
      saveState();
      dayPlanStep = 0;
      dayPlanAnswers = { timeAvailable: null, worldChoice: null };
      navigateTo("day-plan");
    });
    list.appendChild(card);
  });

  renderAvatarPicker();
}

function renderAvatarPicker() {
  selectedAvatar = AVATAR_OPTIONS[0];
  const picker = document.getElementById("avatar-picker");
  picker.innerHTML = "";
  AVATAR_OPTIONS.forEach((avatar) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "avatar-option" + (avatar === selectedAvatar ? " selected" : "");
    btn.textContent = avatar;
    btn.addEventListener("click", () => {
      selectedAvatar = avatar;
      picker.querySelectorAll(".avatar-option").forEach((el) => {
        el.classList.toggle("selected", el.textContent === avatar);
      });
    });
    picker.appendChild(btn);
  });
}

function addChild() {
  const nameInput = document.getElementById("new-child-name");
  const ageInput = document.getElementById("new-child-age");
  const name = nameInput.value.trim();
  const ageMonths = ageInput.value.trim();
  if (!name || !ageMonths) return;
  const child = { id: generateId("c"), name, ageMonths: Number(ageMonths), avatar: selectedAvatar };
  state.children.push(child);
  state.activeChildId = child.id;
  saveState();
  nameInput.value = "";
  ageInput.value = "";
  dayPlanStep = 0;
  dayPlanAnswers = { timeAvailable: null, worldChoice: null };
  navigateTo("day-plan");
}

// ---------- daily plan (time available + world choice) ----------

const DAY_PLAN_STEPS = [
  {
    title: "כמה זמן יש לכם היום?",
    key: "timeAvailable",
    options: [
      { value: "short", text: "קצר (כ-5 דקות)" },
      { value: "medium", text: "בינוני (כ-15 דקות)" },
      { value: "long", text: "ארוך (30 דקות ומעלה)" },
    ],
  },
  {
    title: "באיזה תחום תרצה/י להתמקד היום?",
    key: "worldChoice",
    dynamicOptions: true,
  },
];

// before entering a world, the daily plan calls the developmental areas
// "תחום" (domain) rather than "עולם" (world) - a parent hasn't seen a world
// map yet at this point, so the in-app term for it would be meaningless.
function buildWorldChoiceOptions() {
  const options = content.worlds.map((world) => ({
    value: world.id,
    text: world.status === "active" ? world.description : `${world.description} (בקרוב)`,
    locked: world.status !== "active",
  }));
  options.push({ value: "random", text: "תבחרו בשבילי" });
  return options;
}

function renderDayPlan() {
  const step = DAY_PLAN_STEPS[dayPlanStep];
  document.getElementById("day-plan-title").textContent = step.title;

  const optionsEl = document.getElementById("day-plan-options");
  optionsEl.innerHTML = "";
  const options = step.dynamicOptions ? buildWorldChoiceOptions() : step.options;
  options.forEach((option) => {
    const btn = document.createElement("button");
    btn.className = "day-plan-option-btn";
    btn.textContent = option.text;
    if (option.locked) {
      btn.disabled = true;
    } else {
      btn.addEventListener("click", () => {
        dayPlanAnswers[step.key] = option.value;
        dayPlanStep += 1;
        if (dayPlanStep < DAY_PLAN_STEPS.length) {
          renderDayPlan();
        } else {
          finishDayPlan();
        }
      });
    }
    optionsEl.appendChild(btn);
  });
}

function enterWorld(world) {
  const child = state.children.find((c) => c.id === state.activeChildId);
  currentWorldId = world.id;
  const progress = getChildProgress(child.id, world.id);
  if (!progress.mapped) {
    navigateTo("mapping");
  } else {
    startDaySession(world, child);
  }
}

function viewWorldMap(world) {
  currentWorldId = world.id;
  navigateTo("world");
}

// ---------- today's play queue ----------

function buildDaySession(world, child) {
  const abilities = getWorldAbilities(world, child);
  const progress = getChildProgress(child.id, world.id);
  const openedCount = getOpenedCount(abilities, progress);

  const openActive = [];
  const completedPool = [];
  abilities.forEach((ability, index) => {
    const abilityState = progress.abilities[ability.id];
    if (abilityState.completedLevels.includes(5)) {
      completedPool.push(ability.id);
    } else if (index < openedCount) {
      openActive.push(ability.id);
    }
  });

  const taskCount = TASK_COUNT_BY_TIME[dayPlanAnswers.timeAvailable] || 1;

  let queue;
  if (openActive.length <= taskCount) {
    queue = openActive.slice();
  } else {
    queue = shuffle(openActive).slice(0, taskCount);
  }

  if (queue.length < taskCount && completedPool.length > 0) {
    const need = taskCount - queue.length;
    queue = queue.concat(shuffle(completedPool).slice(0, need));
  }

  return shuffle(queue);
}

function startDaySession(world, child) {
  daySessionQueue = buildDaySession(world, child);
  daySessionIndex = 0;
  if (daySessionQueue.length === 0) {
    navigateTo("world");
    return;
  }
  navigateTo("day-summary");
}

function advanceDaySession() {
  daySessionIndex += 1;
  if (daySessionIndex < daySessionQueue.length) {
    currentAbilityId = daySessionQueue[daySessionIndex];
    navigateTo("play");
  } else {
    playingFromDaySession = false;
    navigateTo("day-complete");
  }
}

function daySummaryLineFor(ability, abilityState) {
  if (abilityState.completedLevels.includes(5)) {
    return `${ability.name} — סבב חזרה על משחק שכבר נלמד 🌟`;
  }
  const repNumber = abilityState.tapsAtLevel + 1;
  const ordinal = HEBREW_ORDINALS[repNumber] || `מספר ${repNumber}`;
  let line = `${ability.name} — משחק לרמה ${abilityState.level}, בפעם ${ordinal}`;
  if (repNumber === REPS_TO_COMPLETE) line += " — עולים רמה! 🎉";
  return line;
}

function renderDaySummary() {
  const child = state.children.find((c) => c.id === state.activeChildId);
  const world = getWorld(currentWorldId);
  const progress = getChildProgress(child.id, world.id);

  const listEl = document.getElementById("day-summary-list");
  listEl.innerHTML = "";
  daySessionQueue.forEach((abilityId, index) => {
    const ability = getAbility(world.id, abilityId);
    const abilityState = progress.abilities[abilityId];
    const item = document.createElement("div");
    item.className = "day-summary-item";
    item.innerHTML = `
      <div class="day-summary-num">${index + 1}</div>
      <div class="day-summary-text">${daySummaryLineFor(ability, abilityState)}</div>
    `;
    listEl.appendChild(item);
  });
}

function finishDayPlan() {
  let world;
  if (dayPlanAnswers.worldChoice === "random") {
    const activeWorlds = content.worlds.filter((w) => w.status === "active");
    world = activeWorlds[Math.floor(Math.random() * activeWorlds.length)];
  } else {
    world = content.worlds.find((w) => w.id === dayPlanAnswers.worldChoice);
  }
  pendingWorldId = world.id;
  navigateTo("world-reveal");
}

function renderWorldReveal() {
  const world = getWorld(pendingWorldId);
  document.getElementById("world-reveal-icon").textContent = WORLD_THEME_ICONS[world.theme] || DEFAULT_WORLD_ICON;
  document.getElementById("world-reveal-title").textContent = `ברוכים הבאים ל${world.name}!`;
}

// ---------- home ----------

function computeWorldProgressPct(child, world) {
  const abilities = getWorldAbilities(world, child);
  if (abilities.length === 0) return 0;
  const progress = getChildProgress(child.id, world.id);
  const completedCount = abilities.filter((a) => {
    const abilityState = progress.abilities[a.id];
    return abilityState && abilityState.completedLevels.includes(5);
  }).length;
  return Math.round((completedCount / abilities.length) * 100);
}

function renderHome() {
  const child = state.children.find((c) => c.id === state.activeChildId);
  if (!child) {
    navigateTo("child-select");
    return;
  }
  document.getElementById("home-child-name").textContent = `שלום, ${child.name}!`;

  const list = document.getElementById("world-list");
  list.innerHTML = "";
  content.worlds.forEach((world) => {
    const isActive = world.status === "active";
    const card = document.createElement("div");
    card.className = "world-card" + (isActive ? "" : " locked");

    const pct = isActive ? computeWorldProgressPct(child, world) : 0;

    card.innerHTML = `
      <div class="world-card-top">
        <div>
          <div class="world-name">${world.name}</div>
          <div class="world-desc">${world.description}</div>
        </div>
        ${isActive ? "" : '<div class="world-lock-tag">בקרוב</div>'}
      </div>
      ${
        isActive
          ? `<div class="progress-bar-track"><div class="progress-bar-fill" style="width:${pct}%"></div></div>
             <div class="progress-pct">${pct}%</div>
             <div class="world-map-link">🗺️ צפייה במפת המסלול</div>`
          : ""
      }
    `;

    if (isActive) {
      card.addEventListener("click", () => enterWorld(world));
      const mapLink = card.querySelector(".world-map-link");
      mapLink.addEventListener("click", (e) => {
        e.stopPropagation();
        viewWorldMap(world);
      });
    }
    list.appendChild(card);
  });
}

// ---------- mapping questionnaire ----------

function renderMapping() {
  const child = state.children.find((c) => c.id === state.activeChildId);
  const world = getWorld(currentWorldId);
  const abilities = getWorldAbilities(world, child);
  const progress = getChildProgress(child.id, world.id);
  const step = progress.mappingStep;
  const ability = abilities[step];

  document.getElementById("mapping-progress").textContent = `שאלה ${step + 1} מתוך ${abilities.length}`;
  document.getElementById("mapping-progress-fill").style.width = `${((step + 1) / abilities.length) * 100}%`;
  const mappingCategory = (ability.game && ability.game.category) || "jump";
  const mappingVariant = ability.game && ability.game.variants && ability.game.variants[0];
  document.getElementById("mapping-scene-wrap").innerHTML = buildScene(mappingCategory, mappingVariant);
  document.getElementById("mapping-ability-name").textContent = ability.name;
  document.getElementById("mapping-question-text").textContent = ability.question.text;

  const answersEl = document.getElementById("mapping-answers");
  answersEl.innerHTML = "";
  ability.question.answers.forEach((answer) => {
    const btn = document.createElement("button");
    btn.className = "answer-btn";
    btn.textContent = answer.text;
    btn.addEventListener("click", () => {
      progress.mappingAnswers[ability.id] = { score: answer.score, startLevel: answer.startLevel };
      progress.mappingStep += 1;

      if (progress.mappingStep < abilities.length) {
        saveState();
        renderMapping();
      } else {
        finishMapping(abilities, progress);
      }
    });
    answersEl.appendChild(btn);
  });
}

function finishMapping(abilities, progress) {
  const abilitiesState = {};
  abilities.forEach((ability) => {
    const startLevel = progress.mappingAnswers[ability.id].startLevel;
    const completedLevels = [];
    for (let lvl = 1; lvl < startLevel; lvl++) completedLevels.push(lvl);
    abilitiesState[ability.id] = { level: startLevel, tapsAtLevel: 0, reps: 0, completedLevels };
  });
  progress.abilities = abilitiesState;
  progress.mapped = true;
  saveState();

  const child = state.children.find((c) => c.id === state.activeChildId);
  const world = getWorld(currentWorldId);
  startDaySession(world, child);
}

// ---------- world journey map ----------

// lays out stations 2-per-row in a snake order (row 0: 1→2, row 1: 4←3, row 2: 5→6, ...)
// so the path reads in sequence while only needing half as many rows as a single column.
function snakeOrder(abilities) {
  const ordered = [];
  for (let i = 0; i < abilities.length; i += 2) {
    const rowIndex = i / 2;
    const pair = rowIndex % 2 === 0 ? [i, i + 1] : [i + 1, i];
    pair.forEach((idx) => {
      if (idx < abilities.length) ordered.push(idx);
    });
  }
  return ordered;
}

const STATION_ICONS = {
  completed: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 13 9.5 18.5 20 6"/></svg>`,
  active: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.5l2.9 6.2 6.8.7-5.1 4.6 1.5 6.7L12 17.3l-6.1 3.4 1.5-6.7-5.1-4.6 6.8-.7L12 2.5z"/></svg>`,
  locked: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`,
};

// draws a dashed/solid trail connecting the stations in sequence order, so it's clear
// where you've walked (solid) vs. where the path leads next (dashed, fading into locked ones)
function drawJourneyTrail(path, orderedWraps, orderedStates) {
  if (orderedWraps.length < 2) return;

  const pathRect = path.getBoundingClientRect();
  const points = orderedWraps.map((wrap) => {
    const btn = wrap.querySelector(".station-btn");
    const r = btn.getBoundingClientRect();
    return {
      x: r.left + r.width / 2 - pathRect.left,
      y: r.top + r.height / 2 - pathRect.top,
    };
  });

  const svgNS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("class", "journey-trail");
  svg.setAttribute("width", pathRect.width);
  svg.setAttribute("height", pathRect.height);

  // meander each segment with an S-shaped wobble whose amplitude/phase varies by index,
  // so the trail winds unevenly like a real path instead of repeating a uniform arc
  for (let i = 0; i < points.length - 1; i++) {
    const p1 = points[i];
    const p2 = points[i + 1];
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;

    const amp = Math.min(len * 0.34, 32);
    const wobble1 = Math.sin(i * 2.1 + 0.6);
    const wobble2 = Math.sin(i * 1.7 + 2.3);

    const t1x = p1.x + dx * 0.33 + nx * amp * wobble1;
    const t1y = p1.y + dy * 0.33 + ny * amp * wobble1;
    const t2x = p1.x + dx * 0.67 + nx * amp * wobble2;
    const t2y = p1.y + dy * 0.67 + ny * amp * wobble2;

    const segment = document.createElementNS(svgNS, "path");
    segment.setAttribute("d", `M ${p1.x} ${p1.y} C ${t1x} ${t1y}, ${t2x} ${t2y}, ${p2.x} ${p2.y}`);
    segment.setAttribute("class", "trail-segment trail-segment-" + orderedStates[i + 1]);
    svg.appendChild(segment);
  }

  path.insertBefore(svg, path.firstChild);
}

function renderWorld() {
  const child = state.children.find((c) => c.id === state.activeChildId);
  const world = getWorld(currentWorldId);
  const abilities = getWorldAbilities(world, child);
  const progress = getChildProgress(child.id, world.id);

  document.getElementById("world-screen-name").textContent = world.name;

  const pct = computeWorldProgressPct(child, world);
  document.getElementById("world-progress-fill").style.width = pct + "%";
  document.getElementById("world-progress-pct").textContent = pct + "%";

  const path = document.getElementById("journey-path");
  path.innerHTML = "";

  const openedCount = getOpenedCount(abilities, progress);
  let firstActiveWrap = null;
  const orderedWraps = [];
  const orderedStates = [];

  snakeOrder(abilities).forEach((index) => {
    const ability = abilities[index];
    const abilityState = progress.abilities[ability.id];
    const isCompleted = abilityState.completedLevels.includes(5);
    let stationState;
    if (isCompleted) {
      stationState = "completed";
    } else if (index < openedCount) {
      stationState = "active";
    } else {
      stationState = "locked";
    }

    const wrap = document.createElement("div");
    wrap.className = "station-wrap";

    wrap.innerHTML = `
      <div class="station-node">
        <div class="station-shadow"></div>
        <button class="station-btn state-${stationState}">${STATION_ICONS[stationState]}</button>
      </div>
      <div class="station-info">
        <div class="station-label">${ability.name}</div>
        ${stationState !== "locked" ? '<button class="station-status-link">בדיקת מצב</button>' : ""}
      </div>
    `;

    if (stationState !== "locked") {
      wrap.querySelector(".station-btn").addEventListener("click", () => {
        currentAbilityId = ability.id;
        playingFromDaySession = false;
        navigateTo("play");
      });
      wrap.querySelector(".station-status-link").addEventListener("click", () => {
        currentAbilityId = ability.id;
        navigateTo("activity");
      });
    }

    if (stationState === "active" && !firstActiveWrap) firstActiveWrap = wrap;

    orderedWraps.push(wrap);
    orderedStates.push(stationState);
    path.appendChild(wrap);
  });

  drawJourneyTrail(path, orderedWraps, orderedStates);

  if (firstActiveWrap) {
    firstActiveWrap.scrollIntoView({ behavior: "instant", block: "center" });
  }
}

// ---------- focused play mode (default entrance to actually play) ----------

// each cup's fall direction/delay is driven by its own --cx/--cy/animation-delay
// custom properties rather than a per-position keyframe, so any arrangement
// (row/circle/square) can reuse the same two rotation-direction classes.
function throwCupShape(pos, idx) {
  const dir = idx % 2 === 0 ? "pin-1" : "pin-2";
  const delay = (idx * 0.04).toFixed(2);
  return `
    <g class="pin ${dir}" style="--cx:${pos.x}px;--cy:${pos.y}px;animation-delay:${delay}s">
      <ellipse cx="0" cy="-1" rx="6.4" ry="2" fill="var(--color-primary-dark)"/>
      <path d="M -4.4,0 L 4.4,0 L 6.2,-19 L -6.2,-19 Z" fill="url(#cupGrad)"/>
      <ellipse cx="0" cy="-19" rx="6.2" ry="1.8" fill="var(--color-primary)" opacity="0.85"/>
    </g>`;
}

function throwCupPositions(arrangement) {
  const cx = 118;
  const cy = 100;
  if (arrangement === "circle") {
    const rx = 22;
    const ry = 12;
    return [45, 135, 225, 315].map((deg) => {
      const rad = (deg * Math.PI) / 180;
      return { x: cx + rx * Math.cos(rad), y: cy + ry * Math.sin(rad) };
    });
  }
  if (arrangement === "square") {
    const half = 20;
    const ry = 10;
    return [
      { x: cx - half, y: cy - ry },
      { x: cx + half, y: cy - ry },
      { x: cx - half, y: cy + ry },
      { x: cx + half, y: cy + ry },
    ];
  }
  return [96, 112, 128, 144].map((x) => ({ x, y: 108 }));
}

function throwArrangementGuide(arrangement) {
  const cx = 118;
  const cy = 100;
  if (arrangement === "circle") {
    return `<ellipse cx="${cx}" cy="${cy}" rx="22" ry="12" fill="none" stroke="var(--color-locked-dark)" stroke-width="1.6" stroke-dasharray="3 5"/>`;
  }
  if (arrangement === "square") {
    return `<rect x="${cx - 20}" y="${cy - 10}" width="40" height="20" fill="none" stroke="var(--color-locked-dark)" stroke-width="1.6" stroke-dasharray="3 5"/>`;
  }
  return "";
}

// bowling-style abilities offer 3 named arrangements (row/circle/square) for
// the same cups - the animation should show whichever one the parent is
// actually looking at today, not always the same static cluster.
function buildThrowScene(variant) {
  const text = (variant && variant.name + " " + variant.howto) || "";
  let arrangement = "row";
  if (text.includes("עיגול")) arrangement = "circle";
  else if (text.includes("מרובע") || text.includes("ריבוע")) arrangement = "square";

  const positions = throwCupPositions(arrangement);
  const cupsMarkup = positions.map(throwCupShape).join("");
  const guide = throwArrangementGuide(arrangement);

  return `
    <svg class="scene scene-throw" viewBox="0 0 160 150">
      <defs>
        <linearGradient id="cupGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--color-primary)"/>
          <stop offset="100%" stop-color="var(--color-primary-dark)"/>
        </linearGradient>
        <radialGradient id="throwBallGrad" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stop-color="#fff" stop-opacity="0.85"/>
          <stop offset="35%" stop-color="var(--color-primary)"/>
          <stop offset="100%" stop-color="var(--color-primary-dark)"/>
        </radialGradient>
      </defs>
      <ellipse cx="80" cy="134" rx="58" ry="6" fill="rgba(74,63,53,0.12)"/>
      ${guide}
      ${cupsMarkup}
      <circle class="ball-trail" style="--trail-op:0.16;--trail-delay:0.1s" cx="0" cy="0" r="11" fill="var(--color-primary)"/>
      <circle class="ball-trail" style="--trail-op:0.3;--trail-delay:0.05s" cx="0" cy="0" r="9" fill="var(--color-primary)"/>
      <circle class="ball" cx="0" cy="0" r="13" fill="url(#throwBallGrad)"/>
    </svg>`;
}

function buildJumpScene() {
  return `
    <svg class="scene scene-jump" viewBox="0 0 160 150">
      <defs>
        <radialGradient id="padGrad" cx="35%" cy="30%" r="75%">
          <stop offset="0%" stop-color="var(--color-secondary)"/>
          <stop offset="100%" stop-color="var(--color-secondary-dark)"/>
        </radialGradient>
        <radialGradient id="frogGrad" cx="35%" cy="30%" r="75%">
          <stop offset="0%" stop-color="var(--color-primary)"/>
          <stop offset="100%" stop-color="var(--color-primary-dark)"/>
        </radialGradient>
      </defs>
      <ellipse class="lilypad lilypad-1" cx="18" cy="124" rx="20" ry="7.5" fill="url(#padGrad)"/>
      <ellipse class="lilypad lilypad-2" cx="80" cy="124" rx="20" ry="7.5" fill="url(#padGrad)"/>
      <ellipse class="lilypad lilypad-3" cx="142" cy="124" rx="20" ry="7.5" fill="url(#padGrad)"/>
      <circle class="ripple ripple-1" cx="18" cy="124" r="10" fill="none" stroke="var(--color-secondary-dark)" stroke-width="2"/>
      <circle class="ripple ripple-2" cx="80" cy="124" r="10" fill="none" stroke="var(--color-secondary-dark)" stroke-width="2"/>
      <circle class="ripple ripple-3" cx="142" cy="124" r="10" fill="none" stroke="var(--color-secondary-dark)" stroke-width="2"/>
      <g class="frog">
        <ellipse cx="-11" cy="9" rx="6.5" ry="3.4" transform="rotate(-30 -11 9)" fill="var(--color-primary-dark)"/>
        <ellipse cx="11" cy="9" rx="6.5" ry="3.4" transform="rotate(30 11 9)" fill="var(--color-primary-dark)"/>
        <ellipse cx="0" cy="0" rx="15" ry="12" fill="url(#frogGrad)"/>
        <circle cx="-7" cy="-9" r="4.6" fill="url(#frogGrad)"/>
        <circle cx="7" cy="-9" r="4.6" fill="url(#frogGrad)"/>
        <circle cx="-7" cy="-9.5" r="1.9" fill="#3a2f26"/>
        <circle cx="7" cy="-9.5" r="1.9" fill="#3a2f26"/>
        <circle cx="-8" cy="-10.5" r="0.6" fill="#fff" opacity="0.8"/>
        <circle cx="6" cy="-10.5" r="0.6" fill="#fff" opacity="0.8"/>
      </g>
    </svg>`;
}

function buildBalanceScene() {
  return `
    <svg class="scene scene-balance" viewBox="0 0 160 150">
      <defs>
        <linearGradient id="birdGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--color-primary)"/>
          <stop offset="100%" stop-color="var(--color-primary-dark)"/>
        </linearGradient>
      </defs>
      <ellipse cx="80" cy="134" rx="34" ry="6" fill="rgba(74,63,53,0.12)"/>
      <g class="bird" transform="translate(80,70)">
        <line class="leg" x1="0" y1="14" x2="0" y2="46" stroke="var(--color-primary-dark)" stroke-width="4.2" stroke-linecap="round"/>
        <path class="wing" d="M -14,-4 Q -25,2 -13,13 Q -9,4 -14,-4 Z" fill="var(--color-primary-dark)" opacity="0.85"/>
        <ellipse cx="0" cy="0" rx="17" ry="13" fill="url(#birdGrad)"/>
        <path d="M0,-10 C -5,-26 -3,-37 5,-42" stroke="url(#birdGrad)" stroke-width="5.4" fill="none" stroke-linecap="round"/>
        <circle cx="6" cy="-43" r="7.2" fill="url(#birdGrad)"/>
        <circle cx="8.6" cy="-45" r="1.3" fill="#3a2f26"/>
        <path d="M11,-43 L22,-40 L11,-37 Z" fill="var(--color-primary-dark)"/>
      </g>
    </svg>`;
}

function buildClimbScene() {
  return `
    <svg class="scene scene-climb" viewBox="0 0 160 150">
      <defs>
        <linearGradient id="walkerGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--color-primary)"/>
          <stop offset="100%" stop-color="var(--color-primary-dark)"/>
        </linearGradient>
      </defs>
      <line x1="12" y1="130" x2="148" y2="130" stroke="var(--color-locked)" stroke-width="4" stroke-dasharray="2 9" stroke-linecap="round"/>
      <g class="walker">
        <g class="walker-bob">
          <line class="leg leg-a" x1="0" y1="0" x2="-8" y2="16" stroke="var(--color-primary-dark)" stroke-width="5.4" stroke-linecap="round"/>
          <line class="leg leg-b" x1="0" y1="0" x2="8" y2="16" stroke="var(--color-primary-dark)" stroke-width="5.4" stroke-linecap="round"/>
          <rect x="-9" y="-22" width="18" height="22" rx="7" fill="url(#walkerGrad)"/>
          <line class="arm arm-a" x1="0" y1="-16" x2="-9" y2="-3" stroke="var(--color-primary-dark)" stroke-width="4" stroke-linecap="round"/>
          <line class="arm arm-b" x1="0" y1="-16" x2="9" y2="-3" stroke="var(--color-primary-dark)" stroke-width="4" stroke-linecap="round"/>
          <circle cx="0" cy="-34" r="9.5" fill="url(#walkerGrad)"/>
          <circle cx="-3.2" cy="-35" r="1.1" fill="#3a2f26"/>
          <circle cx="3.2" cy="-35" r="1.1" fill="#3a2f26"/>
        </g>
      </g>
    </svg>`;
}

function buildCatchScene() {
  return `
    <svg class="scene scene-catch" viewBox="0 0 160 150">
      <defs>
        <linearGradient id="basketGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--color-secondary)"/>
          <stop offset="100%" stop-color="var(--color-secondary-dark)"/>
        </linearGradient>
        <radialGradient id="catchBallGrad" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stop-color="#fff" stop-opacity="0.85"/>
          <stop offset="35%" stop-color="var(--color-primary)"/>
          <stop offset="100%" stop-color="var(--color-primary-dark)"/>
        </radialGradient>
      </defs>
      <ellipse cx="80" cy="134" rx="32" ry="6" fill="rgba(74,63,53,0.12)"/>
      <g class="basket">
        <path d="M52,100 L108,100 L98,132 L62,132 Z" fill="url(#basketGrad)"/>
        <line x1="52" y1="100" x2="108" y2="100" stroke="var(--color-secondary-dark)" stroke-width="4" stroke-linecap="round"/>
        <path class="impact" d="M80,96 L80,88" stroke="var(--color-secondary-dark)" stroke-width="2.4" stroke-linecap="round"/>
        <path class="impact impact-2" d="M68,98 L61,92" stroke="var(--color-secondary-dark)" stroke-width="2.4" stroke-linecap="round"/>
        <path class="impact impact-3" d="M92,98 L99,92" stroke="var(--color-secondary-dark)" stroke-width="2.4" stroke-linecap="round"/>
      </g>
      <circle class="ball-trail" cx="80" cy="16" r="10" fill="var(--color-primary)"/>
      <circle class="ball" cx="80" cy="16" r="13" fill="url(#catchBallGrad)"/>
    </svg>`;
}

const SCENE_BUILDERS = {
  throw: buildThrowScene,
  jump: buildJumpScene,
  balance: buildBalanceScene,
  climb: buildClimbScene,
  catch: buildCatchScene,
};

function buildScene(category, variant) {
  const builder = SCENE_BUILDERS[category] || SCENE_BUILDERS.jump;
  return builder(variant);
}

function renderPlay() {
  const child = state.children.find((c) => c.id === state.activeChildId);
  const world = getWorld(currentWorldId);
  const ability = getAbility(world.id, currentAbilityId);
  const progress = getChildProgress(child.id, world.id);
  const abilityState = progress.abilities[ability.id];

  document.getElementById("play-ability-name").textContent = ability.name;

  const dotsEl = document.getElementById("play-dots");
  dotsEl.innerHTML = "";
  for (let lvl = 1; lvl <= 5; lvl++) {
    const isCompleted = abilityState.completedLevels.includes(lvl);
    const isActiveLevel = !isCompleted && lvl === abilityState.level;
    const dot = document.createElement("span");
    dot.className = "play-dot" + (isCompleted ? " state-completed" : isActiveLevel ? " state-active" : "");
    dotsEl.appendChild(dot);
  }

  let variant = null;
  let category = "jump";
  if (ability.game && ability.game.variants && ability.game.variants.length > 0) {
    const variantIndex = abilityState.reps % ability.game.variants.length;
    variant = ability.game.variants[variantIndex];
    category = ability.game.category || "jump";
  }

  const currentLevelInfo = ability.levels.find((l) => l.level === abilityState.level);
  document.getElementById("play-game-name").textContent = variant ? variant.name : ability.name;
  document.getElementById("play-game-howto").textContent = variant
    ? variant.howto
    : currentLevelInfo
    ? currentLevelInfo.text
    : "";

  document.getElementById("play-anim-wrap").innerHTML = buildScene(category, variant);

  const fullyCompleted = abilityState.completedLevels.includes(5);
  document.getElementById("play-status-tag").textContent = fullyCompleted
    ? "רמה 5 · סבב חזרה 🌟"
    : `רמה ${abilityState.level} · חזרה מספר ${abilityState.tapsAtLevel + 1} מתוך ${REPS_TO_COMPLETE}`;

  const didItBtn = document.getElementById("play-did-it-btn");
  if (fullyCompleted && !playingFromDaySession) {
    didItBtn.textContent = "היכולת הושלמה! התג נפתח 🎉";
    didItBtn.disabled = true;
  } else if (fullyCompleted && playingFromDaySession) {
    didItBtn.textContent = "כיף! להמשך ➡️";
    didItBtn.disabled = false;
  } else {
    didItBtn.textContent = "עשינו!";
    didItBtn.disabled = false;
  }
}

function handlePlayDidIt() {
  const child = state.children.find((c) => c.id === state.activeChildId);
  const world = getWorld(currentWorldId);
  const ability = getAbility(world.id, currentAbilityId);
  const progress = getChildProgress(child.id, world.id);
  const abilityState = progress.abilities[ability.id];

  if (!abilityState.completedLevels.includes(5)) {
    abilityState.reps += 1;
    abilityState.tapsAtLevel += 1;

    if (abilityState.tapsAtLevel >= REPS_TO_COMPLETE) {
      abilityState.completedLevels.push(abilityState.level);
      abilityState.tapsAtLevel = 0;

      if (abilityState.level === 5) {
        if (!state.badges[child.id]) state.badges[child.id] = [];
        if (!state.badges[child.id].includes(ability.badgeId)) {
          state.badges[child.id].push(ability.badgeId);
        }
      } else {
        abilityState.level += 1;
      }
    }

    saveState();
  }

  if (playingFromDaySession) {
    advanceDaySession();
  } else {
    renderActivity();
    renderPlay();
  }
}

// ---------- activity / levels ----------

function renderActivity() {
  const child = state.children.find((c) => c.id === state.activeChildId);
  const world = getWorld(currentWorldId);
  const ability = getAbility(world.id, currentAbilityId);
  const progress = getChildProgress(child.id, world.id);
  const abilityState = progress.abilities[ability.id];

  document.getElementById("activity-ability-name").textContent = ability.name;

  const maxCompleted = abilityState.completedLevels.length > 0 ? Math.max(...abilityState.completedLevels) : 0;
  const pct = maxCompleted * 20;
  document.getElementById("ability-progress-fill").style.width = pct + "%";
  document.getElementById("ability-progress-pct").textContent = pct + "%";

  const gameCardEl = document.getElementById("game-card");
  if (ability.game && ability.game.variants && ability.game.variants.length > 0) {
    const variantIndex = abilityState.reps % ability.game.variants.length;
    const variant = ability.game.variants[variantIndex];
    gameCardEl.style.display = "";
    gameCardEl.innerHTML = `
      <div class="game-card-name">${variant.name}</div>
      <div class="game-card-howto">${variant.howto}</div>
    `;
  } else {
    gameCardEl.style.display = "none";
    gameCardEl.innerHTML = "";
  }

  const listEl = document.getElementById("level-list");
  listEl.innerHTML = "";

  ability.levels.forEach((levelInfo) => {
    const isCompleted = abilityState.completedLevels.includes(levelInfo.level);
    const isActiveLevel = !isCompleted && levelInfo.level === abilityState.level;
    const state_ = isCompleted ? "completed" : isActiveLevel ? "active" : "locked";

    const card = document.createElement("div");
    card.className = `level-card state-${state_}`;

    const badgeContent = isCompleted ? "&#10003;" : state_ === "locked" ? "&#128274;" : levelInfo.level;

    let tapsHtml = "";
    if (isActiveLevel) {
      tapsHtml = `<div class="level-taps">בוצע ${abilityState.tapsAtLevel} מתוך ${REPS_TO_COMPLETE} פעמים</div>`;
    }

    card.innerHTML = `
      <div class="level-badge">${badgeContent}</div>
      <div>
        <div class="level-text">רמה ${levelInfo.level}: ${levelInfo.text}</div>
        ${tapsHtml}
      </div>
    `;
    listEl.appendChild(card);
  });

  const didItBtn = document.getElementById("did-it-btn");
  const fullyCompleted = abilityState.completedLevels.includes(5);
  if (fullyCompleted) {
    didItBtn.textContent = "היכולת הושלמה! התג נפתח 🎉";
    didItBtn.disabled = true;
  } else {
    didItBtn.textContent = "עשינו!";
    didItBtn.disabled = false;
  }
}

function handleDidIt() {
  const child = state.children.find((c) => c.id === state.activeChildId);
  const world = getWorld(currentWorldId);
  const ability = getAbility(world.id, currentAbilityId);
  const progress = getChildProgress(child.id, world.id);
  const abilityState = progress.abilities[ability.id];

  if (abilityState.completedLevels.includes(5)) return;

  abilityState.reps += 1;
  abilityState.tapsAtLevel += 1;

  if (abilityState.tapsAtLevel >= REPS_TO_COMPLETE) {
    abilityState.completedLevels.push(abilityState.level);
    abilityState.tapsAtLevel = 0;

    if (abilityState.level === 5) {
      if (!state.badges[child.id]) state.badges[child.id] = [];
      if (!state.badges[child.id].includes(ability.badgeId)) {
        state.badges[child.id].push(ability.badgeId);
      }
    } else {
      abilityState.level += 1;
    }
  }

  saveState();
  renderActivity();
  renderPlay();
}

// ---------- badges ----------

function renderBadges() {
  const child = state.children.find((c) => c.id === state.activeChildId);
  const earned = getEarnedBadges(child.id);

  const grid = document.getElementById("badge-grid");
  grid.innerHTML = "";
  content.badges.forEach((badge) => {
    const isEarned = earned.includes(badge.id);
    const card = document.createElement("div");
    card.className = "badge-card" + (isEarned ? "" : " locked");
    card.innerHTML = `
      <div class="badge-icon">${isEarned ? "&#127942;" : "&#128274;"}</div>
      <div class="badge-name">${isEarned ? badge.name : "עוד לא נפתח"}</div>
    `;
    grid.appendChild(card);
  });
}

// ---------- init ----------

function wireStaticEvents() {
  document.querySelectorAll("[data-nav]").forEach((el) => {
    el.addEventListener("click", () => navigateTo(el.dataset.nav));
  });
  document.getElementById("add-child-btn").addEventListener("click", addChild);
  document.getElementById("add-child-toggle-btn").addEventListener("click", () => {
    document.getElementById("add-child-form").style.display = "flex";
    document.getElementById("add-child-toggle-btn").style.display = "none";
  });
  document.getElementById("did-it-btn").addEventListener("click", handleDidIt);
  document.getElementById("play-did-it-btn").addEventListener("click", handlePlayDidIt);
  document.getElementById("day-summary-start-btn").addEventListener("click", () => {
    playingFromDaySession = true;
    daySessionIndex = 0;
    currentAbilityId = daySessionQueue[0];
    navigateTo("play");
  });
  document.getElementById("world-reveal-btn").addEventListener("click", () => {
    enterWorld(getWorld(pendingWorldId));
  });
}

async function init() {
  const res = await fetch("content.json");
  content = await res.json();
  state = loadState();
  wireStaticEvents();

  if (state.activeChildId && state.children.find((c) => c.id === state.activeChildId)) {
    dayPlanStep = 0;
    dayPlanAnswers = { timeAvailable: null, worldChoice: null };
    navigateTo("day-plan");
  } else {
    navigateTo("child-select");
  }
}

init();
