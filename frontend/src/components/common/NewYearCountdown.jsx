import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import useOverlayRoot from "hooks/useOverlayRoot";

// First moment of each lunar year in Vietnam (UTC+7). Written out because the browser's Chinese
// calendar is a day off for 2027, when the new moon falls an hour before midnight.
const NEW_YEARS = [
  { at: Date.parse("2027-02-06T00:00:00+07:00"), name: "Đinh Mùi 2027" },
  { at: Date.parse("2028-01-26T00:00:00+07:00"), name: "Mậu Thân 2028" },
  { at: Date.parse("2029-02-13T00:00:00+07:00"), name: "Kỷ Dậu 2029" },
];
const DAY_MS = 86400e3;
const LATE_MS = 10 * 60e3; // arriving this late still gets the fireworks
const SHOW_MS = 25000;
const COLORS = ["#ffd65c", "#ff5a4f", "#ff9ec4", "#fff3d6", "#7fe0c0"];

// Dev only: ?newYear=preview puts midnight 15 seconds after the page opens.
const PREVIEW_AT =
  process.env.NODE_ENV === "development" &&
  new URLSearchParams(window.location.search).get("newYear") === "preview"
    ? Date.now() + 15000
    : null;

const findYear = (now) =>
  PREVIEW_AT
    ? { ...NEW_YEARS[0], at: PREVIEW_AT }
    : NEW_YEARS.find(({ at }) => now >= at - DAY_MS && now < at + LATE_MS);

const clock = (seconds) =>
  [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");

const SPARKS = 72;
const burst = (width, height) => {
  const power = Math.min(width, height) / 800 + 0.6;
  const x = width * (0.12 + Math.random() * 0.76);
  const y = height * (0.12 + Math.random() * 0.38);
  const color = COLORS[Math.floor(Math.random() * COLORS.length)];
  return Array.from({ length: SPARKS }, (_, i) => {
    const angle = (i / SPARKS) * Math.PI * 2;
    const speed = (1.4 + Math.random() * 3.8) * power;
    return { x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 1, color };
  });
};

// Pure step: returns where a spark is after `dt` frames of 1/60 s.
const move = (spark, dt) => ({
  ...spark,
  x: spark.x + spark.vx * dt,
  y: spark.y + spark.vy * dt,
  vx: spark.vx * 0.985 ** dt,
  vy: spark.vy * 0.985 ** dt + 0.035 * dt,
  life: spark.life - 0.011 * dt,
});

function Fireworks() {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas.getContext("2d");
    if (!ctx || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
    const resize = () => { canvas.width = window.innerWidth; canvas.height = window.innerHeight; };
    resize();
    window.addEventListener("resize", resize);

    let sparks = [];
    let last = performance.now();
    let nextBurst = last;
    let frame = requestAnimationFrame(function draw(now) {
      const dt = Math.min((now - last) / 16.7, 3);
      last = now;
      if (now >= nextBurst) {
        sparks = [...sparks, ...burst(canvas.width, canvas.height)];
        nextBurst = now + 220 + Math.random() * 360;
      }
      sparks = sparks.map((spark) => move(spark, dt)).filter((spark) => spark.life > 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.lineWidth = 2.4;
      ctx.lineCap = "round";
      sparks.forEach((spark) => {
        ctx.globalAlpha = spark.life;
        ctx.strokeStyle = spark.color;
        ctx.beginPath();
        ctx.moveTo(spark.x, spark.y);
        ctx.lineTo(spark.x - spark.vx * 4, spark.y - spark.vy * 4);
        ctx.stroke();
      });
      frame = requestAnimationFrame(draw);
    });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
    };
  }, []);
  return <canvas ref={ref} aria-hidden="true" />;
}

/**
 * New Year's Eve: a small clock for the last 24 hours, big numbers for the last ten seconds,
 * then fireworks at midnight. Nothing here takes clicks, so a film can keep playing.
 */
export default function NewYearCountdown() {
  const [now, setNow] = useState(Date.now);
  const [endsAt, setEndsAt] = useState(null);
  const root = useOverlayRoot();
  const year = findYear(now);
  const left = year ? Math.ceil((year.at - now) / 1000) : null;
  const isNewYear = left !== null && left <= 0;

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (isNewYear) setEndsAt((value) => value ?? Date.now() + SHOW_MS);
  }, [isNewYear]);

  if (!year || (endsAt && now >= endsAt)) return null;
  if (isNewYear) {
    return createPortal(
      <div className="newyear-sky">
        <Fireworks />
        <div className="newyear-wish" role="status">
          <p>Chúc mừng năm mới</p>
          <b>{year.name}</b>
          <p>An khang thịnh vượng, vạn sự như ý</p>
        </div>
      </div>,
      root,
    );
  }
  if (left <= 10) {
    return createPortal(<div className="newyear-last" aria-hidden="true"><b key={left}>{left}</b></div>, root);
  }
  return createPortal(
    <div className="newyear-clock" role="timer" aria-label="Đếm ngược giao thừa">
      <span>Giao thừa còn</span>
      <b>{clock(left)}</b>
    </div>,
    root,
  );
}
