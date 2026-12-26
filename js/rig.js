"use strict";
/* ------------------------------------------------------------------
   rig.js - the animation engine.
   A single ticker drives every live scene. Tofi (the companion) is a
   real rig: hands and feet are targets, ears and sprout are springs, so
   any game can be acted out by describing a few key poses.
------------------------------------------------------------------- */

const REDUCED_MOTION = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, p) => a + (b - a) * p;

const EASE = {
  lin: (p) => p,
  io: (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2),
  in: (p) => p * p * p,
  out: (p) => 1 - Math.pow(1 - p, 3),
  back: (p) => 1 + 2.7 * Math.pow(p - 1, 3) + 1.7 * Math.pow(p - 1, 2),
  bounce: (p) => {
    const n = 7.5625, d = 2.75;
    if (p < 1 / d) return n * p * p;
    if (p < 2 / d) return n * (p -= 1.5 / d) * p + 0.75;
    if (p < 2.5 / d) return n * (p -= 2.25 / d) * p + 0.9375;
    return n * (p -= 2.625 / d) * p + 0.984375;
  },
};

/* K(t, [[time, value, ease], ...]) - keyframes for numbers or [x, y] pairs */
function K(t, keys) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [t1, v1, e] = keys[i];
    if (t <= t1) {
      const [t0, v0] = keys[i - 1];
      const p = (EASE[e] || EASE.io)(t1 === t0 ? 1 : (t - t0) / (t1 - t0));
      return Array.isArray(v1) ? v1.map((v, n) => lerp(v0[n], v, p)) : lerp(v0, v1, p);
    }
  }
  return keys[keys.length - 1][1];
}
/* arc(p, from, to, height) - a thrown object's path */
function arc(p, a, b, h) {
  return [lerp(a[0], b[0], p), lerp(a[1], b[1], p) - 4 * h * p * (1 - p)];
}

/* ---------- ticker ---------- */
const Ticker = {
  items: new Set(),
  raf: 0,
  add(el, fn) {
    const item = { el, fn, t0: performance.now(), last: performance.now() };
    this.items.add(item);
    if (REDUCED_MOTION) {
      fn(0.9, 0.016);
      this.items.delete(item);
      return item;
    }
    if (!this.raf) this.raf = requestAnimationFrame(this.step);
    return item;
  },
  remove(item) {
    this.items.delete(item);
  },
  step(now) {
    Ticker.items.forEach((it) => {
      if (!it.el.isConnected) return Ticker.items.delete(it);
      const dt = clamp((now - it.last) / 1000, 0, 0.05);
      it.last = now;
      if (it.hold || it.el.getClientRects().length === 0) return;
      it.time = (it.time || 0) + dt;
      it.fn(it.time, dt);
    });
    Ticker.raf = Ticker.items.size ? requestAnimationFrame(Ticker.step) : 0;
  },
};

/* ---------- character ---------- */
const SKINS = {
  tofi: { a: "#ffd9a0", b: "#f3a45f", c: "#d97a42", belly: "#fff1d8", ear: "#f7b9a0", sprout: "#6fae7f", sprout2: "#4f8f69" },
  luli: { a: "#d9d4f7", b: "#a99ee0", c: "#7d70bd", belly: "#f4f1ff", ear: "#efb7d2", sprout: "#f2b84f", sprout2: "#d9922c" },
};

function skinDefs() {
  return Object.entries(SKINS)
    .map(
      ([k, s]) => `
    <radialGradient id="${k}-body" cx="38%" cy="26%" r="82%">
      <stop offset="0%" stop-color="${s.a}"/><stop offset="58%" stop-color="${s.b}"/><stop offset="100%" stop-color="${s.c}"/>
    </radialGradient>
    <radialGradient id="${k}-belly" cx="50%" cy="35%" r="70%">
      <stop offset="0%" stop-color="${s.belly}"/><stop offset="100%" stop-color="${s.belly}" stop-opacity="0.35"/>
    </radialGradient>
    <linearGradient id="${k}-leaf" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${s.sprout}"/><stop offset="100%" stop-color="${s.sprout2}"/>
    </linearGradient>`
    )
    .join("");
}

