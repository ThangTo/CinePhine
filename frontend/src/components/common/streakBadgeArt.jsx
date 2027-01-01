// Drawings of the streak medals: four frames, one per milestone, and four emblems per season.
// Everything is centred on 0,0; an emblem stays inside the enamel field, radius 12.

const turns = (count) => Array.from({ length: count }, (_, i) => (360 / count) * i);

const star = (points, outer, inner) =>
  Array.from({ length: points * 2 }, (_, i) => {
    const r = i % 2 ? inner : outer;
    const a = (Math.PI * i) / points;
    return `${(r * Math.sin(a)).toFixed(2)},${(-r * Math.cos(a)).toFixed(2)}`;
  }).join(" ");

/* Flames: an ember grows into a blaze. x, y is the foot of the flame. */
const Flame = ({ x = 0, y = 0, size, core = "#ffe07a" }) => (
  <g transform={`translate(${x} ${y}) scale(${size}) translate(-16 -35)`}>
    <path d="M16 1C18 7 27 12 28 22C28.600 30 23 35 16 35S3.400 30 4 22C4.400 17 7 14 9 10C10 13 11 14 12.500 14.500C12 9 13 4 16 1Z" fill="#ff6a2b" />
    <path d="M16 12C18 17 24 19 24 25.500C24 30.500 20.500 33 16 33S8 30.500 8 25.500C8 20 14 18 16 12Z" fill={core} />
  </g>
);
const LOGS = <path d="M-7 9.500L7 6.500M-7 6.500L7 9.500" stroke="#a5673a" strokeWidth="2.400" strokeLinecap="round" />;

/* Mai: a bud, an open flower, a cluster, a whole tree. */
const Mai = ({ x = 0, y = 0, size = 1 }) => (
  <g transform={`translate(${x} ${y}) scale(${size})`}>
    {turns(5).map((a) => <circle key={a} cy="-5" r="4.200" transform={`rotate(${a})`} fill="#ffcf33" stroke="#d98a12" strokeWidth=".7" />)}
    <circle r="3" fill="#c8451b" />
    {turns(5).map((a) => <circle key={a} cy="-3.700" r=".7" transform={`rotate(${a + 36})`} fill="#c8451b" />)}
  </g>
);
const Bud = ({ x, y, turn, size = 1 }) => (
  <g transform={`translate(${x} ${y}) rotate(${turn}) scale(${size})`}>
    <path d="M0 0C-5 -2 -4.500 -8 0 -11C4.500 -8 5 -2 0 0Z" fill="#ffcf33" stroke="#d98a12" strokeWidth=".7" />
    <path d="M0 -10.500Q-2 -6 0 -2" stroke="#d98a12" strokeWidth=".7" fill="none" />
    <path d="M0 .8C-4 0 -4.400 -3 -3.800 -5Q-1.500 -3.500 0 -2Q1.500 -3.500 3.800 -5C4.400 -3 4 0 0 .8Z" fill="#7fb069" />
  </g>
);
const Leaf = ({ x, y, turn }) => <path d="M0 0Q2.600 -3 0 -6.500Q-2.600 -3 0 0Z" transform={`translate(${x} ${y}) rotate(${turn})`} fill="#7fb069" />;

/* Snow: a crystal, a flake, the Christmas star, the North Star over the pines. */
const flake = (arm, width) => (
  <g stroke="#f2fbff" strokeWidth={width} strokeLinecap="round" fill="none">
    {turns(6).map((a) => <path key={a} d={arm} transform={`rotate(${a})`} />)}
  </g>
);
const facets = (points, outer, inner, light, dark) =>
  turns(points).map((a) => {
    const half = Math.PI / points;
    const x = (inner * Math.sin(half)).toFixed(2);
    const y = (-inner * Math.cos(half)).toFixed(2);
    return (
      <g key={a} transform={`rotate(${a})`}>
        <path d={`M0 0L0 ${-outer}L-${x} ${y}Z`} fill={light} />
        <path d={`M0 0L0 ${-outer}L${x} ${y}Z`} fill={dark} />
      </g>
    );
  });

