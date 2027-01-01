import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import useAuth from "hooks/useAuth";
import useOverlayRoot from "hooks/useOverlayRoot";
import cursorEffectService from "services/cursorEffect.service";
import movieService from "services/movie.service";
import { TET_EFFECT_ID, TetEffectFactory } from "effects/tet";
import { GOAT_EFFECT_ID, GoatEffectFactory } from "effects/goat";
import EffectPreview from "./EffectPreview";
import LuckyFab, { LuckyDays } from "./LuckyFab";

const PING_MS = 60000;
const COUNTDOWN = 3;
const RAIN_MS = 10000;
const LAST_DROP_MS = 7800;
const INVITE_KEY = "cinephine:lucky-rain-invite";
const FILM_GENRE = "hai-huoc";
// The corner belongs to the player's controls and the account menu there, so the offer hangs at the side instead.
const NO_CORNER = /^\/(watch|account)(\/|$)/;

// Tier names and coins must match BAG_TIERS in backend/services/luckyRain.service.js.
const BAGS = {
  chuc: { label: "May mắn", look: "do" },
  do: { label: "+1 xu", look: "do" },
  vien: { label: "+2 xu", look: "vien" },
  vang: { label: "+5 xu", look: "vang" },
  rong: { label: "+10 xu", look: "rong" },
  qua: { label: "Có quà!", look: "qua" },
  premium: { label: "Premium!", look: "qua" },
};
const PAPER = {
  do: ["#d3202e", "#9c1420", "#f5c24b"],
  vien: ["#c0182a", "#7d0f1b", "#ffe08a"],
  vang: ["#f5c24b", "#c98a1b", "#a3121f"],
  rong: ["#ffdf7e", "#e09a1c", "#a3121f"],
  qua: ["#f49ab8", "#d4638a", "#fff3d6"],
};
const GIFTS = {
  sakura: "Quà đặc biệt: hiệu ứng trỏ chuột Cánh Hoa Anh Đào đã vào tài khoản của bạn.",
  premium: "Quà đặc biệt: 1 ngày Premium, dùng được ngay từ bây giờ.",
};
const WISHES = [
  "Chúc bạn năm mới đủ đầy, phim hay xem hoài không hết.",
  "Lộc vào nhà, niềm vui vào cửa, năm mới bình an.",
  "Năm Mùi dê vàng gõ cửa, việc gì cũng hanh thông.",
  "Chúc cả nhà sum vầy, tiếng cười nhiều hơn phim hài.",
];

// Dev only: ?luckyRain=preview plays the rain without an account, the 10 minutes or any coins.
// Each play there counts as the seventh day, so the effect unlocks for this page view only.
// ?luckyRain=goat puts the golden goat in the envelope, as from the first to the seventh day.
const previewMode = () =>
  process.env.NODE_ENV === "development" && new URLSearchParams(window.location.search).get("luckyRain");
const PREVIEW_MIX = ["do", "chuc", "do", "vien", "chuc", "do", "vang", "chuc", "do", "rong", "chuc", "premium"];
const PREVIEW_COINS = { do: 1, vien: 2, vang: 5, rong: 10 };
const previewBags = [...PREVIEW_MIX, ...PREVIEW_MIX];
const previewService = {
  pingLuckyRain: async () => ({ enabled: true, ready: true, days: 6, needDays: 7 }),
  equip: async (cursorEffectId) => ({ cursorEffectId }),
  startLuckyRain: async () => ({ bags: previewBags }),
  claimLuckyRain: async (caught) => ({
    coins: Math.min(25, caught.reduce((sum, i) => sum + (PREVIEW_COINS[previewBags[i]] || 0), 0)),
    caught: caught.length,
    days: 7,
    needDays: 7,
    newlyUnlocked: true,
    gift: caught.some((i) => previewBags[i] === "premium") ? "premium" : null,
  }),
};
const SERVICES = {
  preview: previewService,
  goat: {
    ...previewService,
    pingLuckyRain: async () => ({ enabled: true, ready: false, seconds: 240, need: 600, days: 3, needDays: 7, goatReady: true }),
    claimGoat: async () => ({ newlyUnlocked: true }),
  },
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

/** A comedy to start the year with; nothing shows when the list cannot be loaded. */
function LuckyFilm({ onWatch }) {
  const [movie, setMovie] = useState(null);
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { data = [] } = (await movieService.getByGenre(FILM_GENRE, { limit: 40 })) || {};
        if (alive && data.length) setMovie(data[Math.floor(Math.random() * data.length)]);
      } catch (error) {
        console.warn("Lucky film failed:", error);
      }
    })();
    return () => { alive = false; };
  }, []);

  if (!movie?.id) return null;
  return (
    <button type="button" className="lucky-film" onClick={() => onWatch(movie.id)}>
      {movie.poster && <img src={movie.poster} alt="" width={44} height={62} />}
      <span><small>Phim khai xuân cho bạn</small>{movie.title}</span>
    </button>
  );
}

