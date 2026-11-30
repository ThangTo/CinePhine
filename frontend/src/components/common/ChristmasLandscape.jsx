import React from "react";
import { MOON, fillUnder, forestBand, grove, line, mountainRange, ridge, ridgeY, rng, spruce, treeLights } from "./christmasScenery";

// Footer panorama, painted back to front: sky and moon, two mountain ranges lit from the moon and
// fading into mist, forested foothills, a frozen lake, the village on its plateau, snowfields with
// moon shadows, spruce groves and two framing trees. Static: nothing in this svg animates.
export const VIEW = "0 0 1600 360";
export const SLICE = "xMidYMax slice";
const GROUND = 268; // village street level

const FAR = mountainRange([[-20, 228], [70, 200], [150, 214], [260, 164], [350, 198], [450, 176], [560, 210], [660, 186], [760, 208],
  [860, 196], [940, 226], [1010, 232], [1090, 212], [1180, 170], [1270, 198], [1370, 148], [1460, 188], [1540, 174], [1620, 204]],
{ rough: 0.36, seed: 11, base: 300 });
const HILLS = ridge([[-20, 262], [120, 246], [260, 255], [380, 238], [500, 252], [600, 246], [720, 252], [840, 264], [940, 271],
  [1060, 269], [1160, 257], [1280, 241], [1400, 251], [1520, 237], [1620, 248]], { rough: 0.2, depth: 6, seed: 23 });
const HILL_FOREST = forestBand(HILLS, { from: -20, to: 1620, count: 560, depth: 34, size: 11, seed: 31 });

const NEAR_LEFT = grove([[100, 322, 66], [150, 318, 92], [196, 314, 128], [238, 312, 74], [282, 309, 104], [326, 308, 58], [362, 309, 40]], 7);
const NEAR_RIGHT = grove([[1268, 312, 54], [1306, 309, 86], [1350, 306, 118], [1398, 304, 72], [1440, 302, 140], [1484, 303, 96],
  [1522, 306, 62]], 9);
const VILLAGE_GROVE = grove([[462, 276, 22], [500, 272, 31], [523, 270, 40], [808, 268, 36], [832, 271, 26], [1150, 287, 24],
  [1186, 283, 37], [1214, 281, 49], [1242, 280, 31]], 13, { tiers: 7, detail: 0.8 });
const SAPLINGS = grove([[560, 297, 11], [618, 301, 15], [904, 299, 19], [958, 303, 12], [1062, 301, 16], [1100, 304, 10]], 41,
  { tiers: 5, detail: 0.7 });
// Sled runners coming up from the foreground to the village street, narrowing with distance.
const TRACKS = [
  "M742 362C748 334 704 312 708 292C711 281 700 276 693 272",
  "M756 362C760 334 714 312 716 292C718 281 704 276 697 272",
];
const FRAME = grove([[-12, 366, 300], [62, 364, 196], [1552, 364, 214], [1628, 366, 312]], 3);
const XMAS_TREE = spruce(690, GROUND + 1, 50, 77, { tiers: 8, detail: 0.8 });
export const TREE_LIGHTS = treeLights(690, GROUND + 1, 50, ["#ff5a68", "#ffd27a", "#9fd8ff"]);

const FIELD = "M-20 290C150 280 360 272 520 268C640 265 760 264 820 270C858 274 872 294 940 298C1010 302 1092 301 1152 291"
  + "C1240 278 1360 276 1460 280C1530 283 1580 282 1620 280";
const DRIFT = "M-20 318C120 306 260 300 400 308C520 315 620 318 760 312C900 306 1020 304 1160 310C1280 315 1400 306 1500 302"
  + "C1560 300 1600 302 1620 304";
const BANK = "M-20 342C200 332 400 336 640 344C860 351 1080 336 1300 338C1440 340 1540 334 1620 336";
const closeDown = (d) => `${d}V362H-20Z`;

const GLINTS = (() => {
  const rand = rng(57);
  return Array.from({ length: 80 }, () => {
    const x = rand() * 1600;
    const y = 300 + rand() * 56;
    return [Math.round(x), Math.round(y * 10) / 10, (0.5 + rand() * 0.8).toFixed(2), (0.35 + rand() * 0.6).toFixed(2)];
  });
})();

const RIPPLES = [
  "M380 322C460 318 540 322 620 328",
  "M820 322C900 316 990 317 1080 321",
  "M300 336C380 331 470 333 540 338",
  "M1040 334C1120 329 1200 330 1260 333",
];
const MOUNDS = [[430, 317, 6], [468, 320, 4], [884, 316, 7], [1120, 317, 5], [1176, 321, 8], [700, 330, 5]];
// A fence from the left grove towards the village, shrinking with distance.
const FENCE = Array.from({ length: 11 }, (_, i) => {
  const t = i / 10;
  return [Math.round(372 + t * 150), Math.round((318 - t * 30) * 10) / 10, Math.round((1 - t * 0.55) * 100) / 100];
});
const FENCE_RAIL = `M${FENCE.map(([x, y, s]) => `${x} ${Math.round((y - 5.5 * s) * 10) / 10}`).join("L")}`;

