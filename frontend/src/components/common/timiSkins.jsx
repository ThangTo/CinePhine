import React from "react";

// What Timi wears in each season, keyed by the theme's name in ThemeContext.
//
// To add a season: add one entry here. Everything is optional.
//   colors   "R G B" channels: body (edges), light (middle), deep (warm shade below), ink (eyes, mouth), cheek, glow (rim and halo)
//   Costume  SVG drawn over the cloud in a 100 x 100 box. The head's top is near y = 11; going above 0 is fine.
// Keep costumes still: see styles/THEME_PERF.md on animating inside an SVG.

const Petals = ({ x, y }) => [0, 1, 2, 3, 4].map((i) => {
  const angle = (i * 2 * Math.PI) / 5 - Math.PI / 2;
  return <circle key={i} cx={x + 6 * Math.cos(angle)} cy={y + 6 * Math.sin(angle)} r="5" fill="#ffd23f" />;
});

const TetTurban = () => (
  <>
    <path d="M15 33Q14 1 50 0Q86 1 85 33Q68 17 50 17Q32 17 15 33Z" fill="#d5202c" />
    <path d="M17 24Q25 6 50 6Q75 6 83 24M21 16Q31 11 50 11.5Q69 11 79 16" fill="none" stroke="#ffc83d" strokeWidth="2.4" strokeLinecap="round" />
    <Petals x={79} y={14} />
    <circle cx="79" cy="14" r="3" fill="#e8622c" />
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
    Costume: TetTurban,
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
