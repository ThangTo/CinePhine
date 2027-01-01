import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import useAuth from "hooks/useAuth";
import userService from "services/user.service";
import StreakCalendar from "./StreakCalendar";
import { StreakBadgeName, StreakMedal } from "./StreakBadge";
import "styles/streak.css";

const MINUTES_THRESHOLD = 10;
const NO_REWARDS = [];

const startOfCalendarDay = (date) => {
  const normalizedDate = new Date(date);
  normalizedDate.setHours(0, 0, 0, 0);
  return normalizedDate;
};

const getCalendarDateKey = (date) => {
  const normalizedDate = startOfCalendarDay(date);
  return `${normalizedDate.getFullYear()}-${normalizedDate.getMonth() + 1}-${normalizedDate.getDate()}`;
};

export const buildCurrentStreakDateKeys = (lastQualifiedWatchDate, currentStreak) => {
  const streakDateKeys = new Set();
  if (!lastQualifiedWatchDate || currentStreak <= 0) return streakDateKeys;

  const streakEndDate = startOfCalendarDay(lastQualifiedWatchDate);
  for (let dayOffset = 0; dayOffset < currentStreak; dayOffset += 1) {
    const streakDate = new Date(streakEndDate);
    streakDate.setDate(streakEndDate.getDate() - dayOffset);
    streakDateKeys.add(getCalendarDateKey(streakDate));
  }

  return streakDateKeys;
};

/** Flame with the day count in its belly; grey while there is no streak. */
const Flame = ({ count, className = "" }) => {
  const lit = count > 0;
  const size = count > 99 ? 8 : count > 9 ? 10 : 12;
  return (
    <svg viewBox="0 0 32 36" className={className} aria-hidden="true">
      <path
        d="M16 1C18 7 27 12 28 22C28.600 30 23 35 16 35S3.400 30 4 22C4.400 17 7 14 9 10C10 13 11 14 12.500 14.500C12 9 13 4 16 1Z"
        fill={lit ? "#f4511e" : "#6b6b75"}
      />
      <path
        d="M16 12C18 17 24 19 24 25.500C24 30.500 20.500 33 16 33S8 30.500 8 25.500C8 20 14 18 16 12Z"
        fill={lit ? "#ffd65c" : "#a5a5ae"}
      />
      <text x="16" y={25.5 + size * 0.35} textAnchor="middle" fontSize={size} fontWeight="800" fill="#3a1206">
        {count}
      </text>
    </svg>
  );
};

