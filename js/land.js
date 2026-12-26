"use strict";
/* ------------------------------------------------------------------
   land.js - the five illustrated worlds.
   The sky follows the name of the app: every session starts in golden
   afternoon light (sun = 0) and ends at sunset (sun = 1).
------------------------------------------------------------------- */

const THEMES = {
  forest: { sky: ["#74c3d6", "#fdebb8"], hills: ["#b5d6b4", "#8cc09a", "#5fa07e", "#468568"], accent: "#e07a5f", deep: "#2f6650", soft: "#e4f1e2", path: "#f6e3bd", pathEdge: "#d8b981" },
  studio: { sky: ["#f7a98b", "#ffe9b8"], hills: ["#fddcc0", "#f8c0a2", "#f0a389", "#e08b74"], accent: "#3f9088", deep: "#9c4333", soft: "#fdebe0", path: "#fff6e2", pathEdge: "#ecc48f" },
  words: { sky: ["#8fb3ea", "#f6dcec"], hills: ["#cfd3f4", "#a9aee6", "#8086cf", "#646ab6"], accent: "#ef8a62", deep: "#434892", soft: "#ebecfb", path: "#fff3d6", pathEdge: "#d9c08c" },
  riddles: { sky: ["#2f7288", "#f7cf97"], hills: ["#8fbfbb", "#4f9a9a", "#327b80", "#235f68"], accent: "#f2b84f", deep: "#174952", soft: "#dff0ee", path: "#f4deb2", pathEdge: "#c9a565" },
  village: { sky: ["#f2a97c", "#ffe6c4"], hills: ["#f4d9a4", "#e3c67e", "#bdb468", "#8d9a55"], accent: "#d65f72", deep: "#8a4f22", soft: "#fdf0dc", path: "#fff4e0", pathEdge: "#e2b98a" },
};

function rng(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}
const mix = (a, b, p) => {
  const h = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const A = h(a), B = h(b);
  return "#" + A.map((v, i) => Math.round(lerp(v, B[i], p)).toString(16).padStart(2, "0")).join("");
};

/* One hill line. Every world has its own edge: rolling, cut paper or puffy cloud.
   at(x) gives the height of the line, so trees and houses really stand on the ground. */
function crest(w, y, amp, seed, style = "roll") {
  const r = rng(seed);
  if (style !== "roll") {
    let d = `M-20,${y.toFixed(1)}`, x = -20, up = 0;
    while (x < w + 20) {
      const step = style === "scallop" ? w * 0.085 : w * (0.13 + r() * 0.13), ny = style === "scallop" ? y + Math.sin((x / w) * 5 + seed) * amp * 0.8 : y + (r() - 0.5) * amp;
      up = style === "scallop" ? step * 0.4 : step * 0.36;
      x += step;
      d += ` A${(step * 0.53).toFixed(1)},${up.toFixed(1)} 0 0 1 ${x.toFixed(1)},${ny.toFixed(1)}`;
    }
    return { d, x, at: (v) => (style === "scallop" ? y + Math.sin((v / w) * 5 + seed) * amp * 0.8 - w * 0.03 : y - w * 0.02) };
  }
  const n = 5, pts = [[-20, y]];
  for (let i = 1; i <= n; i++) pts.push([-20 + ((w + 40) * i) / n, y + (r() - 0.5) * amp * 2]);
  let d = `M-20,${y.toFixed(1)}`;
  for (let i = 1; i <= n; i++) { const [px, py] = pts[i - 1], [x, yy] = pts[i], mx = (px + x) / 2; d += ` C${mx.toFixed(0)},${py.toFixed(1)} ${mx.toFixed(0)},${yy.toFixed(1)} ${x.toFixed(0)},${yy.toFixed(1)}`; }
  const at = (x) => { const i = clamp(Math.floor(((x + 20) / (w + 40)) * n), 0, n - 1), [x0, y0] = pts[i], [x1, y1] = pts[i + 1], p = clamp((x - x0) / (x1 - x0), 0, 1); return lerp(y0, y1, p * p * (3 - 2 * p)); };
  return { d, x: w + 20, at };
}
const under = (c, bottom) => `${c.d} L${c.x.toFixed(0)},${bottom} L-20,${bottom}Z`;
/* which edge each layer gets, from far to near */
const EDGES = { forest: ["roll", "roll", "roll", "roll"], studio: ["roll", "scallop", "roll", "scallop"], words: ["puff", "puff", "puff", "roll"], riddles: ["roll", "roll", "roll", "roll"], village: ["roll", "roll", "roll", "roll"] };