const dayKey = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh" });
const invitedToday = () => {
  try { return localStorage.getItem(INVITE_KEY) === dayKey(); } catch { return false; }
};

/** Guests cannot be paid, so after a minute they are asked to log in, once a day. */
function GuestInvite({ onLogin }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (invitedToday()) return undefined;
    const timer = setTimeout(() => setShown(true), PING_MS);
    return () => clearTimeout(timer);
  }, []);
  const dismiss = () => {
    setShown(false);
    try { localStorage.setItem(INVITE_KEY, dayKey()); } catch { /* storage blocked: it may ask again on the next visit */ }
  };

  if (!shown) return null;
  return createPortal(
    <div className="lucky-invite">
      <button type="button" className="lucky-offer" onClick={() => { dismiss(); onLogin(); }}>
        <Envelope look="vien" />
        <span>Đăng nhập săn lì xì</span>
      </button>
      <button type="button" className="lucky-invite-close" aria-label="Đóng lời mời" onClick={dismiss}>×</button>
    </div>,
    document.body,
  );
}

/** A cursor effect just won: shows it at work and puts it on with one tap. */
function Unlocked({ factory, onEquip, children }) {
  const [status, setStatus] = useState("idle"); // idle, busy, done, failed
  const equip = async () => {
    setStatus("busy");
    try {
      await onEquip();
      setStatus("done");
    } catch (error) {
      console.warn("Effect equip failed:", error);
      setStatus("failed");
    }
  };
  return (
    <div className="lucky-unlock">
      <p>{children}</p>
      <EffectPreview factory={factory} className="lucky-preview" />
      <button type="button" disabled={status === "busy" || status === "done"} onClick={equip}>
        {{ idle: "Trang bị ngay", busy: "Đang trang bị...", done: "Đã trang bị", failed: "Chưa được, thử lại nhé" }[status]}
      </button>
    </div>
  );
}

function Summary({ result, failed, onRetry, onClose, onWatch, onEquip }) {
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
      {GIFTS[result.gift] && <p className="lucky-card-gift">{GIFTS[result.gift]}</p>}
      {!result.newlyUnlocked && <p>{WISHES[result.caught % WISHES.length]}</p>}
      {result.newlyUnlocked
        ? <Unlocked factory={TetEffectFactory} onEquip={onEquip}>Đủ 7 ngày hứng lộc! Hiệu ứng chuột <b>Lộc Xuân</b> đã là của bạn.</Unlocked>
        : <>{result.days < result.needDays && <LuckyDays days={result.days} needDays={result.needDays} />}<LuckyFilm onWatch={onWatch} /></>}
      <button type="button" className={result.newlyUnlocked ? "is-quiet" : undefined} autoFocus onClick={onClose}>{result.newlyUnlocked ? "Đóng" : "Nhận lộc"}</button>
    </div>
  );
}

/**
 * Tết lucky envelope rain: ten visible minutes on the site open one ten-second catch a day.
 * The server counts the time and decides what every bag is worth.
 */
