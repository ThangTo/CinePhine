import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import useAuth from "hooks/useAuth";
import { StreakBadgeName, StreakDrift, StreakMedal } from "./StreakBadge";
import "styles/streak.css";

const SEEN_KEY = "cinephine:streak-celebrated";
const CHECK_MS = 1000;
// A seek or a buffering gap is shorter than this; a viewer who paused is not.
const QUIET_CHECKS = 2;
const DRIFT_COUNT = 18;

// Dev only: ?streakPreview=7 (30, 100, 365) plays the celebration without an account or any coins.
const readPreview = () => {
  if (process.env.NODE_ENV !== "development") return null;
  const coins = { 7: 50, 30: 200, 100: 500, 365: 2000 };
  const days = Number(new URLSearchParams(window.location.search).get("streakPreview"));
  if (!coins[days]) return null;
  return toCelebration(days, Object.keys(coins).map((key) => ({ days: Number(key), coins: coins[key] })));
};

const toCelebration = (days, rewards = []) => {
  const reward = rewards.find((item) => item.days === days);
  return reward ? { ...reward, next: rewards.find((item) => item.days > days) } : null;
};

const readSeen = () => { try { return localStorage.getItem(SEEN_KEY); } catch { return null; } };
const writeSeen = (value) => { try { localStorage.setItem(SEEN_KEY, value); } catch { /* storage blocked: it may show again today */ } };

const isBusy = (pathname) =>
  (pathname.startsWith("/watch") && [...document.querySelectorAll("video")].some((video) => !video.paused))
  || Boolean(document.querySelector('[aria-modal="true"]'));

const driftStyle = (i) => ({
  left: `${(i * 37 + 5) % 100}%`,
  width: `${18 + ((i * 7) % 5) * 5}px`,
  animationDelay: `${(i * 0.23) % 2.4}s`,
  animationDuration: `${3.6 + ((i * 5) % 7) * 0.3}s`,
});

/** Shows a badge the moment it is earned, but never over a film that is playing. */
export default function StreakCelebration() {
  const { user, getCurrentUser } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const dialog = useRef(null);
  const [earned, setEarned] = useState(readPreview);
  const [isOpen, setIsOpen] = useState(false);
  const userId = user?._id || user?.id;

  useEffect(() => {
    if (!userId) return undefined;
    const onStreak = ({ detail }) => {
      if (!detail?.earnedToday || readSeen() === `${userId}:${detail.earnedToday}`) return;
      setEarned((current) => current || toCelebration(detail.earnedToday, detail.rewards));
    };
    window.addEventListener("watch-streak-updated", onStreak);
    return () => window.removeEventListener("watch-streak-updated", onStreak);
  }, [userId]);

  useEffect(() => {
    if (!earned || isOpen) return undefined;
    let quiet = 0;
    const timer = setInterval(() => {
      quiet = isBusy(pathname) ? 0 : quiet + 1;
      if (quiet >= QUIET_CHECKS) setIsOpen(true);
    }, CHECK_MS);
    return () => clearInterval(timer);
  }, [earned, isOpen, pathname]);

  useEffect(() => {
    if (!isOpen) return;
    dialog.current.showModal();
    // The header and account page show the coin balance; bring it up to date.
    if (userId) getCurrentUser().catch((error) => console.warn("Coin balance refresh failed:", error));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  if (!earned || !isOpen) return null;

  const { days, coins, next } = earned;
  const close = () => {
    if (userId) writeSeen(`${userId}:${days}`);
    setIsOpen(false);
    setEarned(null);
  };

  return (
    <dialog
      ref={dialog}
      className="streak-party"
      aria-labelledby="streak-party-title"
      onClose={close}
      onKeyDown={(event) => event.stopPropagation()} // the player's shortcuts stay quiet
    >
      <div className="streak-party-drift" aria-hidden="true">
        {Array.from({ length: DRIFT_COUNT }, (_, i) => <StreakDrift key={i} style={driftStyle(i)} />)}
      </div>
      <div className="streak-party-body">
        <div className="streak-party-medal">
          <span className="streak-party-rays" aria-hidden="true" />
          <StreakMedal milestone={days} />
        </div>
        <h2 id="streak-party-title">{days} ngày liên tiếp!</h2>
        <p className="streak-party-name">Bạn nhận được huy hiệu <strong><StreakBadgeName milestone={days} /></strong></p>
        <p className="streak-party-coins">+{coins.toLocaleString("vi-VN")} coin</p>
        <p className="streak-party-next">
          {next ? `Mốc tiếp theo: ${next.days} ngày để nhận ${next.coins.toLocaleString("vi-VN")} coin` : "Bạn đã chinh phục mọi cột mốc!"}
        </p>
        <div className="streak-party-actions">
          <button type="button" autoFocus onClick={close}>Tuyệt quá!</button>
          <button type="button" className="is-quiet" onClick={() => { close(); navigate("/account?tabs=streak"); }}>Xem huy hiệu</button>
        </div>
      </div>
    </dialog>
  );
}