/* ---------- decorations; origin = foot on the ground ---------- */
const sway = (inner, i) => `<g class="sway" style="animation-delay:${-(i * 0.73) % 5}s">${inner}</g>`;
const DECO = {
  roundTree: (c1, c2) => `<path d="M-5,0 L-3,-34 H3 L5,0Z" fill="#8a5f3c"/><circle cx="-14" cy="-44" r="18" fill="${c2}"/><circle cx="15" cy="-42" r="17" fill="${c2}"/><circle cy="-60" r="23" fill="${c1}"/><circle cx="-7" cy="-68" r="9" fill="#fff" opacity=".16"/>`,
  pine: (c1, c2) => `<rect x="-4" y="-16" width="8" height="16" rx="2" fill="#7a5233"/><path d="M0,-52 L27,-12 Q0,-4 -27,-12Z" fill="${c2}"/><path d="M0,-72 L22,-34 Q0,-26 -22,-34Z" fill="${c1}"/><path d="M0,-90 L16,-56 Q0,-49 -16,-56Z" fill="${mix(c1, "#ffffff", 0.14)}"/>`,
  mushroom: (c) => `<path d="M-6,0 C-5,-8 -5,-12 -5,-17 H5 C5,-12 5,-8 6,0Z" fill="#fff4e0"/><path d="M-19,-15 C-17,-36 17,-36 19,-15 C10,-10 -10,-10 -19,-15Z" fill="${c}"/><circle cx="-7" cy="-22" r="3" fill="#fff"/><circle cx="6" cy="-26" r="3.600" fill="#fff"/><circle cx="11" cy="-18" r="2" fill="#fff"/>`,
  pencil: (c) => `<g transform="rotate(7)"><rect x="-10" y="-74" width="20" height="78" fill="${c}"/><rect x="-10" y="-74" width="7" height="78" fill="#fff" opacity=".25"/><path d="M-10,-74 L0,-98 L10,-74Z" fill="#ffe3bd"/><path d="M-3.700,-89 L0,-98 L3.700,-89Z" fill="${c}"/></g>`,
  brush: (c) => `<g transform="rotate(-8)"><rect x="-5" y="-60" width="10" height="64" rx="4" fill="#a86c3f"/><rect x="-8" y="-68" width="16" height="12" rx="2" fill="#cdd5da"/><path d="M-8,-68 C-14,-84 -3,-92 1,-104 C5,-92 14,-84 8,-68Z" fill="${c}"/></g>`,
  pot: (c) => `<path d="M-17,-26 H17 L14,0 H-14Z" fill="#fff"/><ellipse cy="-26" rx="17" ry="5.500" fill="${c}"/><path d="M-13,-25 q2,14 6,12 q3,-2 2,-12Z" fill="${c}"/>`,
  book: (c, l) => `<g><path d="M-26,0 V-34 Q-13,-42 0,-34 Q13,-42 26,-34 V0 Q13,-8 0,0 Q-13,-8 -26,0Z" fill="${c}"/><path d="M-22,-4 V-33 Q-11,-39 0,-31 Q11,-39 22,-33 V-4 Q11,-10 0,-3 Q-11,-10 -22,-4Z" fill="#fffdf6"/><text x="-11" y="-14" text-anchor="middle" font-family="Rubik" font-weight="800" font-size="15" fill="${c}">${l}</text><path d="M6,-24 H17 M6,-18 H17 M6,-12 H13" stroke="${c}" stroke-width="2" opacity=".5"/></g>`,
  letter: (c, l) => `<path d="M0,0 C6,-10 -6,-20 0,-32" stroke="#fff" stroke-width="1.600" fill="none" opacity=".8"/><g class="bob"><path d="M0,-76 C18,-76 23,-58 17,-46 C13,-38 6,-32 0,-32 C-6,-32 -13,-38 -17,-46 C-23,-58 -18,-76 0,-76Z" fill="${c}"/><ellipse cx="-8" cy="-64" rx="4" ry="6" fill="#fff" opacity=".5"/><text y="-48" text-anchor="middle" font-family="Rubik" font-weight="900" font-size="21" fill="#fff">${l}</text></g>`,
  puzzleTree: (c1, c2) => `<path d="M-5,0 L-3,-36 H3 L5,0Z" fill="#8a5f3c"/><path d="M-26,-84 H-8 A9,9 0 1 1 8,-84 H26 V-66 A9,9 0 1 1 26,-50 V-34 H-26 V-50 A9,9 0 1 0 -26,-66Z" fill="${c1}"/><path d="M-26,-34 H26 V-44 H-26Z" fill="${c2}" opacity=".5"/><circle cx="-12" cy="-70" r="6" fill="#fff" opacity=".2"/>`,
  lantern: (c) => `<path d="M0,0 V-46 Q0,-56 12,-56" stroke="#7a5233" stroke-width="4" fill="none" stroke-linecap="round"/><circle class="glow" cx="14" cy="-38" r="22" fill="${c}" opacity=".3"/><rect x="6" y="-50" width="16" height="22" rx="6" fill="${c}"/><rect x="9" y="-46" width="5" height="13" rx="2.500" fill="#fff" opacity=".6"/>`,
  house: (c, roof) => `<rect x="-24" y="-38" width="48" height="38" rx="3" fill="${c}"/><path d="M-31,-36 L0,-66 L31,-36Z" fill="${roof}" stroke="${roof}" stroke-width="5" stroke-linejoin="round"/><rect x="11" y="-64" width="8" height="18" fill="${roof}"/><path d="M-7,0 V-15 A7,7 0 0 1 7,-15 V0Z" fill="${roof}"/><g class="win"><rect x="-19" y="-29" width="9" height="10" rx="2" fill="#ffd76b"/><rect x="11" y="-29" width="9" height="10" rx="2" fill="#ffd76b"/></g>`,
  heartTree: (c1, c2) => `<path d="M-4,0 L-3,-36 H3 L4,0Z" fill="#8a5f3c"/><path d="M0,-28 C-42,-54 -28,-86 -10,-82 C-4,-81 0,-74 0,-71 C0,-74 4,-81 10,-82 C28,-86 42,-54 0,-28Z" fill="${c1}"/><path d="M-20,-66 C-20,-73 -15,-76 -11,-75" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round" opacity=".45"/>`,
  bush: (c1, c2) => `<path d="M-30,0 C-36,-16 -20,-24 -12,-18 C-8,-32 14,-32 16,-18 C28,-24 36,-10 30,0Z" fill="${c1}"/><path d="M-22,-8 C-22,-14 -14,-16 -10,-12" stroke="#fff" stroke-width="3" fill="none" opacity=".25" stroke-linecap="round"/>`,
  crystal: (c1, c2) => `<path d="M-20,0 L-24,-22 L-15,-34 L-7,-20 L-6,0Z" fill="${c2}"/><path d="M4,0 L6,-26 L15,-38 L23,-24 L20,0Z" fill="${c2}"/><path d="M-11,0 L-13,-46 L0,-66 L12,-46 L10,0Z" fill="${c1}"/><path d="M-11,0 L-13,-46 L0,-66 L-1,0Z" fill="#fff" opacity=".28"/>`,
  sign: (c) => `<path d="M-3,0 V-40 H3 V0Z" fill="#8a5f3c"/><rect x="-21" y="-68" width="42" height="34" rx="9" fill="${c}"/><text y="-42" text-anchor="middle" font-family="Rubik" font-weight="900" font-size="26" fill="#174952">?</text>`,
  cube: (c, d, l) => `<rect x="-21" y="-42" width="42" height="42" rx="8" fill="${c}"/><path d="M-21,-10 V-8 A8,8 0 0 0 -13,0 H13 A8,8 0 0 0 21,-8 V-10 A8,8 0 0 1 13,-5 H-13 A8,8 0 0 1 -21,-10Z" fill="${d}"/><text y="-12" text-anchor="middle" font-family="Rubik" font-weight="900" font-size="28" fill="#fff">${l}</text>`,
  palette: () => `<path d="M-30,-10 C-34,-34 -8,-48 14,-42 C36,-36 38,-14 24,-10 C14,-8 16,0 4,0 C-12,2 -28,2 -30,-10Z" fill="#fff4dc"/><circle cx="-16" cy="-16" r="5" fill="#ee7f63"/><circle cx="-10" cy="-29" r="5" fill="#f2b84f"/><circle cx="5" cy="-34" r="5" fill="#3f9088"/><circle cx="19" cy="-27" r="5" fill="#8f86cf"/>`,
  lamp: () => `<path d="M-2.500,0 V-62 H2.500 V0Z" fill="#6b5a4a"/><path d="M-10,0 H10 L6,-6 H-6Z" fill="#6b5a4a"/><circle class="glow" cy="-70" r="20" fill="#ffd76b" opacity=".3"/><circle cy="-70" r="9" fill="#ffe9a8"/><path d="M-9,-78 H9 L0,-86Z" fill="#6b5a4a"/>`,
  rock: () => `<path d="M-18,0 C-20,-14 -8,-19 2,-17 C14,-16 20,-8 18,0Z" fill="#b9b1a4"/><path d="M-10,-10 C-6,-15 2,-15 6,-13" stroke="#fff" stroke-width="3" opacity=".5" fill="none" stroke-linecap="round"/>`,
};
const FLOWERS = ["#ee7f63", "#f2b84f", "#f7f1e3", "#e58fb1", "#a99ee0"];
const PETALS = [0, 72, 144, 216, 288].map((d) => { const a = (d * Math.PI) / 180, x = Math.sin(a) * 5, y = -20 - Math.cos(a) * 5; return `M${(x - 4.300).toFixed(1)},${y.toFixed(1)}a4.300,4.300 0 1 0 8.600,0a4.300,4.300 0 1 0 -8.600,0Z`; }).join("");
const flower = (c, i = 0) => sway(`<path d="M0,0 C1,-7 -1,-12 0,-18 M0,-4 C6,-10 9,-9 11,-8" stroke="#3f7d5b" stroke-width="2.800" stroke-linecap="round" fill="none"/><path d="${PETALS}" fill="${c}"/><circle cy="-20" r="3.300" fill="${c === "#f2b84f" ? "#a85b2c" : "#ffd166"}"/>`, i);

