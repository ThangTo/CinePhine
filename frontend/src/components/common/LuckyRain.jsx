import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import useAuth from "hooks/useAuth";
import cursorEffectService from "services/cursorEffect.service";

const PING_MS = 60000;
const COUNTDOWN = 3;
const RAIN_MS = 10000;
const LAST_DROP_MS = 7800;

// Tier names and coins must match BAG_TIERS in backend/services/luckyRain.service.js.
const BAGS = {
  chuc: { label: "May mắn", look: "do" },
  do: { label: "+1 xu", look: "do" },
  vien: { label: "+2 xu", look: "vien" },
  vang: { label: "+5 xu", look: "vang" },
  rong: { label: "+10 xu", look: "rong" },
  qua: { label: "Có quà!", look: "qua" },
};
const PAPER = {
  do: ["#d3202e", "#9c1420", "#f5c24b"],
  vien: ["#c0182a", "#7d0f1b", "#ffe08a"],
  vang: ["#f5c24b", "#c98a1b", "#a3121f"],
  rong: ["#ffdf7e", "#e09a1c", "#a3121f"],
  qua: ["#f49ab8", "#d4638a", "#fff3d6"],
};
const WISHES = [
  "Chúc bạn năm mới đủ đầy, phim hay xem hoài không hết.",
  "Lộc vào nhà, niềm vui vào cửa, năm mới bình an.",
  "Năm Mùi dê vàng gõ cửa, việc gì cũng hanh thông.",
  "Chúc cả nhà sum vầy, tiếng cười nhiều hơn phim hài.",
];

// Dev only: ?luckyRain=preview plays the rain without an account, the 10 minutes or any coins.
const isPreview = () =>
  process.env.NODE_ENV === "development" &&
  new URLSearchParams(window.location.search).get("luckyRain") === "preview";
const PREVIEW_MIX = ["do", "chuc", "do", "vien", "chuc", "do", "vang", "chuc", "do", "rong", "chuc", "qua"];
const PREVIEW_COINS = { do: 1, vien: 2, vang: 5, rong: 10 };
const previewBags = [...PREVIEW_MIX, ...PREVIEW_MIX];
const previewService = {
  pingLuckyRain: async () => ({ enabled: true, ready: true }),
  startLuckyRain: async () => ({ bags: previewBags }),
  claimLuckyRain: async (caught) => ({
    coins: Math.min(25, caught.reduce((sum, i) => sum + (PREVIEW_COINS[previewBags[i]] || 0), 0)),
    caught: caught.length,
    gift: caught.some((i) => previewBags[i] === "qua") ? "sakura" : null,
  }),
};

function Envelope({ look = "do" }) {
  const [paper, flap, gold] = PAPER[look];
  return (
    <svg viewBox="0 0 60 82" fill="none" aria-hidden="true">
      <rect x="2" y="2" width="56" height="78" rx="6" fill={paper} stroke={gold} strokeWidth={look === "do" ? 1.5 : 3} />
      <path d="M3 8Q30 42 57 8V7Q57 3 53 3H7Q3 3 3 7Z" fill={flap} stroke={gold} strokeWidth="1.5" />
      <circle cx="30" cy="50" r="13" fill={gold} />
      {look === "rong"
        ? <path d="M22 54Q24 42 31 43T36 50T28 54T34 58M33 43L36 39M31 43L30 39" stroke={paper} strokeWidth="2.6" strokeLinecap="round" />
        : [0, 72, 144, 216, 288].map((turn) => <ellipse key={turn} cx="30" cy="44.5" rx="3.3" ry="4.8" fill={paper} transform={`rotate(${turn} 30 50)`} />)}
    </svg>
  );
}

const dropStyle = (tier, index, count) => ({
  left: `calc(16px + (100% - 112px) * ${((index * 37 + 11) % 100) / 100})`,
  animationDelay: `${Math.round((index / count) * LAST_DROP_MS)}ms`,
  animationDuration: `${tier === "rong" ? 1500 : 1900 + ((index * 7) % 5) * 90}ms`,
  "--tilt": `${((index * 53) % 40) - 20}deg`,
  "--spot": `${18 + ((index * 29) % 56)}%`,
});

/** One falling bag. Pointer-down catches it, since a moving target often misses a full click. */
function Bag({ tier, index, count, caught, onCatch }) {
  const { label, look } = BAGS[tier] || BAGS.chuc;
  return (
    <button
      type="button"
      className={`lucky-bag is-${look}${caught ? " is-caught" : ""}`}
      style={dropStyle(tier, index, count)}
      aria-label={`Bao lì xì ${index + 1}`}
      onPointerDown={() => onCatch(index)}
      onClick={() => onCatch(index)}
    >
      <Envelope look={look} />
      {caught && <b>{label}</b>}
    </button>
  );
}

