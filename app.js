"use strict";
/* ------------------------------------------------------------------
   app.js - screens and flow. Data rules are in js/state.js.
   All questions, games, badges and challenges live in content.json.
------------------------------------------------------------------- */

const AVATARS = ["🦊", "🐻", "🐰", "🐢", "🦁", "🐧", "🐨", "🦋", "🦄", "🐙", "🦖", "🐝"];
const MONTHS = ["ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני", "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר"];
const DAYS = ["א׳", "ב׳", "ג׳", "ד׳", "ה׳", "ו׳", "ש׳"];

/* what is happening right now; never saved */
const run = { world: null, ability: null, swap: 0, count: {}, mapQueue: [], mapDone: [], mapNext: "pick", time: null, session: null };

/* on tablets and computers the same world continues around the app */
let around = "";
function surround(theme) {
  if (innerWidth < 620) return;
  const key = theme + (innerWidth > innerHeight);
  if (key === around) return;
  around = key;
  const el = $("#around") || document.body.insertBefore(Object.assign(document.createElement("div"), { id: "around", ariaHidden: "true" }), document.body.firstChild);
  el.innerHTML = innerWidth > innerHeight ? landscape(theme, 1440, 940, { sun: 0.34, horizon: 520, flowers: 16, id: "ar", sunX: 0.5, sunR: 0.1 }) : landscape(theme, 800, 1000, { sun: 0.34, horizon: 600, flowers: 14, id: "ar", sunX: 0.5, sunR: 0.12 });
}

/* ---------- navigation ---------- */
const SCREENS = {};
const PARENT = { addchild: "children", meet: "home", profile: "home", day: "children", domain: "day", reveal: "domain", mapping: () => (run.mapNext === "meet" || run.mapNext === "profile" ? run.mapNext : run.mapNext !== "map" && run.session ? "pick" : "map"), pick: "home", play: () => (run.session ? "pick" : "map"), done: "home", map: "home", badges: "home", challenge: "home", settings: "home" };
const parentOf = (n) => (typeof PARENT[n] === "function" ? PARENT[n]() : PARENT[n]);
let current = null, cleanup = null, guard = false;

