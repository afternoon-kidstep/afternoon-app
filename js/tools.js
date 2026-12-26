"use strict";
/* tools.js - on-screen helpers that make a real-world game better.
   Every tool gets (host, tool, ctx) and may return a cleanup function. */

const TOOL_NAMES = { counter: "סופרים ביחד", timer: "שעון המשחק", cards: "שולפים קלף", music: "רוקדים וקופאים", breathe: "נושמים ביחד", missing: "מי נעלם?", pattern: "מה בא עכשיו?", sort: "לאן זה שייך?" };
const TOOL_ICONS = { counter: "👆", timer: "⏱️", cards: "🃏", music: "🎵", breathe: "🎈", missing: "🙈", pattern: "🔮", sort: "🧺" };

const Tools = {
  counter(host, tool, ctx) {
    let n = ctx.count;
    const best = ctx.best(), goal = tool.goal || 5;
    host.innerHTML = `
      <p class="tool-sub">${best ? `השיא המשפחתי: <b>${best}</b>` : `המטרה: להגיע ל־${goal}`}</p>
      <button class="count-btn" aria-label="ועוד אחד"><span class="count-num">${n}</span><span class="count-hint">לחצו אחרי כל הצלחה</span></button>
      <div class="count-row">${Array.from({ length: goal }, () => "<i></i>").join("")}</div>
      <button class="btn-link" data-x="undo">אופס, אחד פחות</button>`;
    const btn = host.querySelector(".count-btn"), num = host.querySelector(".count-num");
    const paint = () => { num.textContent = n; ctx.setCount(n); host.querySelectorAll(".count-row i").forEach((d, i) => d.classList.toggle("on", i < n)); };
    host.querySelectorAll(".count-row i").forEach((d, i) => d.classList.toggle("on", i < n));
    btn.onclick = () => {
      n++;
      paint();
      btn.classList.remove("hit"); void btn.offsetWidth; btn.classList.add("hit");
      Sound.marimba([523, 587, 659, 698, 784, 880, 988, 1047][Math.min(n - 1, 7)], 0, 0.34);
      buzz(18);
      const r = btn.getBoundingClientRect();
      Party.burst(r.left + r.width / 2, r.top + r.height / 2, 8, undefined, 0.55);
      if (n === goal) { Sound.good(); Party.burst(innerWidth / 2, innerHeight / 3, 70); }
      if (best && n === best + 1) { Sound.win(); Party.rain(60); host.querySelector(".tool-sub").innerHTML = "<b>שיא חדש! 🏆</b>"; }
    };
    host.querySelector("[data-x=undo]").onclick = () => { n = Math.max(0, n - 1); paint(); };
    return () => ctx.saveBest(n);
  },

  timer(host, tool, ctx) {
    const total = tool.seconds || 5;
    const len = 2 * Math.PI * 92;
    host.innerHTML = `
      <div class="ring"><svg viewBox="0 0 220 220"><circle cx="110" cy="110" r="92" class="ring-bg"/><circle cx="110" cy="110" r="92" class="ring-fg" stroke-dasharray="${len}" stroke-dashoffset="0"/></svg><div class="ring-scene"></div><span class="ring-num">${total}</span></div>
      <button class="btn btn-primary" data-x="go">מוכנים? התחלנו!</button>
      ${total <= 30 ? `<div class="chips-row">${[3, 5, 10, 20].map((s) => `<button class="chip ${s === total ? "on" : ""}" data-s="${s}">${s} שניות</button>`).join("")}</div>` : ""}`;
    mountScene(host.querySelector('.ring-scene'), ctx.category || 'balance', { box: '20 14 316 216' });
    let sec = total, raf = 0, t0, lastS;
    const fg = host.querySelector(".ring-fg"), num = host.querySelector(".ring-num"), go = host.querySelector("[data-x=go]");
    const show = (s) => (num.textContent = s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : s);
    show(sec);
    const tick = (now) => {
      const p = clamp((now - t0) / 1000 / sec, 0, 1), left = Math.ceil(sec * (1 - p));
      fg.style.strokeDashoffset = len * p;
      if (left !== lastS) { lastS = left; show(left); num.classList.remove("beat"); void num.offsetWidth; num.classList.add("beat"); if (left > 0 && (sec <= 20 || left <= 5)) Sound.note(440 + (sec - left) * (sec <= 20 ? 24 : 0), 0, 0.14, "sine", 0.25); }
      if (p < 1) raf = requestAnimationFrame(tick);
      else { raf = 0; num.textContent = "יש!"; go.textContent = "עוד פעם"; go.disabled = false; Sound.win(); Party.burst(innerWidth / 2, innerHeight * 0.4, 90); buzz([30, 40, 60]); }
    };
    go.onclick = () => { if (raf) return; go.disabled = true; t0 = performance.now(); lastS = null; Sound.pop(); raf = requestAnimationFrame(tick); };
    host.querySelectorAll("[data-s]").forEach((b) => (b.onclick = () => { if (raf) return; sec = +b.dataset.s; show(sec); fg.style.strokeDashoffset = 0; host.querySelectorAll("[data-s]").forEach((o) => o.classList.toggle("on", o === b)); Sound.tap(); }));
    return () => cancelAnimationFrame(raf);
  },

  cards(host, tool, ctx) {
    let deck = [], busy = false;
    host.innerHTML = `
      <div class="deck"><div class="deck-under u2"></div><div class="deck-under u1"></div>
        <button class="flip" aria-label="לשלוף קלף"><span class="flip-in"><span class="flip-back"><svg viewBox="0 0 120 120"><g transform="translate(60,104)">${tofiMarkup("tofi", "cardback")}</g></svg><b>לחצו!</b></span><span class="flip-front"><span class="flip-e"></span><span class="flip-t"></span></span></span></button></div>
      <button class="btn btn-primary" data-x="next">שולפים קלף</button>
      <button class="btn-link say-btn" data-x="say" ${Voice.he ? "" : "hidden"}>להקריא בקול</button>`;
    const rig = new Rig(host.querySelector("[data-rig]"), 0.92);
    const anim = Ticker.add(host.querySelector(".flip-back svg"), (t, dt) => rig.pose(t, dt, { y: Math.max(0, Math.sin(t * 5)) * 6, rh: [42, -84 + Math.sin(t * 10) * 6], open: 0.4 }));
    const flip = host.querySelector(".flip"), e = host.querySelector(".flip-e"), tx = host.querySelector(".flip-t"), next = host.querySelector("[data-x=next]");
    const draw = () => {
      if (busy) return;
      busy = true;
      const open = flip.classList.contains("open");
      flip.classList.remove("open");
      Sound.whoosh();
      setTimeout(() => {
        if (!deck.length) deck = shuffle(tool.cards);
        const c = deck.pop();
        e.textContent = c.e; tx.textContent = ctx.g(c.t);
        flip.classList.add("open"); Sound.good(); buzz(20);
        next.textContent = "עוד קלף";
        setTimeout(() => (busy = false), 420);
      }, open ? 420 : 60);
    };
    flip.onclick = draw; next.onclick = draw;
    host.querySelector("[data-x=say]").onclick = () => Voice.say(tx.textContent);
    return () => { Ticker.remove(anim); Voice.hush(); };
  },

  music(host, tool) {
    host.innerHTML = `<div class="disco"><div class="disco-lights"></div><div class="disco-stage"></div><div class="freeze-word">קפאו!</div></div><button class="btn btn-primary" data-x="go">מתחילים לרקוד</button><p class="tool-sub">המוזיקה נעצרת בהפתעה. מי שזז עושה פרצוף מצחיק וממשיך.</p>${Sound.on ? "" : '<p class="note">הצלילים כבויים. שירו אתם, ועצרו בהפתעה!</p>'}`;
    const box = host.querySelector(".disco"), go = host.querySelector("[data-x=go]"), stage = mountScene(host.querySelector(".disco-stage"), "dance");
    let on = false, timer;
    stage.frozen = true; stage.frozenAt = 0.1;
    const play = () => { stage.frozen = false; box.classList.add("on"); box.classList.remove("ice"); Sound.music(); timer = setTimeout(freeze, 4500 + Math.random() * 6500); };
    const freeze = () => { stage.frozen = true; stage.frozenAt = stage.t; Sound.end(); Sound.stop(); buzz(80); box.classList.add("ice"); timer = setTimeout(play, 3200); };
    const stop = () => { clearTimeout(timer); Sound.end(); stage.frozen = true; stage.frozenAt = 0.1; box.classList.remove("on", "ice"); };
    go.onclick = () => { on = !on; go.textContent = on ? "עוצרים" : "מתחילים לרקוד"; on ? play() : stop(); };
    return stop;
  },

  breathe(host) {
    host.innerHTML = `<div class="breath"><i></i><i></i><i></i><b></b></div><p class="breath-word">מוכנים?</p><button class="btn btn-primary" data-x="go">נושמים</button>`;
    const b = host.querySelector(".breath"), w = host.querySelector(".breath-word"), go = host.querySelector("[data-x=go]");
    let timer, n = 0;
    const inn = () => { if (n >= 3) { w.textContent = "איזה שקט נעים"; b.className = "breath"; go.hidden = false; go.textContent = "עוד פעם"; Sound.soft(); return; } n++; b.className = "breath in"; w.textContent = "מריחים פרח…"; Sound.note(262, 0, 3, "sine", 0.12, 392); timer = setTimeout(hold, 3000); };
    const hold = () => { w.textContent = "רגע…"; timer = setTimeout(out, 700); };
    const out = () => { b.className = "breath out"; w.textContent = "ונושפים על הנר…"; Sound.note(392, 0, 4, "sine", 0.12, 220); timer = setTimeout(inn, 4300); };
    go.onclick = () => { n = 0; go.hidden = true; inn(); };
    return () => clearTimeout(timer);
  },

  missing(host, tool) {
    let level = 3, shown, gone;
    host.innerHTML = `<p class="tool-sub" data-x="t"></p><div class="hide-row"></div><div class="hide-opts"></div><button class="btn btn-primary" data-x="go"></button>`;
    const T = host.querySelector("[data-x=t]"), row = host.querySelector(".hide-row"), opts = host.querySelector(".hide-opts"), go = host.querySelector("[data-x=go]");
    const start = () => { shown = shuffle(tool.items).slice(0, Math.min(level, tool.items.length)); gone = Math.floor(Math.random() * shown.length); T.textContent = "מסתכלים טוב טוב ואומרים את השמות"; row.innerHTML = shown.map((x, i) => `<span class="hide-it" style="animation-delay:${i * 0.09}s">${esc(x)}</span>`).join(""); opts.innerHTML = ""; go.hidden = false; go.textContent = "עוצמים עיניים!"; go.onclick = hide; };
    const hide = () => { go.hidden = true; row.classList.add("dark"); T.textContent = "לא מציצים…"; Sound.whoosh(); setTimeout(() => { row.children[gone].classList.add("gone"); row.children[gone].textContent = "?"; row.classList.remove("dark"); T.textContent = "מי נעלם?"; Sound.pop(); const others = tool.items.filter((x) => !shown.includes(x)); const o = shuffle([shown[gone], ...shuffle(others.length ? others : shown.filter((_, i) => i !== gone)).slice(0, 2)]); opts.innerHTML = o.map((x) => `<button class="big-opt">${esc(x)}</button>`).join(""); [...opts.children].forEach((b, i) => (b.onclick = () => answer(b, o[i]))); }, 1700); };
    const answer = (b, v) => { if (v !== shown[gone]) { b.classList.add("nope"); Sound.soft(); return; } row.children[gone].textContent = v; row.children[gone].classList.remove("gone"); row.children[gone].classList.add("found"); opts.innerHTML = ""; T.textContent = "מצאתם!"; Sound.win(); const r = row.children[gone].getBoundingClientRect(); Party.burst(r.left + r.width / 2, r.top + 30, 60); level = Math.min(level + 1, 6); go.hidden = false; go.textContent = "עוד סיבוב, קצת יותר קשה"; go.onclick = start; };
    start();
  },

  pattern(host, tool) {
    let i = 0;
    const show = () => {
      const r = tool.rounds[i];
      host.innerHTML = `<p class="tool-sub">סיבוב ${i + 1} מתוך ${tool.rounds.length}</p><div class="train">${r.seq.map((x, k) => `<span style="animation-delay:${k * 0.14}s">${esc(x)}</span>`).join("")}<span class="q" style="animation-delay:${r.seq.length * 0.14}s">?</span></div><div class="hide-opts">${r.options.map((o) => `<button class="big-opt">${esc(o)}</button>`).join("")}</div><button class="btn btn-primary" data-x="go" hidden></button>`;
      r.seq.forEach((_, k) => Sound.marimba([523, 659, 784, 587][r.seq.indexOf(r.seq[k]) % 4], k * 0.14 + 0.1, 0.2));
      const go = host.querySelector("[data-x=go]");
      host.querySelectorAll(".big-opt").forEach((b, k) => (b.onclick = () => {
        if (r.options[k] !== r.answer) { b.classList.add("nope"); Sound.soft(); return; }
        const q = host.querySelector(".q"); q.textContent = r.answer; q.classList.add("found");
        host.querySelector(".train").classList.add("go");
        host.querySelector(".hide-opts").innerHTML = "";
        Sound.good(); const p = q.getBoundingClientRect(); Party.burst(p.left + 20, p.top + 20, 46);
        i = (i + 1) % tool.rounds.length; go.hidden = false; go.textContent = i ? "הבא!" : "מתחילים מההתחלה"; go.onclick = show; if (!i) { Sound.win(); Party.rain(70); }
      }));
    };
    show();
  },

  sort(host, tool, ctx) {
    let items = shuffle(tool.items), i = 0;
    const next = () => {
      if (i >= items.length) { host.innerHTML = `<div class="sort-end">🎉</div><p class="breath-word">הכול במקום!</p><button class="btn btn-primary">עוד פעם</button>`; host.querySelector("button").onclick = () => { items = shuffle(tool.items); i = 0; next(); }; Sound.win(); Party.rain(70); return; }
      const it = items[i];
      host.innerHTML = `<p class="tool-sub">נשארו ${items.length - i}</p><div class="sort-item"><span>${esc(it.e)}</span>${it.t ? `<b>${esc(ctx.g(it.t))}</b>` : ""}</div><div class="bins">${tool.bins.map((b, k) => `<button class="bin b${k}">${esc(b)}</button>`).join("")}</div>`;
      const el = host.querySelector(".sort-item");
      host.querySelectorAll(".bin").forEach((b, k) => (b.onclick = () => {
        if (k !== it.bin) { el.classList.remove("shake"); void el.offsetWidth; el.classList.add("shake"); Sound.soft(); return; }
        host.querySelectorAll(".bin").forEach((x) => (x.disabled = true));
        const a = el.getBoundingClientRect(), z = b.getBoundingClientRect();
        el.style.transition = "transform .42s cubic-bezier(.5,-.3,.8,.6), opacity .15s .34s"; el.style.transform = `translate(${z.left + z.width / 2 - a.left - a.width / 2}px,${z.top + 10 - a.top}px) scale(.25) rotate(200deg)`; el.style.opacity = 0;
        b.classList.add("gulp"); Sound.pop(); buzz(15); i++; setTimeout(() => { Party.burst(z.left + z.width / 2, z.top, 14, undefined, 0.6); next(); }, 460);
      }));
    };
    next();
  },
};
