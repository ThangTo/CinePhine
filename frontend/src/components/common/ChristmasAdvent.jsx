import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import useAuth from "hooks/useAuth";
import movieService from "services/movie.service";
import cursorEffectService from "services/cursorEffect.service";
import { ChristmasEffectFactory } from "effects/christmas";
import "styles/christmas-advent.css";

const REWARD_EFFECT = "christmas";
const EFFECT_SHOP = "/account?tabs=effects";
const MOVIE_GENRE = "gia-dinh";
const FLIP_MS = 700;
const VN_OFFSET = 7 * 3600e3;
const FOCUSABLE = "button:not([disabled]), [href], [tabindex]:not([tabindex='-1'])";

export const ADVENT_DOORS = 25;
export const ADVENT_EFFECT_DOORS = 7;

// Chances and coins must match ADVENT_TIERS in backend/services/christmasAdvent.service.js
export const ADVENT_TIERS = {
  vang: {
    name: "Quà Vàng", chance: 10, coins: 50, color: "#f6c86a",
    lines: [
      "Ngôi sao trên đỉnh cây thông hôm nay chiếu riêng cho bạn, ước gì cũng thành.",
      "Ông già Noel ghé qua trước một bước, đặt hộp quà to nhất ngay cửa nhà bạn.",
      "Một ngày lấp lánh như đèn dây: việc gì chạm vào cũng thành vàng.",
      "Tuyết rơi đúng nhịp, may mắn rơi đúng chỗ. Hôm nay là ngày của bạn!",
    ],
  },
  bac: {
    name: "Quà Bạc", chance: 40, coins: 20, color: "#cfe3ff",
    lines: [
      "Một tin vui nhỏ đang trượt xe tuyết tới gõ cửa bạn.",
      "Cốc ca cao nóng và một bộ phim hay đang chờ bạn tối nay.",
      "Chuông xe tuần lộc vang xa, mang theo một điều dễ thương bất ngờ.",
      "Ai đó đang nghĩ về bạn và mỉm cười dưới ánh đèn Giáng Sinh.",
    ],
  },
  do: {
    name: "Quà Đỏ", chance: 50, coins: 10, color: "#ff7f8a",
    lines: [
      "Chiếc tất treo lò sưởi hôm nay có một viên kẹo gậy dành cho bạn.",
      "Ngày êm như tuyết đêm: cứ thong thả, quà sẽ tới đúng lúc.",
      "Cuộn mình trong chăn ấm, xem một phim thật cuốn nhé.",
      "Một ô quà nhỏ, một nụ cười to. Giáng Sinh đang đến gần rồi!",
    ],
  },
};

const EVE_TIER = {
  name: "Quà Đêm Noel", coins: 100, color: "#f6c86a",
  lines: [
    "Đêm Noel đã tới. Món quà lớn nhất mùa vọng này thuộc về bạn, Giáng Sinh an lành!",
    "Chuông nhà thờ ngân vang, tuyết phủ trắng phố: chúc bạn một đêm ấm áp bên người thương.",
    "Ngôi sao cuối cùng sắp được treo lên, còn một ô quà nữa thôi. Đêm nay thật ấm nhé!",
  ],
};

const CHRISTMAS_TIER = {
  name: "Quà Giáng Sinh", coins: 100, color: "#ffd98a",
  lines: [
    "Merry Christmas! Ô quà cuối cùng đã mở, ngôi sao trên đỉnh cây đã được treo lên cho bạn.",
    "Sáng Giáng Sinh tuyết trắng, quà lớn nhất mùa vọng này xin gửi tới bạn. Chúc bạn an lành!",
    "Chuông ngân, đèn sáng, nhà ấm: chúc bạn một Giáng Sinh thật trọn vẹn.",
  ],
};
const SPECIAL_TIERS = { "dem-noel": EVE_TIER, "giang-sinh": CHRISTMAS_TIER };
const tierInfo = (tier) => SPECIAL_TIERS[tier] || ADVENT_TIERS[tier] || ADVENT_TIERS.do;