export default function LuckyRain() {
  const { user, updateUser, openAuthModal } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const root = useOverlayRoot();
  const overlay = useRef(null);
  const [preview] = useState(() => SERVICES[previewMode()]);
  const service = preview || cursorEffectService;
  const enabled = Boolean(preview) || Boolean(user);
  const [phase, setPhase] = useState("wait"); // wait, offer, loading, count, rain, done
  const [state, setState] = useState(null); // the server's last answer: seconds, need, claimed
  const [count, setCount] = useState(COUNTDOWN);
  const [bags, setBags] = useState([]);
  const [caught, setCaught] = useState([]);
  const [result, setResult] = useState(null);
  const [failed, setFailed] = useState(false);
  const [goat, setGoat] = useState("idle"); // idle, busy, failed, open
  const pausedVideos = useRef([]);

  useEffect(() => {
    if (!enabled || phase !== "wait") return undefined;
    let timer;
    let alive = true;
    const ping = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const latest = await service.pingLuckyRain();
        if (!alive) return;
        setState(latest);
        if (latest?.ready) setPhase("offer");
        if (latest?.claimed || latest?.enabled === false) clearInterval(timer);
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
      setState((latest) => ({ ...latest, claimed: true, days: paid.days, effectOwned: latest?.effectOwned || paid.newlyUnlocked }));
      if (user && Number.isFinite(paid.coinBalance)) {
        const premium = paid.gift === "premium" ? { role: "premium", premiumExpiresAt: paid.premiumExpiresAt } : {};
        updateUser({ ...user, coin: paid.coinBalance, ...premium });
      }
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
  const takeGoat = async () => {
    setGoat("busy");
    try {
      await service.claimGoat();
      setState((latest) => ({ ...latest, goatReady: false }));
      setGoat("open");
    } catch (error) {
      console.warn("Golden goat claim failed:", error);
      setGoat("failed");
    }
  };
  const equip = async (effectId) => {
    const { cursorEffectId } = await service.equip(effectId);
    if (user) updateUser({ ...user, cursorEffectId });
  };
  const watch = (movieId) => {
    pausedVideos.current = []; // leaving for another film, so the old one stays paused
    close();
    if (document.fullscreenElement) document.exitFullscreen?.()?.catch?.(() => {});
    navigate(`/movie/${movieId}`);
  };
  // Take focus from the player, whose shortcuts would otherwise resume the film.
  useEffect(() => {
    if (phase === "count") overlay.current?.focus();
  }, [phase, root]);

  const onCatch = (index) => setCaught((list) => (list.includes(index) ? list : [...list, index]));

  const playing = ["count", "rain", "done"].includes(phase);
  if (goat === "open") {
    const closeGoat = () => setGoat("idle");
    return createPortal(
      <div className="lucky-rain" role="dialog" aria-modal="true" aria-label="Quà Dê Vàng" onKeyDown={(event) => { event.stopPropagation(); if (event.key === "Escape") closeGoat(); }}>
        <div className="lucky-card">
          <h2>Dê Vàng về với bạn rồi!</h2>
          <Unlocked factory={GoatEffectFactory} onEquip={() => equip(GOAT_EFFECT_ID)}>
            Quà kỷ niệm <b>Tết Đinh Mùi 2027</b>, giữ mãi trong tài khoản. Mở CinePhine trên máy tính là dê chạy theo chuột.
          </Unlocked>
          <button type="button" className="is-quiet" autoFocus onClick={closeGoat}>Đóng</button>
        </div>
      </div>,
      root,
    );
  }
  if (!playing && !NO_CORNER.test(pathname)) {
    const goatReady = enabled && Boolean(state?.goatReady);
    return (
      <LuckyFab
        guest={!enabled}
        state={state}
        ready={goatReady || phase === "offer" || phase === "loading"}
        goatReady={goatReady}
        loading={phase === "loading" || goat === "busy"}
        failed={goatReady ? goat === "failed" : failed}
        onStart={goatReady ? takeGoat : start}
        onLogin={() => openAuthModal("login")}
      />
    );
  }
  if (!enabled) return <GuestInvite onLogin={() => openAuthModal("login")} />;
  if (phase === "offer" || phase === "loading") {
    return createPortal(
      <button type="button" className="lucky-offer" disabled={phase === "loading"} onClick={start}>
        <Envelope look="vien" />
        <span>{failed ? "Chưa mở được, bấm lại nhé" : "Lộc tới rồi!"}</span>
      </button>,
      root,
    );
  }
  if (!playing) return null;

  return createPortal(
    <div className="lucky-rain" role="dialog" aria-modal="true" aria-label="Mưa lì xì" ref={overlay} tabIndex={-1} onKeyDown={(event) => event.stopPropagation()}>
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
      {phase === "done" && <Summary result={result} failed={failed} onRetry={claim} onClose={close} onWatch={watch} onEquip={() => equip(TET_EFFECT_ID)} />}
    </div>,
    root,
  );
}
