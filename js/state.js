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
const g = (t, c = child()) => String(t).replace(/\{([^{}|]*)\|([^{}|]*)\}/g, (_, m, f) => (c && c.gender === "f" ? f : m)).replace(/([!?.,])([״"])/g, "$1\u2060$2");
const gh = (t, c) => esc(g(t, c));
const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const weekStart = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - d.getDay());

/* ---------- storage ---------- */
const isObj = (x) => !!x && typeof x === "object" && !Array.isArray(x);
const okId = (x) => typeof x === "string" && /^[\w-]{1,60}$/.test(x) && !(x in Object.prototype);
const int = (x, lo, hi, or = lo) => (Number.isFinite(+x) && x !== null && x !== "" ? Math.max(lo, Math.min(hi, Math.round(+x))) : or);
const text = (x, n) => (typeof x === "string" ? x.slice(0, n) : "");
const day = (x) => (typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x) ? x : null);

/* Saved data can be old, damaged or pasted from a backup: keep only what has the right shape */
function sanitize(raw) {
  const s = isObj(raw) ? raw : {};
  const out = { children: [], activeChildId: null, progress: {}, badges: {}, log: {}, best: {}, challenges: {}, next: {}, quotes: {}, win: {}, settings: { sound: !(isObj(s.settings) && s.settings.sound === false) }, session: null, page: { ticked: isObj(s.page) && s.page.ticked === true, d: "", names: [] } };
  // the game page: was anything on the shelf ever ticked, and which names already played today
  if (isObj(s.page) && day(s.page.d)) { out.page.d = s.page.d; out.page.names = (Array.isArray(s.page.names) ? s.page.names : []).filter((x) => typeof x === "string" && /^[\w-]+:\d+$/.test(x)).slice(0, 60); }
  (Array.isArray(s.children) ? s.children : []).slice(0, 20).forEach((c) => {
    if (!isObj(c) || !okId(c.id) || !text(c.name, 20).trim() || out.children.some((x) => x.id === c.id)) return;
    const k = { id: c.id, name: text(c.name, 20), avatar: text(c.avatar, 8) || "🦊" };
    if (c.gender === "f" || c.gender === "m") k.gender = c.gender;
    if (isObj(c.birth) && int(c.birth.y, 0, 3000) > 2000) k.birth = { y: int(c.birth.y, 2000, 2100), m: int(c.birth.m, 1, 12) };
    else k.ageMonths = int(c.ageMonths, 0, 216, 36);
    out.children.push(k);
  });
  const per = (name, fn) => { if (isObj(s[name])) out.children.forEach((c) => { if (Object.hasOwn(s[name], c.id)) { const v = fn(s[name][c.id]); if (v) out[name][c.id] = v; } }); };
  const map = (o, fn) => { const r = {}; if (isObj(o)) Object.keys(o).forEach((k) => { if (okId(k)) { const v = fn(o[k]); if (v) r[k] = v; } }); return r; };
  per("progress", (p) => map(p, (w) => isObj(w) && {
    abilities: map(w.abilities, (a) => {
      if (!isObj(a)) return null;
      const level = int(a.level, 1, 5), done = [...new Set((Array.isArray(a.completedLevels) ? a.completedLevels : []).map((x) => int(x, 0, 5)).filter(Boolean))].sort();
      // progress saved by the previous version counted taps, not successes
      const wins = a.successes === undefined ? int(a.tapsAtLevel, 0, SUCCESSES_TO_ADVANCE - 1) : int(a.successes, 0, SUCCESSES_TO_ADVANCE - 1);
      return { level, successes: wins, tapsAtLevel: wins, struggles: int(a.struggles, 0, 99), reps: int(a.reps, 0, 9999), granted: a.granted === undefined && !int(a.reps, 0, 9999) ? level - 1 : int(a.granted, 0, 4), completedLevels: done };
    }),
  }));
  per("badges", (b) => Array.isArray(b) && b.filter(okId));
  per("log", (l) => Array.isArray(l) && l.filter((x) => isObj(x) && day(x.d) && okId(x.w) && okId(x.a)).slice(-1500).map((x) => ({ d: x.d, w: x.w, a: x.a, r: text(x.r, 12), l: int(x.l, 1, 5) })));
  per("quotes", (q) => Array.isArray(q) && q.filter((x) => isObj(x) && day(x.d) && text(x.t, 90)).map((x) => ({ d: x.d, t: text(x.t, 90) })));
  per("next", (n) => isObj(n) && day(n.d) && okId(n.w) && okId(n.a) && { w: n.w, a: n.a, d: n.d });
  per("win", (w) => map(w, (x) => int(x, 0, 60)));
  if (isObj(s.best)) Object.keys(s.best).forEach((k) => { if (out.children.some((c) => k.startsWith(c.id + ":"))) out.best[k.slice(0, 160)] = int(s.best[k], 0, 9999); });
  if (isObj(s.challenges)) Object.keys(s.challenges).forEach((k) => { if (/^-?\d+:[\w-]+$/.test(k)) out.challenges[k] = true; });
  if (isObj(s.session)) out.session = s.session; // checked again when it is reopened
  out.activeChildId = out.children.some((c) => c.id === s.activeChildId) ? s.activeChildId : (out.children[0] || {}).id || null;
  return out;
}
function loadState() {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(STORAGE_KEY)); } catch (e) { /* unavailable or damaged */ }
  return sanitize(s);
}
let saveOk = true;
function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); return (saveOk = true); } catch (e) { return (saveOk = false); } // private mode: keep playing in memory
}

const canStore = () => { if (!saveOk) return false; try { localStorage.setItem("afternoonTest", "1"); localStorage.removeItem("afternoonTest"); return true; } catch (e) { return false; } };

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
  const all = abilitiesOf(w, c), n = OPEN_WINDOW_SIZE + all.filter((a) => isDone(st(c, w, a))).length;
  // a station that was already played (after "other cards") stays open too
  return all.filter((a, i) => i < n || (st(c, w, a) || {}).reps > 0);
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
