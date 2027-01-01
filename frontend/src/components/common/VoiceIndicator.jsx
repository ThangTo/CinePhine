import React, { useLayoutEffect, useRef, useState } from "react";
import { animate, motion, useMotionValue, useReducedMotion } from "framer-motion";
import { useVoice } from "contexts/VoiceContext";
import TimiOrb from "./TimiOrb";

// ====================================================================
// VOICE INDICATOR - Trạng thái trợ lý Timi (góc dưới trái)
// Một quả cầu ánh sáng, chuyển động theo việc Timi đang làm.
// Cầm lên đặt hoặc quăng đi đâu cũng được, lần sau vẫn nằm chỗ đó.
// ====================================================================

const SETUP_LABEL = "Đang thiết lập nhận diện giọng nói cho Timi";
const ORB_SIZE = 52;
const REST_Y = -12; // a little above the bottom edge of its playground
const PLAYER_GAP = 62; // room for the seek bar above the player's buttons, and the pill's own edge
const SPOT_KEY = "timi_orb_spot";

const clamp01 = (value) => Math.min(1, Math.max(0, value));

// Kept as a share of the free space (0..1 from the left, 0..1 from the bottom), so it fits any screen.
const readSpot = () => {
  try {
    const { x, y } = JSON.parse(localStorage.getItem(SPOT_KEY));
    return Number.isFinite(x) && Number.isFinite(y) ? { x: clamp01(x), y: clamp01(y) } : null;
  } catch {
    return null;
  }
};

const saveSpot = (spot) => {
  try { localStorage.setItem(SPOT_KEY, JSON.stringify(spot)); } catch { /* private mode: lasts until reload */ }
};

const getPhase = ({ voiceError, setupProgress, isModelLoaded, isListeningCommand, isThinking, lastTranscript, isListeningWake }) => {
  if (setupProgress != null) return "loading";
  if (voiceError) return "error";
  if (!isModelLoaded) return "loading";
  if (isListeningCommand) return "listening";
  if (isThinking) return "thinking";
  if (lastTranscript) return "speaking";
  return isListeningWake ? "idle" : null;
};

// Where it rests until someone moves it: above the player's buttons when they are underneath.
const restingY = (area) => {
  const bar = document.querySelector("[data-player-controls]")?.getBoundingClientRect();
  const bottom = area.getBoundingClientRect().bottom + REST_Y;
  const covers = bar && bar.top - PLAYER_GAP < bottom && bar.bottom > bottom - ORB_SIZE;
  return covers ? Math.round(REST_Y - (bottom - bar.top + PLAYER_GAP)) : REST_Y;
};