/* bloom: 0 = two leaves, 1 = bud, 2 = flower, 3 = big flower */
function tofiMarkup(skin = "tofi", name = "tofi", bloom = 0) {
  const s = SKINS[skin];
  const flower =
    bloom >= 2
      ? `<g transform="translate(0,-25) scale(${bloom >= 3 ? 1.25 : 0.95})">${[0, 72, 144, 216, 288]
          .map((d) => `<ellipse cx="0" cy="-6.5" rx="4.6" ry="6.6" fill="#f28d86" transform="rotate(${d})"/>`)
          .join("")}<circle r="4.2" fill="#ffd166"/></g>`
      : bloom === 1
      ? `<path d="M0,-34 C6,-30 6,-22 0,-20 C-6,-22 -6,-30 0,-34Z" fill="#f28d86"/>`
      : "";
  return `
  <g data-rig="${name}" data-skin="${skin}">
    <ellipse data-b="shadow" cx="0" cy="0" rx="34" ry="6" fill="#3a2a20" opacity=".18"/>
    <g data-b="root">
      <g data-b="back"></g>
      <path data-b="legL" fill="none" stroke="${s.c}" stroke-width="11" stroke-linecap="round"/>
      <path data-b="legR" fill="none" stroke="${s.c}" stroke-width="11" stroke-linecap="round"/>
      <ellipse data-b="footL" rx="11.5" ry="6.4" fill="${s.c}"/>
      <ellipse data-b="footR" rx="11.5" ry="6.4" fill="${s.c}"/>
      <g data-b="body">
        <g data-b="earL"><path d="M0,0 C-14,-20 -36,-22 -43,-9 C-38,4 -16,10 0,8Z" fill="url(#${skin}-body)"/><path d="M-6,1 C-15,-10 -28,-13 -35,-8 C-30,1 -16,5 -6,4Z" fill="${s.ear}" opacity=".85"/></g>
        <g data-b="earR"><path d="M0,0 C14,-20 36,-22 43,-9 C38,4 16,10 0,8Z" fill="url(#${skin}-body)"/><path d="M6,1 C15,-10 28,-13 35,-8 C30,1 16,5 6,4Z" fill="${s.ear}" opacity=".85"/></g>
        <g data-b="sprout" transform="translate(0,-80)">
          <path d="M0,3 C-1,-6 1,-12 0,-20" stroke="${s.sprout2}" stroke-width="4" fill="none" stroke-linecap="round"/>
          <path d="M0,-17 C-5,-32 -21,-33 -25,-28 C-22,-17 -9,-12 0,-17Z" fill="url(#${skin}-leaf)"/>
          <path d="M0,-17 C5,-30 18,-31 22,-26 C20,-16 9,-12 0,-17Z" fill="url(#${skin}-leaf)"/>
          ${flower}
        </g>
        <path d="M0,-82 C25,-82 38,-64 40,-42 C42,-18 26,-8 0,-8 C-26,-8 -42,-18 -40,-42 C-38,-64 -25,-82 0,-82Z" fill="url(#${skin}-body)"/>
        <ellipse cx="0" cy="-28" rx="24" ry="17" fill="url(#${skin}-belly)"/>
        <path d="M-22,-70 C-12,-79 4,-80 12,-77" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none" opacity=".35"/>
        <g data-b="face">
          <ellipse cx="-25" cy="-43" rx="6.5" ry="4.4" fill="#ee7f63" opacity=".55"/>
          <ellipse cx="25" cy="-43" rx="6.5" ry="4.4" fill="#ee7f63" opacity=".55"/>
          <g data-b="eyeL"><ellipse rx="6.4" ry="7.8" fill="#3b2a22"/><circle cx="2" cy="-3" r="2.5" fill="#fff"/><circle cx="-2" cy="3" r="1.2" fill="#fff" opacity=".7"/></g>
          <g data-b="eyeR"><ellipse rx="6.4" ry="7.8" fill="#3b2a22"/><circle cx="2" cy="-3" r="2.5" fill="#fff"/><circle cx="-2" cy="3" r="1.2" fill="#fff" opacity=".7"/></g>
          <path data-b="browL" stroke="${s.c}" stroke-width="3" stroke-linecap="round" fill="none"/>
          <path data-b="browR" stroke="${s.c}" stroke-width="3" stroke-linecap="round" fill="none"/>
          <path data-b="mouth" stroke="#3b2a22" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
          <path data-b="tongue" fill="#ee7f63"/>
        </g>
      </g>
      <g data-b="front">
        <path data-b="armL" fill="none" stroke="${s.b}" stroke-width="10" stroke-linecap="round"/>
        <path data-b="armR" fill="none" stroke="${s.b}" stroke-width="10" stroke-linecap="round"/>
        <circle data-b="handL" r="7.4" fill="${s.b}"/>
        <circle data-b="handR" r="7.4" fill="${s.b}"/>
      </g>
    </g>
  </g>`;
}