/* ---------- Frozen lake ---------- */

const r1 = (n) => Math.round(n * 10) / 10;
// Far shore: a natural, slightly wandering line; the near shore hides under the snowfield.
const SHORE = ridge([[866, 286], [900, 276.6], [958, 273.8], [1008, 272.9], [1066, 273.7], [1126, 277.2], [1152, 287]],
  { rough: 0.06, depth: 4, seed: 61 });
const LAKE = `${line(SHORE)}L1152 308L866 308Z`;
// The forest on the far shore, mirrored upside down in the ice just under the shoreline.
const TREELINE_REFLECTION = (() => {
  const rand = rng(67);
  const edge = SHORE.filter(([x]) => x > 872 && x < 1146);
  let d = `M${r1(edge[0][0])} ${r1(edge[0][1] + 0.3)}`;
  for (let x = edge[0][0]; x < edge[edge.length - 1][0] - 3; x += 2.6 + rand() * 1.6) {
    const y = ridgeY(SHORE, x) + 0.3;
    d += `L${r1(x)} ${r1(y)}L${r1(x + 1.2)} ${r1(y + 1.6 + rand() * (rand() < 0.3 ? 5.5 : 2.8))}`;
  }
  return `${d}L${edge.slice().reverse().map(([x, y]) => `${r1(x)} ${r1(y + 0.3)}`).join("L")}Z`;
})();
// Moon glitter: short broken streaks under the moon, wider and further apart towards the viewer.
const LAKE_GLITTER = (() => {
  const rand = rng(71);
  const out = [];
  for (let i = 0; i < 34; i += 1) {
    const t = rand() ** 0.8; // 0 at the far shore, 1 at the near bank
    const y = 275 + t * 25;
    const spread = 3 + t * 13;
    const half = 0.6 + rand() * (1 + t * 4.5);
    const cx = MOON.x + (rand() + rand() - 1) * spread;
    out.push([r1(cx - half), r1(y), r1(cx + half), (0.25 + rand() * 0.65).toFixed(2), r1(0.5 + t * 0.7)]);
  }
  return out;
})();
// Wind-packed snow lying on the ice: flat, ragged patches (smoothed through midpoints).
const blob = (cx, cy, rx, ry, seed) => {
  const rand = rng(seed);
  const pts = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    const k = 0.7 + rand() * 0.5;
    return [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k];
  });
  const mid = (a, b) => `${r1((a[0] + b[0]) / 2)} ${r1((a[1] + b[1]) / 2)}`;
  return `M${mid(pts[11], pts[0])}${pts.map((q, i) => `Q${r1(q[0])} ${r1(q[1])} ${mid(q, pts[(i + 1) % 12])}`).join("")}Z`;
};
const ICE_SNOW = [[898, 283, 20, 2.1], [940, 292, 34, 3], [1056, 278.6, 20, 1.5], [1104, 290, 38, 3.4], [972, 276.8, 11, 1.1],
  [1126, 281.4, 9, 1.4], [1036, 297, 30, 2.6], [886, 296, 14, 2]].map(([x, y, rx, ry], i) => blob(x, y, rx, ry, 80 + i)).join("");
const ICE_STREAKS = ["M884 285.6C920 284.4 960 284.8 990 285.4", "M1030 283.2C1064 282.4 1100 282.8 1132 283.8",
  "M930 280C960 279.2 990 279.4 1012 279.8", "M1040 293.6C1080 292.6 1110 293 1140 294.2", "M896 299C930 298 960 298.4 984 299.2"];
const ICE_CRACKS = ["M908 291L928 289.2L951 290.2L968 288.4L990 289.6", "M1046 288.2L1061 286.4L1079 287.4L1094 285.6",
  "M951 290.2L958 294.6", "M1061 286.4L1058 283.4", "M1012 276.6L1026 277.4L1041 276.4", "M1024 300L1046 298.4L1070 299.4"];
// Dry reeds poking out of the snow at the lake's ends.
const REEDS = [[868, 289.4, 9, -0.8, true], [872, 290.6, 6.5, 0.6], [876, 290.2, 11, 1.4, true], [1138, 294.8, 8, -1],
  [1142, 293.6, 11.5, 0.8, true], [1147, 292.4, 7, 1.6]];

/* ---------- Village ---------- */

// 3/4 view cottages left of the viewer: front gable plus the right side wall and roof slope.
// [x, wall width, wall height, roof rise, depth, front windows [dx, dy, w, h], side windows [t, dy]]
const HOUSES = [
  [548, 26, 19, 14, 14, [[6, 7, 5, 6], [15, 7, 5, 6]], [[0.45, 7]], true],
  [600, 22, 15, 12, 18, [[8.5, 5, 5, 5.5]], [[0.3, 5], [0.72, 5]], false],
  [718, 28, 20, 15, 15, [[5, 8, 5, 6], [18, 8, 5, 6]], [[0.5, 8]], true],
  [760, 20, 14, 11, 12, [[7.5, 5, 5, 5]], [], true],
];