const VoiceIndicator = () => {
  const voice = useVoice();
  const { isEnabled, setupProgress, lastTranscript, lastReply, voiceError, showOnboardingAgain } = voice;
  const [showTooltip, setShowTooltip] = useState(true);
  const [range, setRange] = useState({ x: 0, y: 0 });
  const [corner, setCorner] = useState({ right: false, top: false, room: 0 });
  const reduceMotion = useReducedMotion();
  const x = useMotionValue(0);
  const y = useMotionValue(REST_Y);
  const area = useRef(null);
  const spot = useRef(undefined);
  const moving = useRef(false);
  const dragged = useRef(false);
  const phase = isEnabled ? getPhase(voice) : null;
  const visible = phase !== null;

  // Words open towards the middle of the screen, so they never run off its edge.
  const settle = (free) => {
    const right = x.get() > free.x / 2;
    setCorner({ right, top: -y.get() > free.y / 2, room: (right ? x.get() : free.x - x.get()) + ORB_SIZE + 20 });
  };

  useLayoutEffect(() => {
    if (!visible) return undefined;
    if (spot.current === undefined) spot.current = readSpot();
    const measure = () => ({
      x: Math.max(0, area.current.clientWidth - ORB_SIZE),
      y: Math.max(0, area.current.clientHeight - ORB_SIZE),
    });
    const fit = () => {
      const free = measure();
      setRange((old) => (old.x === free.x && old.y === free.y ? old : free));
      if (moving.current) return;
      x.jump((spot.current?.x ?? 0) * free.x);
      y.jump(spot.current ? -spot.current.y * free.y : restingY(area.current));
      settle(free);
    };
    const avoidPlayer = () => {
      if (spot.current || moving.current) return;
      const target = restingY(area.current);
      if (target !== y.get()) animate(y, target, { duration: 0.2 });
    };
    fit();
    window.addEventListener("scroll", avoidPlayer, { passive: true });
    window.addEventListener("resize", fit);
    // The player can appear without any scrolling.
    const observer = window.ResizeObserver && new ResizeObserver(avoidPlayer);
    observer?.observe(document.body);
    return () => {
      moving.current = false;
      window.removeEventListener("scroll", avoidPlayer);
      window.removeEventListener("resize", fit);
      observer?.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- x and y never change identity
  }, [visible]);

  if (!visible) return null;

  const land = () => {
    moving.current = false;
    dragged.current = false;
    spot.current = { x: clamp01(x.get() / (range.x || 1)), y: clamp01(-y.get() / (range.y || 1)) };
    saveSpot(spot.current);
    settle(range);
  };

  const sideways = corner.right ? "flex-row-reverse" : "";

  const title = { loading: "Timi đang khởi động...", listening: "Timi đang nghe...", thinking: "Timi đang suy nghĩ..." }[phase];
  const words = { listening: lastTranscript || lastReply, thinking: lastTranscript, speaking: lastTranscript, error: voiceError }[phase];

  const idle = (
    <div className={`flex items-center gap-3 ${sideways}`}>
      <button
        type="button"
        onClick={() => { if (!dragged.current) showOnboardingAgain(); }}
        aria-label="Timi đang chờ. Xem hướng dẫn sử dụng"
        className="group relative block cursor-[inherit] rounded-full transition-transform duration-200 hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryColor focus-visible:ring-offset-2 focus-visible:ring-offset-bgColor"
      >
        <TimiOrb phase={phase} size={ORB_SIZE} />
        {!showTooltip && (
          <span className={`pointer-events-none absolute top-1/2 -translate-y-1/2 whitespace-nowrap rounded-full bg-bgColor4/95 px-3.5 py-2 text-xs text-gray-100 opacity-0 shadow-lg transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100 ${corner.right ? "right-full mr-3" : "left-full ml-3"}`}>
            Nói "Hey Timi" để ra lệnh
          </span>
        )}
      </button>

      {/* Lời mời, hiện mỗi khi tải trang */}
      {showTooltip && (
        <div className="flex items-center gap-2 whitespace-nowrap rounded-full bg-bgColor4/95 py-1.5 pl-4 pr-1.5 text-xs text-gray-100 shadow-lg">
          Nói "Hey Timi" để trò chuyện
          <button
            type="button"
            onClick={() => setShowTooltip(false)}
            aria-label="Đóng lời nhắc"
            className="flex h-6 w-6 items-center justify-center rounded-full text-gray-400 transition-colors hover:bg-white/10 hover:text-white"
          >
            <i className="fa-solid fa-xmark text-[10px]" />
          </button>
        </div>
      )}
    </div>
  );

  const pill = (
    <div className={`flex gap-3.5 rounded-[36px] border border-white/10 bg-bgColor4/95 p-[9px] text-sm text-gray-100 shadow-[0_12px_32px_rgba(0,0,0,0.45)] ${corner.top ? "items-start" : "items-end"} ${sideways} ${corner.right ? "pl-6" : "pr-6"}`}>
      <TimiOrb phase={phase} size={ORB_SIZE} />
      {setupProgress != null ? (
        <div className="min-w-0 flex-1 self-center">
          <div className="flex items-baseline justify-between gap-4">
            <span className="font-medium leading-snug">{SETUP_LABEL}</span>
            <span className="font-semibold text-primaryColor tabular-nums">{setupProgress}%</span>
          </div>
          <div
            role="progressbar"
            aria-label={SETUP_LABEL}
            aria-valuenow={setupProgress}
            aria-valuemin={0}
            aria-valuemax={100}
            className="mt-2 h-1 overflow-hidden rounded-full bg-white/10"
          >
            <div
              className="h-full w-full rounded-full bg-primaryColor transition-transform duration-300 ease-out"
              style={{ transform: `translateX(${setupProgress - 100}%)` }}
            />
          </div>
        </div>
      ) : (
        <div role="status" className="min-w-0 self-center leading-snug">
          {title && <div className={words ? "text-xs text-gray-400" : "font-medium"}>{title}</div>}
          {words && (
            <div className={phase === "error" ? "text-red-300" : phase === "speaking" ? "" : "max-w-[240px] truncate"}>{words}</div>
          )}
        </div>
      )}
    </div>
  );

  // The pill is 10px bigger than the orb on every side, so the orb itself stays put when it opens.
  const edge = phase === "idle" ? 0 : -10;

  return (
    <div
      ref={area}
      className="pointer-events-none fixed z-[10000001]"
      style={{
        top: "calc(var(--safe-top, 0px) + 1.25rem)",
        bottom: "calc(var(--safe-bottom) + 1.25rem)",
        left: "calc(var(--safe-left) + 1.25rem)",
        right: "calc(var(--safe-right, 0px) + 1.25rem)",
      }}
    >
      <motion.div
        data-timi-orb
        data-side={corner.right ? "right" : "left"}
        drag
        dragConstraints={{ left: 0, right: range.x, top: -range.y, bottom: 0 }}
        dragElastic={0.15}
        dragMomentum={!reduceMotion}
        dragTransition={{ power: 0.35, timeConstant: 220, bounceStiffness: 260, bounceDamping: 18 }}
        onPointerDownCapture={() => { dragged.current = false; }}
        onDragStart={() => { dragged.current = true; moving.current = true; }}
        onDragTransitionEnd={land}
        style={{ x, y, width: ORB_SIZE, height: ORB_SIZE }}
        className="pointer-events-auto absolute bottom-0 left-0 cursor-grab select-none active:cursor-grabbing"
      >
        <div
          className="absolute w-max"
          style={{
            [corner.right ? "right" : "left"]: edge,
            [corner.top ? "top" : "bottom"]: edge,
            maxWidth: `min(28rem, ${corner.room}px)`,
          }}
        >
          {phase === "idle" ? idle : pill}
        </div>
      </motion.div>
    </div>
  );
};

export default VoiceIndicator;