/* Pumpkins: a sprout, a lantern, one on fire, the winged lord. */
const Pumpkin = ({ y = 0, size = 1, face = "#3b1206", eyes = face }) => (
  <g transform={`translate(0 ${y}) scale(${size})`}>
    <path d="M-1 -6Q-1 -9 2 -9.500" stroke="#7fb83a" strokeWidth="2" strokeLinecap="round" fill="none" />
    <ellipse cx="-4" cy="1" rx="5" ry="6.500" fill="#e8690b" />
    <ellipse cx="4" cy="1" rx="5" ry="6.500" fill="#e8690b" />
    <ellipse cy="1" rx="4.500" ry="7" fill="#ff8a1f" />
    {face && <path d="M-5 0L-4 -3.500L-1.200 0ZM5 0L4 -3.500L1.200 0Z" fill={eyes} />}
    {face && <path d="M-5.500 2.500L-3 3.500L-1.500 2.800L0 3.800L1.500 2.800L3 3.500L5.500 2.500Q3.500 6.800 0 6.800T-5.500 2.500Z" fill={eyes} />}
  </g>
);

/** Emblems of each season, from the first milestone to the last. */
export const EMBLEMS = {
  default: [
    <g key="1">{LOGS}<Flame y={7} size={0.28} /></g>,
    <g key="2">{LOGS}<Flame y={8} size={0.45} /></g>,
    <g key="3"><Flame x={-5.5} y={8} size={0.33} /><Flame x={5.5} y={8} size={0.33} /><Flame y={9} size={0.52} /></g>,
    <g key="4">
      <Flame x={-6} y={7.5} size={0.42} /><Flame x={6} y={7.5} size={0.42} /><Flame y={10.5} size={0.62} core="#fff6cf" />
      <g fill="#ffe07a"><circle cx="-8.500" cy="-6" r=".9" /><circle cx="8.500" cy="-6" r=".9" /><circle cx="-5" cy="-9" r=".7" /><circle cx="5" cy="-9" r=".7" /></g>
    </g>,
  ],
  tet: [
    <g key="1">
      <path d="M-7 9Q-1 7 0 2M-2.500 6.500Q3 7 5.500 3" stroke="#a8683f" strokeWidth="1.600" strokeLinecap="round" fill="none" />
      <Bud x={0} y={2.5} turn={-6} size={0.95} /><Bud x={5.5} y={3.2} turn={38} size={0.5} /><Leaf x={-4} y={8} turn={-50} />
    </g>,
    <Mai key="2" size={1.05} />,
    <g key="3">
      <Leaf x={-7} y={-3} turn={-50} /><Leaf x={7} y={-3} turn={50} /><Leaf x={0} y={7} turn={180} />
      <Mai x={-4.6} y={3.4} size={0.62} /><Mai x={4.6} y={3.4} size={0.62} /><Mai y={-4.4} size={0.7} />
    </g>,
    <g key="4">
      <path d="M-1.500 8C-.5 4 -3.500 2 -2 -2M1.500 8C1 4 4 2 3 -2M0 8C0 4 0 0 0 -4M0 2L-6 -1M.5 1L6.500 -1" stroke="#a8683f" strokeWidth="1.700" strokeLinecap="round" fill="none" />
      <Mai x={-6.6} y={-0.8} size={0.4} /><Mai x={6.6} y={-0.8} size={0.4} /><Mai x={-4} y={-5.4} size={0.42} /><Mai x={4} y={-5.4} size={0.42} /><Mai y={-7.6} size={0.38} /><Mai y={-2.2} size={0.42} />
      <path d="M-5 7.500H5L3.800 11H-3.800Z" fill="#f0b429" stroke="#8a4b00" strokeWidth=".6" />
    </g>,
  ],
  christmas: [
    <g key="1">{flake("M0 0V-6.500", 1.8)}<circle r="2" fill="#bfe9ff" /></g>,
    <g key="2">{flake("M0 0V-9.500M-2.600 -8L0 -5.400L2.600 -8M-1.800 -4.600L0 -2.800L1.800 -4.600", 1.4)}</g>,
    <g key="3">{facets(5, 10.5, 4.6, "#ffe98f", "#f0b429")}</g>,
    <g key="4">
      <path d="M-11 -1Q-6 -6 0 -3T11 -5" stroke="#5ff0c0" strokeWidth="2.600" strokeLinecap="round" opacity=".55" fill="none" />
      <g transform="translate(0 -2.500)"><g transform="rotate(45) scale(.55)">{facets(4, 10, 3, "#cdeaff", "#8cc4ee")}</g>{facets(4, 8.8, 2.6, "#ffffff", "#ffe07a")}</g>
      <path d="M-8.500 8L-6 3L-3.500 8ZM8.500 8L6 3L3.500 8ZM-3.500 10.500L0 4.500L3.500 10.500Z" fill="#d9f4ff" />
    </g>,
  ],
  halloween: [
    <g key="1">
      <path d="M0 3Q-.5 -2 1 -5" stroke="#7fb83a" strokeWidth="1.700" strokeLinecap="round" fill="none" />
      <path d="M.5 -3Q-6 -2 -7 -8Q-1 -9 .5 -3ZM.8 -5Q6 -4 7.500 -9.500Q1.500 -10.500 .8 -5Z" fill="#8fce45" />
      <Pumpkin y={5} size={0.55} face={null} />
    </g>,
    <Pumpkin key="2" y={0.5} />,
    <g key="3"><Flame x={-5.5} y={6} size={0.38} /><Flame x={5.5} y={6} size={0.38} /><Flame y={4} size={0.44} /><Pumpkin y={3.5} size={0.85} eyes="#ffe98f" /></g>,
    <g key="4">
      <path d="M-3 1L-11.500 -5.500Q-11.500 0 -10.500 4L-7.500 2.500L-5.500 5.500L-3 4ZM3 1L11.500 -5.500Q11.500 0 10.500 4L7.500 2.500L5.500 5.500L3 4Z" fill="#a86be0" stroke="#e0c2ff" strokeWidth=".5" />
      <Pumpkin y={1} size={0.9} eyes="#b6ff5c" />
    </g>,
  ],
};

