import { useContext } from "react";
import ThemeContext from "contexts/ThemeContext";
import "styles/streak.css";

const MILESTONES = [7, 30, 100, 365];
export const FIRST_MILESTONE = MILESTONES[0];

// One name per milestone. A new season needs a row here and an emblem below.
const NAMES = {
  default: ["Bén Lửa", "Giữ Lửa", "Rực Lửa", "Lửa Huyền Thoại"],
  tet: ["Nụ Mai", "Mai Nở", "Mai Vàng", "Cội Mai"],
  christmas: ["Hạt Tuyết", "Bông Tuyết", "Sao Giáng Sinh", "Ngôi Sao Bắc Cực"],
  halloween: ["Mầm Bí", "Đèn Bí Ngô", "Bí Ngô Rực Cháy", "Chúa Tể Bí Ngô"],
};

const turns = (count) => Array.from({ length: count }, (_, i) => (360 / count) * i);

const EMBLEMS = {
  default: (
    <g transform="translate(-8 -10) scale(.5 .53)">
      <path d="M16 1C18 7 27 12 28 22C28.600 30 23 35 16 35S3.400 30 4 22C4.400 17 7 14 9 10C10 13 11 14 12.500 14.500C12 9 13 4 16 1Z" fill="#ff6a2b" />
      <path d="M16 12C18 17 24 19 24 25.500C24 30.500 20.500 33 16 33S8 30.500 8 25.500C8 20 14 18 16 12Z" fill="#ffe07a" />
    </g>
  ),
  tet: (
    <g>
      {turns(5).map((a) => <circle key={a} cy="-5" r="4.200" transform={`rotate(${a})`} fill="#ffcf33" stroke="#d98a12" strokeWidth=".7" />)}
      <circle r="3" fill="#c8451b" />
      {turns(5).map((a) => <circle key={a} cy="-3.700" r=".7" transform={`rotate(${a + 36})`} fill="#c8451b" />)}
    </g>
  ),
  christmas: (
    <g stroke="#f2fbff" strokeWidth="1.500" strokeLinecap="round" fill="none">
      {turns(6).map((a) => <path key={a} d="M0 0V-9M-2.600 -7.800L0 -5.200L2.600 -7.800" transform={`rotate(${a})`} />)}
    </g>
  ),
  halloween: (
    <g>
      <path d="M-1 -6Q-1 -9 2 -9.500" stroke="#7fb83a" strokeWidth="2" strokeLinecap="round" fill="none" />
      <ellipse cx="-4" cy="1" rx="5" ry="6.500" fill="#e8690b" />
      <ellipse cx="4" cy="1" rx="5" ry="6.500" fill="#e8690b" />
      <ellipse cy="1" rx="4.500" ry="7" fill="#ff8a1f" />
      <path d="M-5 0L-3 -3L-1.500 0ZM5 0L3 -3L1.500 0ZM-5 3H5Q3 6.500 0 6.500T-5 3Z" fill="#3b1206" />
    </g>
  ),
};

const star = (points, outer, inner) =>
  Array.from({ length: points * 2 }, (_, i) => {
    const r = i % 2 ? inner : outer;
    const a = (Math.PI * i) / points;
    return `${(r * Math.sin(a)).toFixed(2)},${(-r * Math.cos(a)).toFixed(2)}`;
  }).join(" ");

const LAUREL = (
  <g fill="#f0b429" stroke="#95600f" strokeWidth=".5">
    {[-1, 1].map((side) => [110, 132, 154].map((a) => (
      <ellipse key={side * a} cy="-20.500" rx="2.300" ry="4.400" transform={`rotate(${side * a}) rotate(${side * 28} 0 -20.500)`} />
    )))}
  </g>
);

// Each milestone wears a richer frame than the last: bronze disc, silver scallops, gold star, crowned sun.
const FRAMES = [
  { rim: "#d08a52", light: "#f3c49a", dark: "#7a4423", behind: null },
  { rim: "#b9c4d3", light: "#f4f8fc", dark: "#5f6c7d", behind: turns(12).map((a) => <circle key={a} cy="-16.500" r="4.600" transform={`rotate(${a})`} fill="#93a1b3" stroke="#5f6c7d" strokeWidth=".7" />) },
  { rim: "#f0b429", light: "#ffeaa8", dark: "#95600f", behind: <><polygon points={star(12, 21.5, 16)} fill="#d98e14" stroke="#95600f" strokeWidth=".7" />{LAUREL}</> },
  {
    rim: "#ffc93d", light: "#fff3c4", dark: "#8a4b00",
    behind: (
      <>
        <polygon points={star(16, 23, 16)} fill="#e0352f" stroke="#7d0f16" strokeWidth=".7" />
        <polygon points={star(16, 20.5, 16)} transform="rotate(11.250)" fill="#ffc93d" stroke="#8a4b00" strokeWidth=".6" />
        {LAUREL}
      </>
    ),
    front: <path d="M-8 -14L-9.500 -23L-4.500 -19L0 -25L4.500 -19L9.500 -23L8 -14Z" fill="#ffd95e" stroke="#8a4b00" strokeWidth=".9" strokeLinejoin="round" />,
  },
];

const useSeason = () => {
  const theme = useContext(ThemeContext)?.currentTheme;
  return NAMES[theme] ? theme : "default";
};

/** Name of a milestone badge in the words of the current season. */
export const StreakBadgeName = ({ milestone }) => NAMES[useSeason()][MILESTONES.indexOf(milestone)];

/** The medal alone, for one of the milestones. */
export const StreakMedal = ({ milestone, className = "" }) => {
  const season = useSeason();
  const { rim, light, dark, behind, front } = FRAMES[MILESTONES.indexOf(milestone)];
  return (
    <svg viewBox="-25 -26 50 50" className={className} aria-hidden="true">
      {behind}
      <circle r="16" fill={rim} stroke={dark} strokeWidth="1" />
      <path d="M-14 -4A14.600 14.600 0 0 1 4 -14" fill="none" stroke={light} strokeWidth="1.800" strokeLinecap="round" />
      <circle r="12.300" className="streak-medal-field" stroke={dark} strokeWidth=".9" />
      {EMBLEMS[season]}
      {front}
    </svg>
  );
};

/** Plaque with the medal of the highest milestone a best streak has reached; nothing below the first one. */
export default function StreakBadge({ days }) {
  const milestone = MILESTONES.findLast((m) => days >= m);
  if (!milestone) return null;
  return (
    <div className="streak-badge" data-milestone={milestone}>
      <StreakMedal milestone={milestone} className="streak-badge-medal" />
      <p className="min-w-0">
        <strong className="streak-badge-name"><StreakBadgeName milestone={milestone} /></strong>
        <span className="block text-xs text-gray-300">Kỷ lục {days} ngày</span>
      </p>
    </div>
  );
}
