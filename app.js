"use strict";

const STORAGE_KEY = "afternoonState_v2";
const REPS_TO_COMPLETE = 3;

let content = null;
let state = null;

// session-only navigation context (not persisted)
let currentWorldId = null;
let currentAbilityId = null;

// session-only daily plan (time available + world choice) - re-asked every app entry, never persisted
let dayPlanStep = 0;
let dayPlanAnswers = { timeAvailable: null, worldChoice: null };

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

// ---------- navigation ----------

function navigateTo(screenName) {
  document.querySelectorAll(".screen").forEach((el) => {
    el.classList.toggle("active", el.dataset.screen === screenName);
  });
  const bottomNav = document.getElementById("bottom-nav");
  bottomNav.style.display = ["child-select", "day-plan", "mapping"].includes(screenName) ? "none" : "flex";

  if (screenName === "child-select") renderChildSelect();
  else if (screenName === "day-plan") renderDayPlan();
  else if (screenName === "home") renderHome();
  else if (screenName === "mapping") renderMapping();
  else if (screenName === "world") renderWorld();
  else if (screenName === "activity") renderActivity();
  else if (screenName === "badges") renderBadges();
}

// ---------- child select ----------

function renderChildSelect() {
  const list = document.getElementById("child-list");
  list.innerHTML = "";
  if (state.children.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = "עוד לא נוספו ילדים. הוסיפו ילד/ה כדי להתחיל.";
    list.appendChild(empty);
  }
  state.children.forEach((child) => {
    const card = document.createElement("div");
    card.className = "child-card";
    card.innerHTML = `
      <div class="child-avatar">${child.name.charAt(0)}</div>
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
}

function addChild() {
  const nameInput = document.getElementById("new-child-name");
  const ageInput = document.getElementById("new-child-age");
  const name = nameInput.value.trim();
  const ageMonths = ageInput.value.trim();
  if (!name || !ageMonths) return;
  state.children.push({ id: generateId("c"), name, ageMonths: Number(ageMonths) });
  saveState();
  nameInput.value = "";
  ageInput.value = "";
  renderChildSelect();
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
    title: "לבחור עולם ספציפי או שנבחר בשבילכם?",
    key: "worldChoice",
    options: [
      { value: "manual", text: "אני אבחר בעצמי" },
      { value: "random", text: "תבחרו בשבילי" },
    ],
  },
];

function renderDayPlan() {
  const step = DAY_PLAN_STEPS[dayPlanStep];
  document.getElementById("day-plan-title").textContent = step.title;

  const optionsEl = document.getElementById("day-plan-options");
  optionsEl.innerHTML = "";
  step.options.forEach((option) => {
    const btn = document.createElement("button");
    btn.className = "day-plan-option-btn";
    btn.textContent = option.text;
    btn.addEventListener("click", () => {
      dayPlanAnswers[step.key] = option.value;
      dayPlanStep += 1;
      if (dayPlanStep < DAY_PLAN_STEPS.length) {
        renderDayPlan();
      } else {
        finishDayPlan();
      }
    });
    optionsEl.appendChild(btn);
  });
}

function enterWorld(world) {
  const child = state.children.find((c) => c.id === state.activeChildId);
  currentWorldId = world.id;
  const progress = getChildProgress(child.id, world.id);
  navigateTo(progress.mapped ? "world" : "mapping");
}

function finishDayPlan() {
  if (dayPlanAnswers.worldChoice === "random") {
    const activeWorlds = content.worlds.filter((w) => w.status === "active");
    const randomWorld = activeWorlds[Math.floor(Math.random() * activeWorlds.length)];
    enterWorld(randomWorld);
  } else {
    navigateTo("home");
  }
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
             <div class="progress-pct">${pct}%</div>`
          : ""
      }
    `;

    if (isActive) {
      card.addEventListener("click", () => enterWorld(world));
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
  navigateTo("world");
}

// ---------- world journey map ----------

function stationOffset(index) {
  const cycleLength = 8;
  const cycleIndex = index % cycleLength;
  let indentationLevel;
  if (cycleIndex <= 2) indentationLevel = cycleIndex;
  else if (cycleIndex <= 4) indentationLevel = 4 - cycleIndex;
  else if (cycleIndex <= 6) indentationLevel = 4 - cycleIndex;
  else indentationLevel = cycleIndex - 8;
  return indentationLevel * 36;
}

const FOREST_ASSET_DIR = "assets/kenney/nature-kit/Side/";
const FOREST_TREES = [
  { file: "tree_pineTallA.png", width: 34 },
  { file: "tree_oak.png", width: 46 },
  { file: "tree_pineRoundB.png", width: 38 },
];
const FOREST_SMALL_PROPS = [
  { file: "mushroom_red.png", width: 20 },
  { file: "flower_yellowA.png", width: 18 },
  { file: "flower_purpleA.png", width: 18 },
  { file: "mushroom_tan.png", width: 20 },
];

function addForestProp(path, asset, index, side, topPx) {
  const img = document.createElement("img");
  img.src = FOREST_ASSET_DIR + asset.file;
  img.className = "forest-prop";
  img.style.width = asset.width + "px";
  img.style.top = topPx + "px";
  img.style[side] = "6px";
  img.alt = "";
  path.appendChild(img);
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

  const isForest = world.theme === "forest";
  path.classList.toggle("theme-forest", isForest);

  let firstIncompleteFound = false;
  let topCursor = 20; // matches .journey-path padding-top

  abilities.forEach((ability, index) => {
    const abilityState = progress.abilities[ability.id];
    const isCompleted = abilityState.completedLevels.includes(5);
    let stationState;
    if (isCompleted) {
      stationState = "completed";
    } else if (!firstIncompleteFound) {
      stationState = "active";
      firstIncompleteFound = true;
    } else {
      stationState = "locked";
    }

    const marginTop = index === 0 ? 0 : 50;
    topCursor += marginTop;

    const wrap = document.createElement("div");
    wrap.className = "station-wrap";
    wrap.style.right = stationOffset(index) + "px";
    wrap.style.marginTop = marginTop + "px";

    const icon = stationState === "completed" ? "&#10003;" : stationState === "locked" ? "&#128274;" : "&#9733;";

    const pedestalHtml = isForest ? `<img class="station-pedestal" src="${FOREST_ASSET_DIR}stump_round.png" alt="" />` : "";

    wrap.innerHTML = `
      ${pedestalHtml}
      <button class="station-btn ${isForest ? "theme-forest " : ""}state-${stationState}">${icon}</button>
      <div class="station-label">${ability.name}</div>
    `;

    if (stationState !== "locked") {
      wrap.querySelector(".station-btn").addEventListener("click", () => {
        currentAbilityId = ability.id;
        navigateTo("activity");
      });
    }

    if (isForest) {
      const side = index % 2 === 0 ? "left" : "right";
      const otherSide = side === "left" ? "right" : "left";
      addForestProp(path, FOREST_TREES[index % FOREST_TREES.length], index, side, topCursor - 15);
      addForestProp(path, FOREST_SMALL_PROPS[index % FOREST_SMALL_PROPS.length], index, otherSide, topCursor + 30);
    }

    topCursor += 74;
    path.appendChild(wrap);
  });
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
  document.getElementById("did-it-btn").addEventListener("click", handleDidIt);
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