// ponytail: Vietnam has no DST, so a fixed +7 offset is the whole timezone logic (same rules as the backend).
export const vnCalendar = (now = Date.now()) => {
  const date = new Date(now + VN_OFFSET);
  const year = date.getUTCFullYear();
  if (date.getUTCMonth() !== 11) return { year, season: "before", day: null };
  const day = date.getUTCDate();
  return { year, season: day <= ADVENT_DOORS ? "open" : "after", day };
};

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const doorStatus = (day, view, opened) => {
  if (opened.has(day)) return "opened";
  if (view.season === "after") return "missed";
  if (view.season === "open") {
    if (day === view.day) return "today";
    return day < view.day ? "missed" : "future";
  }
  return "future";
};

const tipLine = (view, opened) => {
  if (view.season === "before") return "Mở từ 1/12";
  if (view.season === "after") return "Giáng Sinh an lành!";
  return opened.has(view.day) ? `Đã mở ${opened.size}/${ADVENT_DOORS} ô` : `Ô số ${view.day} đang chờ bạn`;
};

function GiftBox() {
  return (
    <svg viewBox="0 0 100 100" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="adv-box" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#ef4452" /><stop offset="1" stopColor="#a91b29" /></linearGradient>
        <linearGradient id="adv-lid" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#ff6672" /><stop offset="1" stopColor="#c42434" /></linearGradient>
        <linearGradient id="adv-gold" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#fbe6a6" /><stop offset=".5" stopColor="#f2c464" /><stop offset="1" stopColor="#c8923a" /></linearGradient>
      </defs>
      <ellipse cx="50" cy="94" rx="35" ry="4" fill="#000" opacity=".35" />
      <rect x="14" y="44" width="72" height="47" rx="5" fill="url(#adv-box)" />
      <rect x="14" y="50" width="72" height="6" fill="#5a0c16" opacity=".28" />
      <rect x="43" y="44" width="14" height="47" fill="url(#adv-gold)" />
      <rect x="19" y="60" width="5" height="26" rx="2.5" fill="#fff" opacity=".2" />
      <rect x="9" y="31" width="82" height="19" rx="5" fill="url(#adv-lid)" />
      <rect x="42" y="31" width="16" height="19" fill="url(#adv-gold)" />
      <rect x="14" y="34" width="30" height="3" rx="1.5" fill="#fff" opacity=".28" />
      <path d="M50 31C36 8 10 14 20 29c6 8 22 4 30 2z" fill="url(#adv-gold)" />
      <path d="M50 31C64 8 90 14 80 29c-6 8-22 4-30 2z" fill="url(#adv-gold)" />
      <path d="M47 30C38 19 27 20 27 25M53 30c9-11 20-10 20-5" stroke="#fff6d6" strokeWidth="2" strokeLinecap="round" opacity=".7" />
      <path d="M46 36l-9 15 8-3zM54 36l9 15-8-3z" fill="#c8923a" />
      <rect x="43" y="25" width="14" height="12" rx="4" fill="url(#adv-gold)" />
    </svg>
  );
}

const Star = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l2.6 6.9L22 9.3l-5.8 4.6 2 7.1L12 17l-6.2 4 2-7.1L2 9.3l7.4-.4z" /></svg>
);
const Flake = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
    <path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M9 4l3 2 3-2M9 20l3-2 3 2" />
  </svg>
);
const Lock = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 018 0v3" />
  </svg>
);

// Runs the real reward effect on a scripted figure-8 path so the panel shows what was won.
function EffectPreview() {
  const canvasRef = useRef(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !canvas?.getContext("2d")) return undefined;
    const mouseRef = { current: { x: 140, y: 60, px: 140, py: 60 } };
    const needsEmitRef = { current: false };
    let frame = () => {};
    let raf = 0;
    const cleanup = ChristmasEffectFactory({
      canvas, mouseRef, needsEmitRef, scale: 1, registerAnimation: (fn) => { frame = fn; },
    });
    const loop = (now) => {
      const t = now / 600;
      Object.assign(mouseRef.current, { x: 140 + Math.sin(t) * 105, y: 66 + Math.sin(t * 2) * 26 });
      needsEmitRef.current = true;
      frame();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      cleanup();
    };
  }, []);
  return <canvas ref={canvasRef} className="advent-preview" width={280} height={120} aria-hidden="true" />;
}

