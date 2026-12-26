"use strict";
/* state.js - saved data, content access and progress rules */

const STORAGE_KEY = "afternoonState_v2"; // same key as before: existing families keep their progress
const SUCCESSES_TO_ADVANCE = 2;
const STRUGGLES_FOR_SUPPORT = 2;
const OPEN_WINDOW_SIZE = 3;
const TASK_COUNT_BY_TIME = { short: 1, medium: 2, long: 3 };
const ORDINALS = ["", "הראשונה", "השנייה", "השלישית"];

let content, state;

/* ---------- helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const shuffle = (a) => {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
const child = () => state.children.find((c) => c.id === state.activeChildId);
/* content is written as {boy|girl}; g() picks the right form, gh() also escapes for HTML */
const g = (t, c = child()) => String(t).replace(/\{([^{}|]*)\|([^{}|]*)\}/g, (_, m, f) => (c && c.gender === "f" ? f : m));
const gh = (t, c) => esc(g(t, c));
const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const weekStart = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - d.getDay());

/* ---------- storage ---------- */
function loadState() {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(STORAGE_KEY)); } catch (e) { /* unavailable or damaged */ }
  s = Object.assign({ children: [], activeChildId: null, progress: {}, badges: {} }, s || {});
  s.log = s.log || {};
  s.best = s.best || {};
  s.challenges = s.challenges || {};
  s.next = s.next || {}; // the card that waits for tomorrow, per child
  s.quotes = s.quotes || {}; // "sentence of the day", per child
  s.win = s.win || {}; // age window the parent moved on to, per child and world
  s.settings = Object.assign({ sound: true }, s.settings);
  return s;
}
function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* private mode: keep playing in memory */ }
}

const canStore = () => { try { localStorage.setItem("afternoonTest", "1"); localStorage.removeItem("afternoonTest"); return true; } catch (e) { return false; } };

/* ---------- children ---------- */
function ageMonths(c) {
  if (c.birth) { const n = new Date(); return Math.max(0, (n.getFullYear() - c.birth.y) * 12 + n.getMonth() + 1 - c.birth.m); }
  return c.ageMonths || 36;
}
function ageText(c) {
  const m = ageMonths(c), y = Math.floor(m / 12), r = m % 12;
  return `${c.gender === "f" ? "בת" : "בן"} ${y}${r === 0 ? "" : r === 1 ? " וחודש" : r === 2 ? " וחודשיים" : ` ו־${r} חודשים`}`;
}

/* ---------- content access ---------- */
const world = (id) => content.worlds.find((w) => w.id === id);
/* A child who grows into the next age window keeps the path they are on until
   it is finished or the parent chooses to move on, so progress never vanishes. */
function windowFor(w, c) {
  const wins = w.ageWindows.slice().sort((a, b) => a.ageWindowMonths - b.ageWindowMonths);
  const byAge = wins.reduce((p, x) => (ageMonths(c) >= x.ageWindowMonths ? x : p), wins[0]);
  const chosen = (state.win[c.id] || {})[w.id] || 0;
  const mine = (prog(c, w).abilities);
  const started = wins.find((x) => x.ageWindowMonths < byAge.ageWindowMonths && x.ageWindowMonths >= chosen && x.abilities.some((a) => mine[a.id]));
  return { now: started || byAge, next: started ? byAge : null };
}
const abilitiesOf = (w, c) => windowFor(w, c).now.abilities;
function moveToNextWindow(w, c) {
  const n = windowFor(w, c).next;
  if (n) { (state.win[c.id] = state.win[c.id] || {})[w.id] = n.ageWindowMonths; save(); }
}
const abilityById = (w, id) => w.ageWindows.flatMap((x) => x.abilities).find((a) => a.id === id);
const badgeOf = (a) => content.badges.find((b) => b.id === a.badgeId) || { icon: "⭐", name: a.name };

/* ---------- progress ---------- */
function prog(c, w) {
  const mine = (state.progress[c.id] = state.progress[c.id] || {});
  const p = (mine[w.id] = mine[w.id] || { abilities: {} });
  p.abilities = p.abilities || {};
  Object.values(p.abilities).forEach((s) => {
    // progress saved by the previous version counted taps, not successes
    if (s.successes === undefined) { s.successes = Math.min(s.tapsAtLevel || 0, SUCCESSES_TO_ADVANCE - 1); s.struggles = 0; s.reps = s.reps || 0; }
  });
  return p;
}
const st = (c, w, a) => prog(c, w).abilities[a.id];
const isDone = (s) => !!s && s.completedLevels.includes(5);
const unmapped = (c, w) => abilitiesOf(w, c).filter((a) => !st(c, w, a));
/* first meeting with an ability: the parent's answer sets where to start */
function startAt(c, w, a, level) {
  const done = [];
  for (let l = 1; l < level; l++) done.push(l);
  prog(c, w).abilities[a.id] = { level, granted: level - 1, successes: 0, struggles: 0, tapsAtLevel: 0, reps: 0, completedLevels: done };
  save();
}
/* three stations are open at a time; each finished one opens the next */
function openAbilities(c, w) {
  const all = abilitiesOf(w, c);
  return all.slice(0, OPEN_WINDOW_SIZE + all.filter((a) => isDone(st(c, w, a))).length);
}
/* levels won by playing, out of the levels there are to win. Levels granted by the questionnaire do not count. */
function worldPct(c, w) {
  let won = 0, all = 0;
  abilitiesOf(w, c).forEach((a) => {
    const s = st(c, w, a), granted = s ? s.granted || 0 : 0;
    all += 5 - granted;
    won += s ? Math.max(0, s.completedLevels.length - granted) : 0;
  });
  return Math.round((won / all) * 100);
}
const logOf = (c) => (state.log[c.id] = state.log[c.id] || []);
const playedDays = (c) => new Set(logOf(c).map((x) => x.d));
/* Tofi's sprout grows with the number of different days you played. It never shrinks. */
const bloom = (c) => { const n = c ? playedDays(c).size : 0; return n >= 12 ? 3 : n >= 5 ? 2 : n >= 2 ? 1 : 0; };

/* Marks one attempt. Levels advance on success, not on attendance.
   Returns what happened, so the screen can celebrate the right thing. */
function record(c, w, a, result) {
  const s = st(c, w, a), out = { result, type: "try", level: s.level };
  logOf(c).push({ d: dayKey(), w: w.id, a: a.id, r: result, l: s.level });
  if (logOf(c).length > 1500) state.log[c.id] = logOf(c).slice(-1500);
  s.reps += 1;
  if (isDone(s)) out.type = "replay";
  else if (result === "struggling") {
    s.struggles = (s.struggles || 0) + 1;
    out.type = s.struggles >= STRUGGLES_FOR_SUPPORT ? "support" : "again";
  } else {
    s.struggles = 0;
    s.successes += 1;
    out.type = "step";
    if (s.successes >= SUCCESSES_TO_ADVANCE) {
      s.completedLevels.push(s.level);
      s.successes = 0;
      if (s.level >= 5) {
        const b = (state.badges[c.id] = state.badges[c.id] || []);
        if (!b.includes(a.badgeId)) b.push(a.badgeId);
        out.type = "badge";
      } else { s.level += 1; out.type = "level"; }
    }
  }
  s.tapsAtLevel = s.successes;
  save();
  return out;
}