const house = ([x, w, h, rise, depth, front, side, chimney]) => {
  const top = GROUND - h;
  const s = depth * 0.22; // the far end sits a little higher: we look down on the village
  const ax = x + w / 2;
  const ay = top - rise;
  const ov = 2.6;
  return {
    key: x,
    front: `M${x} ${GROUND}V${top}L${ax} ${ay}L${x + w} ${top}V${GROUND}Z`,
    side: `M${x + w} ${GROUND}V${top}L${x + w + depth} ${top - s}V${GROUND - s}Z`,
    roof: `M${ax} ${ay - 1.6}L${ax + depth} ${ay - s - 1.6}L${x + w + depth + ov} ${top - s + 1.4}L${x + w + ov} ${top + 1.4}Z`,
    gable: `M${x - ov} ${top + 1.6}L${ax} ${ay - 2.2}L${x + w + ov} ${top + 1.6}L${x + w + ov - 1.2} ${top + 3.4}`
      + `L${ax} ${ay + 1.1}L${x - ov + 1.2} ${top + 3.4}Z`,
    eave: `M${x + w + ov} ${top + 1.4}L${x + w + depth + ov} ${top - s + 1.4}`,
    icicles: Array.from({ length: Math.round(depth / 4) }, (_, i) => {
      const t = (i + 0.6) / Math.round(depth / 4);
      const ix = x + w + ov + depth * t;
      const iy = top + 1.6 - s * t;
      return `M${ix - 0.6} ${iy}L${ix} ${iy + 2.2 + (i % 2) * 1.4}L${ix + 0.6} ${iy}Z`;
    }).join(""),
    windows: [
      ...front.map(([dx, dy, ww, wh]) => ({ x: x + dx, y: top + dy, w: ww, h: wh })),
      ...side.map(([t, dy]) => ({ x: x + w + depth * t - 2, y: top + dy - s * t, w: 4, h: 5, skew: -s / depth })),
    ],
    chimney: chimney ? { x: ax + depth * 0.55, y: ay - s * 0.55 + 2 } : null,
    eaveShade: `M${x - ov + 1} ${top + 3.2}L${ax} ${ay + 1}L${x + w + ov - 1} ${top + 3.2}L${x + w} ${top + 5.2}L${ax} ${ay + 3.4}L${x} ${top + 5.2}Z`,
    planks: Array.from({ length: Math.floor((h - 3) / 2.6) }, (_, i) => {
      const y = top + 2.6 * (i + 1);
      return `M${x} ${y}H${x + w}M${x + w} ${y}L${x + w + depth} ${y - s}`;
    }).join(""),
    bank: `M${x - 3} ${GROUND + 1}C${x + 2} ${GROUND - 4} ${x + w - 4} ${GROUND - 3.4} ${x + w} ${GROUND - 1.6}`
      + `C${x + w + depth * 0.4} ${GROUND - 4.4 - s * 0.4} ${x + w + depth * 0.8} ${GROUND - 2.6 - s * 0.8} ${x + w + depth + 3} ${GROUND - s + 0.6}`
      + `L${x + w + depth + 3} ${GROUND + 1.6}H${x - 3}Z`,
    shadow: `M${x} ${GROUND}L${x - h * 1.3} ${GROUND + 3.2}L${x - h * 1.3 + w * 0.7} ${GROUND + 5}L${x + w} ${GROUND + 1.2}Z`,
  };
};
const COTTAGES = HOUSES.map(house);

function Window({ x, y, w, h, skew = 0 }) {
  const t = skew ? `matrix(1 ${skew} 0 1 ${x} ${y})` : `translate(${x} ${y})`;
  return (
    <g transform={t}>
      <rect width={w} height={h} fill="#ffcf73" />
      <path d={`M${w / 2} 0V${h}M0 ${h * 0.45}H${w}`} stroke="#9a5a1c" strokeWidth=".55" />
    </g>
  );
}

function Cottage({ c, id }) {
  return (
    <g>
      <path d={c.shadow} fill="#22356c" opacity=".45" filter={`url(#${id}-blur2)`} />
      <path d={c.side} fill="#242e4a" />
      <path d={c.front} fill="#192038" />
      <path d={c.planks} stroke="#0c1222" strokeOpacity=".55" strokeWidth=".45" />
      <path d={c.eaveShade} fill="#070b16" opacity=".5" />
      {c.chimney && (
        <g>
          <rect x={c.chimney.x - 2} y={c.chimney.y - 9} width="4.4" height="10" fill="#151b2e" />
          <rect x={c.chimney.x - 2.8} y={c.chimney.y - 10.6} width="6" height="2.2" rx="1" fill="#e9f0ff" />
        </g>
      )}
      <path d={c.roof} fill={`url(#${id}-roof)`} />
      <path d={c.eave} stroke="#a7b8dc" strokeWidth="1.2" />
      <path d={c.gable} fill="#f4f8ff" />
      <path d={c.icicles} fill="#dfe9ff" opacity=".85" />
      {c.windows.map((win) => (
        <circle key={`g${win.x}`} cx={win.x + win.w / 2} cy={win.y + win.h / 2} r={Math.max(win.w, win.h) * 2.1} fill={`url(#${id}-warm)`} />
      ))}
      {c.windows.map((win) => <Window key={`${win.x}-${win.y}`} {...win} />)}
      <path d={c.bank} fill="#c3d1f0" />
      <path d={c.bank} fill="none" stroke="#f1f5ff" strokeOpacity=".6" strokeWidth=".6" />
    </g>
  );
}

