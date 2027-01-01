import { useContext } from "react";
import ThemeContext from "contexts/ThemeContext";
import { DRIFT, EMBLEMS, FRAMES } from "./streakBadgeArt";
import "styles/streak.css";

const MILESTONES = [7, 30, 100, 365];
export const FIRST_MILESTONE = MILESTONES[0];

// One name per milestone. A new season needs a row here and its emblems in streakBadgeArt.
const NAMES = {
  default: ["Bén Lửa", "Giữ Lửa", "Rực Lửa", "Lửa Huyền Thoại"],
  tet: ["Nụ Mai", "Mai Nở", "Mai Vàng", "Cội Mai"],
  christmas: ["Hạt Tuyết", "Bông Tuyết", "Sao Giáng Sinh", "Ngôi Sao Bắc Cực"],
  halloween: ["Mầm Bí", "Đèn Bí Ngô", "Bí Ngô Rực Cháy", "Chúa Tể Bí Ngô"],
};

const useSeason = () => {
  const theme = useContext(ThemeContext)?.currentTheme;
  return NAMES[theme] ? theme : "default";
};

/** Name of a milestone badge in the words of the current season. */
export const StreakBadgeName = ({ milestone }) => NAMES[useSeason()][MILESTONES.indexOf(milestone)];

/** The medal alone, for one of the milestones. */
export const StreakMedal = ({ milestone, className = "" }) => {
  const season = useSeason();
  const step = MILESTONES.indexOf(milestone);
  const { rim, light, dark, behind, front } = FRAMES[step];
  return (
    <svg viewBox="-25 -26 50 50" className={className} aria-hidden="true">
      {behind}
      <circle r="16" fill={rim} stroke={dark} strokeWidth="1" />
      <path d="M-14 -4A14.600 14.600 0 0 1 4 -14" fill="none" stroke={light} strokeWidth="1.800" strokeLinecap="round" />
      <circle r="12.300" className="streak-medal-field" stroke={dark} strokeWidth=".9" />
      {EMBLEMS[season][step]}
      {front}
    </svg>
  );
};

/** One drifting piece of the season. */
export const StreakDrift = ({ style }) => (
  <svg viewBox="-12 -12 24 24" style={style} aria-hidden="true">{DRIFT[useSeason()]}</svg>
);

/** Plaque with the medal of the highest milestone a best streak has reached; nothing below the first one. */
export default function StreakBadge({ days }) {
  const milestone = MILESTONES.findLast((m) => days >= m);
  if (!milestone) return null;
  return (
    <div
      className="streak-badge"
      data-milestone={milestone}
      data-tooltip-tap=""
      title={`Xem phim ${milestone} ngày liên tiếp để có huy hiệu này`}
    >
      <StreakMedal milestone={milestone} className="streak-badge-medal" />
      <p className="min-w-0">
        <strong className="streak-badge-name"><StreakBadgeName milestone={milestone} /></strong>
        <span className="block text-xs text-gray-300">Kỷ lục {days} ngày</span>
      </p>
    </div>
  );
}
