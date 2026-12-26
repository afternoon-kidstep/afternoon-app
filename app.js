"use strict";
/* ------------------------------------------------------------------
   app.js - screens and flow. Data rules are in js/state.js.
   All questions, games, badges and challenges live in content.json.
------------------------------------------------------------------- */

const AVATARS = ["🦊", "🐻", "🐰", "🐢", "🦁", "🐧", "🐨", "🦋", "🦄", "🐙", "🦖", "🐝"];
const MONTHS = ["ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני", "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר"];
const DAYS = ["א׳", "ב׳", "ג׳", "ד׳", "ה׳", "ו׳", "ש׳"];

/* what is happening right now; never saved */
const run = { world: null, ability: null, swap: 0, mapQueue: [], mapDone: [], time: null, session: null };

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
const PARENT = { addchild: "children", day: "children", domain: "day", reveal: "domain", mapping: "home", pick: "home", play: "home", done: "home", map: "home", badges: "home", challenge: "home", settings: "home" };
let current = null, cleanup = null;

function pushStep() { try { history.pushState({}, ""); } catch (e) { /* sandboxed */ } }
function go(name, arg, silent) {
  if (cleanup) { cleanup(); cleanup = null; }
  Voice.hush();
  closeSheet(true);
  $("#overlay").hidden = true;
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
  if (!silent) pushStep();
}
addEventListener("popstate", () => {
  if (!current) return;
  if (!$("#sheet").hidden) { closeSheet(); pushStep(); return; }
  const p = PARENT[current];
  if (p) go(child() || p === "children" ? p : "children", undefined, true);
});