const WatchStreak = ({ compact = false }) => {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const [streak, setStreak] = useState(null);
  const [todaySeconds, setTodaySeconds] = useState(0);
  const [showCard, setShowCard] = useState(false);
  useEffect(() => {
    if (!isAuthenticated) return;

    let isMounted = true;

    const fetchStreak = async () => {
      try {
        const data = await userService.getStreak();
        if (isMounted && data) {
          setStreak(data);
          if (data.todayProgress !== undefined && data.todayProgress !== null) {
            setTodaySeconds((data.todayProgress || 0) * 60);
          }
        }
      } catch {}
    };

    fetchStreak();

    return () => {
      isMounted = false;
    };
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) return undefined;

    const handleStreakUpdated = (event) => {
      const data = event?.detail;
      if (!data) return;

      setStreak(data);

      if (data.todayProgress !== undefined && data.todayProgress !== null) {
        setTodaySeconds((data.todayProgress || 0) * 60);
        return;
      }

      if (data.minutesWatchedToday !== undefined && data.minutesWatchedToday !== null) {
        setTodaySeconds((data.minutesWatchedToday || 0) * 60);
      }
    };

    window.addEventListener("watch-streak-updated", handleStreakUpdated);
    return () => {
      window.removeEventListener("watch-streak-updated", handleStreakUpdated);
    };
  }, [isAuthenticated]);

  // Close card on outside click (when card is visible)
  useEffect(() => {
    if (!showCard) return;
    const handleClick = (e) => {
      // Don't close if click is on the button or the fixed card itself
      const onButton = e.target.closest("[data-streak-root]");
      const onCard = e.target.closest("[data-streak-card]");
      if (!onButton && !onCard) {
        setShowCard(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === "Escape") setShowCard(false);
    };
    document.addEventListener("mousedown", handleClick);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleKey);
    };
  }, [showCard]);

  if (!isAuthenticated) return null;

  const currentStreak = streak?.currentStreak ?? 0;
  const longestStreak = streak?.longestStreak ?? 0;
  const isActiveToday = streak?.isActiveToday ?? false;

  const progressMinutes = Math.floor(todaySeconds / 60);
  const progressPercent = Math.min(100, Math.round((progressMinutes / MINUTES_THRESHOLD) * 100));

  const rewards = streak?.rewards ?? NO_REWARDS;

  // Build week calendar (7 cells: 3 past + today + 3 future)
  const today = startOfCalendarDay(new Date());
  const dayOfWeek = (today.getDay() + 6) % 7; // Mon=0, Sun=6

  const weekDays = [];
  for (let i = -dayOfWeek; i <= 6 - dayOfWeek; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    d.setHours(0, 0, 0, 0);
    weekDays.push({ date: d, dayName: ["T2", "T3", "T4", "T5", "T6", "T7", "CN"][i + dayOfWeek] });
  }

  const streakDateKeys = buildCurrentStreakDateKeys(
    streak?.lastQualifiedWatchDate,
    currentStreak,
  );

  const card = {
    currentStreak,
    longestStreak,
    isActiveToday,
    progressMinutes,
    progressPercent,
    rewards,
    weekDays,
    streakDateKeys,
    today,
  };

  // ===== FULL PAGE VERSION (Account page) =====
  if (!compact) return <StreakCard {...card} />;

  // Compact version, used in the header: a round badge whose ring fills with today's minutes.
  const ring = isActiveToday ? 100 : progressPercent;
  return (
    <div data-streak-root className="relative">
      <button
        type="button"
        aria-label={`Chuỗi ${currentStreak} ngày`}
        aria-expanded={showCard}
        title={`Chuỗi ${currentStreak} ngày`}
        onClick={() => setShowCard((v) => !v)}
        className="grid h-9 w-9 place-items-center rounded-full p-[2.5px] transition-transform duration-200 hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryColor"
        style={{ background: `conic-gradient(#ffc94d ${ring}%, rgb(255 255 255 / 16%) 0)` }}
      >
        <span className="grid h-full w-full place-items-center rounded-full bg-[#1b1b22]">
          <Flame count={currentStreak} className="h-[26px] w-auto" />
        </span>
      </button>

      {showCard && (
        <div
          data-streak-card
          role="dialog"
          aria-label="Chuỗi xem phim"
          className="fixed inset-x-3 top-[calc(var(--app-header-total-height)+0.5rem)] z-[9999] mx-auto max-w-[340px] lg:absolute lg:inset-x-auto lg:left-1/2 lg:top-full lg:mt-3 lg:w-[340px] lg:-translate-x-1/2"
        >
          <StreakCard
            {...card}
            onClose={() => setShowCard(false)}
            onNavigate={() => {
              setShowCard(false);
              navigate("/account?tabs=streak");
            }}
          />
        </div>
      )}
    </div>
  );
};

const WeekDay = ({ day, isToday, isStreakDay, joinsPrevious }) => (
  <li className="relative flex flex-1 flex-col items-center gap-2" data-streak-qualified={isStreakDay}>
    <span className={`text-xs font-semibold ${isToday ? "text-white" : "text-gray-400"}`}>{day.dayName}</span>
    <span className="relative grid w-full place-items-center">
      {joinsPrevious && <span className="streak-link" aria-hidden="true" />}
      <span className={`streak-day ${isStreakDay ? "is-done" : ""} ${isToday ? "is-today" : ""}`}>{day.date.getDate()}</span>
    </span>
  </li>
);

const milestoneText = (next, currentStreak) => {
  if (!next) return "Đã qua mọi mốc";
  const left = `Còn ${next.days - currentStreak} ngày`;
  return next.claimed ? `${left} tới mốc ${next.days}` : `${left} để nhận ${next.coins.toLocaleString("vi-VN")} coin`;
};