function Church({ id }) {
  const x = 640;
  const w = 30;
  const top = GROUND - 30;
  const warm = `url(#${id}-warm)`;
  return (
    <g>
      <path d={`M${x} ${GROUND}L${x - 44} ${GROUND + 3.6}L${x - 24} ${GROUND + 5.4}L${x + w} ${GROUND + 1.2}Z`} fill="#22356c" opacity=".45" filter={`url(#${id}-blur2)`} />
      {/* nave: side wall and long roof receding to the right */}
      <path d={`M${x + w} ${GROUND}V${top}L${x + w + 26} ${top - 6}V${GROUND - 6}Z`} fill="#242e4a" />
      <path d={`M${x} ${GROUND}V${top}L${x + w / 2} ${top - 14}L${x + w} ${top}V${GROUND}Z`} fill="#192038" />
      <path d={`M${x + w / 2} ${top - 15.6}L${x + w / 2 + 26} ${top - 21.6}L${x + w + 28.6} ${top - 4.6}L${x + w + 2.6} ${top + 1.4}Z`} fill="#e8effc" />
      <path d={`M${x - 2.6} ${top + 1.6}L${x + w / 2} ${top - 16.2}L${x + w + 2.6} ${top + 1.6}L${x + w + 1.4} ${top + 3.4}L${x + w / 2} ${top - 12.9}L${x - 1.4} ${top + 3.4}Z`} fill="#f4f8ff" />
      {[0.25, 0.55, 0.85].map((t) => (
        <g key={t} transform={`matrix(1 -0.23 0 1 ${x + w + 26 * t - 1.6} ${top + 9 - 6 * t})`}>
          <rect width="3.4" height="9" rx="1.7" fill="#ffc565" />
        </g>
      ))}
      {/* tower and spire on the front */}
      <path d={`M${x + 8} ${top - 6}V${top - 40}H${x + 22}V${top - 6}Z`} fill="#161c31" />
      <path d={`M${x + 22} ${top - 6}V${top - 40}L${x + 27} ${top - 41.4}V${top - 7.4}Z`} fill="#222b46" />
      <path d={`M${x + 6.5} ${top - 39.4}L${x + 15} ${top - 66}L${x + 23.5} ${top - 39.4}Z`} fill="#dfe8fa" />
      <path d={`M${x + 15} ${top - 66}L${x + 28.4} ${top - 41}L${x + 23.5} ${top - 39.4}Z`} fill="#edf3ff" />
      <path d={`M${x + 15} ${top - 66}v-6M${x + 12.6} ${top - 69.5}h4.8`} stroke="#ffd98a" strokeWidth="1.1" />
      <circle cx={x + 15} cy={top - 28} r="9" fill={warm} />
      <circle cx={x + 15} cy={GROUND - 6} r="14" fill={warm} />
      <circle cx={x + w + 13} cy={top + 10} r="16" fill={warm} opacity=".8" />
      <circle cx={x + 15} cy={top - 28} r="3.2" fill="#ffd27a" />
      <path d={`M${x + 15} ${top - 31.2}v6.4M${x + 11.8} ${top - 28}h6.4`} stroke="#9a5a1c" strokeWidth=".5" />
      <rect x={x + 12} y={top - 18} width="6" height="9" rx="3" fill="#ffcf73" />
      <path d={`M${x + 10.5} ${GROUND}v-11a4.5 4.5 0 0 1 9 0v11Z`} fill="#ffb95e" />
      <path d={`M${x - 3} ${GROUND + 1}C${x + 2} ${GROUND - 3.6} ${x + 8} ${GROUND - 3} ${x + 10} ${GROUND - 1}H${x + 20}C${x + 23} ${GROUND - 3.4} ${x + w + 14} ${GROUND - 9} ${x + w + 29} ${GROUND - 5.4}V${GROUND + 1.6}H${x - 3}Z`} fill="#c3d1f0" />
    </g>
  );
}

// Lamps along the street and the glow each throws on the snow.
const LAMPS = [[584, GROUND + 3], [674, GROUND + 4], [708, GROUND + 4], [792, GROUND + 3]];
const SMOKE = [[566, 228], [737, 226], [770, 238]];

/* ---------- The painting ---------- */