function themeProps(theme) {
  return {
    forest: [DECO.roundTree("#74b58c", "#4f9470"), DECO.pine("#5a9c78", "#38765a"), DECO.mushroom("#e07a5f"), DECO.bush("#74b58c"), DECO.roundTree("#a3cd8e", "#76ae70"), DECO.pine("#74b08f", "#478763"), DECO.rock()],
    studio: [DECO.pencil("#3f9088"), DECO.pot("#f2b84f"), DECO.brush("#8f86cf"), DECO.palette(), DECO.pencil("#f2b84f"), DECO.pot("#3f9088"), DECO.brush("#3f9088")],
    words: [DECO.letter("#ef8a62", "ב"), DECO.book("#ef8a62", "א"), DECO.cube("#5a9c94", "#3f7d76", "ד"), DECO.letter("#f2b84f", "ש"), DECO.book("#5a9c94", "ל"), DECO.letter("#5a9c94", "מ"), DECO.cube("#ef8a62", "#c8643f", "ק")],
    riddles: [DECO.puzzleTree("#6cc0b2", "#327b80"), DECO.lantern("#f2b84f"), DECO.sign("#f2c463"), DECO.puzzleTree("#f2b84f", "#c98a22"), DECO.crystal("#a99ee0", "#7f74c4"), DECO.lantern("#ffce6b"), DECO.crystal("#8fd6cf", "#4fa39f")],
    village: [DECO.house("#fff6e6", "#d65f72"), DECO.heartTree("#e58a95"), DECO.house("#fff6e6", "#3f9088"), DECO.lamp(), DECO.house("#ffe9cf", "#8f86cf"), DECO.heartTree("#f2a27d"), DECO.bush("#a9b86a")],
  }[theme];
}