const ARM = 75; // the longest an arm may ever get, in rig units

class Rig {
  constructor(g, scale = 1) {
    this.g = g;
    this.scale = scale;
    this.p = {};
    g.querySelectorAll("[data-b]").forEach((n) => (this.p[n.dataset.b] = n));
    this.spring = { v: 0, a: 0 };
    this.lastX = null;
    this.lastY = null;
    this.vx = 0;
    this.vy = 0;
    this.behind = { L: false, R: false };
  }
  /* moves an arm behind the body, or back in front of it (touches the DOM only on a change) */
  layer(side, back) {
    if (this.behind[side] === back) return;
    this.behind[side] = back;
    this.p[back ? "back" : "front"].append(this.p["arm" + side], this.p["hand" + side]);
  }
  /* t in seconds; pose is any subset of the fields below. y is height above the ground.
     lean      tilts the body over planted feet (rot turns the whole figure, feet included)
     hi        lifts the body off its feet: tiptoes, a long stretch
     lhw, rhw  hand targets in scene coordinates, so a hand really holds its prop;
               lhk, rhk (0..1) blend them with lh, rh
     lb, rb    that arm goes behind the body
     walk      0..1, steps the feet by distance travelled
     toe       turns the right foot, for a raised leg
     shy, shade   shadow offset below the ground line, and its strength
     Returns where the hands ended up, in scene coordinates. */
  pose(t, dt, q) {
    const breathe = Math.sin(t * 2.6) * 0.012;
    const P = Object.assign(
      { x: 0, y: 0, ground: 0, rot: 0, sq: 0, flip: 1, lh: [-46, -26], rh: [46, -26], lf: [-15, 0], rf: [15, 0], look: [0, 0], smile: 0.8, open: 0, brow: 0, blink: null, ears: 0, s: 1, lean: 0, hi: 0, lhw: null, rhw: null, lhk: 1, rhk: 1, lb: false, rb: false, walk: 0, shy: 0, shade: 1, toe: 0 },
      q
    );
    const S = P.s * this.scale, height = P.y - P.ground;
    if (this.lastX !== null && dt > 0) {
      const vx = (P.x - this.lastX) / dt, vy = (height - this.lastY) / dt;
      this.vx = lerp(this.vx, clamp(vx, -400, 400), 0.35);
      this.vy = lerp(this.vy, clamp(vy, -500, 500), 0.35);
    }
    this.lastX = P.x;
    this.lastY = height;
    // spring for ears and sprout: follows the body late, overshoots, settles
    const target = -this.vx * 0.11 * P.flip - (P.rot + P.lean) * 0.5;
    const sp = this.spring;
    sp.v += ((target - sp.a) * 130 - sp.v * 9) * Math.min(dt, 0.033);
    sp.a += sp.v * Math.min(dt, 0.033);
    const lift = clamp(-this.vy * 0.07, -30, 34);

    // steps are tied to distance, so the feet never skate and always loop
    const lf = [P.lf[0], P.lf[1]], rf = [P.rf[0], P.rf[1]];
    let y = P.y, swing = 0;
    if (P.walk) {
      const amp = P.walk * clamp(Math.abs(this.vx) / 60, 0, 1), sn = Math.sin(P.x * 0.1), cs = Math.cos(P.x * 0.1);
      lf[0] += sn * 9 * amp; rf[0] -= sn * 9 * amp;
      lf[1] -= Math.max(0, cs) * 9 * amp; rf[1] -= Math.max(0, -cs) * 9 * amp;
      y += Math.abs(cs) * 3 * amp;
      swing = sn * 7 * amp;
    }
    const set = (k, v) => this.p[k].setAttribute("transform", v);
    this.g.setAttribute("transform", `translate(${P.x.toFixed(2)},${P.ground.toFixed(2)}) scale(${S.toFixed(3)})`);
    const h = clamp(1 - (y + P.shy) / 170, 0.35, 1);
    set("shadow", `translate(0,${(P.shy / S).toFixed(2)}) scale(${h.toFixed(3)})`);
    this.p.shadow.setAttribute("opacity", (0.2 * h * P.shade).toFixed(3));
    const sq = P.sq + breathe;
    const sx = 1 + sq, sy = 1 - sq;
    set("root", `translate(0,${(-y / S).toFixed(2)}) scale(${P.flip},1) rotate(${P.rot.toFixed(2)},0,-40)`);
    set("body", `translate(0,${(-P.hi).toFixed(2)}) rotate(${P.lean.toFixed(2)},0,-8) scale(${sx.toFixed(3)},${sy.toFixed(3)})`);
    const ear = P.ears + lift;
    set("earL", `translate(-27,-64) rotate(${(sp.a * 0.7 + ear + Math.sin(t * 1.7) * 2).toFixed(2)})`);
    set("earR", `translate(27,-64) rotate(${(sp.a * 0.7 - ear - Math.sin(t * 1.7 + 0.5) * 2).toFixed(2)})`);
    set("sprout", `translate(0,-80) rotate(${clamp(sp.a * 1.5 + Math.sin(t * 2.1) * 3, -48, 48).toFixed(2)}) scale(1,${clamp(1 - sq * 1.4, 0.7, 1.3).toFixed(3)})`);

    const limb = (k, from, to, bend, dip = 0) => {
      const mx = (from[0] + to[0]) / 2, my = (from[1] + to[1]) / 2;
      const dx = to[0] - from[0], dy = to[1] - from[1];
      const len = Math.hypot(dx, dy) || 1;
      const b = bend * clamp(1.5 - len / 46, 0.15, 1.2);
      this.p[k].setAttribute("d", `M${from[0].toFixed(1)},${from[1].toFixed(1)} Q${(mx - (dy / len) * b).toFixed(1)},${lerp(my + (dx / len) * b, -3 - P.hi, dip).toFixed(1)} ${to[0].toFixed(1)},${to[1].toFixed(1)}`);
    };
    const turn = (p, deg, cy) => {
      const a = (deg * Math.PI) / 180, c = Math.cos(a), n = Math.sin(a), v = p[1] - cy;
      return [p[0] * c - v * n, p[0] * n + v * c + cy];
    };
    const toLocal = (w) => turn([((w[0] - P.x) / S) * P.flip, (w[1] - P.ground + y) / S], -P.rot, -40);
    const toWorld = (p) => { const q = turn(p, P.rot, -40); return [P.x + q[0] * P.flip * S, P.ground - y + q[1] * S]; };
    const arm = (side, sgn, own, world, k, back) => {
      const lifted = (p) => { const q = turn(p, P.lean, -8); return [q[0], q[1] - P.hi]; };
      const from = lifted([sgn * (back ? 13 : 36) * sx, -43 * sy]);
      let to = lifted([own[0], own[1] - sgn * swing]);
      if (world && k > 0) { const w = toLocal(world); to = [lerp(to[0], w[0], k), lerp(to[1], w[1], k)]; }
      const reach = Math.hypot(to[0] - from[0], to[1] - from[1]);
      if (reach > ARM) to = [lerp(from[0], to[0], ARM / reach), lerp(from[1], to[1], ARM / reach)];
      this.layer(side, back);
      // a front arm that reaches across dips under the chin instead of over the face
      const over = back ? 0 : clamp((16 - sgn * to[0]) / 16, 0, 1) * clamp((to[1] + P.hi + 66) / 14, 0, 1);
      limb("arm" + side, [from[0], from[1] + 8 * over], to, sgn * -13, over);
      set("hand" + side, `translate(${to[0].toFixed(1)},${to[1].toFixed(1)})`);
      return toWorld(to);
    };
    const hands = { lh: arm("L", -1, P.lh, P.lhw, P.lhk, !!P.lb), rh: arm("R", 1, P.rh, P.rhw, P.rhk, !!P.rb), s: S };
    limb("legL", [-14 * sx, -16 * sy - P.hi], [lf[0], lf[1] - 5], 6);
    limb("legR", [14 * sx, -16 * sy - P.hi], [rf[0], rf[1] - 5], -6);
    set("footL", `translate(${(lf[0] - 3).toFixed(1)},${(lf[1] - 5).toFixed(1)})`);
    set("footR", `translate(${(rf[0] + 3).toFixed(1)},${(rf[1] - 5).toFixed(1)}) rotate(${P.toe.toFixed(1)})`);

    // face
    const phase = t % 3.7;
    let lid = P.blink === null ? (phase < 0.13 ? Math.abs(phase / 0.065 - 1) : 1) : 1 - P.blink;
    lid = clamp(lid, 0.08, 1.25);
    const lx = clamp(P.look[0], -1, 1) * 4.5, ly = clamp(P.look[1], -1, 1) * 3.5;
    set("face", `translate(${(lx * 0.8).toFixed(2)},${(ly * 0.8).toFixed(2)})`);
    set("eyeL", `translate(${(-14 + lx).toFixed(2)},${(-53 + ly).toFixed(2)}) scale(1,${lid.toFixed(2)})`);
    set("eyeR", `translate(${(14 + lx).toFixed(2)},${(-53 + ly).toFixed(2)}) scale(1,${lid.toFixed(2)})`);
    const br = P.brow; // -1 angry, +1 worried
    this.p.browL.setAttribute("d", `M-21,${-66 - br * -3} L-8,${-66 - br * 5}`);
    this.p.browR.setAttribute("d", `M21,${-66 - br * -3} L8,${-66 - br * 5}`);
    this.p.browL.setAttribute("opacity", Math.min(1, Math.abs(br) * 1.6));
    this.p.browR.setAttribute("opacity", Math.min(1, Math.abs(br) * 1.6));
    const w = 8.5 - P.open * 1.5, c = P.smile * 6, o = P.open * 13;
    const my = -40;
    if (P.open > 0.06) {
      this.p.mouth.setAttribute("d", `M${-w},${my} Q0,${my + c * 0.35} ${w},${my} Q${w * 0.8},${my + o + 2} 0,${my + o + 2} Q${-w * 0.8},${my + o + 2} ${-w},${my}Z`);
      this.p.mouth.setAttribute("fill", "#6b2f2a");
      this.p.tongue.setAttribute("d", `M${-w * 0.55},${my + o * 0.8} Q0,${my + o * 0.45} ${w * 0.55},${my + o * 0.8} Q0,${my + o + 2.5} ${-w * 0.55},${my + o * 0.8}Z`);
    } else {
      this.p.mouth.setAttribute("d", `M${-w},${my - c * 0.15} Q0,${my + c * 1.5} ${w},${my - c * 0.15}`);
      this.p.mouth.setAttribute("fill", "none");
      this.p.tongue.setAttribute("d", "");
    }
    return hands;
  }
}