function Summary({ result, failed, onRetry, onClose }) {
  if (failed) {
    return (
      <div className="lucky-card">
        <h2>Chưa gửi được lộc</h2>
        <p>Mạng đang chập chờn. Số bao bạn bắt được vẫn còn đây.</p>
        <button type="button" autoFocus onClick={onRetry}>Thử lại</button>
        <button type="button" className="is-quiet" onClick={onClose}>Để sau</button>
      </div>
    );
  }
  if (!result) return <div className="lucky-card"><h2>Đang đếm lộc...</h2></div>;
  return (
    <div className="lucky-card">
      <span className="lucky-card-bag"><Envelope look={result.coins >= 10 ? "rong" : "vien"} /></span>
      <h2>Bạn bắt được {result.caught} bao</h2>
      <p className="lucky-card-coins">{result.coins ? `+${result.coins} xu` : "Lộc hẹn ngày mai"}</p>
      {result.gift && <p className="lucky-card-gift">Quà đặc biệt: hiệu ứng trỏ chuột Cánh Hoa Anh Đào đã vào tài khoản của bạn.</p>}
      <p>{WISHES[result.caught % WISHES.length]}</p>
      <button type="button" autoFocus onClick={onClose}>Nhận lộc</button>
    </div>
  );
}

/**
 * Tết lucky envelope rain: ten visible minutes on the site open one ten-second catch a day.
 * The server counts the time and decides what every bag is worth.
 */
export default function LuckyRain() {
  const { user, updateUser } = useAuth();
  const [preview] = useState(isPreview);
  const service = preview ? previewService : cursorEffectService;
  const enabled = preview || Boolean(user);
  const [phase, setPhase] = useState("wait"); // wait, offer, loading, count, rain, done
  const [count, setCount] = useState(COUNTDOWN);
  const [bags, setBags] = useState([]);
  const [caught, setCaught] = useState([]);
  const [result, setResult] = useState(null);
  const [failed, setFailed] = useState(false);
  const pausedVideos = useRef([]);

  useEffect(() => {
    if (!enabled || phase !== "wait") return undefined;
    let timer;
    let alive = true;
    const ping = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const state = await service.pingLuckyRain();
        if (!alive) return;
        if (state?.ready) setPhase("offer");
        if (state?.claimed || state?.enabled === false) clearInterval(timer);
      } catch (error) {
        console.warn("Lucky rain ping failed:", error);
      }
    };
    timer = setInterval(ping, PING_MS);
    ping();
    return () => { alive = false; clearInterval(timer); };
  }, [enabled, phase, service]);

  const resumeVideos = () => {
    pausedVideos.current.forEach((video) => video.play()?.catch?.(() => {}));
    pausedVideos.current = [];
  };
  useEffect(() => resumeVideos, []);

  const start = async () => {
    setPhase("loading");
    setFailed(false);
    try {
      const { bags: drawn } = await service.startLuckyRain();
      pausedVideos.current = [...document.querySelectorAll("video")].filter((video) => !video.paused);
      pausedVideos.current.forEach((video) => video.pause());
      setBags(drawn);
      setCaught([]);
      setResult(null);
      setCount(COUNTDOWN);
      setPhase("count");
    } catch (error) {
      console.warn("Lucky rain start failed:", error);
      setFailed(true);
      setPhase("offer");
    }
  };

  const claim = async () => {
    setFailed(false);
    try {
      const paid = await service.claimLuckyRain(caught);
      setResult(paid);
      if (user && paid.coins > 0 && Number.isFinite(paid.coinBalance)) updateUser({ ...user, coin: paid.coinBalance });
    } catch (error) {
      console.warn("Lucky rain claim failed:", error);
      setFailed(true);
    }
  };

  useEffect(() => {
    if (phase !== "count") return undefined;
    const timer = setTimeout(() => (count > 1 ? setCount(count - 1) : setPhase("rain")), 1000);
    return () => clearTimeout(timer);
  }, [phase, count]);

  useEffect(() => {
    if (phase !== "rain") return undefined;
    const timer = setTimeout(() => setPhase("done"), RAIN_MS);
    return () => clearTimeout(timer);
  }, [phase]);

  useEffect(() => {
    if (phase === "done") claim();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- pay once, when the rain ends
  }, [phase]);

  const close = () => {
    setPhase(failed ? "offer" : "closed");
    setFailed(false);
    resumeVideos();
  };
  const onCatch = (index) => setCaught((list) => (list.includes(index) ? list : [...list, index]));

  if (phase === "offer" || phase === "loading") {
    return createPortal(
      <button type="button" className="lucky-offer" disabled={phase === "loading"} onClick={start}>
        <Envelope look="vien" />
        <span>{failed ? "Chưa mở được, bấm lại nhé" : "Lộc tới rồi!"}</span>
      </button>,
      document.body,
    );
  }
  if (!["count", "rain", "done"].includes(phase)) return null;

  return createPortal(
    <div className="lucky-rain" role="dialog" aria-modal="true" aria-label="Mưa lì xì">
      {phase === "count" && (
        <div className="lucky-count">
          <p>Chạm thật nhanh để bắt lì xì</p>
          <b key={count}>{count}</b>
        </div>
      )}
      {phase === "rain" && (
        <>
          <div className="lucky-status">
            <span className="lucky-time" aria-hidden="true"><i /></span>
            <span aria-live="polite">Đã bắt {caught.length} bao</span>
          </div>
          {bags.map((tier, index) => (
            <Bag key={index} tier={tier} index={index} count={bags.length} caught={caught.includes(index)} onCatch={onCatch} />
          ))}
        </>
      )}
      {phase === "done" && <Summary result={result} failed={failed} onRetry={claim} onClose={close} />}
    </div>,
    document.body,
  );
}