const PUFF = "M-46,10 A18,18 0 0 1 -34,-18 A27,27 0 0 1 12,-24 A20,20 0 0 1 40,-14 A13,13 0 0 1 46,10Z";
/* in the world of words the clouds are speech bubbles */
const cloud = (x, y, s, o, i, talk) => `<g class="cloud" style="animation-delay:${-i * 9}s"><g transform="translate(${x.toFixed(0)},${y.toFixed(0)}) scale(${s.toFixed(2)})" opacity="${o}">${talk ? `<path d="M-24,-26 H24 A18,18 0 0 1 24,10 H-6 L-20,24 L-19,10 H-24 A18,18 0 0 1 -24,-26Z" fill="#fff"/><path d="M-16,-8 h.1 M0,-8 h.1 M16,-8 h.1" stroke="#a9aee6" stroke-width="8" stroke-linecap="round"/>` : `<path d="${PUFF}" fill="#fff"/>`}</g></g>`;

/* the far landmark of each world: this is what tells them apart at a glance */
function backdrop(theme, w, base, u, far, tint, sun, seed) {
  const r = rng(seed), H = THEMES[theme].hills;
  if (theme === "forest") {
    let back = "", front = "";
    for (let x = -10; x < w + 10; x += 13 * u) { const s = (20 + r() * 26) * u, y = far.at(x) + 5 * u, k = s * 0.3; const tree = `M${(x - k).toFixed(1)},${y.toFixed(1)} L${x.toFixed(1)},${(y - s).toFixed(1)} L${(x + k).toFixed(1)},${y.toFixed(1)}Z`; r() > 0.5 ? (back += tree) : (front += tree); }
    return `<path d="${back}" fill="${tint(mix(H[0], H[1], 0.45))}"/><path d="${front}" fill="${tint(mix(H[0], H[1], 0.8))}"/>`;
  }
  if (theme === "studio") {
    const cx = w * 0.66, cy = base + 14 * u;
    const bow = ["#e8745a", "#f2b84f", "#7fb59d", "#8f86cf"].map((c, i) => { const R = (150 - i * 17) * u; return `<path d="M${(cx - R).toFixed(1)},${cy} A${R.toFixed(1)},${R.toFixed(1)} 0 0 1 ${(cx + R).toFixed(1)},${cy}" fill="none" stroke="${tint(c)}" stroke-width="${17.500 * u}" opacity=".62"/>`; }).join("");
    const city = [[0.03, 34, "#3f9088"], [0.085, 52, "#f2b84f"], [0.14, 40, "#8f86cf"], [0.195, 28, "#d9654b"], [0.8, 30, "#8f86cf"], [0.855, 46, "#d9654b"], [0.91, 58, "#3f9088"], [0.965, 38, "#f2b84f"]].map(([x, t, c]) => { const X = x * w, y = base + 40 * u, k = 9.500 * u, top = base - t * u; return `<path d="M${(X - k).toFixed(1)},${y} V${top.toFixed(1)} L${X.toFixed(1)},${(top - 19 * u).toFixed(1)} L${(X + k).toFixed(1)},${top.toFixed(1)} V${y}Z" fill="#ffe3bd"/><path d="M${(X - k).toFixed(1)},${y} V${top.toFixed(1)} H${(X + k).toFixed(1)} V${y}Z M${(X - k * 0.36).toFixed(1)},${(top - 12 * u).toFixed(1)} L${X.toFixed(1)},${(top - 19 * u).toFixed(1)} L${(X + k * 0.36).toFixed(1)},${(top - 12 * u).toFixed(1)}Z" fill="${tint(mix(c, "#fbd0b0", 0.28))}"/>`; }).join("");
    return bow + city;
  }
  if (theme === "words") return [["א", 0.85, 74, 8], ["ב", 0.7, 52, -7], ["ג", 0.13, 66, 6]].map(([l, x, s, a]) => `<text transform="translate(${(x * w).toFixed(0)},${(base - 14 * u).toFixed(0)}) rotate(${a})" text-anchor="middle" font-family="Rubik" font-weight="900" font-size="${(s * u * 1.250).toFixed(0)}" fill="${tint("#f3f1ff")}" stroke="${tint(H[1])}" stroke-width="${(5 * u).toFixed(1)}" paint-order="stroke" stroke-linejoin="round">${l}</text>`).join("");
  if (theme === "riddles") return [[0.08, 92, 82], [0.3, 58, 66], [0.62, 70, 74], [0.84, 118, 96], [1.02, 74, 70]].map(([x, t, k], i) => { const X = x * w, y = base + 40 * u, T = base - t * u, c = tint(mix(H[0], H[1], i % 2 ? 0.25 : 0.6)); return `<path d="M${(X - k * u).toFixed(1)},${y} L${X.toFixed(1)},${T.toFixed(1)} L${(X + k * u).toFixed(1)},${y}Z" fill="${c}" stroke="${c}" stroke-width="${8 * u}" stroke-linejoin="round"/><path d="M${(X - k * u).toFixed(1)},${y} L${X.toFixed(1)},${T.toFixed(1)} L${(X - k * u * 0.12).toFixed(1)},${(T + (y - T) * 0.45).toFixed(1)} L${(X - k * u * 0.28).toFixed(1)},${y}Z" fill="#ffe9c0" opacity=".3"/>`; }).join("");
  /* village: a street of small houses on the ridge, and party flags above it */
  let walls = "", roofs = "", wins = "";
  for (let x = w * 0.01; x < w; x += (25 + r() * 12) * u) { const a = (15 + r() * 7) * u, t = (15 + r() * 13) * u, y = far.at(x + a / 2) + 7 * u; walls += `M${x.toFixed(1)},${y.toFixed(1)} v${(-t).toFixed(1)} h${a.toFixed(1)} v${t.toFixed(1)}Z`; roofs += `M${(x - 3 * u).toFixed(1)},${(y - t).toFixed(1)} l${(a / 2 + 3 * u).toFixed(1)},${(-11 * u).toFixed(1)} l${(a / 2 + 3 * u).toFixed(1)},${(11 * u).toFixed(1)}Z`; wins += `M${(x + a * 0.34).toFixed(1)},${(y - t * 0.8).toFixed(1)} h${(a * 0.32).toFixed(1)} v${(a * 0.34).toFixed(1)} h${(-a * 0.32).toFixed(1)}Z`; }
  const y0 = base * 0.56, sag = Math.min(34 * u, base * 0.13), flags = Array.from({ length: 13 }, (_, i) => { const p = (i + 0.5) / 13, x = p * w, y = y0 + 4 * sag * p * (1 - p); return `<path d="M${(x - 8 * u).toFixed(1)},${y.toFixed(1)} h${(16 * u).toFixed(1)} l${(-8 * u).toFixed(1)},${(17 * u).toFixed(1)}Z" fill="${["#d65f72", "#fff4e0", "#3f9088", "#f2b84f"][i % 4]}"/>`; }).join("");
  return `<path d="${walls}" fill="${tint("#fff1d8")}"/><path d="${roofs}" fill="${tint("#d98268")}"/><path d="${wins}" fill="${sun > 0.4 ? "#ffd052" : "#e9b98a"}"/><path d="M0,${y0.toFixed(1)} Q${w / 2},${(y0 + sag * 2).toFixed(1)} ${w},${y0.toFixed(1)}" fill="none" stroke="#fff4e0" stroke-width="${1.800 * u}"/>${flags}`;
}