export default function ChristmasLandscape({ id, moonRef }) {
  const u = (name) => `url(#${id}-${name})`;
  return (
    <svg className="xm-scape-art" viewBox={VIEW} preserveAspectRatio={SLICE} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="300" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#0a1224" stopOpacity="0" />
          <stop offset=".3" stopColor="#0b1530" />
          <stop offset=".72" stopColor="#1a2a58" />
          <stop offset="1" stopColor="#30437b" />
        </linearGradient>
        <radialGradient id={`${id}-moonlight`} cx={MOON.x} cy={MOON.y} r="420" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#fff0d2" stopOpacity=".3" />
          <stop offset=".22" stopColor="#ffe9c4" stopOpacity=".12" />
          <stop offset=".6" stopColor="#9fb4ec" stopOpacity=".05" />
          <stop offset="1" stopColor="#9fb4ec" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${id}-moon`} cx=".4" cy=".36" r=".72">
          <stop offset="0" stopColor="#fffdf4" />
          <stop offset=".68" stopColor="#f6eacb" />
          <stop offset="1" stopColor="#dcc58f" />
        </radialGradient>
        <clipPath id={`${id}-disc`}>
          <circle cx={MOON.x} cy={MOON.y} r={MOON.r} />
        </clipPath>
        <filter id={`${id}-blur2`} x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2" /></filter>
        <filter id={`${id}-blur3`} x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3.2" /></filter>
        {/* Moon surface: soft mottling from low-frequency noise (multiplied over the disc). */}
        <filter id={`${id}-regolith`} x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="4" seed="9" />
          <feColorMatrix values="0 0 0 0 .78  0 0 0 0 .7  0 0 0 0 .55  -1.6 0 0 0 1.25" />
        </filter>
        <filter id={`${id}-blur6`} x="-30%" y="-80%" width="160%" height="260%"><feGaussianBlur stdDeviation="6" /></filter>
        {/* Rock texture: fractal noise used as a height map, lit from the moon (upper right). */}
        <filter id={`${id}-relief`} x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency=".045 .011" numOctaves="4" seed="7" result="noise" />
          <feDiffuseLighting in="noise" surfaceScale="5" diffuseConstant="1.2" lightingColor="#ffffff" result="light">
            <feDistantLight azimuth="-35" elevation="40" />
          </feDiffuseLighting>
          <feComposite in="light" in2="SourceGraphic" operator="in" />
        </filter>
        {[["near", "#040a17", "#14264a"], ["frame", "#02060f", "#0d1b36"], ["vil", "#0b1830", "#1d3256"]].map(([name, dark, light]) => (
          <React.Fragment key={name}>
            <linearGradient id={`${id}-${name}-r`} x1="0" y1="0" x2="1" y2="0">
              <stop offset=".25" stopColor={dark} />
              <stop offset="1" stopColor={light} />
            </linearGradient>
            <linearGradient id={`${id}-${name}-l`} x1="1" y1="0" x2="0" y2="0">
              <stop offset=".25" stopColor={dark} />
              <stop offset="1" stopColor={light} />
            </linearGradient>
          </React.Fragment>
        ))}
        {/* Fine grain over the whole picture, so the flat fills read like a painting rather than vectors. */}
        {/* Rendered once into a 160-unit tile (stitched noise tiles seamlessly), not over the whole picture. */}
        <filter id={`${id}-grain`} x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency=".75" numOctaves="2" seed="3" stitchTiles="stitch" />
          <feColorMatrix values="0 0 0 0 .85  0 0 0 0 .9  0 0 0 0 1  0 0 0 1.6 -.55" />
        </filter>
        <pattern id={`${id}-grain-tile`} width="160" height="160" patternUnits="userSpaceOnUse">
          <rect width="160" height="160" filter={`url(#${id}-grain)`} />
        </pattern>
        <linearGradient id={`${id}-far`} x1="0" y1="148" x2="0" y2="262" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#e3ebfb" />
          <stop offset=".35" stopColor="#a6b8e0" />
          <stop offset=".7" stopColor="#6d82bb" />
          <stop offset="1" stopColor="#4d62a0" />
        </linearGradient>
        <linearGradient id={`${id}-far-shade`} x1="0" y1="148" x2="0" y2="262" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#7186c0" />
          <stop offset=".5" stopColor="#4c62a0" />
          <stop offset="1" stopColor="#34487f" />
        </linearGradient>
        <linearGradient id={`${id}-haze`} x1="0" y1="190" x2="0" y2="270" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#7d93cc" stopOpacity="0" />
          <stop offset=".6" stopColor="#7d93cc" stopOpacity=".42" />
          <stop offset="1" stopColor="#7d93cc" stopOpacity=".2" />
        </linearGradient>
        <linearGradient id={`${id}-hills`} x1="0" y1="236" x2="0" y2="300" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#4c62a0" />
          <stop offset="1" stopColor="#24366a" />
        </linearGradient>
        {/* Ice mirrors the sky: the far edge reflects the bright horizon, the near edge the darker sky above. */}
        <linearGradient id={`${id}-lake`} x1="0" y1="272" x2="0" y2="296" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#6b80b9" />
          <stop offset=".3" stopColor="#4b5f99" />
          <stop offset="1" stopColor="#223265" />
        </linearGradient>
        <radialGradient id={`${id}-lake-moon`} cx={MOON.x} cy="290" r="22" gradientUnits="userSpaceOnUse"
          gradientTransform={`translate(${MOON.x} 290) scale(.6 1) translate(${-MOON.x} -290)`}>
          <stop offset="0" stopColor="#fff2d4" stopOpacity=".55" />
          <stop offset=".5" stopColor="#ffe9c0" stopOpacity=".16" />
          <stop offset="1" stopColor="#ffe9c0" stopOpacity="0" />
        </radialGradient>
        <clipPath id={`${id}-lake-clip`}>
          <path d={LAKE} />
        </clipPath>
        <filter id={`${id}-blur1`} x="-10%" y="-50%" width="120%" height="200%"><feGaussianBlur stdDeviation=".7" /></filter>
        <linearGradient id={`${id}-field`} x1="0" y1="264" x2="0" y2="330" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#b3c4ea" />
          <stop offset=".35" stopColor="#7d93cb" />
          <stop offset="1" stopColor="#3d5291" />
        </linearGradient>
        <linearGradient id={`${id}-drift`} x1="0" y1="300" x2="0" y2="350" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#cad7f3" />
          <stop offset=".3" stopColor="#8299cf" />
          <stop offset="1" stopColor="#2f4480" />
        </linearGradient>
        <linearGradient id={`${id}-bank`} x1="0" y1="332" x2="0" y2="360" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#3b4f8a" />
          <stop offset=".5" stopColor="#1d2a52" />
          <stop offset="1" stopColor="#121c33" />
        </linearGradient>
        <linearGradient id={`${id}-roof`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f6f9ff" />
          <stop offset="1" stopColor="#c6d3ef" />
        </linearGradient>
        <radialGradient id={`${id}-warm`}>
          <stop offset="0" stopColor="#ffc461" stopOpacity=".55" />
          <stop offset=".45" stopColor="#ffb04a" stopOpacity=".16" />
          <stop offset="1" stopColor="#ffb04a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}-glint`} x1={MOON.x - 34} y1="0" x2={MOON.x + 34} y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#fff3d6" stopOpacity="0" />
          <stop offset=".5" stopColor="#fff3d6" stopOpacity=".9" />
          <stop offset="1" stopColor="#fff3d6" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Sky, moonlight and the moon */}
      <rect width="1600" height="360" fill={u("sky")} />
      <rect width="1600" height="360" fill={u("moonlight")} />
      <circle ref={moonRef} cx={MOON.x} cy={MOON.y} r={MOON.r} fill={u("moon")} />
      <g clipPath={u("disc")}>
        <rect x={MOON.x - MOON.r} y={MOON.y - MOON.r} width={MOON.r * 2} height={MOON.r * 2} filter={u("regolith")} opacity=".5" style={{ mixBlendMode: "multiply" }} />
        <g fill="#b89c63" opacity=".3" filter={u("blur3")}>
          <path d="M962 74c10-9 30-8 36 3c5 9-4 16-14 14c-9-2-12 6-20 4c-8-2-9-14-2-21Z" />
          <path d="M1004 108c9-6 25-3 29 7c3 9-7 15-16 12c-10-3-20-12-13-19Z" />
          <path d="M1010 72c6-4 15-2 16 4c1 5-6 8-11 6c-5-1-9-6-5-10Z" />
          <path d="M958 112c5-3 13-1 13 4c0 5-7 7-11 5c-4-2-6-6-2-9Z" />
          <circle cx="1040" cy="88" r="4.5" />
        </g>
        <g fill="none" stroke="#fffaf0" strokeOpacity=".3" strokeWidth=".8">
          <circle cx="1022" cy="138" r="4.5" />
          <circle cx="972" cy="134" r="2.6" />
          <circle cx="1046" cy="118" r="2.2" />
          <circle cx="1030" cy="64" r="1.8" />
        </g>
        <circle cx="1024" cy="141" r="1.6" fill="#fffaf0" opacity=".5" />
      </g>
      {/* Thin clouds catching the moonlight */}
      <g filter={u("blur6")}>
        <path d="M700 150c40-12 120-14 180-6c30 4 40 12 10 15c-60 5-150 4-190-2c-14-2-12-5 0-7Z" fill="#8ea2d8" opacity=".22" />
        <path d="M1090 138c50-10 130-8 170 0c18 4 14 9-6 10c-50 3-120 2-160-3c-14-2-14-5-4-7Z" fill="#8ea2d8" opacity=".2" />
        <path d="M890 147c20-3 40-2 50 1c-14 3-34 3-50-1Z" fill="#fff1d2" opacity=".28" />
      </g>

      {/* Far range: moonlit snow faces, shaded faces and rock ribs, a whisper of relief, then the haze */}
      <path d={fillUnder(FAR.ridge, 300)} fill={u("far")} />
      <path d={FAR.shade} fill={u("far-shade")} />
      <path d={FAR.ribs} fill="#3a4f8a" opacity=".38" />
      <g filter={u("relief")} opacity=".32" style={{ mixBlendMode: "multiply" }}>
        <path d={fillUnder(FAR.ridge, 300)} fill="#ffffff" />
      </g>
      <path d={line(FAR.ridge)} fill="none" stroke="#f4f8ff" strokeOpacity=".35" strokeWidth=".8" />
      <rect y="190" width="1600" height="80" fill={u("haze")} />

      {/* Forested foothills */}
      <path d={fillUnder(HILLS, 320)} fill={u("hills")} />
      <path d={HILL_FOREST.body} fill="#16244a" />
      <path d={HILL_FOREST.snow} fill="#b6c6ea" opacity=".55" />
      <rect y="250" width="1600" height="40" fill={u("haze")} opacity=".55" />

      {/* Frozen lake: sky-coloured ice, the far forest mirrored under its shore, moon glitter, wind-packed snow */}
      <path d={LAKE} fill={u("lake")} />
      <g clipPath={u("lake-clip")}>
        <path d={TREELINE_REFLECTION} fill="#17244f" opacity=".75" filter={u("blur1")} />
        <path d={line(SHORE)} fill="none" stroke="#101b3c" strokeOpacity=".7" strokeWidth=".9" />
        <ellipse cx={MOON.x} cy="290" rx="16" ry="19" fill={u("lake-moon")} />
        <rect x={MOON.x - 2.4} y="274" width="4.8" height="30" fill="#fff1d0" opacity=".2" filter={u("blur2")} />
        <path d={ICE_SNOW} fill="#a6b8e2" opacity=".42" />
        <path d={ICE_SNOW} fill="none" stroke="#e7eeff" strokeOpacity=".25" strokeWidth=".4" transform="translate(0 -.4)" />
        <g fill="none" strokeLinecap="round">
          {ICE_STREAKS.map((d) => <path key={d} d={d} stroke="#c3d2f2" strokeOpacity=".18" strokeWidth=".7" />)}
          {ICE_CRACKS.map((d) => <path key={d} d={d} stroke="#e2eaff" strokeOpacity=".22" strokeWidth=".4" />)}
        </g>
        <g stroke="#fff3d6" strokeLinecap="round">
          {LAKE_GLITTER.map(([x0, y, x1, o, w]) => <path key={`${x0}-${y}`} d={`M${x0} ${y}H${x1}`} strokeOpacity={o} strokeWidth={w} />)}
        </g>
        {/* the snowfield's lip throws a soft shadow onto the ice */}
        <path d={closeDown(FIELD)} fill="#16234d" opacity=".5" filter={u("blur2")} transform="translate(0 -2.4)" />
      </g>

      {/* Village plateau and the village glow */}
      <path d={closeDown(FIELD)} fill={u("field")} />
      <path d={FIELD} fill="none" stroke="#eef3ff" strokeOpacity=".4" strokeWidth="1.1" />
      <g fill="none" stroke="#1b2033" strokeLinecap="round">
        {REEDS.map(([x, y, h, lean, head]) => (
          <g key={x}>
            <path d={`M${x} ${y}q${lean * 0.3} ${-h * 0.5} ${lean} ${-h}`} strokeWidth=".55" />
            {head && <path d={`M${x + lean * 0.86} ${y - h * 0.82}l${lean * 0.1} ${-h * 0.2}`} stroke="#3d2b24" strokeWidth="1.5" />}
          </g>
        ))}
      </g>
      <ellipse cx="672" cy="262" rx="230" ry="56" fill={u("warm")} opacity=".55" />
      <path d={VILLAGE_GROVE.shadow} fill="#1c2a58" opacity=".35" filter={u("blur2")} />
      {VILLAGE_GROVE.trees.map((t, i) => <path key={i} d={t.body} fill={u(t.litRight ? "vil-r" : "vil-l")} />)}
      <path d={VILLAGE_GROVE.shade} fill="#8ea3cf" />
      <path d={VILLAGE_GROVE.lit} fill="#e9f0ff" />

      <g stroke="#cfdcf6" strokeOpacity=".22" strokeWidth="3.2" strokeLinecap="round" fill="none" filter={u("blur2")}>
        {SMOKE.map(([x, y]) => <path key={x} d={`M${x} ${y}c-4-7 5-12 0-19c-4-6 3-11 1-18c-1-4 2-7 1-10`} />)}
      </g>
      {COTTAGES.slice(0, 2).map((c) => <Cottage key={c.key} c={c} id={id} />)}
      <Church id={id} />
      <circle cx="690" cy={GROUND - 30} r="26" fill={u("warm")} opacity=".9" />
      <path d={XMAS_TREE.body} fill="#0f3a2a" />
      <path d={XMAS_TREE.shade} fill="#8fb0c7" opacity=".7" />
      <path d={XMAS_TREE.lit} fill="#e6f2f4" opacity=".85" />
      <path d="M690 213l1.7 3.7 4 .4-3 2.7.9 3.9-3.6-2.1-3.6 2.1.9-3.9-3-2.7 4-.4Z" fill="#ffe08a" />
      {COTTAGES.slice(2).map((c) => <Cottage key={c.key} c={c} id={id} />)}
      {/* Window light spilling onto the snow, lamps along the street */}
      <g fill={u("warm")}>
        {COTTAGES.flatMap((c) => c.windows.map((w) => (
          <ellipse key={`${w.x}-${w.y}`} cx={w.x + w.w / 2} cy={GROUND + 3} rx="11" ry="3.2" opacity=".7" />
        )))}
        <ellipse cx="655" cy={GROUND + 3} rx="16" ry="3.6" />
      </g>
      {LAMPS.map(([x, y]) => (
        <g key={x}>
          <ellipse cx={x} cy={y + 1} rx="12" ry="3" fill={u("warm")} />
          <path d={`M${x} ${y}V${y - 13}`} stroke="#0c1326" strokeWidth="1" />
          <circle cx={x} cy={y - 14} r="7" fill={u("warm")} />
          <circle cx={x} cy={y - 14} r="1.5" fill="#ffe2a0" />
        </g>
      ))}
      <path d={`M528 ${GROUND + 6}C600 ${GROUND + 3} 700 ${GROUND + 4} 812 ${GROUND + 2}`} fill="none" stroke="#cfdcf6" strokeOpacity=".3" strokeWidth="1" strokeDasharray="1.2 2.4" />
      <g fill="none" strokeLinecap="round">
        {TRACKS.map((d) => (
          <g key={d}>
            <path d={d} stroke="#34488a" strokeOpacity=".45" strokeWidth="1.3" />
            <path d={d} stroke="#eef3ff" strokeOpacity=".35" strokeWidth=".7" transform="translate(-1 -.8)" />
          </g>
        ))}
      </g>
      <path d={SAPLINGS.shadow} fill="#22356c" opacity=".4" filter={u("blur2")} />
      {SAPLINGS.trees.map((t, i) => <path key={i} d={t.body} fill={u(t.litRight ? "vil-r" : "vil-l")} />)}
      <path d={SAPLINGS.shade} fill="#8ea3cf" />
      <path d={SAPLINGS.lit} fill="#e9f0ff" />

      {/* Near snowfield: moon shadows first, then the groves */}
      <path d={closeDown(DRIFT)} fill={u("drift")} />
      <path d={DRIFT} fill="none" stroke="#f2f6ff" strokeOpacity=".5" strokeWidth="1.2" />
      {/* Wind ripples, buried shrubs and an old fence half under the snow */}
      <g fill="none" strokeLinecap="round">
        {RIPPLES.map((d, i) => (
          <g key={i}>
            <path d={d} stroke="#e9f0ff" strokeOpacity=".2" strokeWidth="1" />
            <path d={d} stroke="#3c5191" strokeOpacity=".22" strokeWidth="1.6" transform="translate(0 2)" />
          </g>
        ))}
      </g>
      {MOUNDS.map(([x, y, r]) => (
        <g key={x}>
          <ellipse cx={x - r * 0.5} cy={y + r * 0.35} rx={r * 1.6} ry={r * 0.35} fill="#2a3c74" opacity=".35" />
          <path d={`M${x - r * 1.3} ${y + r * 0.3}C${x - r * 1.1} ${y - r * 0.9} ${x + r * 1.1} ${y - r * 0.9} ${x + r * 1.3} ${y + r * 0.3}Z`} fill="#b9c9ec" />
          <path d={`M${x - r * 1.3} ${y + r * 0.3}C${x - r * 1.1} ${y - r * 0.9} ${x - r * 0.1} ${y - r * 0.95} ${x} ${y - r * 0.6}C${x - r * 0.4} ${y - r * 0.1} ${x - r * 0.6} ${y + r * 0.2} ${x - r * 0.9} ${y + r * 0.3}Z`} fill="#8094c6" />
        </g>
      ))}
      <g>
        {FENCE.map(([x, y, s]) => (
          <g key={x}>
            <path d={`M${x} ${y}v${-9 * s}`} stroke="#2b2433" strokeWidth={1.6 * s} />
            <path d={`M${x - 1.2 * s} ${y - 9 * s}q${1.2 * s} ${-2.2 * s} ${2.4 * s} 0Z`} fill="#eef4ff" />
          </g>
        ))}
        <path d={FENCE_RAIL} fill="none" stroke="#2b2433" strokeWidth="1.1" />
        <path d={FENCE_RAIL} fill="none" stroke="#e6eefc" strokeOpacity=".8" strokeWidth=".7" transform="translate(0 -1)" />
      </g>
      <g fill="#1a2756" opacity=".42" filter={u("blur2")}>
        <path d={NEAR_LEFT.shadow} />
        <path d={NEAR_RIGHT.shadow} />
      </g>
      {[NEAR_LEFT, NEAR_RIGHT].map((g, i) => (
        <g key={i}>
          {g.trees.map((t, j) => <path key={j} d={t.body} fill={u(t.litRight ? "near-r" : "near-l")} />)}
          <path d={g.shade} fill="#9db0d8" />
          <path d={g.lit} fill="#eef4ff" />
        </g>
      ))}

      {/* Foreground bank, glints, framing spruces */}
      <path d={closeDown(BANK)} fill={u("bank")} />
      <path d={BANK} fill="none" stroke="#c7d5f5" strokeOpacity=".3" strokeWidth="1.2" />
      <g fill="#ffffff">
        {GLINTS.map(([x, y, r, o]) => <circle key={`${x}-${y}`} cx={x} cy={y} r={r} opacity={o} />)}
      </g>
      {FRAME.trees.map((t, i) => <path key={i} d={t.body} fill={u(t.litRight ? "frame-r" : "frame-l")} />)}
      <path d={FRAME.shade} fill="#8597c4" />
      <path d={FRAME.lit} fill="#dfe8fb" />
      <rect width="1600" height="360" fill={u("grain-tile")} opacity=".07" />
    </svg>
  );
}
