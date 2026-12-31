"use strict";
/* fx.js - sound (synthesised, no files), voice, haptics and particles */

const Sound = {
  ctx: null,
  on: true,
  init() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.out = this.ctx.createGain();
      this.out.gain.value = 0.5;
      this.out.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") this.ctx.resume();
    return this.ctx;
  },
  note(freq, at = 0, len = 0.25, type = "sine", vol = 0.3, slide) {
    if (!this.on || !this.init()) return;
    const c = this.ctx, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + len);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0008, t + len);
    o.connect(g).connect(this.out);
    o.start(t);
    o.stop(t + len + 0.03);
  },
  noise(at = 0, len = 0.2, vol = 0.12, from = 900, to = 3200) {
    if (!this.on || !this.init()) return;
    const c = this.ctx, t = c.currentTime + at, b = c.createBuffer(1, c.sampleRate * len, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = b;
    f.type = "bandpass";
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + len);
    s.connect(f).connect(g).connect(this.out);
    s.start(t);
  },
  marimba(f, at, vol = 0.26) {
    this.note(f, at, 0.42, "sine", vol);
    this.note(f * 4, at, 0.09, "sine", vol * 0.3);
  },
  tap() { this.note(520, 0, 0.08, "sine", 0.16, 700); },
  pop() { this.note(320, 0, 0.12, "sine", 0.3, 760); },
  whoosh() { this.noise(0, 0.28, 0.16, 500, 2600); },
  boing() { this.note(170, 0, 0.34, "triangle", 0.3, 520); this.note(520, 0.1, 0.22, "sine", 0.1, 260); },
  giggle() { [620, 760, 680, 860].forEach((f, i) => this.note(f, i * 0.075, 0.09, "triangle", 0.2, f * 1.18)); },
  good() { [523, 659, 784].forEach((f, i) => this.marimba(f, i * 0.09)); },
  soft() { [392, 494].forEach((f, i) => this.marimba(f, i * 0.16, 0.2)); },
  win() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => this.marimba(f, i * 0.105, 0.3)); this.noise(0.2, 0.7, 0.05, 4000, 7000); },
  stop() { this.note(240, 0, 0.3, "square", 0.08, 90); },
  /* a cartoon creature's throat: a buzzy tone through two moving vowel filters. pitch, f1, f2 are [start, middle, end] in Hz */
  growl(at, len, pitch, f1, f2, vol = 0.5, wobble = 0) {
    if (!this.on || !this.init()) return;
    const c = this.ctx, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    const path = (param, v) => { param.setValueAtTime(v[0], t); param.linearRampToValueAtTime(v[1], t + len * 0.45); param.linearRampToValueAtTime(v[2], t + len); };
    o.type = "sawtooth";
    path(o.frequency, pitch);
    if (wobble) { const w = c.createOscillator(), d = c.createGain(); w.frequency.value = wobble; d.gain.value = pitch[1] * 0.12; w.connect(d).connect(o.frequency); w.start(t); w.stop(t + len); }
    [[f1, 1], [f2, 0.55]].forEach(([v, k]) => { const f = c.createBiquadFilter(), a = c.createGain(); f.type = "bandpass"; f.Q.value = 5; path(f.frequency, v); a.gain.value = k; o.connect(f).connect(a).connect(g); });
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(0.03, len * 0.2));
    g.gain.setValueAtTime(vol, t + len * 0.6);
    g.gain.linearRampToValueAtTime(0, t + len);
    g.connect(this.out);
    o.start(t);
    o.stop(t + len + 0.02);
  },
  /* sounds a game film can ask for by name: video.sounds = [[second, name, loudness]] */
  film: {
    blink: (S, v) => { S.note(500, 0, 0.09, "sine", 0.3 * v, 800); S.note(600, 0.1, 0.1, "sine", 0.3 * v, 950); },
    hungry: (S, v) => S.growl(0, 0.8, [165, 190, 265], [330, 560, 420], [880, 1150, 950], 0.8 * v, 8),
    munch: (S, v) => [0, 0.2, 0.4].forEach((at, i) => { S.growl(at, 0.17, [200 - i * 10, 250 - i * 12, 165], [300, 820, 300], [1500, 1200, 850], 1.3 * v); S.noise(at + 0.09, 0.06, 0.16 * v, 1300, 2200); }),
    boing: (S, v) => { S.note(260, 0, 0.16, "sine", 0.4 * v, 520); S.note(520, 0.14, 0.24, "sine", 0.32 * v, 390); },
    yuck: (S, v) => { S.growl(0, 0.5, [310, 260, 185], [760, 560, 430], [1500, 1100, 950], 1.1 * v, 20); [0, 1, 2, 3, 4, 5].forEach((i) => S.noise(0.14 + i * 0.055, 0.035, 0.16 * v, 1000, 600)); S.note(230, 0.5, 0.1, "triangle", 0.3 * v, 420); },
    pull: (S, v) => { S.noise(0, 0.8, 0.4 * v, 400, 1100); S.note(350, 0.85, 0.09, "sine", 0.45 * v, 750); },
    blop: (S, v) => S.note(520, 0, 0.15, "sine", 0.4 * v, 260),
    tada: (S, v) => { S.note(520, 0, 0.16, "sine", 0.42 * v); S.note(780, 0.14, 0.34, "sine", 0.42 * v); },
    whoosh: (S, v) => S.noise(0, 0.45, 0.3 * v, 500, 1500),
    gulp: (S, v) => { S.note(420, 0, 0.1, "sine", 0.45 * v, 220); S.note(220, 0.1, 0.1, "sine", 0.36 * v, 330); },
  },
  loop: null,
  music() {
    this.end();
    if (!this.on || !this.init()) return;
    const tune = [523, 0, 659, 784, 0, 659, 880, 784, 587, 0, 698, 880, 784, 659, 587, 0], bass = [131, 131, 175, 196];
    let i = 0;
    const beat = () => {
      const f = tune[i % 16];
      if (f) this.marimba(f, 0, 0.2);
      if (i % 4 === 0) this.note(bass[Math.floor(i / 4) % 4], 0, 0.3, "triangle", 0.3);
      if (i % 2 === 1) this.noise(0, 0.04, 0.05, 5000, 8000);
      i++;
    };
    beat();
    this.loop = setInterval(beat, 175);
  },
  end() { clearInterval(this.loop); this.loop = null; },
};