function AdventMovie({ pick, onWatch }) {
  const [movie, setMovie] = useState(null);
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { data = [] } = (await movieService.getByGenre(MOVIE_GENRE, { limit: 40 })) || {};
        if (alive && data.length) setMovie(data[pick % data.length]);
      } catch (error) {
        console.warn("Advent movie failed:", error);
      }
    })();
    return () => { alive = false; };
  }, [pick]);

  if (!movie?.id) return null;
  return (
    <div className="advent-movie">
      {movie.poster && <img src={movie.poster} alt="" width={42} height={60} loading="lazy" />}
      <span>
        <small>Phim của ngày</small>
        <b>{movie.title}</b>
      </span>
      <button type="button" onClick={() => onWatch(movie.id)}>Xem ngay</button>
    </div>
  );
}

function Door({ day, status, door, flipping, autoFocus, onOpen }) {
  const big = day >= 24;
  const bigLabel = day === 25 ? "Giáng Sinh" : "Đêm Noel";
  const info = door && tierInfo(door.tier);
  const clickable = status === "today" || status === "opened";
  const label = {
    opened: `Ô số ${day}, đã mở${info ? `, ${info.name}` : ""}`,
    today: `Ô số ${day}, hôm nay, bấm để mở`,
    missed: `Ô số ${day}, đã qua`,
    future: `Ô số ${day}, chưa đến ngày`,
  }[status];
  return (
    <button
      type="button"
      className={`advent-door is-${status}${big ? " is-eve" : ""}${day === 25 ? " is-xmas" : ""}${flipping || status === "opened" ? " is-flipped" : ""}`}
      style={info ? { "--tier": info.color } : undefined}
      aria-label={label}
      title={status === "missed" ? "Ô đã qua" : undefined}
      disabled={!clickable || flipping}
      autoFocus={autoFocus}
      onClick={() => onOpen(day, status)}
    >
      <span className="advent-face is-front">
        {status === "missed" && <Flake />}
        {status === "future" && <Lock />}
        <b>{day}</b>
        {big && <small>{bigLabel}</small>}
      </span>
      <span className="advent-face is-back">
        <Star />
        {door ? <b>{door.coins > 0 ? `+${door.coins} xu` : "Quà"}</b> : <b>...</b>}
        {big && <small>{bigLabel}</small>}
      </span>
    </button>
  );
}

function Reward({ reward, onWatch, onEquip, onShop, equipped, equipBusy }) {
  const info = tierInfo(reward.door.tier);
  const pick = Number.isFinite(reward.door.pick) ? reward.door.pick : 0;
  return (
    <div className="advent-reward" style={{ "--tier": info.color }}>
      <p className="advent-reward-tier">
        <Star />
        {info.name}
        {reward.door.coins > 0 && <b>+{reward.door.coins} xu</b>}
      </p>
      <p className="advent-reward-line">“{info.lines[pick % info.lines.length]}”</p>
      <AdventMovie pick={pick} onWatch={onWatch} />
      {reward.newlyUnlocked && (
        <div className="advent-unlock">
          <p className="advent-unlock-title">Bạn đã mở khoá hiệu ứng con trỏ Tuyết Lấp Lánh!</p>
          <EffectPreview />
          <div className="advent-actions">
            <button type="button" onClick={onEquip} disabled={equipBusy || equipped} autoFocus>
              {equipBusy ? "Đang trang bị..." : "Trang bị ngay"}
            </button>
            <button type="button" className="is-ghost" onClick={onShop}>Xem trong cửa hàng</button>
          </div>
        </div>
      )}
    </div>
  );
}

