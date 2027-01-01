"use strict";
/* ------------------------------------------------------------------
   scenes.js - one acted-out demo per game category (24 of them).
   Canvas is 340 x 240, ground line at y = 196.
   Each scene: svg() draws the props, run(t, stage) moves them.
   Props lead and hands follow: a prop gets a path in scene coordinates
   and the rig is told to hold it there (lhw / rhw). Every scene ends in
   exactly the pose it starts from, so the loop never pops.
------------------------------------------------------------------- */
const G = 196;
const TAU = Math.PI * 2;
const hop = (p, h) => 4 * h * p * (1 - p);
const rect = (x, y, w, h, r, f, extra = "") => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${f}" ${extra}/>`;
const P = (name, inner) => `<g data-p="${name}">${inner}</g>`;
const ball = (r, c1, c2) => `<circle r="${r}" fill="${c1}"/><path d="M${-r},0 A${r},${r} 0 0 0 ${r},0 A${r},${r * 0.55} 0 0 1 ${-r},0Z" fill="${c2}" opacity=".55"/><ellipse cx="${-r * 0.35}" cy="${-r * 0.42}" rx="${r * 0.28}" ry="${r * 0.2}" fill="#fff" opacity=".7"/>`;
const cushion = (c, d) => `<path d="M-33,0 C-39,-6 -39,-18 -33,-22 H33 C39,-18 39,-6 33,0 C16,5 -16,5 -33,0Z" fill="${d}"/><ellipse cy="-20" rx="35" ry="9" fill="${c}"/><path d="M-25,-23 C-12,-27 8,-27 18,-25" stroke="#fff" stroke-width="2.4" opacity=".5" fill="none" stroke-linecap="round"/>`;
const bubble = (inner, dir = 1) => `<path d="M-30,-26 h60 a14,14 0 0 1 14,14 v18 a14,14 0 0 1 -14,14 ${dir > 0 ? "h-34 l-16,14 l2,-14 h-12" : "h-12 l2,14 l-16,-14 h-34"} a14,14 0 0 1 -14,-14 v-18 a14,14 0 0 1 14,-14Z" fill="#fff"/><g transform="translate(0,-3)">${inner}</g>`;
const txt = (s, size, fill = "#4a3f35", w = 800) => `<text text-anchor="middle" dominant-baseline="central" font-family="Rubik, sans-serif" font-weight="${w}" font-size="${size}" fill="${fill}">${s}</text>`;
const star = (r, f) => `<path d="${Array.from({ length: 10 }, (_, i) => { const a = (i * Math.PI) / 5 - Math.PI / 2, q = i % 2 ? r * 0.5 : r; return (i ? "L" : "M") + (Math.cos(a) * q).toFixed(1) + "," + (Math.sin(a) * q).toFixed(1); }).join("")}Z" fill="${f}" stroke="${f}" stroke-width="${r * 0.25}" stroke-linejoin="round"/>`;
const heart = (f) => `<path d="M0,9 C-16,-2 -11,-14 -4,-13 C-1,-12.500 0,-9 0,-8 C0,-9 1,-12.500 4,-13 C11,-14 16,-2 0,9Z" fill="${f}"/>`;
const numberDot = (n) => `<circle r="17" fill="#fff"/>${txt(n, 20, "#c65d42", 900)}`;
const puff = `<circle cx="-5" r="5" fill="#fff"/><circle cx="4" cy="-3" r="6" fill="#fff"/>`;
const gripDot = (name, skin = "tofi") => P(name, `<circle r="7.4" fill="${SKINS[skin].b}"/>`);

/* ---------- timing helpers ---------- */
const cyc = (t, d, n, ph = 0) => Math.sin((TAU * n * t) / d + ph); // n whole waves per loop of d seconds
const ramp = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
const ease = (t, a, b, e = "io") => EASE[e](ramp(t, a, b));
const gate = (t, a, b, f = 0.25) => EASE.io(clamp((t - a) / f, 0, 1)) * EASE.io(clamp((b - t) / f, 0, 1));
const pulse = (t, a, len) => (t > a && t < a + len ? Math.sin(((t - a) / len) * Math.PI) : 0);
const thud = (t, a, k = 0.14) => (t < a ? 0 : k * Math.exp(-(t - a) * 7) * Math.cos((t - a) * 20)); // a squash that rings out
const xy = (a, b, p) => [lerp(a[0], b[0], p), lerp(a[1], b[1], p)];
const mixHex = (a, b, p) => "#" + [1, 3, 5].map((i) => Math.round(lerp(parseInt(a.substr(i, 2), 16), parseInt(b.substr(i, 2), 16), p)).toString(16).padStart(2, "0")).join("");

const REST = { y: 0, rot: 0, lean: 0, hi: 0, sq: 0, lh: [-46, -26], rh: [46, -26], lf: [-15, 0], rf: [15, 0], look: [0, 0], smile: 0.8, open: 0, brow: 0, ears: 0, walk: 0 };
/* blends two poses; a hand held on a prop lets go gradually */
function blendPose(a, b, k) {
  if (k <= 0) return a;
  const o = Object.assign({}, a);
  for (const f in REST) {
    if (!(f in b)) continue;
    const u = f in a ? a[f] : REST[f], v = b[f];
    o[f] = Array.isArray(v) ? xy(u, v, k) : lerp(u, v, k);
  }
  if ("blink" in b || "blink" in a) o.blink = lerp(a.blink || 0, b.blink || 0, k) || null;
  for (const h of ["l", "r"]) {
    const w = h + "hw", kk = h + "hk", on = (q) => (q[w] ? (kk in q ? q[kk] : 1) : 0);
    if (!a[w] && !b[w]) continue;
    o[w] = a[w] && b[w] ? xy(a[w], b[w], k) : a[w] || b[w];
    o[kk] = lerp(on(a), on(b), k);
    o[h + "b"] = k < 0.35 ? !!a[h + "b"] : !!b[h + "b"];
  }
  return o;
}
const CHEER = { lh: [-46, -92], rh: [46, -92], open: 0.95, smile: 1, brow: 0, look: [0, -0.2] };
/* n happy hops between a and b, squashing on every landing, starting and ending in `base` */
function party(t, a, b, n, h, base, pose = CHEER) {
  base.y = base.y || 0;
  const k = gate(t, a, b, 0.2), q = ((t - a) / (b - a)) * n;
  if (k <= 0) return base;
  const f = q % 1, c = 4 * f * (1 - f);
  return blendPose(base, Object.assign({ y: h * c, sq: 0.13 * Math.pow(1 - c, 3) - 0.05 * c, lean: Math.sin(q * Math.PI) * 3 }, pose), k);
}
/* one hop from a to b (points [x, height]): crouch, fly, land. p runs 0..1 */
function leap(p, a, b, h) {
  const f = ramp(p, 0.26, 0.8), H = lerp(a[1], b[1], f) + hop(f, h), floor = f < 0.5 ? a[1] : b[1];
  return {
    x: lerp(a[0], b[0], f), ground: G - floor, y: Math.max(0, H - floor), air: Math.sin(f * Math.PI),
    sq: K(p, [[0, 0], [0.2, 0.16], [0.3, -0.13], [0.55, -0.03], [0.76, -0.08], [0.85, 0.17, "out"], [1, 0]]),
  };
}

