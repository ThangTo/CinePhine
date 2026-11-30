import React, { useEffect, useState } from "react";
import {
  hasAudio,
  isSoundEnabled,
  playChime,
  resumeSound,
  setSoundBlocked,
  setSoundEnabled,
  startMusic,
  stopMusic,
  suspendSound,
  unlockSound,
} from "effects/christmasAudio";

const GESTURES = ["pointerdown", "keydown", "touchstart"];

const BellIcon = ({ on }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M6 16.5V11a6 6 0 1 1 12 0v5.5l1.5 1.8H4.5z" />
    <path d="M10 20.5a2.2 2.2 0 0 0 4 0" />
    {on ? (
      <path d="M20.5 5.5c1 1.2 1.5 2.6 1.5 4M3.5 5.5C2.5 6.7 2 8.1 2 9.5" />
    ) : (
      <path d="M3 3l18 18" />
    )}
  </svg>
);

/**
 * Theme sound for Christmas: carols start on the first gesture anywhere (browsers keep audio locked
 * until then), the bell button mutes them for good, and the watch page is always silent.
 */
export default function ChristmasSound({ watching }) {
  const [on, setOn] = useState(isSoundEnabled);
  const [hint, setHint] = useState(false);

  useEffect(() => {
    setSoundBlocked(watching);
    if (watching) return undefined;

    const begin = () => {
      if (unlockSound() && isSoundEnabled()) startMusic();
    };
    const onGesture = () => {
      GESTURES.forEach((name) => document.removeEventListener(name, onGesture, true));
      begin();
      if (isSoundEnabled()) setHint(true);
    };
    if (hasAudio()) begin();
    else GESTURES.forEach((name) => document.addEventListener(name, onGesture, true));

    const onVisibility = () => (document.hidden ? suspendSound() : resumeSound());
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      GESTURES.forEach((name) => document.removeEventListener(name, onGesture, true));
      document.removeEventListener("visibilitychange", onVisibility);
      stopMusic();
    };
  }, [watching]);

  // Leaving the theme (or the app) must not leave carols playing.
  useEffect(() => () => setSoundBlocked(true), []);

  if (watching) return null;

  const toggle = () => {
    const next = !on;
    setOn(next);
    setHint(false);
    setSoundEnabled(next);
    if (next && unlockSound()) {
      playChime();
      startMusic();
    }
  };

  return (
    <button
      type="button"
      className={`xm-sound${on ? " is-on" : ""}${hint ? " is-hint" : ""}`}
      onClick={toggle}
      onAnimationEnd={() => setHint(false)}
      aria-pressed={on}
      aria-label={on ? "Tắt âm thanh Giáng Sinh" : "Bật âm thanh Giáng Sinh"}
      title={on ? "Tắt âm thanh Giáng Sinh" : "Bật âm thanh Giáng Sinh"}
    >
      <BellIcon on={on} />
    </button>
  );
}