function AdventModal({ onClose, view, data, loadFailed, retryLoad, user, onUserChange }) {
  const navigate = useNavigate();
  const { openAuthModal, updateUser } = useAuth();
  const userId = user?._id || user?.id || null;
  const cardRef = useRef(null);
  const [busyDay, setBusyDay] = useState(null);
  const [reward, setReward] = useState(null);
  const [notice, setNotice] = useState(null);
  const [equipBusy, setEquipBusy] = useState(false);
  const doors = data?.doors || [];
  const opened = new Set(doors.map((door) => door.day));
  const effectUnlocked = Boolean(data?.effectUnlocked);
  const equipped = user?.cursorEffectId === REWARD_EFFECT;
  const hasToday = view.season === "open" && !opened.has(view.day);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; };
  }, []);

  // On document, not the card: a click on plain text (or a door turning disabled mid-flip) drops focus to <body>.
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
        return;
      }
      if (event.key !== "Tab" || !cardRef.current) return;
      const items = [...cardRef.current.querySelectorAll(FOCUSABLE)];
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      const inside = cardRef.current.contains(document.activeElement);
      if (!inside || (event.shiftKey && document.activeElement === first)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const openDoor = async (day) => {
    setNotice(null);
    setReward(null);
    setBusyDay(day);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    try {
      const [res] = await Promise.all([cursorEffectService.openChristmasAdvent(), wait(reduced ? 0 : FLIP_MS)]);
      if (!res?.door) throw new Error("Missing door in response");
      onUserChange(res);
      if (!res.alreadyOpened && res.door.coins > 0 && Number.isFinite(res.coinBalance)) {
        updateUser({ ...user, coin: res.coinBalance });
      }
      setReward({ door: res.door, newlyUnlocked: Boolean(res.newlyUnlocked) });
    } catch (error) {
      console.warn("Christmas advent open failed:", error);
      setNotice({ kind: "error", text: "Ui, nắp hộp quà bị kẹt rồi. Thử lại giúp mình nhé!", retry: () => openDoor(day) });
    } finally {
      setBusyDay(null);
    }
  };

  const onDoor = (day, status) => {
    if (status === "opened") {
      const door = doors.find((item) => item.day === day);
      setNotice(null);
      setReward({ door, newlyUnlocked: false });
    } else if (!userId) {
      setReward(null);
      setNotice({ kind: "login" });
    } else {
      openDoor(day);
    }
  };

  const login = () => {
    onClose();
    openAuthModal("login");
  };
  const watch = (movieId) => {
    onClose();
    navigate(`/movie/${movieId}`);
  };
  const equip = async () => {
    setEquipBusy(true);
    try {
      const res = await cursorEffectService.equip(REWARD_EFFECT);
      if (res?.cursorEffectId) updateUser({ ...user, cursorEffectId: res.cursorEffectId });
    } catch (error) {
      console.warn("Christmas effect equip failed:", error);
      setNotice({ kind: "error", text: "Chưa trang bị được hiệu ứng. Thử lại giúp mình nhé!", retry: equip });
    } finally {
      setEquipBusy(false);
    }
  };
  const shop = () => {
    onClose();
    navigate(EFFECT_SHOP);
  };

  const intro = {
    before: "Lịch mở từ ngày 1/12. Mỗi ngày một ô quà: xu thưởng, phim gợi ý và hiệu ứng con trỏ mùa đông.",
    open: "Mỗi ngày từ 1 đến 25/12 mở một ô quà: xu thưởng và một phim gợi ý của ngày. Ô đã qua sẽ đóng lại, nên đừng bỏ lỡ nhé!",
    after: "Mùa vọng năm nay đã khép lại. Cảm ơn bạn đã đồng hành, hẹn gặp lại vào Giáng Sinh sau!",
  }[view.season];

  return (
    <div className="advent-backdrop" onPointerDown={(event) => event.target === event.currentTarget && onClose()}>
      <div
        ref={cardRef}
        className="advent-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="advent-title"
      >
        <button type="button" className="advent-close" aria-label="Đóng" onClick={onClose} autoFocus={!hasToday}>×</button>
        <header className="advent-head">
          <p className="advent-kicker">Giáng Sinh {view.year} · mỗi ngày một ô quà</p>
          <h2 id="advent-title">Lịch Mùa Vọng</h2>
          <p className="advent-intro">{intro}</p>
          <div className="advent-progress">
            <span>Đã mở <b>{opened.size}/{ADVENT_DOORS}</b> ô</span>
            <span className={`advent-pill${effectUnlocked ? " is-done" : ""}`}>
              {effectUnlocked ? (
                <>
                  Đã mở khoá Tuyết Lấp Lánh
                  {equipped ? <em>Đang dùng</em> : <button type="button" onClick={equip} disabled={equipBusy}>Trang bị</button>}
                </>
              ) : (
                <>Mở {ADVENT_EFFECT_DOORS} ô để nhận hiệu ứng con trỏ Tuyết Lấp Lánh · <b>{Math.min(opened.size, ADVENT_EFFECT_DOORS)}/{ADVENT_EFFECT_DOORS}</b></>
              )}
            </span>
          </div>
        </header>

        <div className="advent-doors" role="group" aria-label={`${ADVENT_DOORS} ô quà`}>
          {Array.from({ length: ADVENT_DOORS }, (_, index) => {
            const day = index + 1;
            const status = doorStatus(day, view, opened);
            return (
              <Door
                key={day}
                day={day}
                status={status}
                door={doors.find((item) => item.day === day)}
                flipping={busyDay === day}
                autoFocus={status === "today"}
                onOpen={onDoor}
              />
            );
          })}
        </div>

        <div className="advent-panel" role="status" aria-live="polite">
          {loadFailed && !notice && (
            <p className="advent-note is-error">
              Chưa tải được lịch của bạn.
              <button type="button" onClick={retryLoad}>Thử lại</button>
            </p>
          )}
          {notice?.kind === "login" && (
            <p className="advent-note">
              Đăng nhập để mở quà
              <button type="button" onClick={login} autoFocus>Đăng nhập</button>
            </p>
          )}
          {notice?.kind === "error" && (
            <p className="advent-note is-error">
              {notice.text}
              <button type="button" onClick={notice.retry}>Thử lại</button>
            </p>
          )}
          {reward?.door && (
            <Reward reward={reward} onWatch={watch} onEquip={equip} onShop={shop} equipped={equipped} equipBusy={equipBusy} />
          )}
        </div>
      </div>
    </div>
  );
}

