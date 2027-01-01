import React from "react";

// Lacquer numerals: one path stroked again and again, each time thinner.
const LAYERS = [[62, "#f5c24b"], [54, "#6d0d18"], [43, "#f5c24b"], [38, "#d3202e"], [18, "#ffe08a"], [12, "#a3121f"]];
const PATHS = {
  2: "M42 92A58 58 0 1 1 142 134L44 222H166",
  6: "M140 42C84 56 42 108 42 168A58 58 0 1 0 158 168A58 58 0 0 0 46 150",
  7: "M38 46H162L88 226",
};

const Strokes = ({ shape: Shape, scale = 1, ...path }) => (
  <>
    <Shape {...path} stroke="#000" strokeOpacity=".55" strokeWidth={62 * scale} transform="translate(0 9)" className="tet-stroke" pathLength="1" />
    {LAYERS.map(([width, color], i) => (
      <Shape key={width} {...path} stroke={color} strokeWidth={width * scale} className="tet-stroke" pathLength="1" style={{ "--layer": i }} />
    ))}
  </>
);

export const Digit = ({ value, className = "" }) => (
  <svg viewBox="0 0 200 260" className={`tet-digit ${className}`} fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <Strokes shape="path" d={PATHS[value]} />
  </svg>
);

const Lantern = ({ x, y }) => (
  <g transform={`translate(${x} ${y})`}>
    <path d="M0-40V-9M0 9V17" stroke="#f5c24b" strokeWidth="1.2" />
    <ellipse rx="8" ry="9.500" fill="#e5342f" /><ellipse rx="3.600" ry="9.500" fill="#ff8a4a" />
    <path d="M-4.500-9H4.500M-4.500 9H4.500" stroke="#f5c24b" strokeWidth="2.400" />
  </g>
);

/** The zero: a round moon gate. Its doors open on the night of Tết, and the site is entered through it. */
export const MoonGate = () => (
  <svg viewBox="0 0 280 280" className="tet-gate" fill="none" aria-hidden="true">
    <defs>
      <clipPath id="tet-gate-hole"><circle cx="140" cy="140" r="90" /></clipPath>
      <linearGradient id="tet-gate-sky" x1="0" y1="0" x2="0" y2="1">
        <stop stopColor="#1d1440" /><stop offset=".55" stopColor="#8c2f5b" /><stop offset=".85" stopColor="#ff9a4d" />
      </linearGradient>
    </defs>
    <g clipPath="url(#tet-gate-hole)">
      <rect x="45" y="45" width="190" height="190" fill="url(#tet-gate-sky)" />
      <circle cx="140" cy="122" r="58" fill="#ffe9b0" opacity=".16" /><circle cx="140" cy="122" r="42" fill="#fff0c4" />
      <path d="M40 176L82 138L106 160L150 126L190 162L240 134V240H40Z" fill="#6b2450" />
      <path d="M40 194Q80 164 122 186T240 176V240H40Z" fill="#43143a" />
      <path d="M113 192V172H167V192Z" fill="#2a0c22" /><path d="M119 192V177H129V192ZM135 192V177H145V192ZM151 192V177H161V192Z" fill="#ffc75a" />
      <path d="M98 174Q112 170 118 158H162Q168 170 182 174ZM120 157Q129 153 133 144H147Q151 153 160 157Z" fill="#a3121f" stroke="#f5c24b" strokeWidth="1.400" />
      <path d="M40 200Q100 186 150 197T240 194V240H40Z" fill="#220a1f" />
      <Lantern x={84} y={96} /><Lantern x={196} y={88} />
      <g className="tet-door is-left"><path d="M140 45H45V235H140Z" fill="#5a0f19" /><path d="M134 50V230" stroke="#f5c24b" strokeWidth="2" /><path d="M122 84V196M102 74V206M82 90V190" stroke="#f5c24b" strokeWidth="6" strokeLinecap="round" strokeDasharray=".1 16" /><circle cx="127" cy="140" r="6" stroke="#f5c24b" strokeWidth="2.500" /></g>
      <g className="tet-door"><path d="M140 45H235V235H140Z" fill="#5a0f19" /><path d="M146 50V230" stroke="#f5c24b" strokeWidth="2" /><path d="M158 84V196M178 74V206M198 90V190" stroke="#f5c24b" strokeWidth="6" strokeLinecap="round" strokeDasharray=".1 16" /><circle cx="153" cy="140" r="6" stroke="#f5c24b" strokeWidth="2.500" /></g>
    </g>
    <Strokes shape="circle" cx="140" cy="140" r="113" scale={0.78} transform="rotate(-90 140 140)" />
  </svg>
);
/** Radius of the opening as a share of the gate's width. */
export const GATE_HOLE = 89 / 280;