const BadgeShelf = ({ rewards, longestStreak }) => (
  <ul className="mt-6 grid grid-cols-4 gap-2 text-center" aria-label="Huy hiệu chuỗi xem">
    {rewards.map(({ days, coins, claimed }) => (
      <li key={days} className="streak-shelf-item" data-earned={longestStreak >= days}>
        <StreakMedal milestone={days} className="mx-auto w-full max-w-[84px]" />
        <p className="mt-1 text-xs font-bold leading-tight"><StreakBadgeName milestone={days} /></p>
        <p className="mt-1 text-xs text-gray-400">{days} ngày</p>
        <p className={`text-xs font-semibold ${claimed ? "text-gray-400" : "text-[#ffd65c]"}`}>
          {claimed ? "Đã nhận" : `${coins.toLocaleString("vi-VN")} coin`}
        </p>
      </li>
    ))}
  </ul>
);

// ===== STREAK CARD, shared between the header popover and the account page =====
const StreakCard = ({
  currentStreak,
  longestStreak,
  isActiveToday,
  progressMinutes,
  progressPercent,
  rewards,
  weekDays,
  streakDateKeys,
  today,
  onClose,
  onNavigate,
}) => {
  const next = rewards.find(({ days }) => days > currentStreak);
  const isStreakDay = (day) => Boolean(day) && streakDateKeys.has(getCalendarDateKey(day.date));
  const todayText = isActiveToday
    ? `Hôm nay đã xem ${progressMinutes} phút, chuỗi được giữ rồi.`
    : `Xem thêm ${Math.max(1, MINUTES_THRESHOLD - progressMinutes)} phút để ${currentStreak > 0 ? "giữ" : "bắt đầu"} chuỗi.`;

  return (
    <div
      className={`streak-card relative rounded-3xl border border-white/10 bg-bgColor2 p-5 text-white ${
        onClose ? "shadow-2xl shadow-black/50" : "md:p-8 xl:grid xl:grid-cols-[2fr_3fr] xl:gap-12"
      }`}
    >
      {onClose && (
        <button
          type="button"
          aria-label="Đóng"
          onClick={onClose}
          className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full text-gray-400 transition-colors hover:bg-white/10 hover:text-white"
        >
          <i className="fa-solid fa-xmark" />
        </button>
      )}

      <div>
        <div className={`flex items-center gap-4 ${onClose ? "pr-8" : ""}`}>
          <Flame count={currentStreak} className={`h-[72px] w-auto shrink-0 ${onClose ? "" : "xl:h-28"}`} />
          <div>
            <h3 className={`text-xl font-bold leading-tight ${onClose ? "" : "md:text-2xl 2xl:text-3xl"}`}>
              {currentStreak > 0 ? `${currentStreak.toLocaleString()} ngày liên tiếp` : "Chưa có chuỗi nào"}
            </h3>
            <p className="mt-1 text-sm leading-snug text-gray-300">{todayText}</p>
          </div>
        </div>

        {!isActiveToday && (
          <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-[#ffc94d] transition-all duration-700" style={{ width: `${progressPercent}%` }} />
          </div>
        )}

        {onClose && (
          <ul className="isolate mt-5 flex" aria-label="Chuỗi tuần này">
            {weekDays.map((day, i) => (
              <WeekDay
                key={day.dayName}
                day={day}
                isToday={day.date.getTime() === today.getTime()}
                isStreakDay={isStreakDay(day)}
                joinsPrevious={isStreakDay(day) && isStreakDay(weekDays[i - 1])}
              />
            ))}
          </ul>
        )}

        {rewards.length > 0 && <div className="mt-5 border-t border-white/10 pt-4">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
            <span className="font-semibold">{milestoneText(next, currentStreak)}</span>
            <span className="text-gray-400">Kỷ lục {longestStreak.toLocaleString()} ngày</span>
          </div>
          <div className="mt-2 flex items-center gap-2.5">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#f4511e] to-[#ffd65c]"
                style={{ width: `${next ? Math.round((currentStreak / next.days) * 100) : 100}%` }}
              />
            </div>
            {onClose && next && <StreakMedal milestone={next.days} className="h-9 w-9 shrink-0" />}
          </div>
          {!onClose && <BadgeShelf rewards={rewards} longestStreak={longestStreak} />}
        </div>}
      </div>

      {!onClose && <StreakCalendar />}

      {onNavigate && (
        <button
          type="button"
          onClick={onNavigate}
          className="streak-more mt-4 w-full rounded-xl bg-white/[0.07] py-2.5 text-sm font-semibold transition-colors hover:bg-white/[0.14]"
        >
          Xem chi tiết
        </button>
      )}
    </div>
  );
};

export default WatchStreak;