export default function ChristmasAdvent() {
  const { user } = useAuth();
  const userId = user?._id || user?.id || null;
  const [open, setOpen] = useState(false);
  const [data, setData] = useState(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const fabRef = useRef(null);

  const refresh = useCallback(async () => {
    if (!userId) return;
    try {
      const res = await cursorEffectService.getChristmasAdvent();
      if (!res || !Array.isArray(res.doors)) throw new Error("Bad advent state");
      setData(res);
      setLoadFailed(false);
    } catch (error) {
      console.warn("Christmas advent load failed:", error);
      setLoadFailed(true);
    }
  }, [userId]);

  useEffect(() => {
    if (!userId) {
      setData(null);
      setLoadFailed(false);
      return;
    }
    refresh();
  }, [userId, refresh]);

  const show = () => {
    setOpen(true);
    refresh();
  };
  const close = useCallback(() => {
    setOpen(false);
    fabRef.current?.focus();
  }, []);
  // The POST response carries the full state, so the grid updates without another GET.
  const absorb = useCallback((res) => {
    setData((prev) => {
      const doors = Array.isArray(res.doors) ? res.doors : [...(prev?.doors || []).filter((d) => d.day !== res.door.day), res.door];
      return { ...prev, ...res, doors, openedCount: doors.length };
    });
  }, []);

  const view = data && userId ? { year: data.year, season: data.season, day: data.day } : vnCalendar();
  const opened = new Set((data && userId ? data.doors : []).map((door) => door.day));
  const giftWaiting = view.season === "open" && !opened.has(view.day);

  return (
    <>
      <div className="advent-fab">
        <button
          ref={fabRef}
          type="button"
          className={`advent-fab-btn${giftWaiting ? " has-gift" : ""}`}
          aria-label="Lịch Mùa Vọng"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={show}
        >
          <GiftBox />
          {view.season === "open" && <span className="advent-fab-badge" aria-hidden="true">{view.day}</span>}
          <span className="advent-fab-tip" aria-hidden="true">
            Lịch Mùa Vọng
            <small>{tipLine(view, opened)}</small>
          </span>
        </button>
      </div>
      {open && (
        <AdventModal
          onClose={close}
          view={view}
          data={userId ? data : null}
          loadFailed={loadFailed}
          retryLoad={refresh}
          user={user}
          onUserChange={absorb}
        />
      )}
    </>
  );
}