/* one history entry stands behind the current screen, so the phone's back does what the arrow does */
function setGuard() { if (guard) return; try { history.pushState({}, ""); guard = true; } catch (e) { /* sandboxed */ } }
function go(name, arg, silent) {
  if (cleanup) { cleanup(); cleanup = null; }
  Voice.hush();
  closeSheet(true);
  hideOverlay();
  const first = current === null;
  if (current === "challenge" && location.hash) { try { history.replaceState(history.state, "", location.pathname + location.search); } catch (e) { /* sandboxed */ } }
  current = name;
  const v = $("#view");
  v.className = "screen s-" + name;
  v.innerHTML = "";
  scrollTo(0, 0);
  cleanup = SCREENS[name](v, arg) || null;
  if (current !== name) return;
  renderNav();
  surround(name === "home" ? "village" : name === "challenge" ? weekChallenge(arg).theme : /^(day|domain|badges|settings|children|addchild)$/.test(name) || !run.world ? "forest" : run.world.theme);
  $('meta[name="theme-color"]').content = THEMES[(run.world && !["home", "badges", "settings"].includes(name) && run.world.theme) || "forest"].sky[0];
  remember();
  if (parentOf(name)) setGuard();
  const h = $("h1", v);
  if (h && !first && !silent) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
}
addEventListener("popstate", () => {
  guard = false;
  if (!current) return;
  if (!$("#sheet").hidden) { closeSheet(); setGuard(); return; }
  if (!$("#overlay").hidden) { setGuard(); const b = $("#overlay .btn"); if (b) b.click(); return; }
  const p = parentOf(current);
  if (p) go(child() || p === "children" ? p : "children", undefined, true);
});
addEventListener("hashchange", () => { const id = challengeInHash(); if (id && content) go("challenge", id, true); });
const challengeInHash = () => { const m = /^#challenge-([\w-]+)$/.exec(location.hash); return m && content && content.challenges.some((c) => c.id === m[1]) ? m[1] : null; };

/* a locked phone must not cost the family their game: the session is saved and reopened */
const RESUME_HOURS = 3;
function remember() {
  const live = run.ability || run.session;
  if (["pick", "play", "mapping", "done"].includes(current) && live && child()) {
    const S = run.session, rated = S && run.ability && current === "play" && S.played[S.played.length - 1] === run.ability.id && !S.pair;
    const screen = rated ? (S.played.length >= S.total ? "done" : "pick") : current === "mapping" ? "pick" : current;
    state.session = { c: child().id, w: run.world.id, a: run.ability && run.ability.id, swap: run.swap, count: run.count, s: run.session, screen, draft: run.draft || "", t: Date.now() };
  } else if (state.session && current !== "challenge") state.session = null;
  else return;
  save();
}
function resume() {
  try { return tryResume(); } catch (e) { state.session = null; save(); Object.assign(run, { world: null, ability: null, session: null }); return false; }
}
function tryResume() {
  const r = state.session, c = child();
  if (!r || !c || r.c !== c.id || Date.now() - r.t > RESUME_HOURS * 36e5) return false;
  const w = world(r.w), a = w && r.a && abilityById(w, r.a);
  if (!w || (r.screen === "play" && !(a && st(c, w, a))) || (["pick", "done"].includes(r.screen) && !(r.s && Array.isArray(r.s.played) && Array.isArray(r.s.rejected)))) return false;
  if (r.s) { const S = r.s, ids = (l) => (Array.isArray(l) ? l.filter((x) => okId(x) && abilityById(w, x)) : []); r.s = { total: int(S.total, 1, 3), played: ids(S.played), rejected: ids(S.rejected), results: (Array.isArray(S.results) ? S.results : []).map((x) => text(x, 12)), pair: ids(S.pair).length ? ids(S.pair).slice(0, 2) : null }; }
  r.swap = int(r.swap, 0, 99); r.draft = text(r.draft, 90); r.count = isObj(r.count) ? Object.fromEntries(Object.entries(r.count).map(([k, n]) => [k, int(n, 0, 999)])) : {};
  Object.assign(run, { world: w, ability: a || null, swap: r.swap || 0, count: r.count || {}, session: r.s || null, draft: r.draft || "" });
  go(r.screen, null, true);
  return true;
}
/* keep the screen on while a game is open */
const Awake = {
  want: false, lock: null,
  async on() { this.want = true; try { this.lock = await navigator.wakeLock.request("screen"); } catch (e) { /* not supported */ } },
  off() { this.want = false; if (this.lock) { this.lock.release().catch(() => {}); this.lock = null; } },
};
document.addEventListener("visibilitychange", () => { if (!document.hidden && Awake.want) Awake.on(); });

const NAV = [
  ["home", "העולמות", '<path d="M3 11.500 12 4l9 7.500V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>'],
  ["badges", "האלבום", '<path d="m12 3 2.700 5.600 6.100.8-4.500 4.300 1.100 6.100L12 16.900l-5.400 2.900 1.100-6.100L3.200 9.400l6.100-.8z"/>'],
  ["challenge", "אתגר השבוע", '<path d="M13 2 4 14h6l-1 8 9-12h-6z"/>'],
  ["settings", "הגדרות", '<path d="M4 7h9.500M18.500 7H20M4 17h1.500M10.500 17H20"/><circle cx="16" cy="7" r="2.500"/><circle cx="8" cy="17" r="2.500"/>'],
];
function renderNav() {
  const n = $("#nav"), on = NAV.some((x) => x[0] === current) && child();
  n.hidden = !on;
  if (!on) return;
  n.innerHTML = NAV.map(([k, t, p]) => `<button data-to="${k}" ${k === current ? 'aria-current="page"' : ""}><svg viewBox="0 0 24 24">${p}</svg><span>${t}</span></button>`).join("");
  wire(n);
}
const backBtn = (to, label = "חזרה") => `<button class="back" data-to="${to}" aria-label="${label}"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button>`;
function wire(v) {
  $$("[data-to]", v).forEach((b) => (b.onclick = () => { Sound.tap(); go(b.dataset.to); }));
}

/* ---------- bottom sheets ---------- */
let sheetClean = null, sheetFocus = null;
function openSheet(html, cls = "") {
  const s = $("#sheet");
  if (sheetClean) { sheetClean(); sheetClean = null; }
  if (s.hidden) sheetFocus = document.activeElement;
  s.className = cls;
  s.innerHTML = `<div class="sheet-bg"></div><div class="sheet-box" role="dialog" aria-modal="true" tabindex="-1"><button class="sheet-x" aria-label="סגירה"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button><div class="sheet-in">${html}</div></div>`;
  s.hidden = false;
  const title = $(".sheet-title", s);
  if (title) { title.id = "sheet-title"; $(".sheet-box", s).setAttribute("aria-labelledby", "sheet-title"); }
  $("#app").inert = true;
  $(".sheet-x", s).onclick = () => closeSheet();
  $(".sheet-bg", s).onclick = () => { if (cls !== "toolsheet") closeSheet(); };
  $(".sheet-box", s).focus({ preventScroll: true });
  return s;
}
function closeSheet(now) {
  const s = $("#sheet");
  if (sheetClean) { sheetClean(); sheetClean = null; }
  if (s.hidden) return;
  $("#app").inert = !$("#overlay").hidden;
  const end = () => { s.hidden = true; s.innerHTML = ""; s.className = ""; };
  if (now || REDUCED_MOTION) end();
  else { s.classList.add("bye"); setTimeout(() => s.classList.contains("bye") && end(), 220); }
  if (sheetFocus && sheetFocus.isConnected) sheetFocus.focus({ preventScroll: true });
}
addEventListener("keydown", (e) => { if (e.key === "Escape") closeSheet(); });
function hideOverlay() { const o = $("#overlay"); o.hidden = true; o.innerHTML = ""; $("#app").inert = !$("#sheet").hidden; }

/* Tofi is always alive: a tap makes him giggle and jump */
function liveTofi(host, scene = "idle", box = "80 60 180 150") {
  const stage = mountScene(host, scene, { bloom: bloom(child()), box, label: "טופי" });
  let busy = false;
  host.onclick = (e) => {
    if (busy) return;
    busy = true;
    stage.scene = SCENES.cheer; stage.item.time = 0;
    Sound.giggle(); buzz(15); Party.hearts(e.clientX, e.clientY - 20);
    setTimeout(() => { stage.scene = SCENES[scene]; stage.item.time = 0; busy = false; }, 1980);
  };
  return stage;
}

/* ================= who is playing ================= */
SCREENS.children = (v) => {
  const first = !state.children.length;
  run.world = null;
  v.innerHTML = `
    <header class="hero tall">${landscape("forest", 430, 560, { sun: 0.3, flowers: 14, horizon: 300, sunX: 0.5, sunTop: 208, sunR: 0.155 })}
      <div class="hero-text"><h1 class="logo" dir="ltr">Afternoon</h1><p>עשר דקות של משחק אמיתי אחרי הגן</p></div>
      <div class="hero-tofi"></div></header>
    <section class="panel up">${first
      ? `<h2>משחקים קצרים בבית, לגיל 3 עד 4</h2><p class="lead">בוחרים קלף, מניחים את הטלפון ומשחקים ביחד.</p>
         <button class="btn btn-primary" data-to="addchild">יאללה, מתחילים</button><button class="btn-link" data-x="restore">יש לי גיבוי ממכשיר אחר</button>
         <p class="fine">Afternoon היא כלי להעשרה ולמשחק. היא לא מאבחנת ולא מחליפה ייעוץ מקצועי.</p>`
      : `<h2>מי משחק היום?</h2><div class="kids">${state.children.map((c, i) => `<button class="kid rise" style="--i:${i}" data-id="${esc(c.id)}"><span class="kid-av c${i % 5}">${esc(c.avatar || "🦊")}</span><b>${esc(c.name)}</b><small>${ageText(c)}</small></button>`).join("")}<button class="kid rise" style="--i:${state.children.length}" data-to="addchild"><span class="kid-av plus">+</span><b>הוספה</b><small>ילד או ילדה</small></button></div>`}
    </section>`;
  liveTofi($(".hero-tofi", v));
  wire(v);
  if (first) $("[data-x=restore]", v).onclick = restoreSheet;
  $$("[data-id]", v).forEach((b) => (b.onclick = () => {
    state.activeChildId = b.dataset.id; save(); Sound.good();
    child().gender ? go("day") : go("addchild", child());
  }));
};

function removeChild(c) {
  state.children = state.children.filter((x) => x.id !== c.id);
  ["progress", "badges", "log", "next", "quotes", "win"].forEach((k) => delete state[k][c.id]);
  try { localStorage.removeItem(STORAGE_KEY + "_before_restore"); } catch (e) { /* unavailable */ }
  Object.keys(state.best).forEach((k) => k.startsWith(c.id + ":") && delete state.best[k]);
  if (state.activeChildId === c.id) state.activeChildId = (state.children[0] || {}).id || null;
  save();
}

SCREENS.addchild = (v, c) => {
  const now = new Date(), edit = !!(c && c.id);
  const guess = new Date(now.getFullYear(), now.getMonth() - (edit ? ageMonths(c) : 0), 1);
  const birth = !edit ? {} : c.birth || { y: guess.getFullYear(), m: guess.getMonth() + 1 };
  const old = edit && !c.gender; // saved by the previous version: complete only what is missing
  const free = AVATARS.find((a) => !state.children.some((k) => k.avatar === a)) || AVATARS[state.children.length % AVATARS.length];
  let gender = edit ? c.gender : null, avatar = (edit && c.avatar) || free;
  v.innerHTML = `
    <div class="top">${backBtn(edit && c.gender ? "settings" : "children")}<h1>${old ? `ממשיכים עם ${esc(c.name)}?` : edit ? "עדכון פרטים" : "ספרו לנו על הילד או הילדה"}</h1></div>
    <form class="form" novalidate>
      ${old ? '<p class="lead">הפרטים נשמרו כאן מפעם קודמת. נשאר רק לבחור בת או בן, ולבדוק את תאריך הלידה.</p>' : `<label for="cname">שם הילד או הילדה, אפשר גם כינוי</label><input id="cname" autocomplete="off" maxlength="20" value="${edit ? esc(c.name) : ""}" />`}
      <span class="lab" id="gl">בת או בן?</span>
      <div class="seg" role="group" aria-labelledby="gl"><button type="button" data-g="f" aria-pressed="${gender === "f"}" class="${gender === "f" ? "on" : ""}">בת</button><button type="button" data-g="m" aria-pressed="${gender === "m"}" class="${gender === "m" ? "on" : ""}">בן</button></div>
      <span class="lab">חודש ושנת הלידה של ${edit ? esc(c.name) : "הילד או הילדה"}</span>
      <div class="two"><select id="bm" aria-label="חודש לידה"><option value="">חודש</option>${MONTHS.map((m, i) => `<option value="${i + 1}" ${birth.m === i + 1 ? "selected" : ""}>${m}</option>`).join("")}</select><select id="by" aria-label="שנת לידה"><option value="">שנה</option>${[2, 3, 4, 5, 6].map((d) => now.getFullYear() - d).map((y) => `<option value="${y}" ${birth.y === y ? "selected" : ""}>${y}</option>`).join("")}</select></div>
      ${old ? '<p class="hint">זה תאריך משוער. תקנו אם צריך.</p>' : ""}
      ${edit && !old ? `<span class="lab">החיה של ${esc(c.name)}</span>
      <div class="av-now"><span>${esc(avatar)}</span></div>
      <div class="avs" role="group" aria-label="בחירת דמות">${AVATARS.map((a) => `<button type="button" class="av ${a === avatar ? "on" : ""}" aria-pressed="${a === avatar}">${a}</button>`).join("")}</div>` : ""}
      <p class="err" role="alert"></p>
      <button class="btn btn-primary">${edit && !old ? "שמירה" : "ממשיכים"}</button>${old ? '<button type="button" class="btn-link" data-x="fresh">לא הילד או הילדה שלכם? מתחילים מחדש</button>' : ""}
      <p class="fine">הפרטים נשמרים רק במכשיר הזה.</p>
    </form>`;
  wire(v);
  if (old) $("[data-x=fresh]", v).onclick = () => {
    const sh = openSheet(`<h2 class="sheet-title">למחוק את ${esc(c.name)} ולהתחיל מחדש?</h2><p class="center">ההתקדמות שנשמרה תימחק מהמכשיר הזה, ואי אפשר לבטל.</p><button class="btn btn-warn">כן, מתחילים מחדש</button><button class="btn btn-soft">חזרה</button>`), [yes, no] = $$(".btn", sh);
    no.onclick = () => closeSheet();
    yes.onclick = () => { removeChild(c); go("children"); };
  };
  $$(".av", v).forEach((b) => (b.onclick = () => {
    avatar = b.textContent;
    $$(".av", v).forEach((o) => { o.classList.toggle("on", o === b); o.setAttribute("aria-pressed", o === b); });
    const n = $(".av-now span", v);
    n.textContent = avatar; n.classList.remove("jelly"); void n.offsetWidth; n.classList.add("jelly");
    Sound.pop();
  }));
  $$("[data-g]", v).forEach((b) => (b.onclick = () => { gender = b.dataset.g; $$("[data-g]", v).forEach((o) => { o.classList.toggle("on", o === b); o.setAttribute("aria-pressed", o === b); }); Sound.tap(); }));
  $("form", v).onsubmit = (e) => {
    e.preventDefault();
    const name = old ? c.name : $("#cname").value.trim(), m = +$("#bm").value, y = +$("#by").value;
    const miss = !name ? "חסר שם" : !gender ? "בחרו בת או בן, כדי שנדע איך לפנות" : !m || !y ? !m && !y ? "חסרים חודש ושנת הלידה" : !m ? "חסר חודש הלידה" : "חסרה שנת הלידה" : ageMonths({ birth: { y, m } }) < 24 ? "המשחקים כאן מתאימים בערך מגיל שנתיים וחצי. ניפגש עוד קצת!" : "";
    if (miss) { $(".err", v).textContent = miss; Sound.soft(); return; }
    const data = { name, gender, avatar, birth: { y, m } };
    if (edit) {
      const k = Object.assign(state.children.find((x) => x.id === c.id), data);
      state.activeChildId = k.id;
      // a corrected birth date before the first game simply starts the right path
      if (!logOf(k).length) { state.win[k.id] = {}; content.worlds.forEach((w) => { state.win[k.id][w.id] = Math.max(...w.ageWindows.map((x) => x.ageWindowMonths).filter((n, j) => !j || n <= ageMonths(k))); }); }
    }
    else { const n = Object.assign({ id: "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) }, data); state.children.push(n); state.activeChildId = n.id; }
    save(); Sound.good();
    go(edit ? "day" : "meet");
  };
};

/* ================= getting to know the child: two questions from every world ================= */
const worldOf = (a) => content.worlds.find((w) => w.ageWindows.some((x) => x.abilities.includes(a)));
const meetQueue = (c) => content.worlds.flatMap((w) => abilitiesOf(w, c).slice(0, 2).filter((a) => !st(c, w, a)));
const metAll = (c) => meetQueue(c).length === 0;

SCREENS.meet = (v) => {
  const c = child(), q = meetQueue(c), m = ageMonths(c);
  if (!q.length) return go("profile", null, true);
  const again = q.length < content.worlds.length * 2;
  v.innerHTML = `<header class="hero mid">${landscape("village", 430, 380, { sun: 0.12, flowers: 10, horizon: 200 })}<div class="hero-tofi"></div></header>
    <section class="panel up"><h1>${again ? `ממשיכים להכיר את ${esc(c.name)}` : `נכיר את ${esc(c.name)}`}</h1>
      <p class="lead">${again ? `${q.length === 1 ? "נשארה שאלה אחת" : `נשארו ${q.length} שאלות`}, וככה נדע מאיפה להתחיל.` : "10 שאלות קצרות, כשתי דקות, וככה נדע מאיפה להתחיל."} אין תשובה נכונה, וכל ילד וילדה בקצב שלהם.</p>
      ${m < 36 ? '<p class="note">השאלות נכתבו לגיל 3 ומעלה, אז זה טבעי לגמרי אם הרבה תשובות יהיו ״עוד לא״.</p>' : ""}
      <button class="btn btn-primary">מתחילים להכיר</button><button class="btn-link" data-to="day">אחר כך. קודם נשחק</button></section>`;
  liveTofi($(".hero-tofi", v));
  wire(v);
  $(".btn-primary", v).onclick = () => { run.mapQueue = q; run.mapDone = []; run.mapNext = "meet"; Sound.pop(); go("mapping"); };
};

SCREENS.profile = (v) => {
  const c = child();
  v.innerHTML = `<div class="top">${backBtn("home")}<h1>נקודת ההתחלה של ${esc(c.name)}</h1></div>
    <p class="lead center">לכל משחק יש 5 רמות. מכאן מתחילים, והרמה מתעדכנת לבד לפי איך שהולך.</p>
    ${content.worlds.map((w, i) => {
      const all = abilitiesOf(w, c), known = all.filter((a) => st(c, w, a)), left = all.length - known.length;
      return `<section class="prof rise" style="--i:${i};--deep:${THEMES[w.theme].deep};--soft:${THEMES[w.theme].soft}"><h2>${esc(w.description)}</h2>
        ${known.map((a) => { const s = st(c, w, a); return `<div class="prof-row"><span>${gh(a.short)}</span><span class="dots" role="img" aria-label="רמה ${s.level} מתוך 5">${[1, 2, 3, 4, 5].map((l) => `<i class="${l < s.level || isDone(s) ? "on" : l === s.level ? "now" : ""}"></i>`).join("")}</span><b>רמה ${s.level}</b></div>`; }).join("")}
        ${left ? `<button class="btn-link" data-w="${w.id}">${left === 1 ? "עוד שאלה אחת" : `עוד ${left} שאלות`} על העולם הזה</button>` : ""}</section>`;
    }).join("")}
    <p class="fine">זו נקודת התחלה למשחק, לא אבחון ולא השוואה לילדים אחרים. אם משהו מעסיק אתכם, דברו עם טיפת חלב, עם רופא הילדים או עם הגננת.</p>
    <div class="prof-cta"><button class="btn btn-primary" data-to="day">בואו נשחק</button></div>`;
  wire(v);
  $$("[data-w]", v).forEach((b) => (b.onclick = () => { run.world = world(b.dataset.w); run.mapQueue = unmapped(c, run.world); run.mapDone = []; run.mapNext = "profile"; Sound.pop(); go("mapping"); }));
};

/* ================= today's plan ================= */
SCREENS.day = (v) => {
  const c = child(), m = ageMonths(c), h = new Date().getHours();
  if (!c.gender) return go("addchild", c, true);
  run.time = null; run.session = null; run.world = null;
  const wait = waitingCard(c);
  const hello = h < 12 ? "בוקר טוב" : h < 17 ? "צהריים טובים" : "ערב טוב";
  v.innerHTML = `<header class="hero mid">${landscape("forest", 430, 380, { sun: 0.12, flowers: 9, horizon: 200 })}${backBtn("children", "החלפת ילד או ילדה")}<div class="hero-tofi"></div></header>
    <section class="panel up"><h1>${hello}, ${esc(c.name)}!</h1>
      ${metAll(c) ? "" : `<button class="invite rise" data-to="meet"><span aria-hidden="true">👋</span><span><b>${meetQueue(c).length === 10 ? `עוד לא הכרנו את ${esc(c.name)}` : "נשארו כמה שאלות היכרות"}</b><small>${meetQueue(c).length > 5 ? "כשתי דקות" : "פחות מדקה"}, ונדע באיזו רמה להתחיל</small></span></button>`}
      ${wait ? `<button class="waiting rise"><span class="mini-card"></span><span><small>הקלף שחיכה לכם</small><b>${gh(wait.a.short)}</b></span><em>משחקים!</em></button>` : ""}
      <p class="lead">${wait ? "או בוחרים מחדש. כמה זמן יש לכם?" : "כמה זמן יש לכם היום?"}</p>
      <div class="suns">${[["short", "קצרצר", "משחק אחד, 5 דקות", 1], ["medium", "נעים", "שני משחקים, רבע שעה", 2], ["long", "בכיף", "שלושה משחקים, חצי שעה", 3]].map(([k, a, b, n], i) => `<button class="sunopt rise" style="--i:${i}" data-t="${k}"><span class="sunpics">${"<i></i>".repeat(n)}</span><span><b>${a}</b><small>${b}</small></span></button>`).join("")}</div>
      ${m < 33 ? '<p class="note">המשחקים נבנו לגיל 3 עד 4. אפשר ליהנות כבר עכשיו מהרמות הראשונות, בקצב שלכם.</p>' : m >= 54 ? '<p class="note">המשחקים נבנו לגיל 3 עד 4. אפשר ליהנות גם עכשיו, ולעבור מהר על מה שכבר קל.</p>' : ""}
      ${canStore() ? "" : '<p class="note">בדפדפן הזה ההתקדמות לא נשמרת. כדאי לפתוח בחלון רגיל, לא פרטי.</p>'}
      <button class="btn-link" data-to="home">רק להסתכל בעולמות</button></section>`;
  liveTofi($(".hero-tofi", v));
  wire(v);
  if (wait) $(".waiting", v).onclick = () => { Sound.good(); run.time = "short"; run.world = wait.w; newSession(); run.session.pair = [wait.a.id]; choose(wait.a); };
  $$("[data-t]", v).forEach((b) => (b.onclick = () => { run.time = b.dataset.t; Sound.good(); go("domain"); }));
};

SCREENS.domain = (v) => {
  const c = child();
  v.innerHTML = `<div class="top">${backBtn("day")}<h1>באיזה תחום נתמקד היום?</h1></div>
    <button class="surprise rise"><span class="surprise-t"></span><span><b>תבחרו בשבילי</b><small>טופי יפתיע אתכם</small></span></button>
    <div class="domains">${content.worlds.map((w, i) => `<button class="domain rise" style="--i:${i + 1};--deep:${THEMES[w.theme].deep}" data-w="${w.id}">${landscape(w.theme, i === content.worlds.length - 1 ? 440 : 220, 130, { count: 5, id: "d" + i, horizon: 62 })}<span><b>${esc(w.description)}</b><small>${esc(w.verbs)}</small></span></button>`).join("")}</div>`;
  mountScene($(".surprise-t", v), "idle", { box: "105 62 130 145", bloom: bloom(c) });
  wire(v);
  const pick = (w) => { run.world = w; Sound.whoosh(); visitWorld(w); };
  $$("[data-w]", v).forEach((b) => (b.onclick = () => pick(world(b.dataset.w))));
  $(".surprise", v).onclick = () => {
    // the least-played world this week wins, so the week stays varied
    const from = dayKey(weekStart()), n = (w) => logOf(c).filter((x) => x.w === w.id && x.d >= from).length;
    const low = Math.min(...content.worlds.map(n));
    pick(shuffle(content.worlds.filter((w) => n(w) === low))[0]);
  };
};

SCREENS.reveal = (v) => {
  const w = run.world;
  v.innerHTML = `<div class="full reveal">${landscape(w.theme, 430, 900, { sun: 0.2, flowers: 18, horizon: 500, fit: "xMidYMid slice", id: "rv", sunX: 0.5, sunTop: 372, sunR: 0.15 })}
    <div class="reveal-text"><p>ברוכים הבאים</p><h1>${esc(w.to)}!</h1><p>כאן חיים כל המשחקים של ${esc(w.description)}</p></div>
    <div class="reveal-tofi"></div><button class="btn btn-primary">בואו נתחיל!</button><div class="iris"></div></div>`;
  liveTofi($(".reveal-tofi", v), "cheer", "60 10 220 200");
  const t = setTimeout(() => { Sound.win(); }, 450);
  $(".btn", v).onclick = () => { Sound.pop(); enterWorld(w); };
  return () => clearTimeout(t);
};

/* the welcome scene greets the family once per world, then we go straight to the cards */
const visitWorld = (w) => (logOf(child()).some((x) => x.w === w.id) ? enterWorld(w) : go("reveal"));
function enterWorld(w) { run.world = w; newSession(); go("pick"); }

/* ================= mapping questionnaire ================= */
SCREENS.mapping = (v) => {
  const c = child(), i = run.mapDone.length, total = run.mapQueue.length + i, a = run.mapQueue[0];
  if (!a) return go("home", null, true);
  const single = run.mapNext === "play", w = worldOf(a);
  run.world = w;
  v.innerHTML = `<div class="top">${backBtn(parentOf("mapping"), !single ? "הפסקה. ממשיכים מכאן בפעם הבאה" : run.session ? "חזרה לקלפים" : "חזרה למפה")}${single ? "<b class=\"one-q\">שאלה אחת ומשחקים</b>" : `<div class="bar" role="progressbar" aria-label="התקדמות בשאלון" aria-valuenow="${i}" aria-valuemin="0" aria-valuemax="${total}"><i style="width:${(i / total) * 100}%"></i></div><small class="cnt" dir="ltr">${i + 1}/${total}</small>`}</div>
    ${i === 0 && run.mapNext === "map" ? '<p class="note">היכרות קצרה עם העולם. אין תשובה נכונה, יש רק נקודת התחלה.</p>' : ""}
    <div class="qstage">${landscape(w.theme, 340, 240, { count: 4, sun: 0.1 + i * 0.03, id: "q", horizon: 128 })}<div class="qscene"></div><span class="qworld">${esc(w.description)}</span></div>
    <h1 class="q">${gh(a.question.text)}</h1><p class="lead">בחרו את המשפט שהכי מתאר את ${esc(c.name)}</p>
    <div class="answers">${a.question.answers.map((x, k) => `<button class="answer rise" style="--i:${k}" data-k="${k}">${gh(x.text)}</button>`).join("")}</div>
    <div class="rowlinks">${i ? '<button class="btn-link" data-x="prev">לשאלה הקודמת</button>' : ""}<button class="btn-link" data-x="skip">עוד לא יצא לנו לבדוק</button></div>`;
  actGame($(".qscene", v), a, { theme: w.theme });
  wire(v);
  let timer;
  const born = performance.now(), ready = () => performance.now() - born > 420; // a second tap must not answer the next question
  const answer = (level, el) => {
    if (!ready() || run.mapQueue[0] !== a) return;
    startAt(c, w, a, level);
    run.mapDone.push(run.mapQueue.shift());
    if (el) el.classList.add("chosen");
    $$("button", v).forEach((b) => (b.disabled = true));
    Sound.marimba(440 * Math.pow(2, i / 12), 0, 0.3); buzz(12);
    timer = setTimeout(() => { if (run.mapQueue.length) go("mapping", null, true); else if (single) { run.ability = a; run.swap = 0; Sound.good(); go("play"); } else { Sound.win(); go(run.mapNext === "map" ? "map" : "profile"); } }, 330);
  };
  $$(".answer", v).forEach((b) => (b.onclick = () => answer(a.question.answers[+b.dataset.k].startLevel, b)));
  $("[data-x=skip]", v).onclick = () => answer(1);
  const p = $("[data-x=prev]", v);
  if (p) p.onclick = () => { if (!ready() || run.mapQueue[0] !== a) return; run.mapQueue.unshift(run.mapDone.pop()); go("mapping", null, true); };
  if (i) { const h = $("h1", v); h.tabIndex = -1; h.focus({ preventScroll: true }); }
  return () => clearTimeout(timer);
};

/* ================= the session: the child picks a card, you play, the sun moves ================= */
function newSession() {
  run.session = { total: TASK_COUNT_BY_TIME[run.time] || 1, played: [], results: [], rejected: [], pair: null };
  run.ability = null; run.count = {};
}
/* two cards out of the open stations: unfinished first, never one that was just played or refused */
function pickPair() {
  const c = child(), w = run.world, S = run.session, all = abilitiesOf(w, c), open = openAbilities(c, w);
  if (S.pair) return S.pair.map((id) => abilityById(w, id));
  const early = !logOf(c).length;
  const free = (l) => l.filter((a) => !S.played.includes(a.id) && !S.rejected.includes(a.id));
  const known = all.filter((a) => st(c, w, a));
  let pool = shuffle(free(open).filter((a) => !isDone(st(c, w, a)))).concat(shuffle(free(open).filter((a) => isDone(st(c, w, a)))), free(known), free(all));
  if (early) pool.sort((a, b) => !st(c, w, a) - !st(c, w, b));
  pool = pool.filter((a, i) => pool.indexOf(a) === i).slice(0, 2);
  if (!pool.length) { S.rejected = []; pool = shuffle(open).slice(0, 2); }
  S.pair = pool.map((a) => a.id);
  return pool;
}
/* a card was chosen. The first time an ability is chosen the parent answers its one question */
function choose(a) {
  const c = child(), w = run.world;
  run.ability = a; run.swap = 0; run.count = {};
  if (st(c, w, a)) return go("play");
  run.mapQueue = [a]; run.mapDone = []; run.mapNext = "play";
  go("mapping");
}
function enoughForToday() {
  const S = run.session;
  if (S && S.played.length) return go("done");
  const sh = openSheet('<h2 class="sheet-title">גם לנסות זה משהו</h2><p class="center">יש ימים כאלה. לא נרשם כלום, והמשחקים יחכו לכם.</p><button class="btn btn-primary">נתראה מחר</button><button class="btn btn-soft">נושמים רגע ביחד</button>');
  const [bye, breath] = $$(".btn", sh);
  Sound.soft();
  bye.onclick = () => go("home");
  breath.onclick = () => openTool({ type: "breathe", label: "נושמים ביחד" }, "breathe");
}
const sunTrack = (n, total) => `<div class="suntrack" role="img" aria-label="משחק ${Math.min(n + 1, total)} מתוך ${total}">${Array.from({ length: total }, (_, i) => `<i class="${i < n ? "on" : i === n ? "now" : ""}"></i>`).join("")}</div>`;
const sunNow = () => { const s = run.session; return s ? clamp(0.15 + (s.played.length / s.total) * 0.75, 0, 0.92) : 0.2; };

/* children choose by the picture, so it must promise the right game */
const actGame = (host, a, o) => mountScene(host, a.game.card ? "show" : a.game.scene || a.game.category, Object.assign({ card: a.game.card }, o));

SCREENS.pick = (v) => {
  const c = child(), w = run.world, S = run.session;
  if (!S) return go("home", null, true);
  const pair = pickPair(), timers = [], stages = [], T = THEMES[w.theme];
  v.innerHTML = `<div class="full pickscreen ${w.theme === "riddles" ? "dark" : ""}" style="--soft:${T.soft};--sky:${T.sky[0]};--ground:${T.hills[0]}">${landscape(w.theme, 430, 900, { sun: sunNow(), flowers: 0, count: 0, plain: true, horizon: 430, fit: "xMidYMid slice", id: "pick", sunX: 0.17, sunTop: 210 })}
    <div class="top clear">${backBtn("home")}${sunTrack(S.played.length, S.total)}</div>
    <div class="pick-title"><h1>${pair.length > 1 ? `${esc(c.name)}, איזה קלף בוחרים?` : `${esc(c.name)}, הקלף שלך מחכה!`}</h1></div>
    <div class="picks n${pair.length}">${pair.map((a, i) => {
      return `<button class="pcard" style="--i:${i}"><span class="pc-in"><span class="pc-back"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="17"/>${Array.from({ length: 12 }, (_, k) => `<path d="M50 25v-9" transform="rotate(${k * 30} 50 50)"/>`).join("")}</svg></span>
        <span class="pc-front"><span class="pc-scene"></span><b>${gh(a.short)}</b></span></span></button>`;
    }).join("")}</div><div class="pick-acts"><button class="btn-pill" data-x="no">קלפים אחרים</button><button class="btn-pill quiet" data-x="enough">מספיק להיום</button></div></div>`;
  wire(v);
  const cards = $$(".pcard", v);
  cards.forEach((el, i) => {
    timers.push(setTimeout(() => {
      stages[i] = actGame($(".pc-scene", el), pair[i], { theme: w.theme, box: "20 -6 316 236" });
      const sc = stages[i].scene, it = stages[i].item, d = sc.dur || 4;
      it.time = sc.still || d * 0.4; it.until = it.time + d; it.hold = i > 0;
      if (i) stages[i].tick(it.time, 0.016); // the waiting card shows its picture, it just does not move yet
      el.classList.add("open");
      Sound.whoosh(); Sound.note(500 + i * 160, 0.15, 0.3, "sine", 0.2);
    }, REDUCED_MOTION ? 0 : 750 + i * 420));
    el.onclick = () => {
      if (!el.classList.contains("open") || $(".picked", v)) return;
      el.classList.add("picked");
      cards.forEach((o) => o !== el && o.classList.add("away"));
      Sound.good(); buzz(25);
      const r = el.getBoundingClientRect();
      Party.burst(r.left + r.width / 2, r.top + r.height / 2, 46);
      timers.push(setTimeout(() => choose(pair[i]), REDUCED_MOTION ? 80 : 780));
    };
  });
  // each picture plays once, one after the other, and then both rest while the child decides
  let turn = 0;
  const relay = setInterval(() => {
    const now = stages[turn];
    if (stages.length < 2 || !now || now.item.time < now.item.until) return;
    now.item.hold = true;
    if (turn) clearInterval(relay); else { turn = 1; stages[1].item.hold = false; }
  }, 120);
  $("[data-x=no]", v).onclick = () => { S.rejected.push(...pair.map((a) => a.id)); S.pair = null; Sound.whoosh(); go("pick", null, true); };
  $("[data-x=enough]", v).onclick = enoughForToday;
  return () => { timers.forEach(clearTimeout); clearInterval(relay); };
};

/* ================= play ================= */
/* One leaf for each level reached. Never draw the missing ones: it must not read as a score. */
const LEAF = `<svg viewBox="0 0 13 16"><path d="M6.5 1C11 5 12 9 6.5 15 1 9 2 5 6.5 1Z"/><path class="vein" d="M6.5 5V14"/></svg>`;
SCREENS.play = (v) => {
  const c = child(), w = run.world, a = run.ability, s = a && st(c, w, a);
  if (!s) return go("home", null, true);
  const x = a.game.variants[(s.reps + run.swap) % a.game.variants.length], S = run.session, done = isDone(s), T = THEMES[w.theme];
  const level = a.levels.find((l) => l.level === s.level), words = x.name + x.steps.join(" ");
  const arr = /עיגול|מעגל/.test(words) ? "circle" : /ריבוע|מרובע/.test(words) ? "square" : "row";
  const safety = [ageMonths(c) < 36 ? "מתחת לגיל 3, בלי חלקים קטנים ותמיד לידכם." : "", a.safety ? gh(a.safety) : ""].filter(Boolean).join(" ");
  const tool = x.tool === undefined ? a.tool : x.tool, video = x.video || null;
  const scenery = `${landscape(w.theme, 340, 300, { sun: sunNow(), count: 6, horizon: 178, flowers: 5, id: "play", sunX: 0.56 })}<div class="stage-scene"></div>`;
  // one plain sentence, one safety line and a line for the child's level. Old content without the new fields still reads well
  const lead = x.lead || x.gist || x.steps[0], now = (x.now && x.now[s.level - 1]) || (a.brief && a.brief[s.level - 1]) || level.text;
  const young = ageMonths(c) < 36 ? "מתחת לגיל 3, בלי חלקים קטנים ותמיד לידכם. " : "", safe = x.safe !== undefined ? (young + gh(atLevel(x.safe, s.level))).trim() : safety;
  const say = `<div class="gp-say"><p><span>אומרים בקול:</span> ״${gh(x.say)}״</p><button class="say-btn" aria-label="להקריא בקול" ${Voice.he ? "" : "hidden"}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4h4l5 4V6L8 10zM16.500 9a4 4 0 0 1 0 6M19 6.500a8 8 0 0 1 0 11"/></svg></button></div>`;
  const need = shelfItems(childItems(x), s.level), ours = adultItems(x, s.level), own = !video && SCENES[x.scene];
  // the letter in the name plays on the first visit of the day, and only in games that have one
  const page = (state.page = state.page || { ticked: false, d: "", names: [] }), key = `${a.id}:${a.game.variants.indexOf(x)}`;
  if (page.d !== dayKey()) { page.d = dayKey(); page.names = []; }
  const plays = !!x.letter && !video && !page.names.includes(key);
  const steps = `<ol class="gp-steps">${x.steps.map((t) => atLevel(t, s.level)).filter(Boolean).map((t) => `<li>${gh(t)}</li>`).join("")}</ol>`;
  const chev = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
  // the page takes a breath of the world's colour, a little deeper with every level. Atmosphere only, it carries no meaning
  const tint = x.at ? `--bg:${mixHex("#fbf7f0", T.hills[1], 0.02 + s.level * 0.05)};` : "";
  // the first game after moving up says so, or the changed task looks like a mistake
  const fresh = s.reps > 0 && !s.successes && !s.struggles && !isDone(s) && s.completedLevels.length > (s.granted || 0);
  const grows = `<p class="gp-grows">${isDone(s) ? "במשחק הזה יש חמש רמות." : s.level < 5 ? "במשחק הזה יש חמש רמות. אחרי שתי הצלחות המשימה משתנה קצת." : "במשחק הזה יש חמש רמות, וזו האחרונה. אחרי שתי הצלחות מקבלים מדבקה."}</p>`;
  v.innerHTML = `<article class="gp" style="${tint}--deep:${T.deep};--soft:${T.soft};--accent:${T.accent}">
    <div class="gp-fold ${video ? "" : "peek"}">
      <header class="gp-pic ${video ? "film" : own ? `live ${x.scene === "stork" ? "nest" : ""}` : ""}">${video ? filmMarkup(video, x.name) : scenery}
        <svg class="gp-edge" viewBox="0 0 400 30" preserveAspectRatio="none" aria-hidden="true"><path d="M0,31V17C70,3 150,-2 236,6C300,12 350,20 400,13V31Z"/></svg>
        <div class="top clear">${backBtn(S ? "pick" : "map")}${S ? sunTrack(S.played.length, S.total) : ""}<button class="btn-pill" data-x="notnow">לא עכשיו</button></div></header>
      <h1 class="gp-title ${plays ? "wait" : ""}">${playTitle(g(x.name), x.letter)}</h1>
      <p class="gp-level">רמה ${s.level}<span aria-hidden="true">${LEAF.repeat(s.level)}</span>${fresh ? "<em>משהו קצת חדש</em>" : ""}</p>
      <p class="gp-lead">${x.at ? `${gh(x.open)} <b>${gh(x.at[s.level - 1])}</b>` : gh(lead)}</p>
      <dl class="gp-facts">${x.at ? "" : `<div><dt>הפעם</dt> <dd>${gh(now)}</dd></div>`}${safe ? `<div class="gp-safe"><dt>בטיחות</dt> <dd>${safe}</dd></div>` : ""}</dl>
      ${need.length ? `<div class="shelf" role="group" aria-label="מביאים">${page.ticked ? "" : "<p>מביאים<small>מצאתם? סמנו</small></p>"}${shelfMarkup(need, (t) => g(t))}</div>` : ours.length ? "" : '<p class="gp-none">לא צריך להביא כלום</p>'}
      ${ours.length ? `<p class="gp-ours"><span>רק אתם מביאים:</span> ${ours.map(gh).join(", ")}</p>` : ""}
      ${x.prep ? `<p class="gp-ours"><span>מכינים:</span> ${gh(x.prep)}</p>` : ""}
      ${x.lead ? say : ""}
    </div>
    <button class="gp-how" ${video ? 'aria-expanded="false"' : ""} aria-controls="gp-more"><span>איך משחקים</span>${chev}</button>
    <section id="gp-more" class="gp-more" aria-label="איך משחקים" ${video ? "hidden" : ""}>${x.lead ? "" : say}${steps}${grows}</section>
    <footer class="gp-quiet"><details><summary>קשה? יש טריק</summary><p>${gh(a.tip)}</p></details>${a.game.variants.length > 1 ? '<button class="swap">רעיון אחר</button>' : ""}</footer>
  </article>
  <div class="cta gp-cta ${tool ? "duo" : ""}" style="${tint}">${tool ? `<button class="tool" aria-label="${esc(TOOL_SHORT[tool.type] || "")}: ${esc(g(tool.label || TOOL_NAMES[tool.type]))}"><span aria-hidden="true">${tool.icon === "eyes" ? EYES : TOOL_LINES[tool.type] || TOOL_ICONS[tool.type] || "✨"}</span><b>${TOOL_SHORT[tool.type] || gh(tool.label)}</b></button>` : ""}<button class="btn btn-primary did">עשינו!</button></div>`;
  const openHow = (open) => {
    more.hidden = !open;
    if (video) how.setAttribute("aria-expanded", open);
    if (open) done1();
  };
  const act = () => {
    const host = $(".stage-scene", v), stage = own ? mountScene(host, x.scene, { box: "34 0 274 240", hold: s.level < 5, label: `טופי מדגים: ${g(a.name)}` }) : actGame(host, a, { theme: w.theme, arr });
    freezable(host, stage, `טופי מדגים: ${g(a.name)}`, () => {
      if (!plays || !title.classList.contains("wait")) return;
      title.classList.remove("wait"); title.classList.add("go"); page.names.push(key); save();
    });
    demo = stage;
  };
  let demo = null;
  const title = $(".gp-title", v), how = $(".gp-how", v), more = $("#gp-more", v), done1 = () => $(".gp-cta", v).classList.add("ready");
  // the opening sentence stands under the shelf only when the picture keeps a good size; otherwise it opens the steps
  const fit = () => {
    fitTitle(title); fitShelf(v);
    const line = $(".gp-say", v), fold = $(".gp-fold", v);
    if (!x.lead) return;
    fold.append(line);
    if (fold.getBoundingClientRect().bottom > innerHeight - $(".did", v).offsetHeight - how.offsetHeight || $(".gp-pic", v).offsetHeight < (video ? 290 : 225)) more.prepend(line);
  };
  fit();
  if (document.fonts) document.fonts.ready.then(fit);
  addEventListener("resize", fit);
  // no film, or it cannot be loaded: the drawn scene acts the game instead
  if (video) startFilm($(".film", v), video, () => { const h = $(".gp-pic", v); h.classList.remove("film"); $(".film-box", h).remove(); h.insertAdjacentHTML("afterbegin", scenery); act(); openHow(true); fit(); }, done1);
  else act();
  wire(v);
  $(".say-btn", v).onclick = () => Voice.say(g(x.say));
  const on = (q, f) => { const b = $(q, v); if (b) b.onclick = f; };
  on(".swap", () => { run.swap++; run.count = {}; Sound.whoosh(); go("play", null, true); });
  $$(".thing", v).forEach((b, i, all) => (b.onclick = () => {
    const got = b.getAttribute("aria-pressed") !== "true";
    b.setAttribute("aria-pressed", got); buzz(12);
    if (got) Sound.marimba([523, 659, 784, 1047, 1175, 1319][Math.min(all.filter((o) => o.getAttribute("aria-pressed") === "true").length - 1, 5)], 0, 0.28); else Sound.tap();
    if (b.dataset.pic === "scarf" && own && demo) { demo.tied = got; if (demo.item.hold || REDUCED_MOTION) { demo.knot = got ? 1 : 0; demo.tick(demo.t, 0.016); } }
    if (!page.ticked) { page.ticked = true; save(); const h = $(".shelf small", v); if (h) h.classList.add("off"); }
  }));
  on(".gp-how", () => {
    Sound.tap();
    if (video && !more.hidden && how.hasAttribute("aria-expanded")) return openHow(false);
    openHow(true);
    const dy = Math.min(more.getBoundingClientRect().bottom - $(".did", v).getBoundingClientRect().top + 16, more.getBoundingClientRect().top - how.offsetHeight - 8);
    if (dy > 0) scrollBy({ top: dy, behavior: REDUCED_MOTION ? "auto" : "smooth" });
  });
  // reading the steps counts as being on the way: the last step was reached, or the first one after a scroll
  const eye = new IntersectionObserver((seen) => seen.forEach((e) => { if (e.isIntersecting && (scrollY > 20 || !e.target.nextElementSibling)) done1(); }), { rootMargin: "0px 0px -100px 0px", threshold: 0.9 });
  const li = $$(".gp-steps li", v);
  [li[0], li[li.length - 1]].forEach((el) => eye.observe(el));
  on(".tool", () => { openTool(tool, a.game.category); done1(); });
  on("[data-x=notnow]", () => {
    const sh = openSheet(`<h2 class="sheet-title">לא עכשיו? הכול בסדר</h2>${S ? '<button class="btn btn-primary" data-k="other">קלף אחר</button>' : ""}<button class="btn btn-soft" data-k="breath">נושמים רגע ביחד</button><button class="btn btn-soft" data-k="stop">${S ? "מספיק להיום" : "חזרה למפה"}</button>`), at = (k, f) => { const b = $(`[data-k=${k}]`, sh); if (b) b.onclick = f; };
    Sound.soft();
    at("other", () => { S.rejected.push(a.id); S.pair = null; Sound.whoosh(); go("pick"); });
    at("breath", () => openTool({ type: "breathe", label: "נושמים ביחד" }, "breathe"));
    at("stop", () => (S ? enoughForToday() : go("map")));
  });
  on(".did", () => { Sound.pop(); buzz(20); askHow(a); });
  Awake.on();
  return () => { eye.disconnect(); removeEventListener("resize", fit); Awake.off(); };
};

/* the name of the game is set to the full width of the page, like a poster, and one letter in it plays the game.
   variant.letter = { act: "leg" | "bite" | "pot", at: index of the letter in the name }. It moves once, then rests in character */
function playTitle(name, letter) {
  let i = 0;
  const words = name.split(" ").map((word) => {
    const out = [...word].map((ch) => { const me = letter && letter.at === i; return `<i class="${me ? `star ${esc(letter.act)}` : ""}" style="--i:${i++}">${esc(ch)}</i>`; }).join("");
    i++;
    return `<span class="w">${out}</span>`;
  }).join(" ");
  return `<span class="sr">${esc(name)}</span><span class="t ${letter ? `t-${esc(letter.act)}` : ""}" aria-hidden="true">${words}</span>`;
}
/* a tap on the picture freezes it, another tap lets it go on. A scene with a freezing point (stop, go) freezes there.
   Left alone it plays twice and comes to rest, so the page grows quiet by itself */
function freezable(host, stage, name, rested) {
  const { scene, item } = stage, d = scene.dur || 4, still = scene.still || d * 0.4, ring = document.createElement("i");
  let left = 1, want = false, base = 0;
  ring.className = "ring"; host.append(ring);
  host.tabIndex = 0; host.setAttribute("role", "button"); host.setAttribute("aria-label", name + ". לחיצה עוצרת או ממשיכה"); host.setAttribute("aria-pressed", "false");
  const show = () => { host.classList.toggle("frozen", !!(item.hold || want)); host.setAttribute("aria-pressed", !!(item.hold || want)); };
  const run = item.fn;
  item.fn = (t, dt) => {
    run(t, dt);
    const at = t % d;
    if (want && at >= still && at < still + 0.3) { want = false; item.hold = true; show(); }
    if (!want && t - base > d * left + still) { item.hold = true; host.setAttribute("aria-pressed", "true"); if (rested) rested(); }
  };
  const flip = () => {
    if (REDUCED_MOTION) return;
    Sound.pop(); buzz(12);
    if (item.hold || want) { want = false; item.hold = false; const t = item.time || 0; if (scene.go) item.time = t - (t % d) + scene.go; base = item.time - (item.time % d); left = 1; }
    else if (scene.stop) { const t = item.time || 0, at = t % d; if (at < scene.stop || at > still) item.time = t - at + (at > still ? d : 0) + scene.stop; want = true; }
    else item.hold = true;
    show();
  };
  host.onclick = flip;
  host.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); flip(); } };
}
function fitTitle(h) {
  const t = $(".t", h), rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
  if (!t) return;
  t.style.cssText = "font-size:100px;white-space:nowrap;display:inline-block";
  const size = (h.clientWidth / t.offsetWidth) * 100;
  t.style.cssText = `font-size:${Math.max(rem * 2.1, Math.min(size * 0.995, rem * 3.7)).toFixed(2)}px`;
}
const TOOL_SHORT = { counter: "סופרים", timer: "שעון", cards: "קלפים", music: "מוזיקה", breathe: "נושמים", missing: "מי נעלם?", pattern: "מה בא?", sort: "ממיינים" };
const line = (d) => `<svg viewBox="0 0 28 28" width="28" height="28">${d}</svg>`;
const TOOL_LINES = {
  music: line('<path d="M10.500 21V7.500L22 5v13.500"/><ellipse class="f" cx="7.500" cy="21" rx="3.500" ry="2.800"/><ellipse class="f" cx="19" cy="18.500" rx="3.500" ry="2.800"/>'),
  cards: line('<rect x="4" y="7.500" width="12" height="16" rx="2.800" transform="rotate(-10 10 15)"/><rect class="p" x="11" y="5" width="12.500" height="16.500" rx="2.800" transform="rotate(9 17 13)"/><circle class="f" cx="17.200" cy="13.200" r="2.300"/>'),
  timer: line('<circle cx="14" cy="16" r="8.500"/><path d="M14 11.500V16l3 2M11 3.500h6"/>'),
  counter: line('<path d="M7 7v14M12 7v14M17 7v14M22 7v14M4 18.500 25 9.500"/>'),
};

const EYES = `<svg class="eyes" viewBox="0 0 64 32" width="44" height="22"><g fill="#fff" stroke="#302a3a" stroke-width="3"><circle cx="16" cy="16" r="14"/><circle cx="48" cy="16" r="14"/></g><g fill="#302a3a"><circle cx="20" cy="12" r="7"/><circle cx="52" cy="12" r="7"/></g><g fill="#fff"><circle cx="18" cy="9.500" r="2.200"/><circle cx="50" cy="9.500" r="2.200"/></g></svg>`;
/* a short silent film of the real game opens the card. variant.video = { src, poster, captions: [[second, text]], sounds: [[second, name, loudness]] } in content.json.
   captions are app text, so they stay sharp and can be reworded without editing the film */
function filmMarkup(clip, name) {
  return `<div class="film-box"><video src="${esc(clip.src)}" poster="${esc(clip.poster)}" ${clip.focus ? `style="object-position:${esc(clip.focus)}"` : ""} muted playsinline preload="auto" aria-label="סרטון קצר: ${esc(g(name))}"></video><p class="film-cap" aria-live="off"></p><button class="film-again" aria-label="לנגן את הסרטון שוב"><i aria-hidden="true">▶</i><b>שוב</b></button>${clip.sounds ? '<button class="film-snd" aria-label="צלילים"></button>' : ""}</div>`;
}
function startFilm(box, clip, fail, ended) {
  const vid = $("video", box), cap = $(".film-cap", box), caps = clip.captions || [];
  const cues = clip.sounds || [], snd = $(".film-snd", box);
  let left = 2, last = "", over = false, heard = -1;
  const tick = () => {
    if (!vid.isConnected) return clearInterval(poll);
    // the film itself is silent, so it may start by itself; its sounds are played by the app, in step with the picture
    const now = vid.currentTime;
    if (now < heard) heard = -1;
    if (!vid.paused && Sound.on && Sound.init() && Sound.ctx.state === "running") cues.forEach(([t, n, k]) => { if (t > heard && t <= now && now - t < 0.3 && Sound.film[n]) Sound.film[n](Sound, (k || 1) * (left === 1 ? 0.65 : 1)); });
    heard = now;
    const c = caps.filter((x) => x[0] <= vid.currentTime + 0.05).pop(), t = over && clip.end ? clip.end : c ? c[1] : "";
    if (t !== last) { last = t; cap.textContent = g(t); cap.classList.remove("pop"); void cap.offsetWidth; cap.classList.add("pop"); }
  };
  const poll = setInterval(tick, 40), idle = (y) => box.classList.toggle("idle", y);
  const play = () => { const p = vid.play(); if (p) p.catch(() => idle(true)); };
  vid.muted = true;
  vid.onplay = () => { over = false; idle(false); };
  vid.onpause = () => idle(true);
  vid.onended = () => { if (--left > 0) play(); else { over = true; idle(true); if (ended) ended(); } };
  vid.onerror = () => { clearInterval(poll); fail(); };
  const face = () => { if (snd) { snd.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4h4l5 4V6L8 10z${Sound.on ? "M16.500 9a4 4 0 0 1 0 6M19 6.500a8 8 0 0 1 0 11" : "M17 9.500l5 5M22 9.500l-5 5"}"/></svg>`; snd.setAttribute("aria-pressed", Sound.on); } };
  if (snd) snd.onclick = (e) => { e.stopPropagation(); state.settings.sound = Sound.on = !Sound.on; save(); face(); Sound.pop(); };
  face();
  $(".film-box", box).onclick = () => { if (vid.paused) { if (over) { left = 1; heard = -1; } play(); } else vid.pause(); };
  tick();
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) idle(true); else play();
}

function openTool(tool, category) {
  const a = run.ability, id = (a ? a.id : "free") + ":" + (tool.label || tool.type), key = child().id + ":" + id;
  const sh = openSheet(`<h2 class="sheet-title">${gh(tool.label || TOOL_NAMES[tool.type])}</h2><div class="tool-host t-${tool.type}"></div>`, "toolsheet");
  Sound.pop();
  sheetClean = Tools[tool.type]($(".tool-host", sh), tool, {
    g, category,
    count: run.count[id] || 0,
    setCount: (n) => { run.count[id] = n; remember(); },
    best: () => state.best[key] || 0,
    saveBest: (n) => { if (n > (state.best[key] || 0)) { state.best[key] = n; save(); } },
  }) || null;
}

/* the parent marks how it went, in words that belong to this exact skill */
function askHow(a) {
  const faces = {
    clear: { lh: [-38, -88], rh: [38, -88], open: 0.9 },
    partial: { rh: [44, -66], smile: 0.8, rot: 5 },
    struggling: { lh: [-26, -34], rh: [26, -34], smile: 0.25, brow: 0.5, look: [0, 0.3] },
  };
  const sh = openSheet(`<h2 class="sheet-title">איך הלך?</h2><div class="hows">${Object.keys(faces).map((k, i) => `<button class="how h-${k} rise" style="--i:${i}" data-k="${k}"><svg viewBox="0 0 110 104"><g transform="translate(55,98)">${tofiMarkup("tofi", k)}</g></svg><b>${gh(a.success[k])}</b></button>`).join("")}</div><p class="fine">כל תשובה טובה. היא רק עוזרת לנו לבחור את המשחק הבא.</p>`, "howsheet");
  const items = Object.entries(faces).map(([k, p]) => {
    const el = $(`[data-rig=${k}]`, sh), svg = el.ownerSVGElement, r = new Rig(el, 0.84);
    const wrap = document.createElementNS("http://www.w3.org/2000/svg", "g");
    wrap.setAttribute("transform", "translate(55,98)");
    svg.replaceChildren(wrap); wrap.append(el);
    return Ticker.add(svg, (t, dt) => r.pose(t, dt, Object.assign({ y: k === "clear" ? Math.abs(Math.sin(t * 5)) * 7 : 0 }, p)));
  });
  sheetClean = () => items.forEach((i) => Ticker.remove(i));
  // an excited double tap on the button must not answer the question
  const ready = performance.now() + 480;
  $$(".how", sh).forEach((b) => (b.onclick = () => { if (performance.now() > ready) finishPlay(a, b.dataset.k); }));
}

function finishPlay(a, result) {
  const c = child(), w = run.world, before = bloom(c), snap = JSON.stringify(state), snapS = JSON.stringify(run.session);
  const r = record(c, w, a, result), S = run.session;
  const mine = (state.badges[c.id] = state.badges[c.id] || []);
  const extra = content.badges.filter((b) => b.type === "special" && (b.on === "first-game" || b.on === w.id) && !mine.includes(b.id));
  extra.forEach((b) => mine.push(b.id));
  if (S) { S.played.push(a.id); S.results.push(r.type); S.pair = null; }
  if (state.next[c.id] && state.next[c.id].a === a.id) delete state.next[c.id];
  run.count = {};
  save();
  closeSheet(true);
  if (S) remember();
  const next = () => {
    if (extra.length) return showStickers(extra.splice(0), next);
    run.swap = 0;
    if (!S) return go("map");
    go(S.played.length >= S.total ? "done" : "pick");
  };
  celebrate(a, r, before < bloom(c), next, () => {
    // "oops": everything goes back to the moment before the answer
    state = JSON.parse(snap); run.session = JSON.parse(snapS); save(); hideOverlay(); askHow(a);
  });
}
/* a sticker for a first: first game ever, first game in each world */
function showStickers(list, next) {
  const o = $("#overlay");
  o.className = "p-badge";
  o.innerHTML = `<div class="ov-rays"></div><div class="ov-in"><div class="sticker-row n${list.length}">${list.map((b) => `<div class="sticker big"><span>${b.icon}</span></div>`).join("")}</div><h1>${list.length > 1 ? "שתי מדבקות ראשונות!" : "מדבקה חדשה!"}</h1><h2>${list.map((b) => esc(b.name)).join(" · ")}</h2><p>${list.length > 1 ? "הן כבר באלבום שלכם" : "היא כבר באלבום שלכם"}</p><button class="btn btn-light">ממשיכים</button></div>`;
  o.hidden = false; $("#app").inert = true;
  Sound.win(); Party.burst(innerWidth / 2, innerHeight * 0.36, 110);
  const btn = $(".btn", o);
  btn.focus({ preventScroll: true });
  btn.onclick = () => { Sound.tap(); hideOverlay(); next(); };
}

function celebrate(a, r, grew, next, oops) {
  const c = child(), b = badgeOf(a), o = $("#overlay"), left = SUCCESSES_TO_ADVANCE - st(c, run.world, a).successes;
  const M = {
    badge: ["מדבקה חדשה!", "השלמתם את כל המשחק הזה"],
    level: ["איזו התקדמות!", `בפעם הבאה ננסה: ${g((a.levels[r.level] || a.levels[4]).text)}`],
    step: [r.result === "clear" ? "איזה יופי!" : "בדרך הנכונה!", left === 1 ? (st(c, run.world, a).level >= 5 ? "עוד הצלחה אחת והמדבקה שלכם" : "עוד הצלחה אחת, ואז מנסים משהו חדש") : `עוד ${left} הצלחות, ואז מנסים משהו חדש`],
    replay: ["זה היה כיף!", "משחק שכבר מכירים הוא הכי נעים"],
    again: ["עצם הניסיון שווה הכול", "ככה בדיוק לומדים. ננסה שוב בפעם אחרת"],
    support: ["בואו ננסה עוד פעם, ובקלות", g(a.tip)],
  }[r.type];
  const big = r.type === "badge" || r.type === "level", soft = r.type === "again" || r.type === "support";
  o.className = `p-${r.type}${soft ? " soft" : ""}`;
  o.innerHTML = `<div class="ov-rays"></div><div class="ov-in">${r.type === "badge" ? `<div class="sticker big"><span>${b.icon}</span></div>` : '<div class="ov-tofi"></div>'}<h1>${esc(M[0])}</h1>${r.type === "badge" ? `<h2>${esc(b.name)}</h2>` : ""}${r.type === "level" ? `<p class="gp-level ov-leaves">רמה ${r.level + 1}<span aria-hidden="true">${LEAF.repeat(r.level + 1)}</span></p>` : ""}<p>${esc(M[1])}</p>${a.skill && !soft ? `<p class="ov-skill">תרגלתם: ${gh(a.skill)}</p>` : ""}${grew ? '<p class="grew">ראיתם? טופי צמח!</p>' : ""}<button class="btn btn-light">ממשיכים</button><div class="ov-links">${r.type === "badge" ? '<button class="btn-link light" data-x="share">לשתף את המדבקה</button>' : !run.session ? '<button class="btn-link light" data-x="again">עוד פעם</button>' : ""}<button class="btn-link light" data-x="oops">אופס, טעיתי</button></div></div>`;
  o.hidden = false; $("#app").inert = true;
  const t = $(".ov-tofi", o);
  if (t) mountScene(t, soft ? "breathe" : "cheer", { bloom: bloom(c), box: soft ? "70 20 200 190" : "60 0 220 210", label: "טופי" });
  soft ? Sound.soft() : big ? Sound.win() : Sound.good();
  if (!soft) { Party.burst(innerWidth / 2, innerHeight * 0.36, big ? 150 : 60); buzz(big ? [30, 50, 30, 50, 80] : 30); }
  if (big) setTimeout(() => Party.rain(90), 350);
  const btn = $(".btn", o), sh = $("[data-x=share]", o);
  btn.focus({ preventScroll: true });
  btn.onclick = () => { Sound.tap(); hideOverlay(); next(); };
  $("[data-x=oops]", o).onclick = () => { Sound.soft(); oops(); };
  const again = $("[data-x=again]", o);
  if (again) again.onclick = () => { run.swap = 0; Sound.good(); go("play", null, true); };
  if (sh) sh.onclick = () => shareBadge(b);
}
const shareBadge = (b) => {
  const w = world(b.worldId);
  Share.open({ theme: w.theme, icon: b.icon, kicker: "מדבקה חדשה באוסף!", title: b.name, text: "משחקים ביחד, על השטיח בסלון.", bloom: bloom(child()), invite: `השלמנו היום את "${b.name}" ב־Afternoon: משחקים קצרים לבית, לגיל 3 עד 4.` });
};

/* ================= sunset ================= */
/* tomorrow's card comes from the world you met least this week */
function dealTomorrow(c) {
  const had = state.next[c.id], hw = had && had.d === dayKey() && world(had.w), ha = hw && abilityById(hw, had.a);
  if (ha) return { w: hw, a: ha }; // a promise already made today is kept
  const from = dayKey(weekStart()), n = (w) => logOf(c).filter((x) => x.w === w.id && x.d >= from).length;
  const w = content.worlds.slice().sort((a, b) => n(a) - n(b))[0];
  const a = shuffle(openAbilities(c, w).filter((x) => !isDone(st(c, w, x))))[0] || openAbilities(c, w)[0];
  state.next[c.id] = { w: w.id, a: a.id, d: dayKey() };
  save();
  return { w, a };
}
function waitingCard(c) {
  const n = state.next[c.id];
  if (!n || n.d === dayKey()) return null;
  const w = world(n.w), a = w && abilityById(w, n.a);
  return a ? { w, a } : null;
}

SCREENS.done = (v) => {
  const c = child(), w = run.world, S = run.session;
  if (!S) return go("home", null, true);
  const n = S.played.length, up = S.results.filter((r) => r === "level" || r === "badge").length, tom = dealTomorrow(c);
  v.innerHTML = `<div class="full sunset">${landscape(w.theme, 430, 900, { sun: 0.96, flowers: 6 + n * 5, horizon: 470, fit: "xMidYMid slice", id: "done", sunX: 0.5, sunR: 0.17 })}
    <div class="pick-title"><h1>השמש שוקעת.<br>איזה אחר צהריים!</h1><p>${n === 1 ? "משחק אחד ביחד" : n === 2 ? "שני משחקים ביחד" : `${n} משחקים ביחד`}${up === 1 ? ", ועלייה אחת ברמה" : up ? `, ו־${up} עליות ברמה` : ""}</p></div>
    <div class="pick-tofi mid"></div>
    <div class="done-acts">
      <form class="quote"><label for="qt">המשפט של היום</label><p>${g("{אמר|אמרה}")} משהו מצחיק או מתוק? שמרו אותו כאן.</p><div><input id="qt" maxlength="90" autocomplete="off" placeholder="מה ${esc(c.name)} ${g("{אמר|אמרה}")}?" /><button class="btn-chip">שמירה</button></div></form>
      <div class="tomorrow"><span class="mini-card"></span><span><small>מחר מחכה לכם</small><b>${gh(tom.a.short)}</b></span></div>
      <button class="btn btn-primary" data-to="home">נתראה מחר</button><button class="btn btn-ghost" data-x="share">לשתף את הרגע</button></div></div>`;
  liveTofi($(".pick-tofi", v), "sleep");
  wire(v);
  const t = setTimeout(() => { Sound.win(); Party.rain(70); }, 300);
  let quote = "";
  const box = $("#qt");
  box.value = run.draft || "";
  box.oninput = () => { run.draft = box.value; remember(); };
  const keep = () => {
    const text = ($("#qt") ? $("#qt").value : "").trim();
    if (!text || quote) return;
    quote = text; run.draft = ""; if (state.session) state.session.draft = "";
    (state.quotes[c.id] = state.quotes[c.id] || []).push({ d: dayKey(), t: text });
    save();
    $(".quote", v).innerHTML = `<p class="kept">״${esc(text)}״</p><small>נשמר באלבום שלכם, רק במכשיר הזה</small>`;
    $("[data-x=share]", v).textContent = "לשתף את המשפט";
  };
  $(".quote", v).onsubmit = (e) => { e.preventDefault(); keep(); if (quote) { Sound.good(); Party.hearts(innerWidth / 2, innerHeight * 0.6, 10); } };
  $("[data-x=share]", v).onclick = () => keep() || quote ? shareQuote(quote, w.theme) : Share.open({ theme: w.theme, sun: 0.92, icon: "🌇", kicker: "אחרי הגן, אצלנו בסלון", title: n === 1 ? "שיחקנו ביחד" : n === 2 ? "שני משחקים ביחד" : `${n} משחקים ביחד`, text: `היום טיילנו ב${w.name}. בלי מסך, ועם הרבה צחוק.`, bloom: bloom(c), invite: "שיחקנו היום ביחד עם Afternoon: משחקים קצרים לבית, לגיל 3 עד 4. באים גם?" });
  return () => { clearTimeout(t); keep(); run.session = null; run.ability = null; run.draft = ""; };
};
const shareQuote = (t, theme) => Share.open({ theme, sun: 0.8, icon: "💬", kicker: "המשפט של היום", title: `״${t}״`, text: "נאמר בסלון, באמצע משחק.", note: "הכרטיס מציג בדיוק את מה שכתבתם. בדקו שאין בו שם שלא תרצו לשתף.", bloom: bloom(child()), invite: `״${t}״ (המשפט של היום, מתוך משחק ב־Afternoon)` });

function weekRow(c) {
  const start = weekStart(), days = playedDays(c), today = dayKey();
  let n = 0;
  const cells = DAYS.map((d, i) => {
    const k = dayKey(new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)), on = days.has(k);
    n += on;
    return `<span class="${on ? "on" : ""} ${k === today ? "today" : ""}"><i></i>${d}</span>`;
  }).join("");
  return `<div class="week" role="img" aria-label="ימים ששיחקתם השבוע: ${n}">${cells}</div>`;
}

/* ================= home ================= */
SCREENS.home = (v) => {
  const c = child();
  if (!c) return go("children", null, true);
  if (!c.gender) return go("addchild", c, true);
  run.session = null;
  const days = playedDays(c), today = days.has(dayKey());
  v.innerHTML = `<header class="hero mid">${landscape("village", 430, 400, { sun: today ? 0.75 : 0.2, flowers: 8 + Math.min(20, days.size * 2), horizon: 215 })}
      <button class="who" data-to="children" title="החלפת ילד או ילדה"><span>${esc(c.avatar || "🦊")}</span>${esc(c.name)}</button><div class="hero-tofi"></div></header>
    <section class="panel up"><h1>${today ? "שיחקתם היום. נתראה מחר!" : "מוכנים לשחק?"}</h1>${weekRow(c)}
      <button class="btn ${today ? "btn-soft" : "btn-primary"}" data-to="day">${today ? "בכל זאת, עוד משחק אחד" : "מתחילים את אחר הצהריים"}</button>
      ${metAll(c) ? `<button class="btn-link" data-to="profile">נקודת ההתחלה של ${esc(c.name)}</button>` : ""}
      <h2>העולמות של ${esc(c.name)}</h2>
      <div class="worlds">${content.worlds.map((w, i) => {
        const p = worldPct(c, w), fresh = unmapped(c, w).length === abilitiesOf(w, c).length;
        return `<article class="world rise" style="--i:${i};--deep:${THEMES[w.theme].deep}"><button class="world-go" data-w="${w.id}">${landscape(w.theme, 430, 210, { id: "w" + i, count: 7, sun: 0.1 + i * 0.09, flowers: Math.round(p / 6), horizon: 100 })}<span class="world-t"><b>${esc(w.name)}</b><small>${esc(w.description)}</small></span></button><div class="world-b">${p ? `<div class="bar"><i style="width:${p}%"></i></div><span>${p}%</span>` : `<span class="grow">${fresh ? "חדש!" : "מוכן למשחק"}</span>`}<button class="btn-chip" data-m="${w.id}">למפה</button></div></article>`;
      }).join("")}</div></section>`;
  liveTofi($(".hero-tofi", v));
  wire(v);
  $$("[data-w]", v).forEach((b) => (b.onclick = () => { Sound.pop(); run.world = world(b.dataset.w); visitWorld(run.world); }));
  $$("[data-m]", v).forEach((b) => (b.onclick = () => { Sound.tap(); run.world = world(b.dataset.m); go("map"); }));
};

/* ================= journey map ================= */
SCREENS.map = (v) => {
  const c = child(), w = run.world, T = THEMES[w.theme], all = abilitiesOf(w, c), open = openAbilities(c, w), pct = worldPct(c, w);
  run.session = null; run.ability = null;
  const later = windowFor(w, c).next, fresh = unmapped(c, w).length;
  const states = all.map((a) => { const s = st(c, w, a); return !s ? (open.includes(a) ? "new" : "locked") : isDone(s) ? "completed" : open.includes(a) ? "active" : "locked"; });
  // every few games grow another flower next to the station
  const map = journeyMap(w.theme, all.length, { growth: all.map((a) => { const s = st(c, w, a); return s ? Math.min(5, Math.ceil(s.reps / 2) + (isDone(s) ? 2 : 0)) : 0; }) });
  let cur = states.findIndex((z) => z === "active" || z === "new");
  if (cur < 0) cur = all.length - 1;
  const at = (p) => `left:${(p.x / map.W) * 100}%;top:${(p.y / map.H) * 100}%`;
  v.innerHTML = `<div class="map-top" style="--deep:${T.deep}">${backBtn("home")}<div><h1>${esc(w.name)}</h1><div class="bar"><i style="width:${pct}%"></i></div></div><span>${pct}%</span></div>
    <div class="map-wrap" style="--deep:${T.deep};--accent:${T.accent}">${map.svg}<div class="map-acts">${later ? '<button class="btn-pill" data-x="next">נפתח שביל חדש!</button>' : ""}${fresh ? `<button class="btn-pill" data-x="full">לשאלון ההיכרות (${fresh === 1 ? "שאלה אחת" : fresh + " שאלות"})</button>` : ""}</div>
      ${all.map((a, i) => { const s = st(c, w, a), z = states[i]; return `<button class="station ${z}" style="${at(map.pts[i])};--i:${i}" data-i="${i}" aria-label="${gh(a.short)}, ${{ completed: "הושלם", active: "פתוח", locked: "ייפתח בהמשך", new: "עוד לא הכרנו" }[z]}"><span class="st-ring" style="--p:${s ? s.completedLevels.length * 20 : 0}"></span><span class="st-btn">${z === "locked" ? '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2.500"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>' : badgeOf(a).icon}</span><span class="st-label">${gh(a.short)}</span></button>`; }).join("")}
      <div class="map-tofi" style="${at(map.pts[cur])};--side:${map.pts[cur].x > map.W / 2 ? -1 : 1}"></div></div>`;
  liveTofi($(".map-tofi", v), "idle", "105 62 130 145");
  const walked = $("#walked", v), L = walked.getTotalLength(), dash = [];
  let k = 0;
  while (k < L && walked.getPointAtLength(k).y > map.pts[cur].y) k += 8;
  for (let d = 0; d < k; d += 16) dash.push(1, 15);
  walked.setAttribute("stroke-dasharray", dash.concat([0, L * 2]).join(" "));
  wire(v);
  const full = $("[data-x=full]", v), nx = $("[data-x=next]", v);
  if (full) full.onclick = () => { run.mapQueue = unmapped(c, w); run.mapDone = []; run.mapNext = "map"; Sound.pop(); go("mapping"); };
  if (nx) nx.onclick = () => {
    const sh = openSheet('<h2 class="sheet-title">נפתח שביל חדש!</h2><p class="center">משחקים לשלב הבא מחכים לכם. המדבקות שלכם נשארות באלבום, והשביל הזה יוחלף בחדש.</p><button class="btn btn-primary">עוברים לשביל החדש</button><button class="btn btn-soft">נשארים כאן עוד קצת</button>'), [yes, no] = $$(".btn", sh);
    yes.onclick = () => { moveToNextWindow(w, c); Sound.win(); Party.rain(80); go("map"); };
    no.onclick = () => closeSheet();
  };
  $$(".station", v).forEach((b) => (b.onclick = () => stationSheet(all[+b.dataset.i], states[+b.dataset.i])));
  requestAnimationFrame(() => { const s = $(`.station[data-i="${cur}"]`, v); if (s) s.scrollIntoView({ block: "center" }); });
};

function stationSheet(a, z) {
  const c = child(), s = st(c, run.world, a), b = badgeOf(a);
  const head = (off) => `<div class="st-head"><div class="sticker ${off ? "off" : ""}"><span>${b.icon}</span></div><h2 class="sheet-title">${gh(a.name)}</h2></div>`;
  if (z === "new") {
    Sound.pop();
    const sh = openSheet(`${head(true)}<p class="center">${gh(a.why)}</p><button class="btn btn-primary">שאלה אחת ומשחקים</button>`);
    $(".btn", sh).onclick = () => { Sound.good(); choose(a); };
    return;
  }
  if (z === "locked") { Sound.soft(); openSheet(head(true) + '<p class="center">התחנה תיפתח כשתשלימו אחת מהתחנות הפתוחות.</p>'); return; }
  Sound.pop();
  const sh = openSheet(`${head(z !== "completed")}
    <div class="levels">${a.levels.map((l) => { const on = s.completedLevels.includes(l.level), now = !on && l.level === s.level; return `<div class="level ${on ? "on" : now ? "now" : ""}"><i>${on ? "✓" : l.level}</i><p>${gh(l.text)}${now ? `<small>${s.successes} מתוך ${SUCCESSES_TO_ADVANCE} הצלחות ברמה הזו</small>` : ""}</p></div>`; }).join("")}</div>
    <button class="btn btn-primary">משחקים בזה עכשיו</button>`, "tallsheet");
  $(".btn", sh).onclick = () => { Sound.good(); choose(a); };
}

/* ================= stickers ================= */
SCREENS.badges = (v) => {
  const c = child(), mine = state.badges[c.id] || [];
  const groups = content.worlds.map((w) => {
    const now = abilitiesOf(w, c), extra = w.ageWindows.flatMap((x) => x.abilities).filter((a) => mine.includes(a.badgeId) && !now.includes(a));
    return `<section class="album" style="--deep:${THEMES[w.theme].deep};--soft:${THEMES[w.theme].soft}"><h2>${esc(w.name)}</h2><div class="stickers">${now.concat(extra).map((a) => { const b = badgeOf(a), on = mine.includes(b.id); return `<button class="stk ${on ? "" : "off"}" data-a="${a.id}" data-w="${w.id}"><div class="sticker ${on ? "" : "off"}"><span>${b.icon}</span></div><small>${on ? esc(b.name) : gh(a.short)}</small></button>`; }).join("")}</div></section>`;
  });
  const special = content.badges.filter((b) => b.type === "special"), quotes = (state.quotes[c.id] || []).slice().reverse();
  groups.unshift(`<section class="album firsts"><h2>פעם ראשונה</h2><div class="stickers">${special.map((b) => { const on = mine.includes(b.id); return `<div class="stk ${on ? "" : "off"}"><div class="sticker ${on ? "" : "off"}"><span>${b.icon}</span></div><small>${esc(b.name)}</small></div>`; }).join("")}</div></section>`);
  if (quotes.length) groups.unshift(`<section class="album quotes"><h2>המשפטים שלנו</h2>${quotes.slice(0, 40).map((q, i) => `<button data-q="${i}"><b>״${esc(q.t)}״</b><small>${q.d.split("-").reverse().map(Number).slice(0, 2).join(".")}</small></button>`).join("")}</section>`);
  v.innerHTML = `<div class="top mid"><h1>האלבום שלנו</h1></div><p class="lead center">${mine.length === 0 ? "המדבקה הראשונה מחכה אחרי המשחק הראשון" : mine.length === 1 ? "מדבקה אחת באוסף" : `${mine.length} מדבקות באוסף`}</p>${groups.join("")}`;
  $$("[data-q]", v).forEach((b) => (b.onclick = () => quoteSheet(quotes[+b.dataset.q])));
  $$("button.stk", v).forEach((el) => (el.onclick = () => {
    const a = abilityById(world(el.dataset.w), el.dataset.a), b = badgeOf(a), on = mine.includes(b.id);
    const sh = openSheet(`<div class="st-head"><div class="sticker big ${on ? "" : "off"}"><span>${b.icon}</span></div><h2 class="sheet-title">${esc(b.name)}</h2></div><p class="center">${on ? gh(a.name) : `המדבקה נפתחת כשמשלימים את כל חמש הרמות של "${gh(a.short)}".`}</p>${on ? '<button class="btn btn-primary">לשתף את המדבקה</button>' : ""}`);
    on ? Sound.good() : Sound.soft();
    if (on) $(".btn", sh).onclick = () => shareBadge(b);
  }));
};

function quoteSheet(q) {
  const list = state.quotes[child().id], theme = content.worlds[list.indexOf(q) % content.worlds.length].theme;
  const sh = openSheet(`<h2 class="sheet-title">משפט מהאלבום</h2><textarea class="copy-area" id="qe" rows="3" maxlength="90" aria-label="המשפט">${esc(q.t)}</textarea><button class="btn btn-primary" data-k="share">לשתף</button><button class="btn btn-soft" data-k="save">שמירת התיקון</button><button class="btn-link" data-k="del">מחיקת המשפט</button>`);
  const text = () => $("#qe").value.trim() || q.t;
  $("[data-k=share]", sh).onclick = () => { q.t = text(); save(); shareQuote(q.t, theme); };
  $("[data-k=save]", sh).onclick = () => { q.t = text(); save(); Sound.good(); go("badges", null, true); };
  $("[data-k=del]", sh).onclick = (e) => { if (!e.target.dataset.sure) { e.target.dataset.sure = 1; e.target.textContent = "למחוק? לחצו שוב לאישור"; return; } list.splice(list.indexOf(q), 1); save(); Sound.soft(); go("badges", null, true); };
}

/* ================= weekly family challenge ================= */
const weekIndex = () => Math.round((weekStart() - new Date(2026, 0, 4)) / 6048e5);
function weekChallenge(id) {
  const n = content.challenges.length;
  return content.challenges.find((x) => x.id === id) || content.challenges[((weekIndex() % n) + n) % n];
}
SCREENS.challenge = (v, id) => {
  const h = weekChallenge(id), key = weekIndex() + ":" + h.id, T = THEMES[h.theme], guest = !child();
  v.innerHTML = `<header class="stage" style="--deep:${T.deep}">${landscape(h.theme, 340, 300, { sun: 0.35, count: 6, horizon: 178, flowers: 6, id: "ch", sunX: 0.56 })}<div class="stage-scene"></div></header>
    <section class="panel up play" style="--deep:${T.deep};--soft:${T.soft};--accent:${T.accent}"><p class="lvl">${guest ? "חברים הזמינו אתכם לאתגר" : "אתגר השבוע, לכל המשפחה"}</p><h1>${esc(h.title)} ${h.icon}</h1><p class="lead">${esc(h.text)}</p>
      <ol class="steps">${h.rules.map((r, i) => `<li class="rise" style="--i:${i}">${esc(r)}</li>`).join("")}</ol>
      <button class="btn btn-primary" data-x="did">${state.challenges[key] ? "עשינו! ואפשר שוב" : "עשינו את האתגר!"}</button><button class="btn btn-soft" data-x="invite">מזמינים חברים לאתגר</button>
      ${guest ? '<button class="btn-link" data-to="children">מה זה Afternoon?</button>' : ""}
      <details class="tip"><summary>רוצים לצלם? ככה זה יוצא הכי טוב</summary><p>מחזיקים את הטלפון לאורך, בגובה העיניים של הילדים. מתחילים בפרצוף שלפני, לא בתוצאה. לא עוצרים כשמשהו מתפקשש, כי זה הרגע הכי טוב. ולפני שמעלים: מחליטים אם רוצים שהפנים או השם יופיעו, ומבקשים אישור מההורים של ילדים אחרים.</p></details></section>`;
  const stage = mountScene($(".stage-scene", v), h.category, { theme: h.theme });
  $(".stage-scene", v).onclick = () => { stage.item.time = 0; Sound.boing(); };
  wire(v);
  const card = (did) => Share.open({ theme: h.theme, icon: h.icon, kicker: did ? "עשינו את אתגר השבוע!" : "אתגר השבוע", title: h.title, text: did ? "עכשיו תורכם. מי במשפחה הכי טוב בזה?" : h.text, bloom: child() ? bloom(child()) : 1, hash: "#challenge-" + h.id, invite: `${did ? "עשינו את האתגר" : "מזמינים אתכם לאתגר"} "${h.title}" ${h.icon}. עכשיו תורכם!` });
  let t;
  $("[data-x=did]", v).onclick = () => { state.challenges[key] = true; save(); Sound.win(); Party.burst(innerWidth / 2, innerHeight / 3, 120); Party.rain(80); clearTimeout(t); t = setTimeout(() => card(true), 900); };
  $("[data-x=invite]", v).onclick = () => card(false);
  return () => clearTimeout(t);
};

/* ================= settings ================= */
SCREENS.settings = (v) => {
  v.innerHTML = `<div class="top mid"><h1>הגדרות</h1></div>
    <section class="set"><label class="switch"><span><b>צלילים</b><small>מנגינות קצרות ואפקטים</small></span><input type="checkbox" id="snd" ${state.settings.sound ? "checked" : ""}><i></i></label></section>
    <section class="set"><h2>הילדים</h2>${state.children.map((c) => `<div class="set-kid"><span class="kid-av">${esc(c.avatar || "🦊")}</span><span><b>${esc(c.name)}</b><small>${ageText(c)}</small></span><button class="btn-chip" data-e="${esc(c.id)}">עריכה</button><button class="btn-chip warn" data-d="${esc(c.id)}">מחיקה</button></div>`).join("")}<button class="btn btn-soft" data-to="addchild">הוספת ילד או ילדה</button></section>
    <section class="set"><h2>גיבוי</h2><p>הכול נשמר רק במכשיר הזה. לפני שמחליפים טלפון, מעתיקים את הגיבוי ומדביקים אותו במכשיר החדש.</p><div class="two"><button class="btn btn-soft" data-x="out">יצירת גיבוי</button><button class="btn btn-soft" data-x="in">שחזור</button></div></section>
    <section class="set"><h2>חשוב לדעת</h2><p>Afternoon היא כלי להעשרה ולמשחק. היא לא כלי אבחון, לא טיפול ולא תחליף לייעוץ מקצועי. כל ילד וכל ילדה מתפתחים בקצב שלהם. אם משהו מעסיק אתכם, דברו עם טיפת חלב, עם רופא הילדים או עם הגננת.</p><p>משחקים תמיד לצד הילדים, ולפי הערות הבטיחות שבכל משחק.</p></section>`;
  wire(v);
  $("#snd").onchange = (e) => { state.settings.sound = Sound.on = e.target.checked; save(); Sound.good(); };
  $$("[data-e]", v).forEach((b) => (b.onclick = () => go("addchild", state.children.find((c) => c.id === b.dataset.e))));
  $$("[data-d]", v).forEach((b) => (b.onclick = () => {
    const c = state.children.find((x) => x.id === b.dataset.d);
    const sh = openSheet(`<h2 class="sheet-title">למחוק את ${esc(c.name)}?</h2><p class="center">כל ההתקדמות והמדבקות יימחקו מהמכשיר, ואי אפשר לבטל.</p><button class="btn btn-warn">כן, למחוק</button><button class="btn btn-soft">להשאיר</button>`);
    const [yes, no] = $$(".btn", sh);
    no.onclick = () => closeSheet();
    yes.onclick = () => {
      removeChild(c);
      go(state.children.length ? "settings" : "children");
    };
  }));
  $("[data-x=out]", v).onclick = () => {
    const text = JSON.stringify(state);
    const sh = openSheet(`<h2 class="sheet-title">הגיבוי שלכם</h2><textarea class="copy-area" readonly rows="6" dir="ltr" aria-label="טקסט הגיבוי">${esc(text)}</textarea><button class="btn btn-primary">העתקה</button><p class="fine">שמרו אותו במקום פרטי. יש בו את שמות הילדים.</p>`);
    $(".btn", sh).onclick = async (e) => { $("textarea", sh).select(); try { await navigator.clipboard.writeText(text); e.target.textContent = "הועתק!"; } catch (x) { e.target.textContent = "סמנו את הטקסט והעתיקו"; } };
  };
  $("[data-x=in]", v).onclick = restoreSheet;

};

function restoreSheet() {
  const sh = openSheet('<h2 class="sheet-title">שחזור מגיבוי</h2><p class="center">השחזור מחליף את כל מה ששמור עכשיו במכשיר.</p><textarea class="copy-area" id="restore" rows="6" dir="ltr" aria-label="הדבקת הגיבוי"></textarea><p class="err" role="alert"></p><button class="btn btn-primary">שחזור</button>');
  $(".btn", sh).onclick = () => {
    try {
      const s = sanitize(JSON.parse($("#restore").value));
      if (!s.children.length) throw new Error("not a backup");
      try { localStorage.setItem(STORAGE_KEY + "_before_restore", JSON.stringify(state)); } catch (x) { /* no room */ }
      s.session = null;
      const old = state;
      state = s;
      if (!save()) { state = old; save(); $(".err", sh).textContent = "אין מספיק מקום פנוי במכשיר, אז השחזור לא נשמר. מה שהיה כאן נשאר."; return; }
      Sound.on = state.settings.sound;
      Sound.win();
      go("children");
    } catch (e) { $(".err", sh).textContent = "הטקסט לא נראה כמו גיבוי של Afternoon. בדקו שהעתקתם את כולו."; }
  };
}

/* ================= start ================= */
async function init() {
  $("#defs defs").innerHTML = skinDefs();
  Party.setup();
  Voice.find();
  state = loadState();
  Sound.on = state.settings.sound;
  try { content = await (await fetch("content.json")).json(); }
  catch (e) { $("#view").innerHTML = '<p class="note" style="margin:40px 20px">לא הצלחנו לטעון את המשחקים. בדקו את החיבור ורעננו את הדף.</p>'; return; }
  const id = challengeInHash();
  if (id) go("challenge", id, true);
  else if (!resume()) go(child() ? "day" : "children", null, true);
  if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register("sw.js").catch(() => {});
}
init();