/* a path that runs to the horizon; same path the family walks on the map */
function trail(a, b) {
  const m = (a[1] + b[1]) / 2, f = (n) => n.toFixed(1);
  return `M${f(a[0] - a[2])},${f(a[1])} C${f(a[0] - a[2])},${f(m)} ${f(b[0] - b[2])},${f(m)} ${f(b[0] - b[2])},${f(b[1])} H${f(b[0] + b[2])} C${f(b[0] + b[2])},${f(m)} ${f(a[0] + a[2])},${f(m)} ${f(a[0] + a[2])},${f(a[1])}Z`;
}
/* grass, or drops of paint: one node for all of it */
function specks(theme, w, y0, y1, n, u, seed) {
  const r = rng(seed), dots = theme === "studio" || theme === "words";
  let d = "";
  for (let i = 0; i < n; i++) { const x = (r() * w).toFixed(0), y = lerp(y0, y1, r()).toFixed(0), s = u * (0.8 + r() * 0.6), k = (v) => (v * s).toFixed(1); d += dots ? `M${x},${y}h.1` : `M${x},${y}q${k(-1)},${k(-6)} ${k(-5)},${k(-8)}M${x},${y}v${k(-11)}M${x},${y}q${k(1)},${k(-6)} ${k(5)},${k(-8)}`; }
  return `<path d="${d}" fill="none" stroke="#fff" stroke-width="${(dots ? 6 : 2.200) * u}" stroke-linecap="round" opacity="${dots ? 0.28 : 0.24}"/>`;
}