/* ---------- scene runner ---------- */
class Stage {
  constructor(svg, scene, opts = {}) {
    this.svg = svg;
    this.scene = scene;
    this.opts = opts;
    this.rigs = {};
    svg.querySelectorAll("[data-rig]").forEach((g) => (this.rigs[g.dataset.rig] = new Rig(g, (scene.scales || {})[g.dataset.rig] || 1)));
    this.props = {};
    svg.querySelectorAll("[data-p]").forEach((n) => (this.props[n.dataset.p] = n));
    this.item = Ticker.add(svg, (t, dt) => this.tick(t, dt));
  }
  tick(t, dt) {
    this.t = t;
    this.dt = dt;
    const d = this.scene.dur || 4;
    this.scene.run(REDUCED_MOTION ? this.scene.still || d * 0.4 : t % d, this, t);
  }
  rig(name, pose) {
    if (this.rigs[name]) return this.rigs[name].pose(this.t, this.dt, Object.assign({ ground: 196 }, pose));
  }
  put(name, x, y, rot = 0, scale = 1, opacity) {
    const n = this.props[name];
    if (!n) return;
    const s = Array.isArray(scale) ? `${scale[0].toFixed(3)},${scale[1].toFixed(3)}` : Math.max(scale, 0.001).toFixed(3);
    n.setAttribute("transform", `translate(${x.toFixed(2)},${y.toFixed(2)}) rotate(${rot.toFixed(2)}) scale(${s})`);
    if (opacity !== undefined) n.setAttribute("opacity", clamp(opacity, 0, 1).toFixed(3));
  }
  /* a hand drawn over its prop, so the fingers close around it */
  grip(name, hand, scale) {
    this.put(name, hand[0], hand[1], 0, scale);
  }
  /* point at fraction p of a drawn path; measured once, then read from a table */
  along(name, p) {
    this.paths = this.paths || {};
    let pts = this.paths[name];
    if (!pts) {
      const e = this.props[name], L = e.getTotalLength();
      pts = this.paths[name] = Array.from({ length: 65 }, (_, i) => { const q = e.getPointAtLength((L * i) / 64); return [q.x, q.y]; });
    }
    const f = clamp(p, 0, 1) * 64, i = Math.min(63, Math.floor(f));
    return [lerp(pts[i][0], pts[i + 1][0], f - i), lerp(pts[i][1], pts[i + 1][1], f - i)];
  }
  attr(name, k, v) {
    if (this.props[name]) this.props[name].setAttribute(k, v);
  }
}