/** What drifts over the screen when a badge is earned. */
export const DRIFT = { default: <Flame y={10} size={0.55} />, tet: <Mai />, christmas: EMBLEMS.christmas[1], halloween: <Pumpkin /> };

// Two boughs tied at the foot; every leaf grows from the stem and points up along it.
const BOUGH = (
  <>
    <path d="M0 19A19 19 0 0 0 11.500 -15.100" fill="none" stroke="#95600f" strokeWidth="1.100" />
    {[168, 149, 130, 111, 92, 73, 54].map((a) => (
      <g key={a} transform={`rotate(${a}) translate(0 -18.800)`}>
        <path d="M0 0Q2.700 -3.600 0 -7.400Q-2.700 -3.600 0 0Z" transform="rotate(-52)" />
      </g>
    ))}
    <path d="M0 0Q2.400 -3 0 -6.500Q-2.400 -3 0 0Z" transform="translate(11.500 -15.100) rotate(-28)" />
  </>
);
const WREATH = (
  <g fill="#f7c445" stroke="#95600f" strokeWidth=".6">
    {BOUGH}
    <g transform="scale(-1 1)">{BOUGH}</g>
  </g>
);
const KNOT = (
  <g fill="#d3202e" stroke="#7d0f16" strokeWidth=".5">
    <path d="M-1 19L-5.500 23.500L-3 23.200L-2.500 24.500L1 20ZM1 19L5.500 23.500L3 23.200L2.500 24.500L-1 20Z" />
    <path d="M0 18.500L-5 16V21ZM0 18.500L5 16V21Z" />
    <circle cy="18.500" r="1.600" />
  </g>
);

/** Frames, each richer than the last: bronze disc, silver scallops, gold in laurel, crowned sun in laurel. */
export const FRAMES = [
  { rim: "#d08a52", light: "#f3c49a", dark: "#7a4423" },
  {
    rim: "#b9c4d3", light: "#f4f8fc", dark: "#5f6c7d",
    behind: turns(12).map((a) => <circle key={a} cy="-16.500" r="4.600" transform={`rotate(${a})`} fill="#93a1b3" stroke="#5f6c7d" strokeWidth=".7" />),
  },
  { rim: "#f0b429", light: "#ffeaa8", dark: "#95600f", behind: WREATH, front: KNOT },
  {
    rim: "#ffc93d", light: "#fff3c4", dark: "#8a4b00",
    behind: <><polygon points={star(18, 24, 17)} fill="#e0352f" stroke="#7d0f16" strokeWidth=".7" />{WREATH}</>,
    front: (
      <>
        {KNOT}
        <path d="M-8 -14L-9.500 -23L-4.500 -19L0 -25L4.500 -19L9.500 -23L8 -14Z" fill="#ffd95e" stroke="#8a4b00" strokeWidth=".9" strokeLinejoin="round" />
        <g fill="#e0352f"><circle cy="-17" r="1.300" /><circle cx="-4.800" cy="-16.600" r=".9" /><circle cx="4.800" cy="-16.600" r=".9" /></g>
      </>
    ),
  },
];