/* where things stand: [x, layer, scale, how far below the edge of the layer] */
const PLACES = {
  scene: [[0.07, 3, 1.1, -0.18], [0.93, 2, 1.12, 0.05], [0.21, 1, 0.74, 0.04], [0.78, 1, 0.76, 0.05], [0.99, 3, 1.25, 0.02], [-0.02, 3, 1.24, 0.12], [0.62, 1, 0.5, 0.03], [0.35, 1, 0.5, 0.03]],
  wide: [[0.1, 3, 1.15, -0.02], [0.27, 2, 0.92, 0.04], [0.43, 1, 0.66, 0.05], [0.93, 1, 0.86, 0.06], [0.62, 1, 0.52, 0.03]],
  mini: [[0.15, 2, 1.45, 0.16], [0.85, 2, 1.45, 0.2], [0.6, 1, 0.95, 0.05]],
};

/* wide landscape used on hero, reveal, cards and the day screens */
function landscape(theme, w, h, o = {}) {
  const T = THEMES[theme], sun = o.sun === undefined ? 0.15 : o.sun, id = `${theme}${(o.id || "").replace(/\W/g, "")}${Math.round(sun * 100)}x${w}`;
  const top = mix(T.sky[0], "#5f4d8c", sun * 0.66), low = mix(T.sky[1], "#ff9f6c", sun * 0.85), midSky = mix(mix(top, low, 0.5), sun > 0.5 ? "#f58f8a" : "#ffffff", 0.32);
  const tint = (c) => mix(c, "#7a4a6d", sun * 0.3);
  const base = o.horizon || h * 0.52, props = themeProps(theme), r = rng(o.seed || 77), mid = h - base, u = w / 430, card = h < w * 0.62;
  const sx = w * (o.sunX || 0.24), sy = lerp(o.sunTop || base * 0.36, base * 1.0, sun), sr = w * (o.sunR || 0.072);
  const lines = [[-8, 0.05], [mid * 0.1, 0.05], [mid * 0.27, 0.035], [mid * 0.5, 0.025]].map(([y, a], i) => crest(w, base + y, h * a * (h > 700 ? 0.8 : 1), [11, 29, 53, 91][i], EDGES[theme][i]));
  const list = PLACES[w <= 220 ? "mini" : card ? "wide" : "scene"].slice(0, o.count === undefined ? 8 : o.count), paper = theme === "studio";
  const way = [[0.45, 1, 0.005], [0.6, 2, 0.013], [0.4, 3, 0.03]].map(([x, l, k]) => [x * w, lines[l].at(x * w) + (T === THEMES.studio || theme === "words" ? 0 : 0.5), k * w]).concat([[0.56 * w, h + 4, 0.12 * w]]);
  const layer = (i) => {
    const c = lines[i], here = list.map((s, k) => [s, k]).filter(([s]) => s[1] === i);
    return `${i ? `<path d="${under(c, h + 60)}" transform="translate(0,${(-5 * u).toFixed(1)})" fill="${T.deep}" opacity="${paper ? 0.16 : 0.07}"/>` : ""}<path d="${under(c, h + 60)}" fill="${i ? `url(#h${i}${id})` : tint(T.hills[0])}"/><path d="${c.d}" fill="none" stroke="${paper ? "#fff3dc" : "#fff6d0"}" stroke-width="${((paper ? 4.500 : 2.400) * u).toFixed(1)}" opacity="${paper ? 0.75 : 0.34}"/>
    ${i ? `<path d="${trail(way[i - 1], way[i])}" fill="${tint(mix(T.path, T.hills[i], [0, 0.42, 0.26, 0.12][i]))}" opacity=".9"/>` : ""}
    ${i === 3 ? specks(theme, w, base + mid * 0.6, h, card ? 8 : 20, u, 515) : ""}
    ${here.map(([s, k]) => `<g transform="translate(${(s[0] * w).toFixed(0)},${(c.at(s[0] * w) + mid * s[3] + 5 * u).toFixed(0)}) scale(${(s[2] * u * (w <= 220 ? 1.15 : 1)).toFixed(2)})"><ellipse rx="24" ry="4.500" fill="${T.deep}" opacity=".2"/>${sway(props[k % props.length], k)}</g>`).join("")}`;
  };
  const night = clamp((sun - 0.45) * 2, theme === "riddles" ? 0.55 : 0, 1);
  let stars = "";
  if (night) for (let i = 0; i < 20; i++) stars += `M${(r() * w).toFixed(0)},${(r() * base * 0.55).toFixed(0)}h.1`;
  return `<svg class="land" viewBox="0 0 ${w} ${h}" preserveAspectRatio="${o.fit || "xMidYMax slice"}" aria-hidden="true">
    <defs>
      <linearGradient id="s${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset=".55" stop-color="${midSky}"/><stop offset="1" stop-color="${low}"/></linearGradient>
      <radialGradient id="g${id}"><stop offset="0" stop-color="#fff3c4" stop-opacity=".95"/><stop offset=".38" stop-color="#ffe29a" stop-opacity=".46"/><stop offset="1" stop-color="#ffe29a" stop-opacity="0"/></radialGradient>
      ${[1, 2, 3].map((i) => `<linearGradient id="h${i}${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${tint(mix(T.hills[i], "#fff2c0", 0.24))}"/><stop offset=".45" stop-color="${tint(T.hills[i])}"/><stop offset="1" stop-color="${tint(mix(T.hills[i], T.deep, i * 0.1))}"/></linearGradient>`).join("")}
    </defs>
    <rect x="-80" y="${-h}" width="${w + 160}" height="${h + 1}" fill="${top}"/><rect x="-80" width="${w + 160}" height="${(base + 40).toFixed(0)}" fill="url(#s${id})"/>
    ${stars ? `<path d="${stars}" stroke="#fff8dc" stroke-width="${2.600 * u}" stroke-linecap="round" opacity="${(night * 0.85).toFixed(2)}"/>` : ""}
    <g class="sun"><circle cx="${sx}" cy="${sy}" r="${sr * 3.9}" fill="url(#g${id})"/><circle cx="${sx}" cy="${sy}" r="${sr * 1.420}" fill="#fff0b8" opacity=".38"/><circle cx="${sx}" cy="${sy}" r="${sr}" fill="${mix("#ffe08a", "#ff9a5c", sun)}"/></g>
    ${h > 500 ? "" : cloud(w * (w <= 220 && theme === "words" ? 0.5 : 0.72), base * 0.36, 0.78 * u, 0.85, 0, theme === "words")}${cloud(w * 0.1, base * 0.66, 0.5 * u, 0.6, 1)}${card ? "" : cloud(w * 0.93, base * 0.62, 0.52 * u, 0.6, 2, theme === "words")}
    ${theme === "riddles" || theme === "studio" || theme === "words" ? (o.plain && theme === "studio" ? "" : backdrop(theme, w, base, u, lines[0], tint, sun, 21)) + layer(0) : layer(0) + (o.plain && theme === "village" ? "" : backdrop(theme, w, base, u, lines[0], tint, sun, 21))}
    ${layer(1)}${layer(2)}${layer(3)}
    ${Array.from({ length: o.flowers || 0 }, (_, i) => { let x = 0.04 + 0.92 * r(); const y = 0.62 + 0.34 * r(); return `<g transform="translate(${(w * x).toFixed(0)},${(base + mid * y).toFixed(0)}) scale(${((0.62 + y * 0.45 + r() * 0.3) * u).toFixed(2)})">${flower(FLOWERS[i % 5], i)}</g>`; }).join("")}
    ${theme === "riddles" ? Array.from({ length: card ? 4 : 9 }, () => `<circle class="glow" cx="${(r() * w).toFixed(0)}" cy="${(base + mid * r() * 0.8).toFixed(0)}" r="${(3.500 * u).toFixed(1)}" fill="#ffe08a" opacity=".6" style="animation-delay:${-(r() * 3).toFixed(1)}s"/>`).join("") : ""}
    ${h > 700 ? [0, 1].map((k) => `<g transform="translate(${k ? w + 6 : -6},${h + 6}) scale(${k ? -1.5 : 1.5},1.500)"><path d="M0,0 C-4,-50 10,-84 34,-104 C40,-66 30,-24 8,0Z M8,0 C22,-40 46,-58 76,-64 C70,-32 44,-6 14,0Z" fill="${tint(mix(T.hills[3], T.deep, 0.36))}"/><path d="M4,-4 C8,-44 18,-74 32,-98 M14,-4 C32,-30 50,-48 72,-60" stroke="#fff" stroke-width="2" opacity=".18" fill="none"/></g>`).join("") : ""}
  </svg>`;
}

/* tall scrolling map. Returns svg plus station positions (first station at the bottom) */
function journeyMap(theme, count, o = {}) {
  const T = THEMES[theme], W = 430, gap = 142, top = 330, H = top + gap * (count - 1) + 170, props = themeProps(theme), r = rng(303), same = (c) => c;
  const pts = Array.from({ length: count }, (_, i) => ({ x: W / 2 + Math.sin(i * 1.18 + 0.5) * 104, y: H - 118 - i * gap }));
  const end = { x: W / 2 - 10, y: 208 };
  const all = [{ x: W / 2 + 50, y: H + 30 }, ...pts, end];
  let d = `M${all[0].x},${all[0].y}`;
  for (let i = 1; i < all.length; i++) { const a = all[i - 1], b = all[i], m = (a.y + b.y) / 2; d += ` C${a.x.toFixed(1)},${m.toFixed(1)} ${b.x.toFixed(1)},${m.toFixed(1)} ${b.x.toFixed(1)},${b.y.toFixed(1)}`; }
  const far = crest(W, 196, 18, 17, EDGES[theme][0]);
  let bands = "";
  for (let i = 0; i < count; i++) {
    const p = i / (count - 1), c = crest(W, 236 + i * gap * 1.02, 20, 41 + i * 13, EDGES[theme][i % 4]), col = mix(T.hills[1], T.hills[3], clamp(p * 0.95, 0, 1));
    bands += `<path d="${under(c, H + 20)}" transform="translate(0,-7)" fill="${T.deep}" opacity="${theme === "studio" ? 0.15 : 0.08}"/><path d="${under(c, H + 20)}" fill="${col}"/><path d="${c.d}" fill="none" stroke="#fff6d0" stroke-width="${theme === "studio" ? 5 : 3}" opacity="${theme === "studio" ? 0.7 : 0.3}"/>`;
  }
  let deco = "";
  for (let i = 0; i < count * 2; i++) {
    const y = 300 + i * (gap / 2) * 0.99, near = pts.reduce((a, b) => (Math.abs(b.y - y) < Math.abs(a.y - y) ? b : a)), side = near.x > W / 2 ? 0 : 1;
    // alternate between the edge and the open field, but never on the path
    const at = (yy) => { const k = clamp((H - 118 - yy) / gap, 0, count - 1), a = pts[Math.floor(k)], b = pts[Math.ceil(k)], x = lerp(a.x, b.x, k % 1); return side ? W - x : x; }, room = Math.min(at(y + 20), at(y - 40), at(y - 80)) - 92, off = i % 2 ? Math.max(24, Math.min(room, 104 + r() * 22)) : 24 + r() * 14;
    const x = side ? W - off : off;
    deco += `<g transform="translate(${x.toFixed(0)},${y.toFixed(0)}) scale(${(0.95 + r() * 0.3).toFixed(2)})"><ellipse rx="24" ry="4.500" fill="${T.deep}" opacity=".22"/>${sway(props[(i * 3) % props.length], i)}</g>`;
  }
  let grown = "";
  (o.growth || []).forEach((n, i) => {
    for (let k = 0; k < n; k++) { const a = -0.5 + k * 0.92, side = pts[i].x > W / 2 ? -1 : 1; grown += `<g class="grown" style="animation-delay:${(i * 0.1 + k * 0.07).toFixed(2)}s" transform="translate(${(pts[i].x + side * (62 + (k % 3) * 19)).toFixed(0)},${(pts[i].y + 8 + Math.sin(a * 2) * 26).toFixed(0)})">${flower(FLOWERS[(i + k) % 5], i + k)}</g>`; }
  });
  const behind = theme === "riddles" || theme === "studio" || theme === "words", back = backdrop(theme, W, 196, 1, far, same, 0.2, 21), hill = `<path d="${under(far, H)}" fill="${T.hills[0]}"/>`;
  const svg = `<svg class="map" viewBox="0 0 ${W} ${H}" aria-hidden="true">
    <defs><linearGradient id="ms${theme}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${T.sky[0]}"/><stop offset="1" stop-color="${T.sky[1]}"/></linearGradient><radialGradient id="mg${theme}"><stop offset="0" stop-color="#fff3c4" stop-opacity=".9"/><stop offset="1" stop-color="#ffe29a" stop-opacity="0"/></radialGradient></defs>
    <rect width="${W}" height="300" fill="url(#ms${theme})"/>
    <circle cx="205" cy="128" r="190" fill="url(#mg${theme})"/><circle cx="205" cy="128" r="70" fill="#fff0b8" opacity=".4"/><circle cx="205" cy="128" r="50" fill="#ffdf86"/>
    ${cloud(340, 74, 0.8, 0.9, 0, theme === "words")}${cloud(70, 96, 0.6, 0.7, 1, theme === "words")}
    ${behind ? back + hill : hill + back}${bands}${specks(theme, W, 300, H, 70, 1.150, 99)}
    ${pts.map((p) => `<ellipse cx="${p.x.toFixed(0)}" cy="${(p.y + 14).toFixed(0)}" rx="150" ry="84" fill="url(#mg${theme})" opacity=".34"/>`).join("")}
    <path d="${d}" fill="none" stroke="${T.deep}" stroke-width="62" stroke-linecap="round" opacity=".14" transform="translate(0,9)"/>
    <path d="${d}" fill="none" stroke="${T.pathEdge}" stroke-width="58" stroke-linecap="round" transform="translate(0,4)"/>
    <path d="${d}" fill="none" stroke="${T.path}" stroke-width="50" stroke-linecap="round"/>
    <path d="${d}" fill="none" stroke="${T.pathEdge}" stroke-width="4" stroke-linecap="round" stroke-dasharray="2 17" opacity=".75"/>
    <path id="walked" d="${d}" fill="none" stroke="${T.accent}" stroke-width="7" stroke-linecap="round" stroke-dasharray="1 15"/>
    ${deco}${grown}
    <g transform="translate(${end.x - 46},${end.y + 6}) scale(1.150)">${props[0]}</g>
    <g transform="translate(${end.x + 26},${end.y + 12})"><path d="M0,0 V-60" stroke="#8a5a34" stroke-width="5" stroke-linecap="round"/><path class="flagwave" d="M0,-60 C14,-68 24,-52 40,-60 V-34 C24,-26 14,-42 0,-34Z" fill="${T.accent}"/></g>
  </svg>`;
  return { svg, pts, W, H };
}