export const Goat = () => (
  <svg viewBox="0 0 130 112" aria-hidden="true" fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path d="M42 74L36 104M56 78L54 106" stroke="#d9c3a5" strokeWidth="9" /><path d="M76 78L80 106M86 72L94 102" stroke="#fff4e2" strokeWidth="9" />
    <path d="M36 104V107M54 105V107M80 105V107M94 101L95 105" stroke="#4a2a1c" strokeWidth="9" />
    <path d="M22 54Q12 44 20 38Q28 42 30 52Z" fill="#fff4e2" />
    <path d="M26 62C20 46 36 36 48 42C56 32 72 34 76 42C90 40 98 54 92 66C92 82 76 88 66 82C56 90 42 88 38 80C28 80 22 72 26 62Z" fill="#fff4e2" />
    <path d="M40 58Q46 52 52 58M58 68Q64 62 70 68M44 72Q48 68 52 72" stroke="#e2cba9" strokeWidth="3" />
    <path d="M84 62L88 36L106 42L96 66Z" fill="#fff4e2" />
    <path d="M90 28C80 24 74 30 78 38Q84 40 92 34Z" fill="#eccfae" />
    <path d="M88 30C86 18 98 12 106 18C116 22 122 32 121 38C120 45 110 47 102 45C94 43 88 38 88 30Z" fill="#fff4e2" />
    <path d="M96 18C92 2 72 2 72 16C72 25 83 25 83 17" stroke="#b8763a" strokeWidth="7" /><path d="M96 18C92 2 72 2 72 16" stroke="#dfa660" strokeWidth="2.200" />
    <path d="M106 45Q108 56 102 60Q100 52 100 46Z" fill="#eadbc2" />
    <circle cx="105" cy="28" r="3.400" fill="#2b1712" /><circle cx="106.200" cy="26.800" r="1.100" fill="#fff" /><path d="M118 37Q114 41 110 39" stroke="#8a4b3a" strokeWidth="2" /><circle cx="101" cy="36" r="3.600" fill="#ffa79a" opacity=".8" />
    <path d="M83 50Q92 58 102 53L100 62Q90 66 81 59Z" fill="#d3202e" /><path d="M84 58L78 74L88 72L91 61Z" fill="#b3161f" /><circle cx="93" cy="62" r="5" fill="#f5c24b" stroke="#a86f12" strokeWidth="1.500" />
  </svg>
);

const around = (count, draw) => Array.from({ length: count }, (_, i) => draw((i * 360) / count, i));
const STAR = around(28, (angle, i) => {
  const radius = i % 2 ? 26 : 74;
  const turn = (angle * Math.PI) / 180;
  return `${(Math.sin(turn) * radius).toFixed(1)} ${(-Math.cos(turn) * radius).toFixed(1)}`;
}).join("L");

/** Face of a Đông Sơn bronze drum, engraved faintly into the background. */
export const BronzeDrum = () => (
  <svg viewBox="-300 -300 600 600" className="tet-drum" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path d={`M${STAR}Z`} fill="currentColor" stroke="none" />
    {[84, 92, 128, 136, 186, 194, 250, 258, 294].map((r) => <circle key={r} r={r} />)}
    <circle r="110" strokeWidth="20" strokeDasharray="3 8.520" /><circle r="276" strokeWidth="22" strokeDasharray="4 10.450" />
    {around(24, (angle) => <g key={angle} transform={`rotate(${angle}) translate(0 -161)`}><circle r="12" /><circle r="4" fill="currentColor" /><path d="M12 0L30-12" /></g>)}
    {around(12, (angle) => <path key={angle} transform={`rotate(${angle}) translate(0 -222)`} d="M-44 10Q-20-4-4-6L10-20L12-8Q28-8 46-16Q32 2 12 6L2 20L-6 8Q-26 6-44 10Z" fill="currentColor" stroke="none" />)}
  </svg>
);

/** Countdown from the start of a reel of film. */
export const FilmLeader = () => (
  <div className="tet-leader" aria-hidden="true">
    <svg viewBox="-100 -100 200 200" fill="none">
      <circle r="39" className="tet-leader-sweep" strokeWidth="78" pathLength="1" transform="rotate(-90)" />
      <circle r="88" stroke="#d9d4c8" strokeWidth="1.500" /><circle r="78" stroke="#d9d4c8" strokeWidth="1.500" />
      <path d="M-400 0H400M0-300V300" stroke="#d9d4c8" strokeWidth=".8" opacity=".6" />
      {[3, 2, 1].map((n, i) => <text key={n} style={{ "--n": i }} textAnchor="middle" y="36" fontSize="104" fontWeight="800" fill="#f2ede0">{n}</text>)}
    </svg>
  </div>
);