/* a heavy chair whose back is as high as Tofi's shoulder, so a hand can really rest on it */
const heavyChair = () => `<ellipse cx="258" cy="196" rx="44" ry="6" fill="#3a2a20" opacity=".16"/><g stroke-linecap="round" fill="none"><path d="M238,160 V195 M284,160 V190" stroke="#8f5a33" stroke-width="9"/><path d="M226,120 V195 M294,160 V195" stroke="#b97a45" stroke-width="11"/></g>${rect(219, 151, 82, 14, 7, "#d99a5b")}${rect(219, 151, 82, 5, 2.5, "#efbd84")}${rect(219, 111, 14, 26, 7, "#d99a5b")}`;
/* Tofi on one leg: the other one is lifted well away from the body */
function oneLeg(s, { x, y = 0, k, lean = 0, up, a = 0, go1 = 0, b = 0, land = 0 }) {
  return s.rig("tofi", {
    x, y, s: k, lean, hi: up * 9, sq: land + 0.05 * go1 - b * 0.1,
    lh: xy([-54, -52 + a * 32], [-62, -48], up), rh: [54, -52 - a * 32], rhw: s.opts.hold ? [226, 112] : [203, 129], rhk: clamp(up, 0, 1),
    lf: [lerp(-15, -4, up), a > 0 ? -a * 11 : 0], rf: [lerp(15, 60, up), lerp(a < 0 ? a * 11 : 0, -27, up)], toe: up * -40,
    look: [a * 0.6 + up * 0.5, 0], open: 0.75 * go1 + up * 0.12, smile: 0.95, brow: up * 0.3, ears: up * 5,
  });
}
function holdAndLift(t, s) {
  const up = K(t, [[0, 0], [0.7, 0], [1.05, 1, "back"], [3.7, 1], [4, 0], [5.4, 0]]), k = 0.98;
  // the hand never leaves the chair
  const h = s.rig("tofi", { x: 132, s: k, lean: -up * 3, hi: up * 9, sq: thud(t, 4, 0.08), lh: xy([-50, -34], [-62, -48], up), rhw: [226, 112], rhk: 1, lf: [lerp(-15, -4, up), 0], rf: [lerp(15, 60, up), up * -27], toe: up * -40, look: [0.4 * up, 0], smile: 0.95, brow: up * 0.3, ears: up * 5, open: 0.1 });
  s.grip("hand", h.rh, k);
}
const SCENES = {
  /* ---------------- יער הקפיצות ---------------- */
  throw: {
    dur: 4.4,
    still: 1.5,
    svg(o) {
      const spots = o.arr === "circle" ? [[240, -8], [274, -8], [228, 5], [286, 5], [257, 10]] : o.arr === "square" ? [[236, -7], [274, -7], [236, 9], [274, 9]] : [[226, 2], [250, 2], [274, 2], [298, 2]];
      o.spots = spots;
      return spots.map((s, i) => P("cup" + i, `<g transform="translate(0,15)"><path d="M-9,0 L9,0 L12,-31 L-12,-31Z" fill="${["#e07a5f", "#f2b84f", "#6aa8a0", "#8f86cf", "#ee9a8b"][i % 5]}"/><ellipse cy="-31" rx="12" ry="3.600" fill="#fff" opacity=".75"/><path d="M-10,-14 H10" stroke="#fff" stroke-width="3" opacity=".5"/></g>`)).join("") + tofiMarkup() + P("ball", ball(14, "#ee7f63", "#b9482d")) + gripDot("g");
    },
    run(t, s) {
      const out = 1.1, hit = 1.55, home = 2.55, from = [158, 98], into = [214, 170], back = [138, 92];
      // the ball: wind up, throw, knock the cups, bounce back into a waiting hand
      let b, hand;
      if (t < out) b = K(t, [[0, [146, 142]], [0.3, [142, 118]], [0.72, [100, 72]], [0.94, [96, 72]], [out, from, "in"]]);
      else if (t < hit) b = arc((t - out) / (hit - out), from, into, 16);
      else if (t < home) b = arc((t - hit) / (home - hit), into, back, 52);
      else b = K(t, [[home, back], [home + 0.12, [138, 102], "out"], [home + 0.35, back], [3.8, back], [4.4, [146, 142]]]);
      if (t > out && t < home) hand = K(t, [[out, [154, 111]], [1.3, [148, 162], "out"], [1.8, [142, 150]], [2.3, [134, 108]], [home, [134, 105]]]);
      else hand = [b[0] - 4, b[1] + 13];
      const lean = K(t, [[0, 0], [0.7, -13], [0.94, -15], [out + 0.04, 13, "in"], [1.6, 9], [2.2, -5], [2.7, 0], [4.4, 0]]);
      let pose = {
        x: 84, s: 0.92, lean, hi: K(t, [[0, 0], [0.9, 5], [1.15, 0], [2.1, 0], [2.5, 6], [2.7, 0], [4.4, 0]]), sq: thud(t, 1.2, 0.08) + thud(t, home, 0.12),
        lh: K(t, [[0, [-46, -26]], [0.7, [-60, -56]], [0.94, [-60, -58]], [1.2, [-54, -30], "in"], [1.6, [-50, -40]], [2.4, [-46, -80]], [2.7, [-46, -26]], [4.4, [-46, -26]]]),
        rf: K(t, [[0, [15, 0]], [0.75, [20, -12]], [0.94, [22, -14]], [1.12, [24, 0], "in"], [1.7, [15, 0]], [4.4, [15, 0]]]),
        look: K(t, [[0, [0.8, 0.1]], [0.9, [1, 0.2]], [1.6, [1, 0.2]], [2.1, [1, -0.8]], [2.7, [0.6, -0.4]], [4.4, [0.8, 0.1]]]),
        brow: -0.5 * gate(t, 0.3, 1.1), open: gate(t, 1.2, 2.6) * 0.7, smile: 1, rhw: hand,
      };
      pose = party(t, 2.75, 3.95, 3, 16, pose);
      const y = t > home ? pose.y : 0;
      pose.rhw = [hand[0], hand[1] - y];
      pose.rhk = 1;
      const h = s.rig("tofi", pose);
      s.put("ball", b[0], b[1] - y, t < out ? K(t, [[0, 0], [out, -60]]) : t < home ? -60 + ((t - out) / (home - out)) * 420 : 360);
      s.grip("g", h.rh, 0.92);
      s.opts.spots.forEach(([x, y0], i) => {
        const p = ramp(t, hit + i * 0.05, hit + 0.62 + i * 0.05), q = ramp(t, 3.45 + i * 0.08, 3.9 + i * 0.08), d = i % 2 ? 1 : -1;
        const dx = [-14, 2, 2, 8, 0][i], turn = d * (i === 1 || i === 2 ? 270 : 90), up = 1 - EASE.back(q), lie = EASE.out(p) * up;
        const wob = q >= 1 ? thud(t, 3.9 + i * 0.08, 5) * ramp(4.4, t, t + 0.1) : 0;
        s.put("cup" + i, x + dx * lie, G + y0 - 15 + Math.min(1, lie) * 4 - hop(p, 34 + i * 9) - hop(q, 20), turn * lie + wob, 1, 1);
      });
    },
  },
  jump: {
    dur: 4.8,
    still: 0.66,
    svg: () => P("c0", cushion("#81b29a", "#5f9280")) + P("c1", cushion("#f2b84f", "#cf9330")) + P("c2", cushion("#ee8f7a", "#c96a50")) + P("p0", puff) + P("p1", puff) + tofiMarkup(),
    run(t, s) {
      const xs = [76, 173, 270], seg = 1.2, n = clamp(Math.floor(t / seg), 0, 3), p = (t - n * seg) / seg;
      const order = [0, 1, 2, 1, 0], ia = order[n], ib = order[n + 1], dir = ib > ia ? 1 : -1, next = order[(n + 1) % 4 + 1] > ib ? 1 : -1;
      const f = ramp(p, 0.3, 0.8), air = f > 0 && f < 1, fly = Math.sin(f * Math.PI);
      const press = [1, 1, 1];
      press[ia] = K(p, [[0, 0.86], [0.1, 0.9], [0.25, 0.68], [0.33, 1.16], [0.45, 0.94], [0.56, 1]]);
      if (p > 0.8) press[ib] = K(p, [[0.8, 1], [0.86, 0.6, "out"], [0.94, 0.96], [1, 0.86]]);
      const top = (i) => G + 5 - 18 * press[i], ground = f < 1 ? lerp(top(ia), top(ib), f) : top(ib);
      const sq = K(p, [[0, 0.04], [0.1, 0], [0.24, 0.24], [0.33, -0.18], [0.52, -0.03], [0.76, -0.12], [0.86, 0.26, "out"], [0.95, -0.03], [1, 0.04]]);
      const x = lerp(xs[ia], xs[ib], f), near = Math.min(...xs.map((c) => Math.abs(x - c))), on = ramp(near, 40, 34);
      const face = lerp(dir, next, ease(p, 0.88, 1));
      s.rig("tofi", {
        x, ground, y: hop(f, 60), s: 0.8, sq, rot: dir * (f - 0.5) * 18 * fly, shy: (1 - on) * (G - ground), shade: Math.abs(on * 2 - 1),
        lf: [-15 - fly * 4, -fly * 14], rf: [15 + fly * 4, -fly * 14],
        lh: K(p, [[0, [-46, -26]], [0.22, [-50, -12]], [0.42, [-52, -92]], [0.7, [-60, -70]], [0.86, [-54, -34], "out"], [1, [-46, -26]]]),
        rh: K(p, [[0, [46, -26]], [0.22, [50, -12]], [0.42, [52, -92]], [0.7, [60, -70]], [0.86, [54, -34], "out"], [1, [46, -26]]]),
        look: [face * 0.9, lerp(0.35, -0.4, fly)], open: K(p, [[0, 0], [0.24, 0], [0.36, 1], [0.8, 0.9], [1, 0]]), smile: 1, blink: air ? 0 : K(p, [[0, 0], [0.8, 0], [0.86, 0.7], [0.94, 0], [1, 0]]) || null,
      });
      xs.forEach((c, i) => s.put("c" + i, c, G + 5, 0, [1 + (1 - press[i]) * 0.3, press[i]]));
      const q = ramp(p, 0.8, 0.995);
      [-1, 1].forEach((d, i) => s.put("p" + i, xs[ib] + d * (34 + q * 14), G - 8 - q * 8, 0, 0.4 + q * 0.7, q > 0 ? (1 - q) * 0.8 : 0));
    },
  },
  balance: {
    dur: 5,
    still: 1.8,
    svg: () => P("line", `<path d="M-100,0 H100" stroke="#fff" stroke-width="9" stroke-linecap="round" opacity=".8"/>`) + [1, 2, 3].map((n) => P("n" + n, numberDot(n))).join("") + tofiMarkup(),
    run(t, s) {
      const up = K(t, [[0, 0], [0.3, 0], [0.7, 1, "back"], [3.35, 1], [3.55, 0, "in"], [5, 0]]);
      const oops = gate(t, 2.35, 3.4, 0.3), wild = oops * Math.sin((t - 2.35) * 11); // nearly topples just before the end
      const w = up * (cyc(t, 5, 4) * 4 + cyc(t, 5, 7) * 2) + wild * 12;
      s.put("line", 170, G);
      s.rig("tofi", party(t, 3.65, 4.75, 2, 24, {
        x: 170, s: 0.95, hi: up * 11, lean: w, sq: 0.12 * pulse(t, 0.1, 0.4) + thud(t, 3.5, 0.12),
        lf: [lerp(-15, -3, up), 0], rf: [lerp(15, 54, up), up * -27 - w * 0.5], toe: up * -58,
        lh: [lerp(-46, -66, up), lerp(-26, -54, up) + wild * 24], rh: [lerp(46, 66, up), lerp(-26, -62, up) - wild * 24],
        look: [w * 0.05, up * 0.25], brow: up * 0.35 + oops * 0.6, smile: lerp(0.8, 0.45, up) - oops * 0.5, open: oops * 0.55, ears: oops * 14,
      }));
      [1, 2, 3].forEach((n) => {
        const k = EASE.back(ramp(t, n * 0.8, n * 0.8 + 0.3)) * (1 - ease(t, 4.4, 4.7));
        s.put("n" + n, 170 + (n - 2) * 60, 62 - (n === 2 ? 26 : 0), 0, k, k);
      });
    },
  },
  /* one leg by a heavy chair. opts.hold: the hand rests on the chair back, otherwise it only stays close to it.
     The scarf is tied as a tail when stage.tied becomes true */
  flamingo: {
    dur: 5.2,
    still: 2.6, stop: 1.55, go: 4.1,
    svg: () => {
      const note = (c) => `<path d="M-5,9 V-13 L11,-17 V5" fill="none" stroke="${c}" stroke-width="4" stroke-linejoin="round"/><ellipse cx="-9" cy="10" rx="6" ry="4.600" fill="${c}"/><ellipse cx="7" cy="6" rx="6" ry="4.600" fill="${c}"/>`;
      return heavyChair() + ["#ffffff", "#fff3d0", "#ffffff"].map((c, i) => P("m" + i, note(c))).join("") +
        P("tail", `<path data-p="tailA" fill="none" stroke="#e57386" stroke-width="15"/><path data-p="tailB" fill="none" stroke="#ffe0a3" stroke-width="15" stroke-dasharray="5 11" stroke-dashoffset="-7"/>`) + tofiMarkup() +
        P("band", `<path d="M-39,-19 C-24,-8 24,-8 39,-19" fill="none" stroke="#e57386" stroke-width="11"/><path d="M-39,-19 C-24,-8 24,-8 39,-19" fill="none" stroke="#ffe0a3" stroke-width="11" stroke-dasharray="5 11" stroke-dashoffset="-7"/>`) + gripDot("hand");
    },
    run(t, s) {
      const stop = 1.55, up = K(t, [[0, 0], [stop, 0], [stop + 0.28, 1, "back"], [4.1, 1], [4.4, 0], [5.2, 0]]);
      const go1 = t < stop ? 1 - ramp(t, stop - 0.12, stop) : t > 4.4 ? ramp(t, 4.4, 4.6) : 0, q = t < stop ? t : t - 5.2;
      const a = Math.sin(q * Math.PI * 2.4) * go1, b = Math.abs(Math.sin(q * Math.PI * 2.4)) * go1;
      const x = 132 + a * 18, y = b * 12, lean = a * 11 - up * 3, k = 0.98;
      const h = oneLeg(s, { x, y, k, lean, up, a, go1, b, land: thud(t, stop + 0.05, 0.1) * (t < 4.2 ? 1 : 0) });
      // tied with one small hop of the knot
      s.knot = clamp((s.knot || 0) + (s.tied ? 1 : -1) * (s.dt || 0.016) * 4, 0, 1);
      const w = EASE.out(s.knot), hip = G - y - 8 * k - up * 9 * k, f = -a * 14 - 4;
      s.put("band", x, hip, lean, k, w); s.put("tail", x, hip, lean, k * lerp(0.5, 1, w), w);
      const d = `M-32,-10 C-46,${-9 + f * 0.4} -52,${6 + f * 0.6} ${-74 + f * 0.3},${2 + f}`;
      s.attr("tailA", "d", d); s.attr("tailB", "d", d);
      s.grip("hand", h.rh, k);
      // the notes float while the music plays, and hang still in the air when it stops
      const m = t < stop ? t : t < 4.4 ? stop : t - 4.4 + stop;
      [[62, 74], [106, 34], [196, 40]].forEach(([mx, my], i) => s.put("m" + i, mx + Math.sin(m * 4 + i * 2) * 7, my - Math.sin(m * 5 + i * 1.7) * 9, Math.sin(m * 6 + i) * 12, 1.05, 1 - 0.55 * up));
    },
  },
  /* the other games of the same skill: always holding the chair, as their steps and safety line ask */
  supported: {
    dur: 5.4,
    still: 2.4,
    svg: () => heavyChair() + tofiMarkup() + gripDot("hand"),
    run: holdAndLift,
  },
  stork: {
    dur: 5.4,
    still: 2.4,
    // a towel rolled into a nest around the feet, with sock eggs on its edge
    svg: () => heavyChair() + `<path d="M74,199 A58,13 0 0 1 190,199" fill="none" stroke="#5fb0b4" stroke-width="12" stroke-linecap="round"/>` + tofiMarkup() +
      `<path d="M74,199 A58,14 0 0 0 190,199" fill="none" stroke="#4f9a9a" stroke-width="13" stroke-linecap="round"/><path d="M74,197 A58,14 0 0 0 190,197" fill="none" stroke="#8cc9c9" stroke-width="10" stroke-linecap="round" stroke-dasharray="12 5"/>` +
      [[88, 203, "#8a74cf"], [108, 209, "#e07a5f"]].map(([x, y, c]) => `<g transform="translate(${x},${y})"><circle r="9" fill="${c}"/><path d="M-6,-4 q6,-5 12,0 M-5,2 q5,-4 10,0" stroke="#fff" stroke-width="1.800" fill="none" opacity=".7"/></g>`).join("") + gripDot("hand"),
    run: holdAndLift,
  },
  ostrich: {
    dur: 5.4,
    still: 2.4,
    svg: () => heavyChair() + [[252, "#e07a5f"], [268, "#8a74cf"], [284, "#4fa560"]].map(([x, c]) => `<path d="M${x - 7},151 v-9 q0,-5 6,-5 h3 q6,0 6,5 v9Z" fill="${c}"/><path d="M${x - 5},141 h10" stroke="#fff" stroke-width="2" opacity=".6"/>`).join("") + tofiMarkup() + gripDot("hand"),
    run: holdAndLift,
  },
  climb: {
    dur: 6.2,
    still: 3.2,
    svg: () => rect(150, 168, 172, 30, 6, "#d99a5b") + rect(196, 140, 126, 30, 6, "#e6ae6d") + rect(242, 112, 80, 30, 6, "#f0c488") + `<g opacity=".4">${rect(155, 171, 162, 4, 2, "#fff")}${rect(201, 143, 116, 4, 2, "#fff")}${rect(247, 115, 70, 4, 2, "#fff")}</g>` + P("flag", `<path d="M0,0 V-58" stroke="#8a5a34" stroke-width="4" stroke-linecap="round"/><path data-p="cloth" d="" fill="#e07a5f"/>`) + tofiMarkup(),
    run(t, s) {
      const st = [[122, 0], [173, 28], [219, 56], [267, 84]], up = 0.85, U = 0.6, down = 4.35, D = 0.42;
      let m;
      if (t < up) m = { x: lerp(62, 122, ease(t, 0, 0.8)), ground: G, y: 0, sq: 0, air: 0 };
      else if (t < up + 3 * U) { const i = Math.min(2, Math.floor((t - up) / U)); m = leap((t - up) / U - i, st[i], st[i + 1], 26); }
      else if (t < down) m = { x: 267, ground: G - 84, y: 0, sq: 0, air: 0 };
      else if (t < down + 3 * D) { const i = Math.min(2, Math.floor((t - down) / D)); m = leap((t - down) / D - i, st[3 - i], st[2 - i], 20); }
      else m = { x: lerp(122, 62, ease(t, down + 3 * D, 6.15)), ground: G, y: 0, sq: 0, air: 0 };
      const dir = K(t, [[0, 1], [4, 1], [4.3, -1], [5.95, -1], [6.2, 1]]);
      s.rig("tofi", party(t, 2.7, 4.1, 3, 13, {
        x: m.x, ground: m.ground, y: m.y, sq: m.sq, s: 0.74, walk: 1 - m.air, lean: dir * m.air * 7,
        lh: xy([-46, -28], [-54, -76], m.air), rh: xy([46, -28], [54, -76], m.air),
        lf: xy([-15, 0], [-15 - dir * 4, -5 - (dir > 0 ? 0 : 9)], m.air), rf: xy([15, 0], [15 - dir * 4, -5 - (dir > 0 ? 9 : 0)], m.air),
        look: [dir * 0.8, t < 2.7 ? -0.45 * ramp(t, 0, 0.2) : t > 4.3 ? 0.45 * (1 - ramp(t, 5.8, 6.1)) : 0], open: m.air * 0.6, smile: 1,
      }));
      // reaching the top sends the flag up the pole
      s.put("flag", 298, 114);
      const f = cyc(t, 6.2, 7) * 4, h = -30 - 26 * (K(t, [[0, 0], [2.6, 0], [3, 1, "back"], [5.1, 1], [5.9, 0], [6.2, 0]]));
      s.attr("cloth", "d", `M0,${h} C9,${h - 6 + f} 16,${h + 6 + f} 27,${h + 1 + f} L27,${h + 21 + f} C16,${h + 26 + f} 9,${h + 14 + f} 0,${h + 20}Z`);
    },
  },
  catch: {
    dur: 3.6,
    still: 0.9,
    svg: () => tofiMarkup() + P("balloon", `<path data-p="tail" d="" stroke="#b9482d" stroke-width="2" fill="none" opacity=".6"/><path d="M0,-32 C22,-32 28,-12 22,4 C17,17 7,25 0,27 C-7,25 -17,17 -22,4 C-28,-12 -22,-32 0,-32Z" fill="#ee7f63"/><path d="M-5,30 L5,30 L0,23Z" fill="#c65d42"/><ellipse cx="-9" cy="-15" rx="5" ry="9" fill="#fff" opacity=".6" transform="rotate(24 -9 -15)"/>`),
    run(t, s) {
      const D = 3.6, c = Math.cos((TAU * t) / D), p = (t % 1.8) / 1.8, hit = Math.max(0, 1 - Math.min(p, 1 - p) / 0.07);
      const bx = 170 + 76 * c, by = 96 - 50 * Math.sin(p * Math.PI), x = 170 + 26 * Math.cos((TAU * t) / D + 0.1);
      // each hand: drop, swing up, tap, follow through
      const swat = (off, sgn) => {
        const u = ((t + off + 1.8) % 3.6) - 1.8;
        return K(u, [[-1.8, [54 * sgn, -48]], [-0.6, [54 * sgn, -52]], [-0.2, [54 * sgn, -36]], [0, [60 * sgn, -80], "in"], [0.16, [56 * sgn, -100], "out"], [0.7, [52 * sgn, -70]], [1.8, [54 * sgn, -48]]]);
      };
      const crouch = pulse(p, 0.8, 0.18);
      s.rig("tofi", { x, s: 0.8, y: hop(ramp(p < 0.5 ? p + 1 : p, 0.96, 1.14), 14), sq: crouch * 0.13 - hit * 0.08, walk: 1, lean: c * 5, rh: swat(0, 1), lh: swat(1.8, -1), look: [clamp((bx - x) / 60, -1, 1), clamp((by - 110) / 40, -1, 1)], open: 0.35 + hit * 0.6, smile: 1, brow: crouch * 0.4 });
      s.put("balloon", bx, by, cyc(t, D, 1, Math.PI) * 14, [1 + hit * 0.16, 1 - hit * 0.18]);
      const k = cyc(t, D, 1) * 5;
      s.attr("tail", "d", `M0,28 q${4 + k},9 ${-1 + k},17 q-5,8 ${1 + k},15`);
    },
  },

  /* ---------------- פינת האמנות ---------------- */
  draw: {
    dur: 6,
    still: 4.7,
    svg: () => `<path d="M196,146 L184,198 M294,146 L306,198" stroke="#8a5a34" stroke-width="7" stroke-linecap="round"/><g transform="rotate(-1.500 245 90)">${rect(170, 34, 150, 122, 8, "#8a5a34")}${rect(178, 42, 134, 106, 4, "#fffdf6")}</g>` + `<circle data-p="sun" cx="284" cy="78" r="13" fill="none" stroke="#f2b84f" stroke-width="7" stroke-linecap="round" pathLength="100" stroke-dasharray="100"/><path data-p="hill" d="M188,134 C204,102 224,104 240,130 C252,114 274,112 300,134" fill="none" stroke="#5c9a7c" stroke-width="7" stroke-linecap="round" pathLength="100" stroke-dasharray="100"/><path data-p="hrt" d="M213,94 C190,79 197,60 206,61 C211,62 213,67 213,69 C213,67 215,62 220,61 C229,60 236,79 213,94Z" fill="none" stroke="#e07a5f" stroke-width="6" stroke-linejoin="round" stroke-linecap="round" pathLength="100" stroke-dasharray="100"/>` + tofiMarkup() + P("cray", `<g transform="rotate(38) translate(0,13)"><rect x="-5" y="-2" width="10" height="40" rx="3" data-p="cbody" fill="#e07a5f"/><path data-p="ctip" d="M-5,-1 L0,-13 L5,-1Z" fill="#c65d42"/></g>`) + gripDot("g"),
    run(t, s) {
      const a = ease(t, 0.35, 1.75), b = ease(t, 2.1, 3.05), c = ease(t, 3.4, 4.2), fade = 1 - ease(t, 5.45, 5.8);
      [["hill", a], ["sun", b], ["hrt", c]].forEach(([n, v]) => { s.attr(n, "stroke-dashoffset", (100 - v * 100).toFixed(1)); s.attr(n, "opacity", v > 0 ? fade.toFixed(2) : 0); });
      const hill = s.along("hill", a), sun = s.along("sun", b), hrt = s.along("hrt", c), start = s.along("hill", 0);
      // the crayon leads, the body walks along with it
      let tip = t < 1.75 || t > 5.5 ? (t > 5.5 ? start : hill) : t < 2.1 ? xy(hill, sun, ease(t, 1.75, 2.1)) : t < 3.05 ? sun : t < 3.4 ? xy(sun, hrt, ease(t, 3.05, 3.4)) : hrt;
      const work = 1 - gate(t, 4.25, 5.95, 0.4), proud = [158, 82];
      let bx = tip[0] - 70;
      if (work < 1) { const e = t < 5 ? hrt : start; bx = lerp(98, e[0] - 70, work); tip = xy(proud, e, work); }
      const lift = pulse(t, 0, 0.35) + pulse(t, 1.75, 0.35) + pulse(t, 3.05, 0.35);
      tip = [tip[0] - lift * 5, tip[1] - lift * 4];
      const high = ramp(tip[1], 100, 70) * work;
      const pose = party(t, 4.4, 5.4, 2, 15, { x: bx, s: 0.9, walk: 1, hi: high * 11, lean: 4 * work, lh: [-48, -32], look: [lerp(0.7, 1, work), clamp((tip[1] - 118) / 40, -1, 0.6)], smile: 0.6, brow: -0.2 * work, open: 0 });
      const y = pose.y, hand = [tip[0] - 22, tip[1] + 28 - y];
      const h = s.rig("tofi", Object.assign(pose, { rhw: hand, rhk: 1 }));
      const col = t < 1.95 || t > 5.75 ? ["#81b29a", "#5c9a7c"] : t < 3.25 ? ["#f2b84f", "#d9922c"] : ["#e07a5f", "#c65d42"];
      s.attr("cbody", "fill", col[0]); s.attr("ctip", "fill", col[1]);
      s.put("cray", h.rh[0] + 22, h.rh[1] - 28);
      s.grip("g", h.rh, 0.9);
    },
  },
  cut: {
    dur: 4.8,
    still: 1.6,
    svg() {
      const wave = Array.from({ length: 31 }, (_, i) => `${150 + i * 5},${(102 + 5 * Math.sin((TAU * i) / 10)).toFixed(1)}`);
      return `<path d="M-60,44 Q170,60 400,44" stroke="#8a5a34" stroke-width="3" fill="none" opacity=".7"/>` +
        `<g data-p="p2"><path d="M${wave.join(" L")} L300,148 H150Z" fill="#ffc470"/><path d="M164,130 H286" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".7"/></g>` +
        `<path d="M${wave.join(" L")} L300,56 H150Z" fill="#ffd9a0"/><circle cx="180" cy="77" r="6.500" fill="#ee7f63"/><circle cx="225" cy="75" r="6.500" fill="#6aa8a0"/><circle cx="270" cy="77" r="6.500" fill="#8f86cf"/>` +
        [172, 278].map((x) => rect(x - 4, 45, 8, 20, 3, "#c98f5a")).join("") + `<path data-p="dash" stroke="#c65d42" stroke-width="3" stroke-dasharray="6 7" fill="none" stroke-linecap="round"/>` + tofiMarkup() +
        P("sc", `<g data-p="s1"><path d="M-3,-3 L38,-4 L42,0 L-3,3Z" fill="#cfd8dc"/><circle cx="-12" cy="8" r="8" fill="none" stroke="#e07a5f" stroke-width="5"/></g><g data-p="s2"><path d="M-3,3 L38,4 L42,0 L-3,-3Z" fill="#b0bec5"/><circle cx="-12" cy="-8" r="8" fill="none" stroke="#c65d42" stroke-width="5"/></g><circle r="3" fill="#78909c"/>`) + gripDot("g");
    },
    run(t, s) {
      const wy = (x) => 102 + 5 * Math.sin((TAU * (x - 150)) / 50);
      const p = K(t, [[0, 0], [0.4, 0], [2.6, 1, "lin"], [3.9, 1], [4.65, 0], [4.8, 0]]), cutting = gate(t, 0.35, 2.65, 0.1);
      const cx = lerp(148, 298, p), cy = t < 2.7 ? wy(clamp(cx, 150, 300)) : 102;
      // lower half: opens behind the scissors, then drops and flutters
      const fall = ramp(t, 2.62, 3.05), gone = t > 3.75 && t < 4.75, k = t < 2.7 ? p : 1;
      if (gone) { const e = ease(t, 4.3, 4.7, "back"); s.attr("p2", "transform", `translate(225,124) scale(${Math.max(0.01, e).toFixed(3)}) translate(-225,-124)`); }
      else s.attr("p2", "transform", t < 0.4 || t > 4 ? "" : `translate(0,${(EASE.bounce(fall) * 48).toFixed(1)}) rotate(${(-6 * k * (1 - fall) + Math.sin(fall * Math.PI * 2) * 5).toFixed(2)} ${cx.toFixed(1)} ${cy.toFixed(1)})`);
      s.attr("p2", "opacity", gone ? (t < 4.1 ? 1 - ramp(t, 3.75, 3.95) : ramp(t, 4.3, 4.45)).toFixed(2) : 1);
      if (gone && t < 4.1) s.attr("p2", "transform", "translate(0,48)");
      const from = t > 2.7 ? (t > 4.45 ? 150 : 300) : clamp(cx + 6, 150, 300);
      let d = "M300,102";
      for (let x = 295; x > from; x -= 5) d += ` L${x},${wy(x).toFixed(1)}`;
      s.attr("dash", "d", d); s.attr("dash", "opacity", t > 4.4 ? ramp(t, 4.45, 4.7) : 1);
      const snip = Math.abs(Math.sin(t * 11)) * (0.25 + 0.75 * cutting), o = lerp(9, 17, cutting) * (t > 4.6 || t < 0.1 ? 0.5 : 1) * snip * ramp(4.8, t, t + 0.12) * ramp(t, 0, 0.1);
      s.put("s1", 0, 0, -o - 2); s.put("s2", 0, 0, o + 2);
      const sx = cx - 14, pose = party(t, 2.85, 3.85, 2, 16, { x: sx - 48, s: 0.9, walk: 1, hi: 4 + cutting * 2, lean: 4, lh: [-50, -34], look: [1, -0.5], smile: 0.5, brow: -0.25 * cutting, open: cutting * 0.12 * snip });
      const h = s.rig("tofi", Object.assign(pose, { rhw: [sx - 12, cy + 4 - pose.y], rhk: 1 }));
      s.put("sc", h.rh[0] + 12, h.rh[1] - 4, lerp(0, -20, gate(t, 2.85, 3.85)));
      s.grip("g", h.rh, 0.8);
    },
  },
  build: {
    dur: 5.6,
    still: 3.2,
    svg: () => ["#ee7f63", "#f2b84f", "#6aa8a0", "#8f86cf"].map((c, i) => P("b" + i, rect(-17, -16, 34, 32, 7, c) + rect(-12, -12, 24, 6, 3, "#fff", 'opacity=".35"'))).join("") + tofiMarkup() + gripDot("g1") + gripDot("g2"),
    run(t, s) {
      const seg = 1.05, tx = 266, pile = [null, [55, G - 48], [74, G - 16], [37, G - 16]], crash = 3.62;
      const fell = [null, [228, G - 16, -90], [303, G - 16, 90], [262, G - 48, 270]], tower = (i) => [tx, G - 16 - 32 * i];
      const n = Math.min(3, Math.floor(t / seg) + 1), p = t < 3 * seg ? (t % seg) / seg : 1;
      let x, held = null, hk = 0;
      if (t < 3 * seg) {
        const stop = pile[n][0] + 45, after = n < 3 ? pile[n + 1][0] + 45 : 186;
        x = K(p, [[0, stop], [0.16, stop], [0.62, 214], [0.76, 214], [1, after]]);
        hk = K(p, [[0, 1], [0.74, 1], [0.86, 0], [1, n < 3 ? 1 : 0]]);
      } else { x = K(t, [[3.15, 186], [5, 186], [5.55, 100], [5.6, 100]]); hk = ease(t, 5.2, 5.6); }
      s.put("b0", tx, G - 16, 0, [1 + thud(t, crash, 0.05), 1]);
      for (let i = 1; i < 4; i++) {
        const mine = i === n && t < 3 * seg, T = tower(i), q = ramp(t, crash + 0.05 + (3 - i) * 0.05, crash + 0.7 + (3 - i) * 0.05), r = ramp(t, 4.7 + (3 - i) * 0.12, 5.25 + (3 - i) * 0.12);
        let pos = pile[i], rot = 0, sc = 1;
        if (mine) {
          const c = ramp(p, 0.14, 0.64), over = G - 0.8 * 113 - 26; // carried overhead, above the sprout
          pos = [K(p, [[0, pile[i][0]], [0.14, pile[i][0]], [0.64, tx]]), K(p, [[0, pile[i][1]], [0.1, pile[i][1]], [0.3, over, "out"], [0.46, over], [0.64, T[1] - 8], [0.7, T[1], "in"]])];
          rot = Math.sin(c * Math.PI * 2) * 7;
          const e = 0.16 * pulse(p, 0.7, 0.16); sc = [1 + e, 1 - e];
          held = pos;
        } else if (i < n || t >= 3 * seg) {
          const e = EASE.io(q), sway = t < crash ? cyc(t, seg, 1) * (i - 0.5) * 0.7 * ramp(t, i * seg, i * seg + 0.3) : 0;
          pos = [lerp(T[0], fell[i][0], EASE.out(q)) + sway + ease(t, crash - 0.35, crash) * (1 - q) * (i - 1) * 4, lerp(T[1], fell[i][1], EASE.bounce(q)) - hop(q, i === 3 ? 0 : 10)];
          rot = fell[i][2] * e;
          if (r > 0) { pos = arc(EASE.io(r), fell[i], pile[i], 150 - i * 10); rot = fell[i][2] * (1 - EASE.io(r)); }
        }
        s.put("b" + i, pos[0], pos[1], rot, sc);
      }
      const near = n < 3 && p > 0.86 && held ? pile[n + 1] : held || pile[1], u = (near[0] - x) / 48;
      const grab = { rhw: [near[0] + lerp(17, -15, ramp(u, 0, 1)), near[1] + 9], lhw: [near[0] - 17, near[1] + 9], rhk: hk * ramp(u, -0.95, 0), lhk: hk * ramp(u, 0.95, 0) };
      const reach = held && p < 0.86 ? ramp(G - held[1], 50, 110) : 0, shock = gate(t, crash, 4.75, 0.18), jump = ramp(t, 3.25, crash);
      let pose = Object.assign({ x, s: 0.8, walk: 1, hi: reach * 12 * hk, look: held ? [clamp(u, -1, 1), clamp((held[1] - 130) / 50, -0.9, 0.6)] : [K(t, [[3.15, 1], [5, 1], [5.6, -0.94]]), K(t, [[3.15, 0], [3.7, 0.2], [4.7, 0.2], [5, -0.8], [5.6, 0.36]])], smile: 0.9, open: 0.1, y: hop(jump, 26), sq: 0.12 * pulse(t, 3.1, 0.2) + thud(t, crash, 0.16) }, grab);
      if (jump > 0) pose = blendPose(pose, { lh: CHEER.lh, rh: CHEER.rh, open: 0.9 }, gate(t, 3.2, crash + 0.05, 0.15));
      // his own victory jump brings the tower down
      pose = blendPose(pose, { lh: [-44, -84], rh: [44, -84], open: 0.7, smile: t < 4.2 ? 0 : lerp(0, 1, ramp(t, 4.2, 4.4)), brow: 1 - ramp(t, 4.2, 4.4), ears: 20, look: [1, 0.3], lean: -7 }, shock);
      const h = s.rig("tofi", pose);
      s.put("g1", h.lh[0], h.lh[1], 0, 0.8, hk * ramp(u, 0.95, 0)); s.put("g2", h.rh[0], h.rh[1], 0, 0.8, hk * ramp(u, -0.95, 0));
    },
  },
  thread: {
    dur: 5.2,
    still: 3.4,
    svg: () => `<path d="M308,198 V104" stroke="#a87342" stroke-width="8" stroke-linecap="round"/><circle cx="308" cy="100" r="8" fill="#d99a5b"/><path stroke="#8a5a34" stroke-width="4" fill="none" stroke-linecap="round" data-p="str"/>` + ["#ee7f63", "#f2b84f", "#6aa8a0", "#8f86cf", "#ee9a8b"].map((c, i) => P("d" + i, ball(13, c, "#3a2a20") + `<circle r="4" fill="#3a2a20" opacity=".35"/>`)).join("") + `<path d="M126,174 H182 C182,190 172,198 154,198 C136,198 126,190 126,174Z" fill="#7fb5c9"/><path d="M124,174 H184" stroke="#a9d3e0" stroke-width="6" stroke-linecap="round"/>` + tofiMarkup() + gripDot("g1") + gripDot("g2"),
    run(t, s) {
      const seg = 0.72, win = gate(t, 3.75, 4.5, 0.15), base = { x: 78, s: 0.9, lean: 2, look: [1, 0.35], smile: 0.6 };
      const pose = party(t, 3.7, 4.55, 2, 13, base), y = pose.y;
      // the string is computed here, so beads can ride it while it bounces
      const slack = win * Math.sin((t - 3.7) * 14) * 6, A = [124, 128 - y], B = [306, 100], C = [164, 164 - win * 10 + slack], D = [252, 162 - win * 10 + slack];
      const on = (q) => { const r = 1 - q, a = r * r * r, b = 3 * r * r * q, c = 3 * r * q * q, d = q * q * q; return [a * A[0] + b * C[0] + c * D[0] + d * B[0], a * A[1] + b * C[1] + c * D[1] + d * B[1]]; };
      s.attr("str", "d", `M${A} C${C} ${D} ${B}`);
      const bowl = [[166, 171], [142, 171], [154, 167], [148, 175], [161, 175]];
      let bead = null;
      for (let i = 0; i < 5; i++) {
        const u = (t - i * seg) / seg, end = 0.86 - i * 0.145, r = ramp(t, 4.5 + (4 - i) * 0.05, 4.95 + (4 - i) * 0.05);
        let q = bowl[i], spin = 0;
        if (r > 0) { q = r < 0.6 ? on(lerp(end, 0.06, EASE.in(r / 0.6))) : arc((r - 0.6) / 0.4, on(0.06), bowl[i], 6); spin = (1 - r) * 720; }
        else if (u > 1.25 + 0.4) { q = on(end); spin = 720; }
        else if (u > 0.42) { const v = ramp(u, 0.42, 1.35); q = on(lerp(0.0, end, EASE.back(v) > 1 ? 2 - EASE.back(v) : EASE.back(v))); spin = v * 720; }
        else if (u > 0.08) { const v = EASE.io(ramp(u, 0.08, 0.42)); q = arc(v, bowl[i], A, 8); bead = q; }
        s.put("d" + i, q[0], q[1], spin);
      }
      const m = t < 5 * seg ? (t % seg) / seg : 1, k = Math.min(4, Math.floor(t / seg)), nb = bowl[Math.min(4, k + 1)];
      const pinch = [A[0] + 4, A[1] + 10];
      let hand = bead ? [bead[0] - 2, bead[1] + 6] : t < 5 * seg ? (m <= 0.08 ? [bowl[k][0] - 2, bowl[k][1] + 6 ] : K(m, [[0.42, [A[0] - 2, A[1] + 6]], [0.56, [A[0] + 12, A[1] + 16], "out"], [1, k < 4 ? [nb[0] - 2, nb[1] + 6] : pinch]])) : K(t, [[3.6, pinch], [4.6, pinch], [5.2, [bowl[0][0] - 2, bowl[0][1] + 6]]]);
      pose.rhw = hand; if (!win) pose.rhk = 1;
      const h = s.rig("tofi", Object.assign(pose, { lhw: [A[0] - 3, A[1] + 2], lhk: 1, lb: true }));
      s.grip("g1", h.lh, 0.75);
      s.put("g2", h.rh[0], Math.min(h.rh[1], 300), 0, 0.9, bead ? 1 : 0);
    },
  },
  squish: {
    dur: 3.4,
    still: 0.68,
    svg: () => tofiMarkup() + rect(74, 176, 13, 22, 3, "#a87342") + rect(253, 176, 13, 22, 3, "#a87342") + rect(58, 156, 224, 24, 8, "#d9a56c") + rect(58, 172, 224, 10, 5, "#c08650") + P("dough", `<path d="M-42,0 C-54,-18 -34,-36 0,-36 C34,-36 54,-18 42,0Z" fill="#f28d86"/><path d="M-26,-26 C-14,-32 4,-32 14,-29" stroke="#fff" stroke-width="5" opacity=".5" stroke-linecap="round" fill="none"/><path data-p="grin" stroke="#b9504b" stroke-width="3.500" fill="none" stroke-linecap="round"/><circle data-p="e1" cx="-13" cy="-19" r="3" fill="#b9504b"/><circle data-p="e2" cx="13" cy="-19" r="3" fill="#b9504b"/>`) + [0, 1, 2, 3].map((i) => P("bit" + i, `<circle r="${4 - (i % 2)}" fill="#f28d86"/>`)).join("") + gripDot("g1") + gripDot("g2"),
    run(t, s) {
      const p = (t % 1.7) / 1.7, sq = K(p, [[0, 0], [0.26, 0], [0.33, -0.1], [0.4, 0.66, "in"], [0.54, 0.6], [0.66, -0.3, "out"], [0.76, 0.16], [0.85, -0.07], [0.93, 0.02], [1, 0]]);
      s.put("dough", 170, 172, cyc(t, 3.4, 4) * 1.5, [1 + sq * 0.55, 1 - sq]);
      s.attr("grin", "d", `M-9,-11 q9,${(8 - sq * 14).toFixed(1)} 18,0`);
      ["e1", "e2"].forEach((e) => s.attr(e, "r", (3 + Math.max(0, sq) * 2).toFixed(2)));
      const up = K(p, [[0, 0], [0.05, 0], [0.24, 1, "out"], [0.32, 1.05], [0.4, 0, "in"], [1, 0]]), top = 172 - 33 * (1 - sq), wide = 29 + sq * 6;
      const splat = ramp(p, 0.4, 0.62);
      const h = s.rig("tofi", {
        x: 170, ground: 170, shade: 0, hi: up * 9, y: hop(ramp(p, 0.14, 0.4), 18), sq: K(p, [[0, 0], [0.1, 0.08], [0.24, -0.08], [0.38, -0.06], [0.42, 0.13, "out"], [0.58, 0.08], [0.72, 0], [1, 0]]),
        lh: [-52, -88], rh: [52, -88], lhw: [170 - wide, top], rhw: [170 + wide, top], lhk: 1 - up, rhk: 1 - up,
        look: [0, lerp(0.8, 0.2, up)], open: K(p, [[0, 0], [0.24, 0.5], [0.4, 1], [0.6, 0.9], [0.8, 0], [1, 0]]), smile: 1, blink: K(p, [[0, 0], [0.36, 0], [0.42, 0.85], [0.54, 0.85], [0.62, 0], [1, 0]]) || null,
      });
      s.put("g1", h.lh[0], h.lh[1], 0, 1, ramp(up, 0.35, 0.2)); s.put("g2", h.rh[0], h.rh[1], 0, 1, ramp(up, 0.35, 0.2));
      [0, 1, 2, 3].forEach((i) => { const d = i < 2 ? -1 : 1, [x, y] = arc(splat, [170 + d * 50, 164], [170 + d * (78 + (i % 2) * 18), 168], 16 + (i % 2) * 12); s.put("bit" + i, x, y, 0, 1, splat > 0 && splat < 1 ? 1 - splat * splat : 0); });
    },
  },
  pour: {
    dur: 5,
    still: 2.4,
    svg: () => rect(206, 176, 9, 22, 3, "#a87342") + rect(258, 176, 9, 22, 3, "#a87342") + rect(196, 168, 82, 12, 6, "#c98f5a") + P("glass", `<clipPath id="cupclip"><path d="M-21,-46 L21,-46 L16,0 L-16,0Z"/></clipPath><g clip-path="url(#cupclip)"><rect data-p="lvl" x="-26" y="0" width="52" height="60" fill="#6db7d6"/></g><path d="M-21,-46 L21,-46 L16,0 L-16,0Z" fill="#fff" opacity=".28"/><path d="M-21,-46 L-16,0 H16 L21,-46" stroke="#fff" stroke-width="4" fill="none" stroke-linejoin="round" stroke-linecap="round" opacity=".9"/>`) + `<path data-p="flow" stroke="#6db7d6" stroke-width="8" stroke-linecap="round" fill="none"/>` + P("dr0", `<path d="M0,-7 C6,1 5,7 0,7 C-5,7 -6,1 0,-7Z" fill="#6db7d6"/>`) + P("dr1", `<path d="M0,-6 C5,1 4,6 0,6 C-4,6 -5,1 0,-6Z" fill="#6db7d6"/>`) + tofiMarkup() + P("jug", `<path d="M-20,-16 C-40,-16 -40,14 -20,14" fill="none" stroke="#d9922c" stroke-width="6"/><path d="M-20,-28 L18,-28 L30,-34 L22,-16 L20,24 L-20,24Z" fill="#f2b84f" stroke="#d9922c" stroke-width="3" stroke-linejoin="round"/><path d="M-12,-18 V12" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".45"/>`) + gripDot("g1") + gripDot("g2"),
    run(t, s) {
      const tilt = K(t, [[0, 0], [0.35, -5], [0.75, -4], [1.2, 47], [2.9, 52, "lin"], [3.25, -6, "out"], [3.55, 0], [5, 0]]);
      const jug = K(t, [[0, [167, 152]], [0.3, [165, 157]], [0.9, [192, 104]], [2.95, [192, 104]], [3.5, [167, 150]], [5, [167, 152]]]);
      const x = K(t, [[0, 94], [0.3, 92], [0.9, 128], [2.95, 128], [3.5, 94], [5, 94]]), up = gate(t, 0.45, 3.35, 0.45);
      const on = gate(t, 1.14, 2.98, 0.08), lv = K(t, [[0, 3], [1.35, 3], [2.95, 41, "lin"], [4.35, 41], [4.85, 3], [5, 3]]), drink = pulse(t, 4.3, 0.6);
      const pose = party(t, 3.55, 4.4, 2, 12, { x, s: 0.9, walk: 1, hi: up * 6, lean: up * 4, look: [1, lerp(0.1, 0.3, up)], smile: 0.5, brow: on * 0.4, open: on * 0.1, sq: 0.07 * pulse(t, 0, 0.6), lh: [-48, -30] });
      const y = pose.y, a = (tilt * Math.PI) / 180, at = (u, v) => [jug[0] + u * Math.cos(a) - v * Math.sin(a), jug[1] - y + u * Math.sin(a) + v * Math.cos(a)];
      s.put("jug", jug[0], jug[1] - y, tilt);
      const lhk = "lhk" in pose ? pose.lhk : 1;
      const h = s.rig("tofi", Object.assign(pose, { rhw: at(-34, 0), rhk: 1, lhw: at(-12, 23), lhk: up, lb: up > 0 }));
      s.grip("g1", h.rh, 0.9); s.put("g2", h.lh[0], h.lh[1], 0, 0.9, up > 0.9 ? 1 : 0);
      const tip = at(29, -33), top = 168 - lv;
      s.attr("flow", "d", `M${tip[0].toFixed(1)},${tip[1].toFixed(1)} Q237,${(tip[1] + 4).toFixed(1)} 238,${(top + 2).toFixed(1)}`);
      s.attr("flow", "opacity", on ? 0.95 : 0); s.attr("flow", "stroke-width", (8 * on).toFixed(1));
      s.put("glass", 237, 168, drink * Math.sin(t * 30) * 4, [1 + drink * 0.05, 1 - drink * 0.05]);
      s.attr("lvl", "y", (-lv + Math.sin(t * 16) * 1.4 * on).toFixed(2));
      // one last plip over the brim
      [[1, 0], [-1, 0.08]].forEach(([d, w], i) => { const q = ramp(t, 2.95 + w, 3.5 + w), [dx, dy] = arc(q, [237, 124], [237 + d * 44, 188], 26); s.put("dr" + i, dx, dy, d * (q - 0.5) * -80, 1, q > 0 && q < 1 ? 1 : 0); });
    },
  },

  /* ---------------- עולם המילים ---------------- */
  talk: {
    dur: 5.6,
    still: 0.6,
    svg: () => tofiMarkup("tofi", "tofi") + tofiMarkup("luli", "luli") + P("b1", bubble(star(11, "#f2b84f"), 1)) + P("b2", bubble(heart("#e07a5f"), -1)) + P("b3", bubble(txt("?", 28, "#7d70bd", 900), 1)) + P("b4", bubble([-13, 0, 13].map((x, i) => `<circle data-p="e${i}" cx="${x}" r="5" fill="#6aa8a0"/>`).join(""), -1)),
    scales: { luli: 0.82 },
    run(t, s) {
      const seg = 1.4, n = clamp(Math.floor(t / seg), 0, 3), p = (t - n * seg) / seg;
      const say = gate(p, 0.04, 0.8, 0.12), chat = Math.abs(Math.sin(t * 12)) * 0.85 * say, beat = Math.abs(Math.sin(p * Math.PI * 3)) * say;
      const who = [0, 1].map((k) => (n % 2 === k ? 1 : 0));
      const nod = pulse(p, 0.35, 0.18) + pulse(p, 0.58, 0.18);
      const speak = (k, d) => ({ look: [d * 0.9, -0.05], lean: d * (4 * say * who[k] + 3 * nod * (1 - who[k]) - 3 * (n === 2 && k === 1 ? gate(p, 0.2, 1, 0.2) * 3 : 0)), open: chat * who[k], smile: 0.9, y: beat * 5 * who[k], sq: nod * 0.05 * (1 - who[k]), ears: 10 * say * (1 - who[k]), brow: n === 2 ? 0.5 * say : 0 });
      const wave = say * Math.sin(p * Math.PI * 5) * 9;
      s.rig("tofi", Object.assign({ x: 88, s: 0.96, rh: xy([46, -26], [58, -62 + wave], say * who[0]), lh: [-46, -26] }, speak(0, 1)));
      s.rig("luli", Object.assign({ x: 256, lh: xy([-46, -26], n === 3 ? [-34, -30] : [-58, -64 + wave], say * who[1]), rh: [46, -26] }, speak(1, -1)));
      for (let i = 0; i < 4; i++) {
        const k = i === n ? ease(p, 0.03, 0.2, "back") * (1 - ease(p, 0.86, 0.98)) : 0;
        s.put("b" + (i + 1), i % 2 ? 224 : 120, 52 + cyc(t, 5.6, 3) * 3, (1 - k) * (i % 2 ? 12 : -12), k * 1.05, k > 0.02 ? 1 : 0);
        if (i < 3) s.attr("e" + i, "r", (4 + Math.max(0, cyc(t, 0.7, 1, -i)) * 2.5).toFixed(2));
      }
    },
  },
  listen: {
    dur: 4.8,
    still: 1.2,
    svg: () => `<path d="M322,198 V52 H262" stroke="#a87342" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" fill="none"/>` + [1, 2, 3].map((i) => P("w" + i, `<path d="M0,-${8 + i * 13} A${8 + i * 13},${8 + i * 13} 0 0 0 0,${8 + i * 13}" stroke="#7d70bd" stroke-width="5" fill="none" stroke-linecap="round"/>`)).join("") + P("bell", `<path d="M0,0 V14" stroke="#8a5a34" stroke-width="4"/><circle data-p="clap" cy="68" r="8" fill="#c98a22"/><path d="M0,14 C24,14 22,46 34,60 H-34 C-22,46 -24,14 0,14Z" fill="#f2b84f"/><path d="M-11,25 C-15,33 -15,42 -18,51" stroke="#fff" stroke-width="4" opacity=".55" fill="none" stroke-linecap="round"/>`) + tofiMarkup(),
    run(t, s) {
      const ring = gate(t, 0.75, 2.05, 0.18) + gate(t, 2.95, 4.15, 0.18), swing = Math.sin((t - 0.75) * 15) * 17 * ring;
      s.put("bell", 262, 54, swing); s.put("clap", clamp(-swing * 0.8, -11, 11), 0);
      for (let i = 1; i <= 3; i++) { const q = (t * 1.25 + i / 3) % 1; s.put("w" + i, 222 - q * 52, 104, 0, 0.5 + q * 0.6, ring * Math.sin(q * Math.PI)); }
      // hush, listen... and light up when it rings
      const hush = 1 - ring, start = thud(t, 0.8, 0.12) + thud(t, 3, 0.12);
      s.rig("tofi", {
        x: 100, rh: [54, -66 - ring * 4], lh: xy([-46, -26], [-58, -72 + Math.sin(t * 15) * 8 * ring], ring), lean: lerp(9, 2, ring) + ring * Math.sin((t - 0.75) * 7.5) * 6, ears: 5 + ring * (18 + Math.sin(t * 30) * 5),
        look: [1, lerp(-0.1, -0.5, ring)], open: ring * 0.85, smile: lerp(0.35, 1, ring), y: ring * Math.abs(Math.sin((t - 0.75) * 7.5)) * 9, sq: -start, brow: 0.35 * hush, blink: ring > 0.02 ? 0 : null,
      });
    },
  },
  story: {
    dur: 6,
    still: 3,
    svg: () => `<defs><linearGradient id="storyglow" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#ffe08a"/><stop offset="1" stop-color="#ffe9a8" stop-opacity="0"/></linearGradient></defs><path data-p="glow" d="M172,176 L136,30 H308 L272,176Z" fill="url(#storyglow)"/><g transform="translate(222,176)"><path d="M-66,8 C-40,-8 -16,-4 0,8 C16,-4 40,-8 66,8 V20 C40,6 16,10 0,22 C-16,10 -40,6 -66,20Z" fill="#a24c35"/><path d="M-60,4 C-38,-12 -14,-8 0,4 C14,-8 38,-12 60,4 V12 C38,-2 14,2 0,14 C-14,2 -38,-2 -60,12Z" fill="#fffdf6"/><path d="M0,4 V14" stroke="#e3d6bd" stroke-width="2"/><path data-p="page" fill="#fff" stroke="#e3d6bd" stroke-width="1.500"/></g>` + P("boat", `<path d="M-30,0 H30 L20,16 H-20Z" fill="#e07a5f"/><path d="M0,-3 V-42 L26,-8Z" fill="#fff"/><path d="M-3,-6 V-32 L-20,-8Z" fill="#ffd9a0"/>`) + P("moon", `<path d="M8,-20 A20,20 0 1 0 18,10 A16,16 0 0 1 8,-20Z" fill="#f2b84f"/>`) + P("fish", `<path d="M-20,0 C-10,-14 10,-14 18,0 C10,14 -10,14 -20,0Z M16,0 L30,-10 V10Z" fill="#6aa8a0"/><circle cx="-9" cy="-3" r="2.600" fill="#26413d"/>`) + P("st1", star(8, "#f2b84f")) + P("st2", star(6, "#ee9a8b")) + tofiMarkup(),
    run(t, s) {
      s.attr("glow", "opacity", (0.6 + cyc(t, 6, 2) * 0.12).toFixed(3));
      // a page turns at the start; the story closes with the page turning back
      const pg = K(t, [[0, 0], [0.1, 0], [0.7, 1], [5.3, 1], [5.85, 0], [6, 0]]), an = pg * Math.PI, ex = Math.cos(an) * 60, ey = 4 - Math.sin(an) * 52;
      s.attr("page", "d", `M0,4 Q${(ex * 0.45).toFixed(1)},${(ey * 0.6 - 9).toFixed(1)} ${ex.toFixed(1)},${ey.toFixed(1)} L${ex.toFixed(1)},${(ey + 8).toFixed(1)} Q${(ex * 0.45).toFixed(1)},${(ey * 0.6 - 1).toFixed(1)} 0,13Z`);
      const pop = (n, a, b, x, y, w) => { const k = K(t, [[a, 0], [a + 0.5, 1, "back"], [b, 1], [b + 0.35, 0, "in"], [6.5, 0]]); s.put(n, x + Math.sin(t * 2 + a) * w, lerp(168, y, k) + Math.sin(t * 2.6 + a) * 4, Math.sin(t * 2 + a) * 7, k * 1.1, clamp(k * 2, 0, 1)); };
      pop("boat", 0.5, 5.1, 222, 112, 10); pop("moon", 1.4, 5.2, 284, 62, 3); pop("fish", 2.4, 5, 184, 78, 8); pop("st1", 1.9, 4.95, 238, 44, 4); pop("st2", 2.9, 4.95, 152, 48, 4);
      const wow = gate(t, 2.35, 3.5, 0.3), turn = pulse(t, 0, 0.8) + pulse(t, 5.2, 0.75);
      s.rig("tofi", { x: 86, s: 0.96, lean: 5 + cyc(t, 6, 2) * 3 - wow * 9, rhw: [K(t, [[0, 164], [0.4, 172], [0.8, 158], [5.3, 158], [6, 164]]), 172 - turn * 12], rhk: 1 - wow, rh: [58, -78], lh: xy([-44, -28], [-52, -74], wow), look: [0.95, K(t, [[0, 0.5], [0.8, 0.2], [2.4, -0.6], [4.8, -0.5], [5.6, 0.5], [6, 0.5]])], open: 0.2 + Math.abs(cyc(t, 6, 5)) * 0.4 + wow * 0.4, ears: 6 + wow * 14, y: hop(ramp(t, 2.4, 2.75), 12), smile: 1 });
    },
  },
  rhyme: {
    dur: 4.8,
    still: 1.2,
    svg: () => [0, 1, 2, 3].map((i) => P("pad" + i, `<path d="M-24,-4 V4 A24,8 0 0 0 24,4 V-4Z" fill="${["#7467b8", "#c65d42"][i % 2]}"/><ellipse cy="-4" rx="24" ry="8" fill="${["#8f86cf", "#ee7f63"][i % 2]}"/><ellipse rx="17" ry="4.500" cy="-5" fill="#fff" opacity=".4"/>`)).join("") + P("bl", ball(13, "#f2b84f", "#c98a22")) + [0, 1, 2].map((i) => P("nt" + i, `<ellipse cx="-4" cy="10" rx="7" ry="5" fill="#4a3f35" transform="rotate(-18 -4 10)"/><path d="M2,9 V-14 C10,-12 14,-6 12,1" stroke="#4a3f35" stroke-width="3.500" fill="none" stroke-linecap="round"/>`)).join("") + tofiMarkup(),
    run(t, s) {
      const b = 0.6, n = Math.floor(t / b + 1e-6), p = clamp(t / b - n, 0, 1), i = n % 4, j = (n + 1) % 4;
      const px = (k) => 160 + k * 50, land = Math.max(0, 1 - p * 4), pre = ramp(p, 0.9, 1);
      for (let k = 0; k < 4; k++) { const e = k === i ? land : k === j ? pre : 0; s.put("pad" + k, px(k), 190 + e * 2, 0, [1 + e * 0.14, 1 - e * 0.35]); }
      const e = Math.max(land, pre);
      s.put("bl", lerp(px(i), px(j), p), 173 + e * 5 - hop(p, j === 0 ? 96 : 46), t * 225, [1 + e * 0.22, 1 - e * 0.26]);
      // clap on every bounce, low in front of the tummy
      const c = Math.pow(Math.abs(Math.cos(p * Math.PI)), 2.2), side = Math.cos((t / b) * Math.PI);
      s.rig("tofi", { x: 80, s: 0.96, lh: xy([-58, -46], [-7, -19], c), rh: xy([58, -46], [7, -19], c), y: hop(p, 8), sq: e * 0.08, lean: side * 7, lf: [-15, side > 0 ? 0 : side * 5], rf: [15, side < 0 ? 0 : -side * 5], open: 0.2 + (1 - c) * 0.6, look: [0.75, lerp(0.3, -0.3, Math.sin(p * Math.PI))], smile: 1 });
      for (let k = 0; k < 3; k++) { const q = (t / 2.4 + k / 3) % 1; s.put("nt" + k, 44 + k * 36 + Math.sin(q * 9) * 8, 82 - q * 54, Math.sin(q * 8) * 14, 0.7 + q * 0.4, Math.sin(q * Math.PI)); }
    },
  },

  /* ---------------- יער החידות ---------------- */
  sort: {
    dur: 5.4,
    still: 1.5,
    svg: () => P("i0", `<circle r="14" fill="#ee7f63"/>`) + P("i1", rect(-13, -13, 26, 26, 5, "#6aa8a0")) + P("i2", `<circle r="14" fill="#f2b84f"/>`) + P("i3", rect(-13, -13, 26, 26, 5, "#8f86cf")) + [0, 1].map((i) => P("bin" + i, `<path d="M-35,-46 H35 L28,0 H-28Z" fill="#e6ae6d"/><path d="M-35,-46 H35 L34,-37 H-34Z" fill="#c98f5a"/>${i ? rect(-12, -31, 24, 24, 4, "#fff") : '<circle cy="-19" r="13" fill="#fff"/>'}`)).join("") + tofiMarkup() + gripDot("g"),
    run(t, s) {
      const seg = 1.1, bins = [206, 288], n = Math.min(3, Math.floor(t / seg)), p = t < 4 * seg ? (t % seg) / seg : 1, rel = 0.6, land = 0.9;
      const hand = K(p, [[0, [132, 160]], [0.06, [132, 160]], [0.24, [134, 112], "back"], [0.42, [134, 112]], [0.52, [122, 100]], [rel, [146, 116], "in"], [0.74, [144, 152], "out"], [1, [132, 160]]]);
      const hold = p < rel, bump = [0, 0];
      for (let i = 0; i < 4; i++) {
        const k = i % 2, tx = bins[k], u = (t - i * seg) / seg;
        if (u >= land) bump[k] += thud(u * seg, land * seg, 0.16);
        if (i !== n || t >= 4 * seg || p >= land) { s.put("i" + i, 84, 150, 0, 0.6, 0); continue; }
        if (hold) { const e = ease(p, 0, 0.24); s.put("i" + i, lerp(92, hand[0] + 4, e), lerp(156, hand[1] - 15, e), Math.sin(ramp(p, 0.24, 0.44) * Math.PI * 4) * 12, lerp(0.6, 1, e), 1); }
        else { const f = ramp(p, rel, land), [x, y] = arc(f, [150, 101], [tx, 168], 48); s.put("i" + i, x, y, f * 360, 1, 1); }
      }
      bins.forEach((x, k) => s.put("bin" + k, x, G + 1, bump[k] * 14, [1 + bump[k] * 0.7, 1 - bump[k]]));
      const tx = n % 2, ok = pulse(p, 0.84, 0.16);
      const h = s.rig("tofi", party(t, 4.42, 5.3, 2, 15, {
        x: 82, s: 0.92, rhw: hand, lh: [-48, -30], lean: K(p, [[0, 0], [0.4, 0], [0.52, -9], [rel, 9, "in"], [1, 0]]), sq: K(p, [[0, 0], [0.5, 0.05], [rel, -0.06], [0.75, 0.03], [1, 0]]),
        look: K(p, [[0, [0.8, 0.3]], [0.14, [0.9, -0.3]], [0.36, [0.9, -0.4]], [0.5, [1, 0.3]], [0.75, [1, tx ? -0.3 : 0]], [1, [0.8, 0.3]]]), open: K(p, [[0, 0.1], [0.2, 0.5], [0.4, 0.1], [0.8, 0.2], [0.92, 0.7], [1, 0.1]]), smile: 1, brow: 0.35 * gate(p, 0.26, 0.5, 0.06), y: ok * 5,
      }));
      s.put("g", h.rh[0], h.rh[1], 0, 0.92, hold && p > 0.2 && t < 4 * seg ? 1 : 0);
    },
  },
  puzzle: {
    dur: 5.8,
    still: 3.9,
    svg() {
      const c = ["#ee7f63", "#f2b84f", "#6aa8a0", "#8f86cf"];
      // neighbours trace the very same arc in opposite directions, so tab and socket match exactly
      const d = [
        "M0,0 H48 V16 A9,9 0 1 1 48,32 V48 H32 A9,9 0 1 0 16,48 H0Z",
        "M0,0 H48 V48 H32 A9,9 0 1 1 16,48 H0 V32 A9,9 0 1 0 0,16Z",
        "M0,0 H16 A9,9 0 1 1 32,0 H48 V16 A9,9 0 1 0 48,32 V48 H0Z",
        "M0,0 H16 A9,9 0 1 0 32,0 H48 V48 H0 V32 A9,9 0 1 1 0,16Z",
      ];
      const off = [[0, 0], [48, 0], [0, 48], [48, 48]];
      return P("board", `<rect x="-61" y="-61" width="122" height="122" rx="12" fill="#a87342"/><rect x="-55" y="-55" width="110" height="110" rx="7" fill="#7d5230"/>`) +
        d.map((q, i) => P("q" + i, `<g transform="translate(-24,-24)"><clipPath id="pz${i}"><path d="${q}"/></clipPath><path d="${q}" fill="${c[i]}"/><g clip-path="url(#pz${i})"><g transform="translate(${48 - off[i][0]},${52 - off[i][1]}) scale(2.500)">${heart("#fff8ea")}</g></g><path d="${q}" fill="none" stroke="#4a3f35" stroke-opacity=".28" stroke-width="1.500" stroke-linejoin="round"/></g>`)).join("") + tofiMarkup() + gripDot("g");
    },
    run(t, s) {
      const cx = 256, cy = 108, Z = 1.12, home = [-1, 1].flatMap((v) => [-1, 1].map((u) => [cx + u * 24 * Z, cy + v * 24 * Z]));
      const order = [1, 3, 2], spot = { 1: [142, 174, -24], 3: [162, 178, 18], 2: [128, 180, 38] }, seg = 1.15;
      const n = Math.min(2, Math.floor(t / seg)), p = t < 3 * seg ? (t % seg) / seg : 1, done = gate(t, 3.55, 4.85, 0.2), beat = done * Math.sin((t - 3.55) * 9.6) * 0.03;
      const grab = (q) => [q[0] - 19, q[1] + 14];
      const at = (i) => { const [x, y] = home[i]; return [cx + (x - cx) * (1 + beat), cy + (y - cy) * (1 + beat)]; };
      s.put("board", cx, cy, 0, Z * 0.93 * (1 + beat) * 1.02);
      s.put("q0", ...at(0), 0, Z * (1 + beat));
      let hand = null, held = false;
      order.forEach((i, k) => {
        const S = spot[i], H = home[i], back = ramp(t, 4.85 + k * 0.12, 5.45 + k * 0.12);
        if (k === n && t < 3 * seg) {
          const c = ease(p, 0.18, 0.62), press = pulse(p, 0.62, 0.2);
          const q = [lerp(S[0], H[0], c), lerp(S[1], H[1], c) - Math.sin(c * Math.PI) * 14];
          const wig = Math.sin(ramp(p, 0.46, 0.68) * Math.PI * 4) * 7;
          s.put("q" + i, q[0], q[1], S[2] * (1 - c) + wig, Z * (1 + 0.12 * pulse(p, 0.1, 0.56) - press * 0.06));
          const nx = k < 2 ? grab(spot[order[k + 1]]) : [150, 150];
          hand = p < 0.76 ? grab(q) : xy(grab(H), nx, ease(p, 0.76, 1));
          held = p < 0.76;
        } else if (k > n && t < 3 * seg) s.put("q" + i, S[0], S[1], S[2], Z);
        else if (back > 0) { const e = EASE.io(back), q = arc(e, H, S, 50); s.put("q" + i, q[0], q[1], S[2] * e, Z); }
        else s.put("q" + i, ...at(i), 0, Z * (1 + beat));
      });
      if (!hand) hand = K(t, [[3.45, [150, 150]], [5, [150, 150]], [5.8, grab(spot[1])]]);
      const bx = hand[0] - 46, high = ramp(hand[1], 150, 95), snap = pulse(p, 0.6, 0.2) * (t < 3 * seg ? 1 : 0);
      const h = s.rig("tofi", party(t, 3.5, 4.8, 3, 16, { x: bx, s: 0.82, walk: 1, rhw: hand, hi: high * 8, lean: high * 5 + snap * 4, lh: [-48, -32], look: t > 4.8 && t < 5.6 ? [0.9, -0.5 * pulse(t, 4.8, 0.8)] : [0.95, clamp((hand[1] - 140) / 45, -0.8, 0.8)], smile: 0.8, open: snap * 0.5, brow: 0.25 * high }));
      s.put("g", h.rh[0], h.rh[1], 0, 0.82, held ? 1 : 0);
    },
  },
  memory: {
    dur: 6,
    still: 0.6,
    svg: () => P("prize", star(13, "#f2b84f")) + ["#ee7f63", "#6aa8a0", "#8f86cf"].map((c, i) => P("k" + i, `<path d="M-25,0 L-19,-46 H19 L25,0Z" fill="${c}"/><path d="M-25,0 H25 L24,-8 H-24Z" fill="#3a2a20" opacity=".15"/><path d="M-13,-40 L-16,-12" stroke="#fff" stroke-width="4" opacity=".5" stroke-linecap="round"/>`)).join("") + tofiMarkup(),
    run(t, s) {
      const X = [164, 230, 296], sw = [[0, 1], [1, 2], [0, 1]], pos = [0, 1, 2], xs = [...X], ys = [0, 0, 0];
      sw.forEach(([a, b], k) => {
        const p = ramp(t, 1.4 + k * 0.68, 2.0 + k * 0.68), ia = pos.indexOf(a), ib = pos.indexOf(b);
        if (p > 0) { const e = EASE.io(p); xs[ia] = lerp(X[a], X[b], e); xs[ib] = lerp(X[b], X[a], e); ys[ia] = -Math.sin(p * Math.PI) * 13; ys[ib] = Math.sin(p * Math.PI) * 9; if (p === 1) { pos[ia] = b; pos[ib] = a; } }
      });
      // peek, cover, shuffle, find; then everything glides home still showing the star
      const home = ease(t, 5.1, 5.85), lift = K(t, [[0, 48], [0.75, 48], [1.1, 0, "bounce"], [3.9, 0], [4.25, 52, "back"], [5.9, 48], [6, 48]]), shake = gate(t, 3.45, 3.95, 0.1) * Math.sin(t * 45) * 2.5;
      const px = [0, 1, 2].map((i) => lerp(xs[i], X[i], home));
      [0, 1, 2].forEach((i) => s.put("k" + i, px[i] + (i ? 0 : shake), G + ys[i] - (i ? Math.sin(home * Math.PI) * (i === 1 ? 5 : -5) : lift), i ? 0 : -12 * ramp(lift, 0, 40), 1));
      const joy = gate(t, 4.15, 5.1, 0.2);
      s.put("prize", px[0], G - 16 - joy * Math.abs(Math.sin((t - 4.15) * 6.6)) * 9, cyc(t, 6, 4) * 14, 1 + joy * 0.15, lift > 3 ? 1 : 0);
      const busy = gate(t, 1.25, 3.5, 0.25), point = gate(t, 3.4, 4.15, 0.2), bob = busy * Math.sin(t * 9);
      s.rig("tofi", party(t, 4.15, 5.15, 2, 16, {
        x: 76, s: 0.95, look: [clamp((px[0] - 130) / 110, 0.35, 1), lerp(0.55, 0.3, busy)], lean: 3 + busy * ((px[0] - 230) / 66) * 6 + point * 4, rh: xy(xy([46, -26], [30, -24], busy), [70, -46], point), lh: xy([-46, -26], [-42, -30], busy),
        brow: busy * 0.7, smile: lerp(1, 0, busy), open: point * 0.4, sq: bob * 0.015 + thud(t, 1, 0.05), ears: busy * 8,
      }));
    },
  },
  count: {
    dur: 5.2,
    still: 3.6,
    svg: () => `<g transform="translate(236,0)"><path d="M-10,198 L-7,110 H7 L10,198Z" fill="#a87342"/><circle cx="-32" cy="78" r="34" fill="#5c9a7c"/><circle cx="34" cy="76" r="36" fill="#5c9a7c"/><circle cx="0" cy="56" r="40" fill="#74b08f"/><circle cx="-14" cy="40" r="14" fill="#fff" opacity=".14"/></g>` + [1, 2, 3].map((n) => P("n" + n, numberDot(n))).join("") + tofiMarkup() + [0, 1, 2].map((i) => P("a" + i, `<circle r="12" fill="#e0563f"/><path d="M0,-10 q2,-7 7,-8" stroke="#7a4a2a" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="-4" cy="-4" r="3" fill="#fff" opacity=".7"/>`)).join("") + P("bskt", `<path d="M-30,-24 H30 L23,2 H-23Z" fill="#d99a5b"/><path d="M-31,-24 H31" stroke="#a87342" stroke-width="6" stroke-linecap="round"/><path d="M-24,-14 H24 M-21,-5 H21" stroke="#a87342" stroke-width="2.500" opacity=".6"/>`) + gripDot("g"),
    run(t, s) {
      // two fall into the basket, the third bonks him on the head first
      const ax = [272, 236, 200], ay = [92, 66, 92], land = [0.95, 1.95, 3.15], bonk = 2.85, headY = 98;
      const bx = K(t, [[0, 166], [0.8, 272], [1.15, 272], [1.75, 236], [2.15, 236], [2.6, 252], [3.9, 252], [5.1, 166], [5.2, 166]]);
      let hit = 0;
      ax.forEach((x, i) => {
        const slot = [bx + [13, -13, 0][i], G - [30, 30, 38][i]], grow = ease(t, 4.75 + i * 0.08, 5.0 + i * 0.08, "back"), wig = pulse(t, land[i] - 0.95, 0.5) * Math.sin(t * 40) * 10;
        if (t > 4.7) s.put("a" + i, x, ay[i], 0, grow, grow > 0 ? 1 : 0);
        else if (t > land[i]) { const b = hop(ramp(t, land[i], land[i] + 0.25), 8), k = 1 - ramp(t, 4.35 + i * 0.05, 4.6 + i * 0.05); s.put("a" + i, slot[0], slot[1] - b, 0, k, k); hit += thud(t, land[i], 0.13); }
        else if (i === 2) { const f = ramp(t, bonk - 0.32, bonk), q = ramp(t, bonk, land[2]); if (q > 0) { const o = arc(q, [x, headY], slot, 26); s.put("a2", o[0], o[1], q * 360, 1, 1); } else s.put("a2", x, lerp(ay[2], headY, EASE.in(f)), wig, 1, 1); }
        else { const f = Math.pow(ramp(t, land[i] - 0.42, land[i]), 2); s.put("a" + i, lerp(x, slot[0], f), lerp(ay[i], slot[1], f), wig, 1, 1); }
        const k = ease(t, land[i], land[i] + 0.3, "back") * (1 - ease(t, 4.7, 4.95));
        s.put("n" + (i + 1), 46 + i * 44, 50 - (i === 1 ? 10 : 0), 0, k, k > 0.02 ? 1 : 0);
      });
      s.put("bskt", bx, G, 0, [1 + hit * 0.5, 1 - hit]);
      const dizzy = gate(t, bonk, 3.35, 0.06), bx0 = bx - 52;
      const pose = party(t, 3.4, 4.2, 2, 12, { x: bx0, s: 0.84, walk: 1, rhw: [bx - 27, G - 24], lh: [-48, -32], look: [K(t, [[0, 0.8], [2.2, 0.8], [2.5, 0], [3.1, 0], [3.5, 0.8], [5.2, 0.8]]), K(t, [[0, -0.8], [0.9, -0.8], [1, 0.4], [1.3, -0.8], [1.9, -0.8], [2, 0.4], [2.4, -1], [3, -1], [3.3, 0.5], [4.5, 0.4], [5.2, -0.8]])], open: 0.3 * gate(t, 0.9, 2.4, 0.2), smile: 1, lean: 2 });
      const h = s.rig("tofi", blendPose(pose, { sq: 0.2, blink: 0.85, open: 0.6, smile: 0.2, lh: [-54, -70], ears: -20 }, dizzy));
      s.grip("g", h.rh, "rhk" in pose && pose.rhk < 0.95 ? 0.001 : 0.84);
    },
  },

  /* ---------------- כפר הרגשות ---------------- */
  feelings: {
    dur: 6.4,
    still: 0.7,
    svg: () => `<circle data-p="halo" cx="170" cy="126" r="92" fill="#ffd166" opacity=".75"/>` + P("sun", star(13, "#f2b84f")) + P("sun2", star(9, "#fff")) + P("cloud", `<path d="M-34,8 A15,15 0 0 1 -24,-15 A21,21 0 0 1 14,-19 A16,16 0 0 1 32,8Z" fill="#7f9fb8"/>`) + [0, 1, 2].map((i) => P("dr" + i, `<path d="M0,-7 C6,1 5,7 0,7 C-5,7 -6,1 0,-7Z" fill="#5f9cc4"/>`)).join("") + P("st0", `<path d="M0,0 C-10,-6 -8,-20 2,-18 C4,-28 20,-24 18,-13 C26,-10 22,2 14,1Z" fill="#fff"/>`) + P("st1", `<path d="M0,0 C-10,-6 -8,-20 2,-18 C4,-28 20,-24 18,-13 C26,-10 22,2 14,1Z" fill="#fff"/>`) + P("hh", heart("#e07a5f")) + P("hh2", heart("#ee9a8b")) + tofiMarkup(),
    run(t, s) {
      // joy, sadness, anger, calm - each face melts into the next
      const seg = 1.6, n = clamp(Math.floor(t / seg), 0, 3), p = (t - n * seg) / seg, k = gate(p, 0.02, 0.98, 0.13), to = ease(p, 0.86, 1), m = (n + 1) % 4;
      const tint = ["#ffd98a", "#b7cfdf", "#f3a68f", "#f7c6cf"], q = n * seg, only = (i) => (n === i ? k : 0);
      s.attr("halo", "fill", mixHex(tint[n], tint[m], to)); s.attr("halo", "r", (92 + Math.sin(p * Math.PI) * 4).toFixed(1));
      s.put("sun", 78, 70 + Math.sin(t * 4) * 5, t * 60, only(0) * 1.15); s.put("sun2", 262, 60 - Math.sin(t * 4) * 5, -t * 50, only(0) * 1.15);
      s.put("cloud", 170, 34, Math.sin(t * 3) * 2, only(1) * 1.1);
      [0, 1, 2].forEach((i) => { const u = (t * 1.4 + i / 3) % 1; s.put("dr" + i, 148 + i * 22, 50 + u * 34, 0, only(1) * Math.min(1, (1 - u) * 5)); });
      const huff = Math.abs(Math.sin(p * Math.PI * 4)); s.put("st0", 236 + huff * 12, 92 - huff * 8, 0, only(2) * (0.8 + huff * 0.4)); s.put("st1", 104 - huff * 12, 92 - huff * 8, 0, [-only(2) * (0.8 + huff * 0.4) || 0.001, only(2) * (0.8 + huff * 0.4) || 0.001]);
      s.put("hh", 240, 74 + Math.sin(t * 5) * 6, 8, only(3) * 1.5); s.put("hh2", 98, 88 - Math.sin(t * 5) * 6, -10, only(3) * 1.1);
      const j = ramp(t, 0.1, 1.45) * 3, jc = 4 * (j % 1) * (1 - (j % 1)), stamp = Math.pow(Math.max(0, Math.sin(p * Math.PI * 5)), 2) * k;
      const F = [
        { ...CHEER, y: jc * 20, sq: 0.1 * Math.pow(1 - jc, 3) - 0.04 * jc },
        { lh: [-36, -8], rh: [36, -8], smile: -1, open: 0, brow: 1, look: [0, 0.9], ears: -34, sq: 0.07 + Math.sin(p * Math.PI * 4) * 0.025, lean: Math.sin(p * Math.PI * 2) * 4 },
        { lh: [-40, -28], rh: [40, -28], smile: -0.9, open: 0, brow: -1.2, look: [0, 0], ears: 20, sq: -0.03 + stamp * 0.06, lf: [-16, 0], rf: [18, -stamp * 14], lean: Math.sin(t * 42) * 1.2 * k },
        { lh: [-9, -19], rh: [9, -19], smile: 1, open: 0, brow: 0, look: [0, 0.2], ears: -8, blink: 0.9, lean: Math.sin(p * Math.PI * 2) * 6, sq: Math.sin(p * Math.PI) * 0.03 },
      ];
      s.rig("tofi", Object.assign({ x: 170 }, blendPose(Object.assign({}, REST, F[n]), Object.assign({}, REST, F[m], m === 0 ? { y: 0, sq: 0.1 } : m === 1 ? { sq: 0.07 } : m === 2 ? { sq: -0.03 } : {}), to)));
    },
  },
  share: {
    dur: 5,
    still: 2,
    scales: { luli: 0.84 },
    svg: () => tofiMarkup("tofi", "tofi") + tofiMarkup("luli", "luli") + P("bl", ball(18, "#6aa8a0", "#2f6a63")) + P("h1", heart("#e07a5f")) + P("h2", heart("#ee9a8b")) + gripDot("g1") + gripDot("g2") + gripDot("g3", "luli") + gripDot("g4", "luli"),
    run(t, s) {
      // Tofi hugs the ball, offers it, Luli lights up; then she shares it back
      const A = [136, 162], B = [212, 164], L = 0.95, R = 3.45, F = 0.55;
      const p = t < 2.6 ? ramp(t, L, L + F) : 1 - ramp(t, R, R + F), fly = p > 0 && p < 1;
      const give = K(t, [[0, 0], [0.35, 0], [0.62, -7], [L, 9, "in"], [1.4, 0], [5, 0]]), ret = K(t, [[0, 0], [2.9, 0], [3.15, 7], [R, -9, "in"], [3.9, 0], [5, 0]]);
      const mine = 1 - ease(p, 0, 0.45), hers = ease(p, 0.55, 1);
      const joyL = gate(t, 1.6, 2.85, 0.2), joyT = gate(t, 4.05, 4.85, 0.2), hopL = joyL * Math.abs(Math.sin((t - 1.6) * 7.54)) * 11, hopT = joyT * Math.abs(Math.sin((t - 4.05) * 7.85)) * 9;
      let b = fly ? arc(t < 2.6 ? p : 1 - p, t < 2.6 ? [A[0] + give, A[1]] : [B[0] + ret, B[1]], t < 2.6 ? B : A, 44) : p === 0 ? [A[0] + give, A[1] - hopT] : [B[0] + ret, B[1] - hopL];
      s.put("bl", b[0], b[1], p * 360 + (t < 1 || t > 4 ? cyc(t, 5, 5) * 5 : 0));
      const wantL = gate(t, 0.3, 1.5, 0.2), wantT = gate(t, 2.95, 4, 0.2), bT = p === 0 ? b : [A[0] + 9 * (t < 2.6 ? 1 : 0), A[1]], bL = p === 1 ? b : [B[0] - 9 * (t < 2.6 ? 0 : 1), B[1]], hx = [bT[0] - 17, bT[1] - 9], hy = [bT[0] - 10, bT[1] + 16], lx = [bL[0] + 17, bL[1] - 9], ly = [bL[0] + 10, bL[1] + 16];
      const T = s.rig("tofi", { x: 82, s: 0.95, y: hopT + pulse(t, 1.7, 0.4) * 6, lean: give * 0.9 + wantT * 4, rh: xy([48, -30], [68, -46], wantT), lh: xy([-46, -28], [-46, -84], gate(t, 1.6, 2.7, 0.2)), rhw: hx, lhw: hy, rhk: mine, lhk: mine, lb: mine > 0.5, look: [0.95, 0.35 - 0.3 * Math.sin(p * Math.PI)], open: 0.7 * gate(t, 1.6, 2.7, 0.2) + 0.8 * joyT + 0.3 * wantT, smile: 1, sq: thud(t, R + F, 0.12) });
      const Q = s.rig("luli", { x: 260, y: hopL + pulse(t, 0.4, 0.3) * 6, lean: ret * 0.9 - wantL * 4, lh: xy([-48, -30], [-68, -46], wantL), rh: xy([46, -28], [46, -84], gate(t, 4.05, 4.85, 0.2)), lhw: lx, rhw: ly, lhk: hers, rhk: hers, rb: hers > 0.5, look: [-0.95, 0.35 - 0.3 * Math.sin(p * Math.PI)], open: 0.9 * joyL + 0.4 * wantL + 0.4 * joyT, smile: 1, sq: thud(t, L + F, 0.12), ears: joyL * 12 });
      [["g1", T.rh, mine], ["g2", T.lh, mine]].forEach(([g, h, k]) => s.put(g, h[0], h[1], 0, 0.95, k > 0.97 ? 1 : 0));
      [["g3", Q.lh, hers], ["g4", Q.rh, hers]].forEach(([g, h, k]) => s.put(g, h[0], h[1], 0, 0.84, k > 0.97 ? 1 : 0));
      const h = ramp(t, 1.55, 2.95), g = ramp(t, 1.85, 3.2);
      s.put("h1", 158, 104 - h * 58, Math.sin(t * 4) * 12, 1.3 + h * 0.4, Math.sin(h * Math.PI)); s.put("h2", 188, 106 - g * 62, -Math.sin(t * 4) * 12, 1.1 + g * 0.3, Math.sin(g * Math.PI));
    },
  },
  breathe: {
    dur: 7,
    still: 3.3,
    svg: () => [0, 1, 2].map((i) => P("r" + i, `<circle r="60" fill="none" stroke="#fff" stroke-width="5"/>`)).join("") + tofiMarkup() + P("bal", `<path d="M0,0 C24,-12 34,-34 30,-54 C26,-78 -26,-78 -30,-54 C-34,-34 -24,-12 0,0Z" fill="#8f86cf"/><path d="M-5,5 L5,5 L0,-3Z" fill="#7d70bd"/><ellipse cx="-12" cy="-54" rx="6" ry="11" fill="#fff" opacity=".55" transform="rotate(18 -12 -54)"/>`) + gripDot("g") + [0, 1, 2].map((i) => P("a" + i, `<path d="M0,0 q9,-6 18,0 t18,0" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round"/>`)).join(""),
    run(t, s) {
      const b = K(t, [[0, 0], [0.2, 0], [3, 1, "io"], [3.8, 1], [6.6, 0, "io"], [7, 0]]), out = gate(t, 4, 6.5, 0.4), hold = [176, 142 - b * 5];
      for (let i = 0; i < 3; i++) { const q = (t / 3.5 + i / 3) % 1; s.put("r" + i, 170, 116, 0, 0.7 + q * 0.95, Math.sin(q * Math.PI) * 0.45); }
      const h = s.rig("tofi", { x: 124, sq: b * 0.08, hi: b * 7, lh: [-46 - b * 10, -26 - b * 14], rhw: hold, look: [0.7, -0.3 * b], blink: 0.9 * gate(t, 0.7, 2.9, 0.4) + 0.9 * out || null, smile: 0.7, open: out * 0.28, ears: b * 16 - out * 5 });
      s.put("bal", h.rh[0] + 2, h.rh[1] - 5, 26 + cyc(t, 7, 3) * 3, 0.35 + b * 0.85 + out * Math.sin(t * 24) * 0.008);
      s.grip("g", h.rh, 1);
      [0, 1, 2].forEach((i) => { const q = (t * 0.9 + i / 3) % 1; s.put("a" + i, 188 + q * 50, 152 + i * 11, 0, 0.6 + q * 0.4, out * Math.sin(q * Math.PI)); });
    },
  },
  help: {
    dur: 6.2,
    still: 0.75,
    svg: () => [0, 1, 2].map((i) => P("t" + i, [`<path d="M-15,-6 h30 l-6,-14 h-15Z" fill="#6aa8a0"/><rect x="-22" y="-8" width="44" height="11" rx="5" fill="#4f8f88"/><circle cx="-12" cy="5" r="6" fill="#3a2a20"/><circle cx="12" cy="5" r="6" fill="#3a2a20"/>`, ball(14, "#ee7f63", "#b9482d"), rect(-14, -14, 28, 28, 6, "#8f86cf") + star(8, "#fff")][i])).join("") + P("box", `<path d="M-40,-46 H40 L34,0 H-34Z" fill="#e6ae6d"/><path d="M-41,-46 H41" stroke="#c98f5a" stroke-width="8" stroke-linecap="round"/><g transform="translate(0,-20) scale(1.200)">${heart("#fff")}</g>`) + tofiMarkup() + gripDot("g1") + gripDot("g2"),
    run(t, s) {
      const seg = 1.45, floor = [[156, G - 11], [112, G - 14], [68, G - 14]], stand = 200, burp = 5.3, D = 6.2;
      const n = Math.min(2, Math.floor(t / seg)), work = t < 3 * seg, p = work ? (t % seg) / seg : 1, stop = floor[n][0] + 36;
      const x = work ? K(p, [[0, stand], [0.24, stop], [0.42, stop], [0.72, stand], [1, stand]]) : stand;
      let hk = 0, toy = null, bump = 0;
      floor.forEach((f, i) => {
        const u = (t - i * seg) / seg, land = i * seg + 0.94 * seg, r = ramp(t, burp + i * 0.09, burp + 0.6 + i * 0.09);
        if (t > land) bump += thud(t, land, 0.13);
        const over = 90, carry = [x, over - Math.abs(Math.cos(x * 0.1)) * 3 * gate(p, 0.42, 0.72, 0.05)];
        if (r > 0) { const o = arc(r, [282, 160], f, 105 - i * 6); s.put("t" + i, o[0], o[1], (1 - r) * (i % 2 ? 360 : -360), 1, 1); }
        else if (u >= 0.94) s.put("t" + i, 282, 170, 0, 1, 0);
        else if (u < 0.24) s.put("t" + i, f[0], f[1], 0, 1, 1);
        else if (u < 0.78) { const c = ease(u, 0.24, 0.42); toy = [lerp(f[0], carry[0], c * c * c), lerp(f[1], carry[1], EASE.out(c))]; s.put("t" + i, toy[0], toy[1], Math.sin(u * 40) * 4 * gate(u, 0.42, 0.72, 0.05), 1, 1); }
        else { const o = arc(ramp(u, 0.78, 0.94), carry, [282, 164], 26); s.put("t" + i, o[0], o[1], ramp(u, 0.78, 0.94) * 180, 1, 1); }
      });
      // the tidy box hiccups and gives everything back
      const wind = gate(t, 4.95, burp + 0.12, 0.12), pop = thud(t, burp + 0.05, 0.22);
      s.put("box", 282, G + 1, wind * Math.sin(t * 50) * 3, [1 + bump * 0.6 + wind * 0.1 - pop * 0.6, 1 - bump - wind * 0.16 + pop]);
      hk = work ? Math.min(ease(p, 0.1, 0.24), 1 - ease(p, 0.77, 0.9)) : 0;
      const g = toy || (work && p > 0.5 ? [x, 90] : floor[n]), u = clamp((x - g[0]) / 36, 0, 1), cast = work ? K(p, [[0, 0], [0.7, 0], [0.75, -8], [0.8, 12, "in"], [1, 0]]) : 0;
      const gasp = gate(t, burp, 6.15, 0.14);
      let pose = party(t, 4.3, 5.1, 2, 14, { x, s: 0.8, walk: 1, lhw: [g[0] - 15, g[1] + 9], rhw: [g[0] + 15, g[1] + 9], lhk: hk, rhk: hk * ramp(u, 0.6, 0), hi: work ? 6 * gate(p, 0.3, 0.8, 0.1) : 0, sq: work ? 0.12 * pulse(p, 0.2, 0.16) : 0, lean: cast - 8 * u * hk, rh: work ? K(p, [[0, [46, -26]], [0.74, [46, -26]], [0.8, [66, -74]], [0.88, [64, -60]], [1, [46, -26]]]) : [46, -26], look: [work ? K(p, [[0, -0.9], [0.4, -0.9], [0.5, 0.8], [0.9, 1], [1, n < 2 ? -0.9 : 1]]) : K(t, [[4.35, 1], [5.5, 1], [5.95, -0.9], [D, -0.9]]), work ? K(p, [[0, 0.5], [0.25, 0.6], [0.45, 0], [0.9, 0.2], [1, 0.5]]) : 0.5 - gasp], smile: 1, open: work ? 0.7 * pulse(p, 0.78, 0.22) : 0 });
      pose = blendPose(pose, { lh: [-50, -74], rh: [50, -74], open: 0.8, smile: 0.4, brow: 0.8, ears: 22, lean: -8, y: hop(ramp(t, burp + 0.02, burp + 0.3), 12) }, gasp);
      const h = s.rig("tofi", pose), show = toy && hk > 0.9 ? 1 : 0;
      s.put("g1", h.lh[0], h.lh[1], 0, 0.8, show); s.put("g2", h.rh[0], h.rh[1], 0, 0.8, show && u < 0.04 ? 1 : 0);
    },
  },
  pretend: {
    dur: 6,
    still: 1.5,
    svg: () => P("mast", `<path d="M0,0 V-128" stroke="#a87342" stroke-width="7" stroke-linecap="round"/><path data-p="sail" fill="#fffdf6"/><g transform="translate(28,-76) scale(1.200)">${heart("#e07a5f")}</g>`) + tofiMarkup() + P("boat", `<path d="M-88,-46 H88 L70,8 H-70Z" fill="#d99a5b"/><path d="M-88,-46 H88 L85,-36 H-85Z" fill="#c98f5a"/><path d="M-30,-36 L-34,-10 M34,-36 L36,-12" stroke="#a87342" stroke-width="2.500" opacity=".5"/><path d="M-62,-18 h22 M44,-22 h20" stroke="#a87342" stroke-width="3" opacity=".5" stroke-linecap="round"/>`) + P("fish", `<path d="M-20,0 C-10,-14 10,-14 18,0 C10,14 -10,14 -20,0Z M16,0 L30,-10 V10Z" fill="#ee7f63"/><circle cx="-9" cy="-3" r="2.600" fill="#4a2a22"/>`) + `<path data-p="w1" fill="#6db7d6"/><path data-p="w2" fill="#4f9cc0"/>` + P("bird", `<path data-p="wing" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`),
    run(t, s) {
      const D = 6, r = cyc(t, D, 2) * 6, y = cyc(t, D, 2, 1) * 6, a = (r * Math.PI) / 180;
      const piv = [168, 182 + y], ride = (u, v) => [piv[0] + u * Math.cos(a) - v * Math.sin(a), piv[1] + u * Math.sin(a) + v * Math.cos(a)];
      const m = ride(34, -26), foot = ride(-30, -18);
      s.put("mast", m[0], m[1], r); s.put("boat", piv[0], piv[1], r);
      const f = cyc(t, D, 3) * 5;
      s.attr("sail", "d", `M4,-126 Q${64 + f},-96 ${58 + f},-44 L4,-40Z`);
      const wave = (y0, h, ph) => { let d = `M-40,240 L-40,${y0}`; for (let x = -40; x <= 380; x += 20) d += ` L${x},${(y0 + Math.sin(x / 34 + ph) * h).toFixed(1)}`; return d + " L380,240Z"; };
      s.attr("w1", "d", wave(188, 6, (TAU * 2 * t) / D)); s.attr("w2", "d", wave(204, 5, (-TAU * 3 * t) / D)); s.attr("w1", "opacity", 0.9);
      // a fish leaps past and the captain waves hello
      const q = ramp(t, 2.6, 3.8), hi = gate(t, 2.5, 4.3, 0.3), [fx, fy] = arc(q, [70, 214], [36, 216], 88);
      s.put("fish", fx, fy, lerp(70, -80, q), 1, q > 0 && q < 1 ? 1 : 0);
      const lk = K(t, [[0, 0.9], [2.4, 0.7], [2.8, -1], [4.1, -1], [4.6, 0.9], [6, 0.9]]);
      s.rig("tofi", { x: foot[0], ground: foot[1], shade: 0, s: 0.95, lean: r * 0.9 - hi * 4, rhw: [m[0] - 2 + Math.sin(a) * 58, m[1] - 58], lh: xy([-52, -52], [-60, -88 + Math.sin(t * 13) * 9], hi), look: [lk, lerp(-0.4, 0.1, hi)], open: 0.35 + cyc(t, D, 4) * 0.15 + hi * 0.4, smile: 1, sq: cyc(t, D, 2, 2) * 0.03 });
      const u = t / D, w = cyc(t, D, 12) * 8;
      s.put("bird", 372 - u * 404, 40 + cyc(t, D, 2) * 8, 0, 1, gate(u, 0, 1, 0.05)); s.attr("wing", "d", `M-16,${(-w).toFixed(1)} Q-6,-8 0,0 Q6,-8 16,${(-w).toFixed(1)}`);
    },
  },

  /* ---------------- רגעים של האפליקציה ---------------- */
  idle: {
    dur: 9,
    still: 1.5,
    svg: (o) => tofiMarkup("tofi", "tofi", o.bloom || 0),
    run(t, s) {
      const wave = gate(t, 0.9, 3, 0.35), lk = K(t, [[0, 0], [3.6, 0], [4, -1], [5, -1], [5.4, 1], [6.4, 1], [6.8, 0], [9, 0]]);
      const f = ramp(t, 7.25, 7.8), air = Math.sin(f * Math.PI);
      s.rig("tofi", { x: 170, y: hop(f, 26), sq: 0.13 * pulse(t, 7, 0.28) - air * 0.05 + thud(t, 7.8, 0.14), rh: xy(xy([46, -26], [58, -86 + Math.sin(t * 14) * 8], wave), [54, -76], air), lh: xy([-46, -26], [-54, -76], air), look: [lk, 0], open: Math.max(wave * 0.6, air * 0.9), smile: 1, lean: wave * -4 + lk * 4, ears: Math.abs(lk) * 6 });
    },
  },
  /* a game with no acted scene of its own: Tofi proudly shows the thing you play with (game.card in content.json) */
  show: {
    dur: 5,
    still: 0.9,
    svg: (o) => {
      const list = Array.from(new Intl.Segmenter("he", { granularity: "grapheme" }).segment(o.card || "🎈"), (x) => x.segment), pair = list.length > 1;
      return tofiMarkup() + `<ellipse data-p="sh" cx="0" cy="0" rx="${pair ? 62 : 42}" ry="7" fill="#3a2a20" opacity=".14"/>` + P("thing", list.map((e, i) => `<text x="${pair ? (i ? 45 : -26) : 0}" text-anchor="middle" font-size="${pair ? (i ? 56 : 84) : 104}">${e}</text>`).join(""));
    },
    run(t, s) {
      const nudge = thud(t, 1.9, 0.16) + thud(t, 4.2, 0.12), up = hop(ramp(t, 1.35, 1.9), 34) + hop(ramp(t, 3.7, 4.2), 24), wave = cyc(t, 5, 5) * 5;
      s.put("thing", 236, 176 - up, cyc(t, 5, 2) * 4, [1 + nudge * 0.6, 1 - nudge]);
      s.put("sh", 236, G, 0, 1 - up / 90);
      s.rig("tofi", party(t, 2.1, 3.5, 2, 30, { x: 86, rh: [58, -58 + wave], lh: [-46, -26], lean: 5, look: [0.9, -0.1 - up / 60], open: 0.35 + up / 70, smile: 1, ears: 6 }));
    },
  },
  cheer: {
    dur: 2,
    still: 0.45,
    svg: (o) => tofiMarkup("tofi", "tofi", o.bloom || 0),
    run(t, s) {
      const p = t % 1, f = ramp(p, 0.2, 0.76), c = Math.sin(f * Math.PI), up = K(p, [[0, 0], [0.18, -0.25], [0.34, 1, "out"], [0.68, 1], [0.86, 0], [1, 0]]);
      s.rig("tofi", { x: 170, y: hop(f, 58), sq: K(p, [[0, 0], [0.18, 0.18], [0.27, -0.14], [0.5, -0.03], [0.72, -0.08], [0.8, 0.2, "out"], [0.9, -0.04], [1, 0]]), rot: t > 1 ? 360 * EASE.io(f) : 0, lh: xy([-46, -26], [-44, -94], up), rh: xy([46, -26], [44, -94], up), lf: [-15 - c * 6, -c * 9], rf: [15 + c * 6, -c * 9], open: K(p, [[0, 0.5], [0.3, 1], [0.8, 1], [1, 0.5]]), smile: 1 });
    },
  },
  dance: {
    dur: 2,
    svg: () => tofiMarkup(),
    run(t, s, abs) {
      if (s.frozen) t = s.frozenAt;
      const a = Math.sin(t * Math.PI * 2), b = Math.sin(t * Math.PI * 4), step = Math.abs(a);
      s.rig("tofi", { x: 170 + a * 34, y: Math.abs(b) * 13, lean: a * 13, sq: 0.07 - Math.abs(b) * 0.12, lh: [-58, -60 + a * 34], rh: [58, -60 - a * 34], lf: [-16, a > 0 ? -step * 12 : 0], rf: [16, a < 0 ? -step * 12 : 0], open: s.frozen ? 0.2 : 0.8, brow: s.frozen ? 0.8 : 0, look: [a * 0.6, 0], blink: 0 });
    },
  },
  sleep: {
    dur: 6,
    still: 2,
    svg: (o) => [0, 1, 2].map((i) => P("z" + i, txt("z", 22, "#fff", 900))).join("") + tofiMarkup("tofi", "tofi", o.bloom || 0),
    run(t, s) {
      const b = cyc(t, 6, 2), twitch = pulse(t, 4.3, 0.5) * Math.sin(t * 26);
      s.rig("tofi", { x: 160, sq: 0.1 + b * 0.045, blink: 0.95, smile: 0.7, open: Math.max(0, -b) * 0.18, lh: [-34, -10], rh: [34, -10], lf: [-20, 0], rf: [20, 0], ears: -26 + twitch * 9, lean: 5 + cyc(t, 6, 1) * 3 });
      for (let i = 0; i < 3; i++) { const q = (t / 3 + i / 3) % 1; s.put("z" + i, 206 + q * 36 + Math.sin(q * 7) * 6, 104 - q * 66, 0, 0.6 + q * 0.7, Math.sin(q * Math.PI)); }
    },
  },
};

const FALLBACK_BY_WORLD = { forest: "jump", studio: "draw", words: "talk", riddles: "puzzle", village: "feelings" };

function mountScene(host, category, opts = {}) {
  const scene = SCENES[category] || SCENES[FALLBACK_BY_WORLD[opts.theme]] || SCENES.idle;
  const o = Object.assign({}, opts);
  host.innerHTML = `<svg class="scene" viewBox="${opts.box || "0 0 340 240"}" role="img" aria-label="${opts.label || "טופי מדגים את המשחק"}">${scene.svg(o)}</svg>`;
  return new Stage(host.firstElementChild, scene, o);
}