const Voice = {
  he: null,
  find() {
    if (!window.speechSynthesis) return;
    const pick = () => { this.he = speechSynthesis.getVoices().find((v) => /^(he|iw)/i.test(v.lang)) || null; };
    pick();
    speechSynthesis.onvoiceschanged = () => { pick(); document.querySelectorAll(".say-btn").forEach((b) => (b.hidden = !this.he)); };
  },
  say(text) {
    if (!this.he) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.voice = this.he;
    u.lang = "he-IL";
    u.pitch = 1.25;
    u.rate = 0.92;
    speechSynthesis.speak(u);
  },
  hush() { if (window.speechSynthesis) speechSynthesis.cancel(); },
};

const buzz = (p) => { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { /* not supported */ } };

/* ---------- particles ---------- */
const Party = {
  list: [],
  raf: 0,
  setup() {
    this.cv = document.getElementById("party");
    this.cx = this.cv.getContext("2d");
    const fit = () => { const d = Math.min(2, devicePixelRatio || 1); this.cv.width = innerWidth * d; this.cv.height = innerHeight * d; this.cx.setTransform(d, 0, 0, d, 0, 0); };
    fit();
    addEventListener("resize", fit);
  },
  add(p) { if (this.list.length < 420) this.list.push(p); if (!this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame(this.frame); } },
  burst(x, y, n = 60, colors = ["#ee7f63", "#f2b84f", "#81b29a", "#8f86cf", "#fff3d6", "#e58fb1"], power = 1) {
    if (REDUCED_MOTION) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = (120 + Math.random() * 420) * power;
      this.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 220 * power, r: Math.random() * 6, vr: (Math.random() - 0.5) * 12, s: 6 + Math.random() * 8, c: colors[i % colors.length], k: ["petal", "dot", "bit", "star"][i % 4], life: 1.7 + Math.random() * 1.3, g: 620, f: Math.random() * 6 });
    }
  },
  rain(n = 90) {
    if (REDUCED_MOTION) return;
    const c = ["#ee7f63", "#f2b84f", "#81b29a", "#8f86cf", "#e58fb1"];
    for (let i = 0; i < n; i++) this.add({ x: Math.random() * innerWidth, y: -20 - Math.random() * innerHeight * 0.7, vx: 0, vy: 90 + Math.random() * 120, r: Math.random() * 6, vr: (Math.random() - 0.5) * 6, s: 8 + Math.random() * 8, c: c[i % 5], k: i % 3 ? "petal" : "star", life: 5, g: 14, f: Math.random() * 6 });
  },
  hearts(x, y, n = 7) {
    if (REDUCED_MOTION) return;
    for (let i = 0; i < n; i++) this.add({ x: x + (Math.random() - 0.5) * 50, y, vx: (Math.random() - 0.5) * 80, vy: -110 - Math.random() * 120, r: (Math.random() - 0.5) * 0.6, vr: 0, s: 9 + Math.random() * 7, c: i % 2 ? "#ee7f63" : "#f2a0ad", k: "heart", life: 1.4, g: -10, f: Math.random() * 6 });
  },
  frame(now) {
    const S = Party, c = S.cx, dt = Math.min(0.04, (now - S.last) / 1000);
    S.last = now;
    c.clearRect(0, 0, innerWidth, innerHeight);
    S.list = S.list.filter((p) => (p.life -= dt) > 0 && p.y < innerHeight + 40);
    S.list.forEach((p) => {
      p.vy += p.g * dt;
      p.vx *= 1 - 1.3 * dt;
      p.vy *= 1 - 0.9 * dt;
      p.f += dt * 5;
      p.x += (p.vx + Math.sin(p.f) * 28) * dt;
      p.y += p.vy * dt;
      p.r += p.vr * dt;
      c.save();
      c.translate(p.x, p.y);
      c.rotate(p.r);
      c.globalAlpha = Math.min(1, p.life * 2);
      c.fillStyle = p.c;
      const s = p.s;
      c.beginPath();
      if (p.k === "petal") { c.scale(1, 0.4 + Math.abs(Math.sin(p.f)) * 0.6); c.moveTo(0, -s); c.quadraticCurveTo(s * 0.9, 0, 0, s); c.quadraticCurveTo(-s * 0.9, 0, 0, -s); }
      else if (p.k === "dot") c.arc(0, 0, s * 0.42, 0, 7);
      else if (p.k === "bit") { c.scale(1, Math.sin(p.f)); c.rect(-s * 0.5, -s * 0.3, s, s * 0.6); }
      else if (p.k === "heart") { c.moveTo(0, s * 0.8); c.bezierCurveTo(-s * 1.5, -s * 0.3, -s * 0.6, -s * 1.2, 0, -s * 0.4); c.bezierCurveTo(s * 0.6, -s * 1.2, s * 1.5, -s * 0.3, 0, s * 0.8); }
      else for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5, q = i % 2 ? s * 0.32 : s * 0.75; c.lineTo(Math.sin(a) * q, -Math.cos(a) * q); }
      c.fill();
      c.restore();
    });
    S.raf = S.list.length ? requestAnimationFrame(S.frame) : 0;
    if (!S.raf) c.clearRect(0, 0, innerWidth, innerHeight);
  },
};
