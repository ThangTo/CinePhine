import React, { useCallback, useEffect, useRef, useState } from "react";
import userService from "services/user.service";
import { PageSpinner } from "./LoadingState";

const WEEK_DAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
const pad = (number) => String(number).padStart(2, "0");

const shiftMonth = (month, step) => {
  const [year, number] = month.split("-").map(Number);
  const date = new Date(year, number - 1 + step, 1);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
};

const monthName = (month) => `Tháng ${Number(month.slice(5))}, ${month.slice(0, 4)}`;

const describe = (date, day, isToday) => {
  const label = `${Number(date.slice(8))}/${Number(date.slice(5, 7))}`;
  if (!day) return isToday ? `${label}: hôm nay chưa xem` : label;
  if (!day.qualified) return `${label}: mới xem ${day.minutes} phút`;
  return day.minutes >= 10 ? `${label}: đã xem ${day.minutes} phút` : `${label}: đã giữ chuỗi`;
};

const MonthButton = ({ label, icon, ...props }) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    className="grid h-10 w-10 place-items-center rounded-full bg-white/[0.07] text-sm transition-colors hover:bg-white/[0.16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryColor disabled:cursor-not-allowed disabled:opacity-30"
    {...props}
  >
    <i className={`fa-solid ${icon}`} aria-hidden="true" />
  </button>
);

const Day = ({ date, day, isToday, isFuture, joinsPrevious }) => {
  const label = describe(date, day, isToday);
  let look = "bg-white/[0.07] text-gray-400";
  if (day?.qualified) look = "bg-gradient-to-b from-[#ffd65c] to-[#f78b1f] text-[#3a1206]";
  else if (day) look = "bg-[#f78b1f]/25 text-[#ffd9a0]";
  else if (isFuture) look = "text-gray-500";
  return (
    <li className="relative grid place-items-center py-1" data-streak-qualified={Boolean(day?.qualified)}>
      {joinsPrevious && <span className="absolute right-1/2 top-1/2 h-2 w-full -translate-y-1/2 bg-[#f4511e]" aria-hidden="true" />}
      <span
        role="img"
        aria-label={label}
        title={day || isToday ? label : undefined}
        className={`relative z-10 grid h-9 w-9 place-items-center rounded-full text-sm font-bold sm:h-11 sm:w-11 ${look} ${
          isToday ? "outline outline-2 outline-offset-2 outline-[#ffc94d]" : ""
        }`}
      >
        {Number(date.slice(8))}
      </span>
    </li>
  );
};

/** One month of watched days on the account page; back to the month the viewer joined. */
export default function StreakCalendar() {
  const [data, setData] = useState(null);
  const [status, setStatus] = useState("loading");
  const wanted = useRef(undefined);

  const load = useCallback(async (month) => {
    wanted.current = month;
    setStatus("loading");
    try {
      const result = await userService.getStreakCalendar(month);
      if (wanted.current !== month) return;
      setData(result);
      setStatus("ready");
    } catch {
      if (wanted.current === month) setStatus("error");
    }
  }, []);

  useEffect(() => {
    load();
    return () => { wanted.current = null; };
  }, [load]);

  if (status === "error") {
    return (
      <div className="mt-8 grid min-h-[300px] place-content-center justify-items-center gap-4 text-gray-300 xl:mt-0">
        <p>Chưa tải được lịch xem.</p>
        <button type="button" onClick={() => load(wanted.current)} className="rounded-xl bg-white/10 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/20">
          Thử lại
        </button>
      </div>
    );
  }
  if (!data) return <PageSpinner compact className="mt-8 min-h-[300px] xl:mt-0" />;

  const [year, number] = data.month.split("-").map(Number);
  const blanks = (new Date(year, number - 1, 1).getDay() + 6) % 7;
  const dates = Array.from({ length: new Date(year, number, 0).getDate() }, (_, i) => `${data.month}-${pad(i + 1)}`);
  const watched = new Map(data.days.map((day) => [day.date, day]));
  const qualified = data.days.filter((day) => day.qualified).length;
  const minutes = data.days.reduce((sum, day) => sum + day.minutes, 0);
  const time = minutes >= 60 ? `${Math.floor(minutes / 60)} giờ ${minutes % 60} phút` : `${minutes} phút`;
  const isLoading = status === "loading";
  const months = [];
  for (let month = data.today.slice(0, 7); month >= data.firstMonth; month = shiftMonth(month, -1)) months.push(month);

  return (
    <section className="mt-8 xl:mt-0" aria-label="Lịch xem" aria-busy={isLoading}>
      <div className="flex items-center justify-between gap-3">
        <MonthButton label="Tháng trước" icon="fa-chevron-left" disabled={isLoading || data.month <= data.firstMonth} onClick={() => load(shiftMonth(data.month, -1))} />
        <div className="text-center" aria-live="polite">
          <select
            aria-label="Chọn tháng"
            value={data.month}
            disabled={isLoading}
            onChange={(event) => load(event.target.value)}
            className="cursor-pointer rounded-lg bg-transparent px-2 py-1 text-center text-lg font-bold transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryColor"
          >
            {months.map((month) => <option key={month} value={month} className="bg-[#1b1b22] text-base text-white">{monthName(month)}</option>)}
          </select>
          <p className="text-sm text-gray-400">{data.days.length ? `${qualified} ngày đạt · ${time}` : "Chưa xem ngày nào"}</p>
        </div>
        <MonthButton label="Tháng sau" icon="fa-chevron-right" disabled={isLoading || data.month >= data.today.slice(0, 7)} onClick={() => load(shiftMonth(data.month, 1))} />
      </div>

      <div className={`mt-5 transition-opacity duration-200 ${isLoading ? "opacity-40" : ""}`}>
        <div className="grid grid-cols-7 text-center text-xs font-semibold text-gray-400" aria-hidden="true">
          {WEEK_DAYS.map((name) => <span key={name}>{name}</span>)}
        </div>
        {/* Six rows always, so the card keeps its height from month to month. */}
        <ul className="isolate mt-2 grid min-h-[264px] auto-rows-min grid-cols-7 overflow-hidden sm:min-h-[312px]">
          {blanks > 0 && <li style={{ gridColumn: `span ${blanks}` }} aria-hidden="true" />}
          {dates.map((date, i) => (
            <Day
              key={date}
              date={date}
              day={watched.get(date)}
              isToday={date === data.today}
              isFuture={date > data.today}
              joinsPrevious={(i + blanks) % 7 > 0 && i > 0 && Boolean(watched.get(date)?.qualified && watched.get(dates[i - 1])?.qualified)}
            />
          ))}
        </ul>
      </div>

      <ul className="mt-4 flex flex-wrap justify-center gap-x-5 gap-y-2 text-xs text-gray-400">
        <li className="flex items-center gap-2"><span className="h-3 w-3 rounded-full bg-[#f9a632]" />Từ 10 phút, tính chuỗi</li>
        <li className="flex items-center gap-2"><span className="h-3 w-3 rounded-full bg-[#f78b1f]/35" />Dưới 10 phút</li>
      </ul>
    </section>
  );
}