const NAV = [
  ["home", "העולמות", '<path d="M3 11.500 12 4l9 7.500V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>'],
  ["badges", "מדבקות", '<path d="m12 3 2.700 5.600 6.100.8-4.500 4.300 1.100 6.100L12 16.900l-5.400 2.900 1.100-6.100L3.200 9.400l6.100-.8z"/>'],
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
  $(".sheet-bg", s).onclick = $(".sheet-x", s).onclick = () => closeSheet();
  $(".sheet-box", s).focus({ preventScroll: true });
  return s;
}
function closeSheet(now) {
  const s = $("#sheet");
  if (sheetClean) { sheetClean(); sheetClean = null; }
  if (s.hidden) return;
  const end = () => { s.hidden = true; s.innerHTML = ""; s.className = ""; };
  if (now || REDUCED_MOTION) end();
  else { s.classList.add("bye"); setTimeout(() => s.classList.contains("bye") && end(), 220); }
  if (sheetFocus && sheetFocus.isConnected) sheetFocus.focus({ preventScroll: true });
}
addEventListener("keydown", (e) => { if (e.key === "Escape") closeSheet(); });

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
      ? `<h2>נעים מאוד, אני טופי!</h2><p class="lead">כל יום אמצא לכם משחק קצר שמתאים בדיוק לשלב שלכם. משחקים על השטיח, לא מול המסך, ואני צומח ביחד איתכם.</p>
         <button class="btn btn-primary" data-to="addchild">יאללה, מתחילים</button>
         <p class="fine">Afternoon היא כלי להעשרה ולמשחק. היא לא מאבחנת ולא מחליפה ייעוץ מקצועי.</p>`
      : `<h2>מי משחק היום?</h2><div class="kids">${state.children.map((c, i) => `<button class="kid rise" style="--i:${i}" data-id="${esc(c.id)}"><span class="kid-av c${i % 5}">${esc(c.avatar || "🦊")}</span><b>${esc(c.name)}</b><small>${ageText(c)}</small></button>`).join("")}<button class="kid rise" style="--i:${state.children.length}" data-to="addchild"><span class="kid-av plus">+</span><b>הוספה</b><small>ילד או ילדה</small></button></div>`}
    </section>`;
  liveTofi($(".hero-tofi", v));
  wire(v);
  $$("[data-id]", v).forEach((b) => (b.onclick = () => {
    state.activeChildId = b.dataset.id; save(); Sound.good();
    child().gender ? go("day") : go("addchild", child());
  }));
};

SCREENS.addchild = (v, c) => {
  const now = new Date(), edit = !!(c && c.id);
  const guess = new Date(now.getFullYear(), now.getMonth() - (edit ? ageMonths(c) : 0), 1);
  const birth = !edit ? {} : c.birth || { y: guess.getFullYear(), m: guess.getMonth() + 1 };
  let gender = edit ? c.gender : null, avatar = (edit && c.avatar) || AVATARS[0];
  v.innerHTML = `
    <div class="top">${backBtn(edit && c.gender ? "settings" : "children")}<h1>${edit ? "עדכון פרטים" : "מי משחק איתנו?"}</h1></div>
    <form class="form" novalidate>
      <div class="av-now"><span>${esc(avatar)}</span></div>
      <div class="avs" role="group" aria-label="בחירת דמות">${AVATARS.map((a) => `<button type="button" class="av ${a === avatar ? "on" : ""}" aria-pressed="${a === avatar}">${a}</button>`).join("")}</div>
      <label for="cname">שם, או כינוי מהבית</label><input id="cname" autocomplete="off" maxlength="20" value="${edit ? esc(c.name) : ""}" />
      <span class="lab" id="gl">איך פונים?</span>
      <div class="seg" role="group" aria-labelledby="gl"><button type="button" data-g="f" class="${gender === "f" ? "on" : ""}">בת</button><button type="button" data-g="m" class="${gender === "m" ? "on" : ""}">בן</button></div>
      <span class="lab">חודש ושנת לידה</span>
      <div class="two"><select id="bm" aria-label="חודש לידה"><option value="">חודש</option>${MONTHS.map((m, i) => `<option value="${i + 1}" ${birth.m === i + 1 ? "selected" : ""}>${m}</option>`).join("")}</select><select id="by" aria-label="שנת לידה"><option value="">שנה</option>${[1, 2, 3, 4, 5, 6].map((d) => now.getFullYear() - d).map((y) => `<option value="${y}" ${birth.y === y ? "selected" : ""}>${y}</option>`).join("")}</select></div>
      <p class="err" role="alert"></p>
      <button class="btn btn-primary">${edit ? "שמירה" : "נכנסים לעולמות"}</button>
      <p class="fine">הפרטים נשמרים רק במכשיר הזה.</p>
    </form>`;
  wire(v);
  $$(".av", v).forEach((b) => (b.onclick = () => {
    avatar = b.textContent;
    $$(".av", v).forEach((o) => { o.classList.toggle("on", o === b); o.setAttribute("aria-pressed", o === b); });
    const n = $(".av-now span", v);
    n.textContent = avatar; n.classList.remove("jelly"); void n.offsetWidth; n.classList.add("jelly");
    Sound.pop();
  }));
  $$("[data-g]", v).forEach((b) => (b.onclick = () => { gender = b.dataset.g; $$("[data-g]", v).forEach((o) => o.classList.toggle("on", o === b)); Sound.tap(); }));
  $("form", v).onsubmit = (e) => {
    e.preventDefault();
    const name = $("#cname").value.trim(), m = +$("#bm").value, y = +$("#by").value;
    const miss = !name ? "חסר שם" : !gender ? "בחרו בת או בן, כדי שנדע איך לפנות" : !m || !y ? "חסרים חודש ושנת לידה" : new Date(y, m - 1, 1) > now ? "התאריך הזה עוד לא הגיע" : "";
    if (miss) { $(".err", v).textContent = miss; Sound.soft(); return; }
    const data = { name, gender, avatar, birth: { y, m } };
    if (edit) Object.assign(state.children.find((x) => x.id === c.id), data);
    else { const n = Object.assign({ id: "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) }, data); state.children.push(n); state.activeChildId = n.id; }
    save(); Sound.win(); Party.burst(innerWidth / 2, innerHeight / 2, 90);
    go("day");
  };
};

/* ================= today's plan ================= */
SCREENS.day = (v) => {
  const c = child(), m = ageMonths(c), h = new Date().getHours();
  if (!c.gender) return go("addchild", c, true);
  run.time = null; run.session = null; run.world = null;
  const hello = h < 12 ? "בוקר טוב" : h < 17 ? "צהריים טובים" : "ערב טוב";
  v.innerHTML = `<header class="hero mid">${landscape("forest", 430, 380, { sun: 0.12, flowers: 9, horizon: 200 })}${backBtn("children", "החלפת ילד או ילדה")}<div class="hero-tofi"></div></header>
    <section class="panel up"><h1>${hello}, ${esc(c.name)}!</h1><p class="lead">כמה זמן יש לכם היום?</p>
      <div class="suns">${[["short", "קצרצר", "משחק אחד, 5 דקות", 1], ["medium", "נעים", "שני משחקים, רבע שעה", 2], ["long", "בכיף", "שלושה משחקים, חצי שעה", 3]].map(([k, a, b, n], i) => `<button class="sunopt rise" style="--i:${i}" data-t="${k}"><span class="sunpics">${"<i></i>".repeat(n)}</span><span><b>${a}</b><small>${b}</small></span></button>`).join("")}</div>
      ${m < 33 ? '<p class="note">המשחקים נבנו לגיל 3 עד 4. אפשר ליהנות כבר עכשיו מהרמות הראשונות, בקצב שלכם.</p>' : m >= 54 ? '<p class="note">המשחקים נבנו לגיל 3 עד 4. אפשר ליהנות גם עכשיו, ולעבור מהר על מה שכבר קל.</p>' : ""}
      <button class="btn-link" data-to="home">רק להסתכל בעולמות</button></section>`;
  liveTofi($(".hero-tofi", v));
  wire(v);
  $$("[data-t]", v).forEach((b) => (b.onclick = () => { run.time = b.dataset.t; Sound.good(); go("domain"); }));
};

SCREENS.domain = (v) => {
  const c = child();
  v.innerHTML = `<div class="top">${backBtn("day")}<h1>באיזה תחום נתמקד היום?</h1></div>
    <button class="surprise rise"><span class="surprise-t"></span><span><b>תבחרו בשבילי</b><small>טופי יפתיע אתכם</small></span></button>
    <div class="domains">${content.worlds.map((w, i) => `<button class="domain rise" style="--i:${i + 1};--deep:${THEMES[w.theme].deep}" data-w="${w.id}">${landscape(w.theme, i === content.worlds.length - 1 ? 440 : 220, 130, { count: 5, id: "d" + i, horizon: 62 })}<span><b>${esc(w.description)}</b><small>${esc(w.verbs)}</small></span></button>`).join("")}</div>`;
  mountScene($(".surprise-t", v), "idle", { box: "105 62 130 145", bloom: bloom(c) });
  wire(v);
  const pick = (w) => { run.world = w; Sound.whoosh(); go("reveal"); };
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
  const t = setTimeout(() => { Sound.win(); Party.rain(50); }, 450);
  $(".btn", v).onclick = () => { Sound.pop(); enterWorld(w); };
  return () => clearTimeout(t);
};

function enterWorld(w) {
  const c = child();
  run.world = w;
  if (unmapped(c, w).length) { run.mapQueue = unmapped(c, w); run.mapDone = []; go("mapping"); }
  else startSession();
}

/* ================= mapping questionnaire ================= */
SCREENS.mapping = (v) => {
  const c = child(), w = run.world, i = run.mapDone.length, total = run.mapQueue.length + i, a = run.mapQueue[0];
  if (!a) return go("home", null, true);
  v.innerHTML = `<div class="top">${backBtn("home", "הפסקה. ממשיכים מכאן בפעם הבאה")}<div class="bar" role="progressbar" aria-label="התקדמות בשאלון" aria-valuenow="${i}" aria-valuemin="0" aria-valuemax="${total}"><i style="width:${(i / total) * 100}%"></i></div><small class="cnt" dir="ltr">${i + 1}/${total}</small></div>
    ${i === 0 ? '<p class="note">היכרות קצרה, כשתי דקות. אין תשובה נכונה, יש רק נקודת התחלה.</p>' : ""}
    <div class="qstage">${landscape(w.theme, 340, 240, { count: 4, sun: 0.1 + i * 0.03, id: "q", horizon: 128 })}<div class="qscene"></div></div>
    <h1 class="q">${gh(a.question.text)}</h1><p class="lead">בחרו את המשפט שהכי מתאר את ${esc(c.name)}</p>
    <div class="answers">${a.question.answers.map((x, k) => `<button class="answer rise" style="--i:${k}" data-k="${k}">${gh(x.text)}</button>`).join("")}</div>
    <div class="rowlinks">${i ? '<button class="btn-link" data-x="prev">לשאלה הקודמת</button>' : ""}<button class="btn-link" data-x="skip">עוד לא יצא לנו לבדוק</button></div>`;
  mountScene($(".qscene", v), a.game.category, { theme: w.theme });
  wire(v);
  let timer;
  const answer = (level, el) => {
    const done = [];
    for (let l = 1; l < level; l++) done.push(l);
    prog(c, w).abilities[a.id] = { level, successes: 0, struggles: 0, tapsAtLevel: 0, reps: 0, completedLevels: done };
    save();
    run.mapDone.push(run.mapQueue.shift());
    if (el) el.classList.add("chosen");
    $$("button", v).forEach((b) => (b.disabled = true));
    Sound.marimba(440 * Math.pow(2, i / 12), 0, 0.3); buzz(12);
    timer = setTimeout(() => { if (run.mapQueue.length) go("mapping", null, true); else { Sound.win(); Party.rain(60); startSession(); } }, 330);
  };
  $$(".answer", v).forEach((b) => (b.onclick = () => answer(a.question.answers[+b.dataset.k].startLevel, b)));
  $("[data-x=skip]", v).onclick = () => answer(1);
  const p = $("[data-x=prev]", v);
  if (p) p.onclick = () => { const q = run.mapDone.pop(); delete prog(c, w).abilities[q.id]; run.mapQueue.unshift(q); save(); go("mapping", null, true); };
  return () => clearTimeout(timer);
};

/* ================= the session: the child picks a card, you play, the sun moves ================= */
function startSession() {
  run.session = { total: TASK_COUNT_BY_TIME[run.time] || 1, played: [], results: [] };
  go("pick");
}
function pickPair() {
  const c = child(), w = run.world, used = run.session.played, open = openAbilities(c, w);
  const left = open.filter((a) => !used.includes(a.id));
  const pair = shuffle(left.filter((a) => !isDone(st(c, w, a)))).concat(shuffle(left.filter((a) => isDone(st(c, w, a))))).slice(0, 2);
  return pair.length ? pair : shuffle(open).slice(0, 2);
}
const sunTrack = (n, total) => `<div class="suntrack" role="img" aria-label="משחק ${Math.min(n + 1, total)} מתוך ${total}">${Array.from({ length: total }, (_, i) => `<i class="${i < n ? "on" : i === n ? "now" : ""}"></i>`).join("")}</div>`;
const sunNow = () => { const s = run.session; return s ? clamp(0.15 + (s.played.length / s.total) * 0.75, 0, 0.92) : 0.2; };

SCREENS.pick = (v) => {
  const c = child(), w = run.world, S = run.session;
  if (!S) return go("home", null, true);
  const pair = pickPair(), timers = [];
  v.innerHTML = `<div class="full">${landscape(w.theme, 430, 900, { sun: sunNow(), flowers: 12, horizon: 430, fit: "xMidYMid slice", id: "pick", sunX: 0.17, sunTop: 210 })}
    <div class="top clear">${backBtn("home")}${sunTrack(S.played.length, S.total)}</div>
    <div class="pick-title"><h1>${S.played.length ? "ומה עכשיו?" : "ההפתעה שלך להיום!"}</h1><p>${pair.length > 1 ? `${esc(c.name)} ${g("{בוחר|בוחרת}")} קלף. ההחלטה ${g("{שלו|שלה}")}!` : "לחצו על הקלף"}</p></div>
    <div class="picks n${pair.length}">${pair.map((a, i) => {
      const s = st(c, w, a), rep = s.successes + 1;
      return `<button class="pcard" style="--i:${i}" aria-label="${gh(a.name)}"><span class="pc-in"><span class="pc-back"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="17"/>${Array.from({ length: 12 }, (_, k) => `<path d="M50 25v-9" transform="rotate(${k * 30} 50 50)"/>`).join("")}</svg></span>
        <span class="pc-front"><span class="pc-scene"></span><b>${gh(a.short)}</b><small>${isDone(s) ? "סבב כיף, כבר הושלם" : `רמה ${s.level}, ניסיון מספר ${rep}`}</small>${!isDone(s) && rep === SUCCESSES_TO_ADVANCE ? "<em>הצלחה אחת ועולים רמה!</em>" : ""}</span></span></button>`;
    }).join("")}</div><div class="pick-tofi"></div></div>`;
  liveTofi($(".pick-tofi", v));
  wire(v);
  const cards = $$(".pcard", v);
  cards.forEach((el, i) => {
    timers.push(setTimeout(() => {
      mountScene($(".pc-scene", el), pair[i].game.category, { theme: w.theme, box: "20 14 316 216" });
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
      timers.push(setTimeout(() => { run.ability = pair[i]; run.swap = 0; go("play"); }, REDUCED_MOTION ? 80 : 780));
    };
  });
  return () => timers.forEach(clearTimeout);
};

/* ================= play ================= */
SCREENS.play = (v) => {
  const c = child(), w = run.world, a = run.ability, s = a && st(c, w, a);
  if (!s) return go("home", null, true);
  const x = a.game.variants[(s.reps + run.swap) % a.game.variants.length], S = run.session, done = isDone(s), T = THEMES[w.theme];
  const level = a.levels.find((l) => l.level === s.level), words = x.name + x.steps.join(" ");
  const arr = /עיגול|מעגל/.test(words) ? "circle" : /ריבוע|מרובע/.test(words) ? "square" : "row";
  v.innerHTML = `<header class="stage" style="--deep:${T.deep}">${landscape(w.theme, 340, 300, { sun: sunNow(), count: 6, horizon: 178, flowers: 5, id: "play", sunX: 0.56 })}<div class="stage-scene"></div>
      <div class="top clear">${backBtn(S ? "pick" : "map")}${S ? sunTrack(S.played.length, S.total) : ""}<button class="round" data-x="info" aria-label="למה המשחק הזה טוב"><svg viewBox="0 0 24 24"><path d="M12 11v6M12 7.500v.01"/><circle cx="12" cy="12" r="9"/></svg></button></div></header>
    <section class="panel up play" style="--deep:${T.deep};--soft:${T.soft};--accent:${T.accent}">
      <p class="lvl"><span class="dots">${[1, 2, 3, 4, 5].map((l) => `<i class="${s.completedLevels.includes(l) ? "on" : l === s.level ? "now" : ""}"></i>`).join("")}</span>${done ? "סבב כיף" : `רמה ${s.level}`}</p>
      <h1>${gh(x.name)}</h1>
      <div class="say"><p>${gh(x.say)}</p><button class="say-btn round" aria-label="להקריא בקול" ${Voice.he ? "" : "hidden"}><svg viewBox="0 0 24 24"><path d="M4 10v4h4l5 4V6L8 10zM16.500 9a4 4 0 0 1 0 6M19 6.500a8 8 0 0 1 0 11"/></svg></button></div>
      <div class="need"><b>מביאים:</b>${x.items.map((t) => `<span>${gh(t)}</span>`).join("")}</div>
      <ol class="steps">${x.steps.map((t, i) => `<li class="rise" style="--i:${i}">${gh(t)}</li>`).join("")}</ol>
      <div class="target"><b>${done ? "את זה כבר השלמתם" : "הפעם מנסים"}</b><p>${gh(level.text)}</p></div>
      ${a.safety ? `<p class="safe"><b>בטיחות:</b> ${gh(a.safety)}</p>` : ""}
      <div class="helpers">${a.tool ? `<button class="helper tool"><span>${TOOL_ICONS[a.tool.type] || "✨"}</span><b>${gh(a.tool.label || TOOL_NAMES[a.tool.type])}</b></button>` : ""}${a.game.variants.length > 1 ? '<button class="helper swap"><span>🔀</span><b>משחק אחר</b></button>' : ""}</div>
      <details class="tip"><summary>קשה? יש לנו טריק</summary><p>${gh(a.tip)}</p></details>
    </section><div class="cta"><button class="btn btn-primary did">עשינו!</button></div>`;
  const stage = mountScene($(".stage-scene", v), a.game.category, { theme: w.theme, arr });
  $(".stage-scene", v).onclick = (e) => { stage.item.time = 0; Sound.boing(); Party.hearts(e.clientX, e.clientY, 4); };
  wire(v);
  $(".say-btn", v).onclick = () => Voice.say(g(x.say));
  $("[data-x=info]", v).onclick = () => openSheet(`<h2 class="sheet-title">${gh(a.name)}</h2><p>${gh(a.why)}</p><p class="fine">Afternoon היא כלי להעשרה ולמשחק, לא לאבחון. אם משהו בהתפתחות מעסיק אתכם, דברו עם טיפת חלב, עם רופא הילדים או עם הגננת.</p>`);
  const swap = $(".swap", v), tool = $(".tool", v);
  if (swap) swap.onclick = () => { run.swap++; Sound.whoosh(); go("play", null, true); };
  if (tool) tool.onclick = () => openTool(a);
  $(".did", v).onclick = () => { Sound.pop(); buzz(20); askHow(a); };
};

function openTool(a) {
  const key = child().id + ":" + a.id;
  const sh = openSheet(`<h2 class="sheet-title">${gh(a.tool.label || TOOL_NAMES[a.tool.type])}</h2><div class="tool-host t-${a.tool.type}"></div>`, "toolsheet");
  Sound.pop();
  sheetClean = Tools[a.tool.type]($(".tool-host", sh), a.tool, {
    g,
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
  $$(".how", sh).forEach((b) => (b.onclick = () => finishPlay(a, b.dataset.k)));
}

function finishPlay(a, result) {
  const c = child(), S = run.session, before = bloom(c), r = record(c, run.world, a, result);
  closeSheet(true);
  if (S) { S.played.push(a.id); S.results.push(r.type); }
  celebrate(a, r, before < bloom(c), () => {
    run.swap = 0;
    if (!S) return r.type === "badge" ? go("map") : go("play", null, true);
    go(S.played.length >= S.total ? "done" : "pick");
  });
}

function celebrate(a, r, grew, next) {
  const c = child(), b = badgeOf(a), o = $("#overlay"), left = SUCCESSES_TO_ADVANCE - st(c, run.world, a).successes;
  const M = {
    badge: ["מדבקה חדשה!", "כל חמש הרמות מאחוריכם"],
    level: [`עולים לרמה ${r.level + 1}!`, `בפעם הבאה: ${g((a.levels[r.level] || a.levels[4]).text)}`],
    step: [r.result === "clear" ? "איזה יופי!" : "בדרך הנכונה!", left === 1 ? "עוד הצלחה אחת ועולים רמה" : `עוד ${left} הצלחות ועולים רמה`],
    replay: ["זה היה כיף!", "משחק שכבר מכירים הוא הכי נעים"],
    again: ["עצם הניסיון שווה הכול", "ככה בדיוק לומדים. ננסה שוב בפעם אחרת"],
    support: ["בואו ננסה עוד פעם, ובקלות", g(a.tip)],
  }[r.type];
  const big = r.type === "badge" || r.type === "level", soft = r.type === "again" || r.type === "support";
  o.className = `p-${r.type}${soft ? " soft" : ""}`;
  o.innerHTML = `<div class="ov-rays"></div><div class="ov-in">${r.type === "badge" ? `<div class="sticker big"><span>${b.icon}</span></div>` : '<div class="ov-tofi"></div>'}<h1>${esc(M[0])}</h1>${r.type === "badge" ? `<h2>${esc(b.name)}</h2>` : ""}<p>${esc(M[1])}</p>${grew ? '<p class="grew">ראיתם? טופי צמח!</p>' : ""}<button class="btn btn-light">ממשיכים</button>${r.type === "badge" ? '<button class="btn-link light" data-x="share">לשתף את המדבקה</button>' : ""}</div>`;
  o.hidden = false;
  const t = $(".ov-tofi", o);
  if (t) mountScene(t, soft ? "breathe" : "cheer", { bloom: bloom(c), box: soft ? "70 20 200 190" : "60 0 220 210", label: "טופי" });
  soft ? Sound.soft() : big ? Sound.win() : Sound.good();
  if (!soft) { Party.burst(innerWidth / 2, innerHeight * 0.36, big ? 150 : 60); buzz(big ? [30, 50, 30, 50, 80] : 30); }
  if (big) setTimeout(() => Party.rain(90), 350);
  const btn = $(".btn", o), sh = $("[data-x=share]", o);
  btn.focus({ preventScroll: true });
  btn.onclick = () => { Sound.tap(); o.hidden = true; o.innerHTML = ""; next(); };
  if (sh) sh.onclick = () => shareBadge(b);
}
const shareBadge = (b) => {
  const w = world(b.worldId);
  Share.open({ theme: w.theme, icon: b.icon, kicker: "מדבקה חדשה באוסף!", title: b.name, text: "חמש רמות של משחק, על השטיח בסלון.", bloom: bloom(child()), invite: `השלמנו היום את "${b.name}" ב־Afternoon: משחקים קצרים לבית, לגיל 3 עד 4.` });
};

/* ================= sunset ================= */
SCREENS.done = (v) => {
  const c = child(), w = run.world, S = run.session;
  if (!S) return go("home", null, true);
  const n = S.played.length, up = S.results.filter((r) => r === "level" || r === "badge").length;
  run.session = null;
  v.innerHTML = `<div class="full">${landscape(w.theme, 430, 900, { sun: 0.96, flowers: 6 + n * 5, horizon: 470, fit: "xMidYMid slice", id: "done", sunX: 0.5, sunR: 0.17 })}
    <div class="pick-title"><h1>השמש שוקעת.<br>איזה אחר צהריים!</h1><p>${n === 1 ? "משחק אחד ביחד" : n === 2 ? "שני משחקים ביחד" : `${n} משחקים ביחד`}${up === 1 ? ", ועלייה אחת ברמה" : up ? `, ו־${up} עליות ברמה` : ""}. צמחו לכם פרחים חדשים בעולם.</p></div>
    <div class="pick-tofi mid"></div>
    <div class="done-acts">${weekRow(c)}<button class="btn btn-primary" data-to="home">נתראה מחר</button><button class="btn btn-ghost" data-x="share">לשתף את הרגע</button></div></div>`;
  liveTofi($(".pick-tofi", v), "sleep");
  wire(v);
  const t = setTimeout(() => { Sound.win(); Party.rain(70); }, 300);
  $("[data-x=share]", v).onclick = () => Share.open({ theme: w.theme, sun: 0.92, icon: "🌇", kicker: "אחרי הגן, אצלנו בסלון", title: n === 1 ? "שיחקנו ביחד" : n === 2 ? "שני משחקים ביחד" : `${n} משחקים ביחד`, text: `היום טיילנו ב${w.name}. בלי מסך, ועם הרבה צחוק.`, bloom: bloom(c), invite: "שיחקנו היום ביחד עם Afternoon: משחקים קצרים לבית, לגיל 3 עד 4. באים גם?" });
  return () => clearTimeout(t);
};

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
  const days = playedDays(c), today = days.has(dayKey()), ch = weekChallenge();
  v.innerHTML = `<header class="hero mid">${landscape("village", 430, 400, { sun: today ? 0.75 : 0.2, flowers: 8 + Math.min(20, days.size * 2), horizon: 215 })}
      <button class="who" data-to="children" aria-label="החלפת ילד או ילדה"><span>${esc(c.avatar || "🦊")}</span>${esc(c.name)}</button><div class="hero-tofi"></div></header>
    <section class="panel up"><h1>${today ? "כבר שיחקתם היום!" : "מוכנים לשחק?"}</h1>${weekRow(c)}
      <button class="btn btn-primary" data-to="day">${today ? "עוד משחק אחד" : "מתחילים את אחר הצהריים"}</button>
      <h2>העולמות של ${esc(c.name)}</h2>
      <div class="worlds">${content.worlds.map((w, i) => {
        const p = worldPct(c, w), fresh = unmapped(c, w).length === abilitiesOf(w, c).length;
        return `<article class="world rise" style="--i:${i};--deep:${THEMES[w.theme].deep}"><button class="world-go" data-w="${w.id}" aria-label="לשחק ב${esc(w.name)}">${landscape(w.theme, 430, 210, { id: "w" + i, count: 7, sun: 0.1 + i * 0.09, flowers: Math.round(p / 6), horizon: 100 })}<span class="world-t"><b>${esc(w.name)}</b><small>${esc(w.description)}</small></span></button><div class="world-b"><div class="bar"><i style="width:${p}%"></i></div><span>${fresh ? "חדש!" : p + "%"}</span><button class="btn-chip" data-m="${w.id}">למפה</button></div></article>`;
      }).join("")}</div>
      <button class="promo" data-to="challenge"><span>${ch.icon}</span><span><small>אתגר השבוע</small><b>${esc(ch.title)}</b></span></button></section>`;
  liveTofi($(".hero-tofi", v));
  wire(v);
  $$("[data-w]", v).forEach((b) => (b.onclick = () => { Sound.pop(); run.world = world(b.dataset.w); go("reveal"); }));
  $$("[data-m]", v).forEach((b) => (b.onclick = () => { Sound.tap(); run.world = world(b.dataset.m); go("map"); }));
};

/* ================= journey map ================= */
SCREENS.map = (v) => {
  const c = child(), w = run.world, T = THEMES[w.theme], all = abilitiesOf(w, c), open = openAbilities(c, w), pct = worldPct(c, w);
  run.session = null;
  const states = all.map((a) => { const s = st(c, w, a); return !s ? "new" : isDone(s) ? "completed" : open.includes(a) ? "active" : "locked"; });
  // every few games grow another flower next to the station
  const map = journeyMap(w.theme, all.length, { growth: all.map((a) => { const s = st(c, w, a); return s ? Math.min(5, Math.ceil(s.reps / 2) + (isDone(s) ? 2 : 0)) : 0; }) });
  let cur = states.findIndex((z) => z === "active" || z === "new");
  if (cur < 0) cur = all.length - 1;
  const at = (p) => `left:${(p.x / map.W) * 100}%;top:${(p.y / map.H) * 100}%`;
  v.innerHTML = `<div class="map-top" style="--deep:${T.deep}">${backBtn("home")}<div><h1>${esc(w.name)}</h1><div class="bar"><i style="width:${pct}%"></i></div></div><span>${pct}%</span></div>
    <div class="map-wrap" style="--deep:${T.deep};--accent:${T.accent}">${map.svg}
      ${all.map((a, i) => { const s = st(c, w, a), z = states[i]; return `<button class="station ${z}" style="${at(map.pts[i])};--i:${i}" data-i="${i}" aria-label="${gh(a.name)}, ${{ completed: "הושלם", active: "פתוח", locked: "ייפתח בהמשך", new: "עוד לא הכרנו" }[z]}"><span class="st-ring" style="--p:${s ? s.completedLevels.length * 20 : 0}"></span><span class="st-btn">${z === "locked" ? '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2.500"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>' : badgeOf(a).icon}</span><span class="st-label">${gh(a.short)}</span></button>`; }).join("")}
      <div class="map-tofi" style="${at(map.pts[cur])};--side:${map.pts[cur].x > map.W / 2 ? -1 : 1}"></div></div>`;
  liveTofi($(".map-tofi", v), "idle", "105 62 130 145");
  const walked = $("#walked", v), L = walked.getTotalLength(), dash = [];
  let k = 0;
  while (k < L && walked.getPointAtLength(k).y > map.pts[cur].y) k += 8;
  for (let d = 0; d < k; d += 16) dash.push(1, 15);
  walked.setAttribute("stroke-dasharray", dash.concat([0, L * 2]).join(" "));
  wire(v);
  $$(".station", v).forEach((b) => (b.onclick = () => stationSheet(all[+b.dataset.i], states[+b.dataset.i])));
  requestAnimationFrame(() => { const s = $(`.station[data-i="${cur}"]`, v); if (s) s.scrollIntoView({ block: "center" }); });
};

function stationSheet(a, z) {
  const c = child(), s = st(c, run.world, a), b = badgeOf(a);
  const head = (off) => `<div class="st-head"><div class="sticker ${off ? "off" : ""}"><span>${b.icon}</span></div><h2 class="sheet-title">${gh(a.name)}</h2></div>`;
  if (z === "new") {
    Sound.pop();
    const sh = openSheet('<h2 class="sheet-title">קודם נכיר</h2><p class="center">כמה שאלות קצרות, ונדע באיזו רמה להתחיל בעולם הזה.</p><button class="btn btn-primary">לשאלות</button>');
    $(".btn", sh).onclick = () => enterWorld(run.world);
    return;
  }
  if (z === "locked") { Sound.soft(); openSheet(head(true) + '<p class="center">התחנה תיפתח כשתשלימו אחת מהתחנות הפתוחות.</p>'); return; }
  Sound.pop();
  const sh = openSheet(`${head(z !== "completed")}
    <div class="levels">${a.levels.map((l) => { const on = s.completedLevels.includes(l.level), now = !on && l.level === s.level; return `<div class="level ${on ? "on" : now ? "now" : ""}"><i>${on ? "✓" : l.level}</i><p>${gh(l.text)}${now ? `<small>${s.successes} מתוך ${SUCCESSES_TO_ADVANCE} הצלחות ברמה הזו</small>` : ""}</p></div>`; }).join("")}</div>
    <button class="btn btn-primary">משחקים בזה עכשיו</button>`, "tallsheet");
  $(".btn", sh).onclick = () => { run.ability = a; run.swap = 0; Sound.good(); go("play"); };
}

/* ================= stickers ================= */
SCREENS.badges = (v) => {
  const c = child(), mine = state.badges[c.id] || [];
  const groups = content.worlds.map((w) => {
    const now = abilitiesOf(w, c), extra = w.ageWindows.flatMap((x) => x.abilities).filter((a) => mine.includes(a.badgeId) && !now.includes(a));
    return `<section class="album" style="--deep:${THEMES[w.theme].deep};--soft:${THEMES[w.theme].soft}"><h2>${esc(w.name)}</h2><div class="stickers">${now.concat(extra).map((a) => { const b = badgeOf(a), on = mine.includes(b.id); return `<button class="stk ${on ? "" : "off"}" data-a="${a.id}" data-w="${w.id}"><div class="sticker ${on ? "" : "off"}"><span>${b.icon}</span></div><small>${on ? esc(b.name) : gh(a.short)}</small></button>`; }).join("")}</div></section>`;
  });
  v.innerHTML = `<div class="top mid"><h1>אלבום המדבקות</h1></div><p class="lead center">${mine.length === 0 ? "המדבקה הראשונה מחכה בסוף רמה 5" : mine.length === 1 ? "מדבקה אחת באוסף" : `${mine.length} מדבקות באוסף`}</p>${groups.join("")}`;
  $$(".stk", v).forEach((el) => (el.onclick = () => {
    const a = abilityById(world(el.dataset.w), el.dataset.a), b = badgeOf(a), on = mine.includes(b.id);
    const sh = openSheet(`<div class="st-head"><div class="sticker big ${on ? "" : "off"}"><span>${b.icon}</span></div><h2 class="sheet-title">${esc(b.name)}</h2></div><p class="center">${on ? gh(a.name) : `המדבקה נפתחת כשמשלימים את כל חמש הרמות של "${gh(a.short)}".`}</p>${on ? '<button class="btn btn-primary">לשתף את המדבקה</button>' : ""}`);
    on ? Sound.good() : Sound.soft();
    if (on) $(".btn", sh).onclick = () => shareBadge(b);
  }));
};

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
  const card = (did) => Share.open({ theme: h.theme, icon: h.icon, kicker: did ? "עשינו את אתגר השבוע!" : "אתגר השבוע", title: h.title, text: did ? "עכשיו תורכם. מי במשפחה הכי טוב בזה?" : h.text, bloom: child() ? bloom(child()) : 1, hash: "#challenge-" + h.id, invite: `${did ? "עשינו את האתגר" : "מזמינים אתכם לאתגר"} "${h.title}" ${h.icon} עכשיו תורכם!` });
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
    <section class="set"><h2>חשוב לדעת</h2><p>Afternoon היא כלי להעשרה ולמשחק. היא לא כלי אבחון, לא טיפול ולא תחליף לייעוץ מקצועי. כל ילד מתפתח בקצב שלו. אם משהו מעסיק אתכם, דברו עם טיפת חלב, עם רופא הילדים או עם הגננת.</p><p>משחקים תמיד לצד הילדים, ולפי הערות הבטיחות שבכל משחק.</p></section>`;
  wire(v);
  $("#snd").onchange = (e) => { state.settings.sound = Sound.on = e.target.checked; save(); Sound.good(); };
  $$("[data-e]", v).forEach((b) => (b.onclick = () => go("addchild", state.children.find((c) => c.id === b.dataset.e))));
  $$("[data-d]", v).forEach((b) => (b.onclick = () => {
    const c = state.children.find((x) => x.id === b.dataset.d);
    const sh = openSheet(`<h2 class="sheet-title">למחוק את ${esc(c.name)}?</h2><p class="center">כל ההתקדמות והמדבקות יימחקו מהמכשיר, ואי אפשר לבטל.</p><button class="btn btn-warn">כן, למחוק</button><button class="btn btn-soft">להשאיר</button>`);
    const [yes, no] = $$(".btn", sh);
    no.onclick = () => closeSheet();
    yes.onclick = () => {
      state.children = state.children.filter((x) => x.id !== c.id);
      ["progress", "badges", "log"].forEach((k) => delete state[k][c.id]);
      Object.keys(state.best).forEach((k) => k.startsWith(c.id + ":") && delete state.best[k]);
      if (state.activeChildId === c.id) state.activeChildId = (state.children[0] || {}).id || null;
      save();
      go(state.children.length ? "settings" : "children");
    };
  }));
  $("[data-x=out]", v).onclick = () => {
    const text = JSON.stringify(state);
    const sh = openSheet(`<h2 class="sheet-title">הגיבוי שלכם</h2><textarea class="copy-area" readonly rows="6" dir="ltr" aria-label="טקסט הגיבוי">${esc(text)}</textarea><button class="btn btn-primary">העתקה</button><p class="fine">שמרו אותו במקום פרטי. יש בו את שמות הילדים.</p>`);
    $(".btn", sh).onclick = async (e) => { $("textarea", sh).select(); try { await navigator.clipboard.writeText(text); e.target.textContent = "הועתק!"; } catch (x) { e.target.textContent = "סמנו את הטקסט והעתיקו"; } };
  };
  $("[data-x=in]", v).onclick = () => {
    const sh = openSheet('<h2 class="sheet-title">שחזור מגיבוי</h2><p class="center">השחזור מחליף את כל מה ששמור עכשיו במכשיר.</p><textarea class="copy-area" id="restore" rows="6" dir="ltr" aria-label="הדבקת הגיבוי"></textarea><p class="err" role="alert"></p><button class="btn btn-primary">שחזור</button>');
    $(".btn", sh).onclick = () => {
      try {
        const s = JSON.parse($("#restore").value);
        if (!Array.isArray(s.children) || !s.children.every((c) => c && /^[\w-]+$/.test(c.id) && typeof c.name === "string")) throw new Error("not a backup");
        state = Object.assign(loadState(), s);
        save();
        state = loadState();
        Sound.on = state.settings.sound;
        Sound.win();
        go("children");
      } catch (e) { $(".err", sh).textContent = "הטקסט לא נראה כמו גיבוי של Afternoon. בדקו שהעתקתם את כולו."; }
    };
  };
};

/* ================= start ================= */
async function init() {
  $("#defs defs").innerHTML = skinDefs();
  Party.setup();
  Voice.find();
  state = loadState();
  Sound.on = state.settings.sound;
  try { content = await (await fetch("content.json")).json(); }
  catch (e) { $("#view").innerHTML = '<p class="note" style="margin:40px 20px">לא הצלחנו לטעון את המשחקים. בדקו את החיבור ורעננו את הדף.</p>'; return; }
  const m = /^#challenge-([\w-]+)$/.exec(location.hash);
  if (m && content.challenges.some((c) => c.id === m[1])) go("challenge", m[1], true);
  else go(child() ? "day" : "children", null, true);
  pushStep();
  if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register("sw.js").catch(() => {});
}
init();
