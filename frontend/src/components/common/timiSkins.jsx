import React from "react";

// What Timi wears in each season, keyed by the theme's name in ThemeContext.
//
// To add a season: add one entry here. Everything is optional.
//   colors   "R G B" channels: body (edges), light (middle), deep (warm shade below), ink (eyes, mouth), cheek, glow (rim and halo)
//   Costume  SVG drawn over the cloud in a 100 x 100 box. The head's top is near y = 11; going above 0 is fine.
// Keep costumes still: see styles/THEME_PERF.md on animating inside an SVG.

// A ring of fur tufts around the lion's head.
const LION_FUR = Array.from({ length: 20 }, (_, i) => {
  const angle = (i * Math.PI) / 10;
  return [50 + 49 * Math.cos(angle), 41 + 47 * Math.sin(angle)].map((n) => Number(n.toFixed(1)));
});

// A whole lion dance head: Timi looks out of its open mouth, the hole in the red shape.
const LionHead = () => (
  <>
    {[[3, 1, -24], [97, 1, 24]].map(([x, y, turn]) => (
      <g key={x} transform={`rotate(${turn} ${x} ${y})`}>
        <ellipse cx={x} cy={y} rx="11" ry="15" fill="#ffc83d" />
        <ellipse cx={x} cy={y + 1} rx="6.5" ry="10" fill="#ff8f7a" />
      </g>
    ))}
    {LION_FUR.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="9.5" fill={i % 2 ? "#ffd454" : "#fff6df"} />)}
    <path fillRule="evenodd" fill="#dc2430"
      d="M50 -5C80 -5 97 15 97 42S78 88 50 88S3 69 3 42S20 -5 50 -5ZM50 30C28 30 15 39 15 55S29 80 50 80S85 71 85 55S72 30 50 30Z" />
    <path d="M50 30C28 30 15 39 15 55S29 80 50 80S85 71 85 55S72 30 50 30Z" fill="none" stroke="#ffc83d" strokeWidth="3.5" />
    <path d="M41 -6Q43 -24 50 -28Q57 -24 59 -6Q50 -1 41 -6Z" fill="#ffc83d" />
    <path d="M43.5 -13Q50 -9 56.5 -13M45.5 -20Q50 -17 54.5 -20" fill="none" stroke="#e8792b" strokeWidth="2.4" strokeLinecap="round" />
    {[29, 71].map((x) => (
      <g key={x}>
        <circle cx={x} cy="14" r="10.5" fill="#ffc83d" />
        <circle cx={x} cy="14" r="8" fill="#fff" />
        <circle cx={x + (50 - x) * 0.08} cy="15" r="4.6" fill="#2b1620" />
        <circle cx={x + (50 - x) * 0.08 + 1.5} cy="13" r="1.6" fill="#fff" />
        <path d={`M${x - 11} 5Q${x} -6 ${x + 11} 5`} fill="none" stroke="#fff6df" strokeWidth="5" strokeLinecap="round" />
      </g>
    ))}
    <ellipse cx="50" cy="22" rx="8.5" ry="6" fill="#1fa971" />
    <ellipse cx="47.5" cy="20" rx="2.6" ry="1.6" fill="#a5ecc9" />
  </>
);

const SantaHat = () => (
  <>
    <path d="M22 20Q27 -18 60 -17Q88 -15 92 12Q80 0 71 6L77 20Z" fill="#dc2f3c" />
    <path d="M71 6Q66 -4 56 -6" fill="none" stroke="#a81d2a" strokeWidth="2.5" strokeLinecap="round" />
    <rect x="15" y="12" width="68" height="14" rx="7" fill="#fff" />
    <path d="M22 22h54" stroke="#d3deee" strokeWidth="3" strokeLinecap="round" />
    <circle cx="92" cy="15" r="8" fill="#fff" />
  </>
);

const WitchHat = () => (
  <>
    <path d="M28 16Q42 -8 51 -28Q62 -34 72 -22Q63 -22 62 -16Q64 2 74 16Z" fill="#7a55c2" />
    <ellipse cx="50" cy="17" rx="42" ry="8" fill="#6443a6" />
    <path d="M28 15Q50 23 74 15L70.5 6Q51 13 33 6Z" fill="#ff8a2a" />
    <rect x="45" y="8" width="11" height="10" rx="2" fill="none" stroke="#ffe08a" strokeWidth="2.6" />
  </>
);

const PartyHat = () => (
  <>
    <g transform="rotate(10 50 15)">
      <path d="M29 17L50 -27L71 17Q50 25 29 17Z" fill="#ec4899" />
      <path d="M36.5 2Q50 9 63.5 2L67 9.500Q50 17 33 9.500Z" fill="#ffd34d" />
      <path d="M43.5 -13Q50 -10 56.5 -13L59.5 -6.500Q50 -1 40.5 -6.500Z" fill="#8fe3ff" />
      <circle cx="50" cy="-27" r="7" fill="#fff3c4" />
    </g>
    <g strokeWidth="4" strokeLinecap="round">
      <path d="M12 6l3 4" stroke="#8fe3ff" />
      <path d="M90 2l-3 4" stroke="#ffd34d" />
      <path d="M99 24l-4 1" stroke="#ec4899" />
      <path d="M1 26l4 1" stroke="#ffd34d" />
    </g>
  </>
);

export const timiSkins = {
  tet: {
    colors: { body: "255 196 120", light: "255 248 234", deep: "240 110 70", cheek: "255 112 96", glow: "255 200 70" },
    Costume: LionHead,
  },
  christmas: {
    colors: { body: "178 208 240", light: "255 255 255", deep: "150 184 228", ink: "52 44 62", cheek: "255 120 120", glow: "246 200 106" },
    Costume: SantaHat,
  },
  halloween: {
    colors: { body: "196 172 240", light: "252 248 255", deep: "150 112 214", ink: "46 28 66", cheek: "255 150 84", glow: "255 138 42" },
    Costume: WitchHat,
  },
  newyear: {
    colors: { body: "255 210 96", light: "255 251 238", deep: "244 120 160", glow: "255 211 77" },
    Costume: PartyHat,
  },
};
