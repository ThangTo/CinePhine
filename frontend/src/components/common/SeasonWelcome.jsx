import React, { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import ThemeContext from "contexts/ThemeContext";
import tetWelcome from "./TetWelcome";
import "styles/season-welcome.css";

/**
 * Full-screen greeting the first time a browser meets a season. The site loads unseen behind it and
 * is only revealed once its data is there, so no loader shows afterwards.
 *
 * To greet another season, add it here. A welcome is:
 *   edition(now)  id of this year's greeting, or null outside the season; each id is shown once
 *   title         (edition) => accessible name
 *   enterLabel    text of the button
 *   greetAfter    ms until the button appears
 *   leaveFor      ms the closing takes
 *   Scene         component drawing it; gets { edition, phase } with phase opening | greeting | leaving
 */
const WELCOMES = { tet: tetWelcome };

const OPEN_CLASS = "season-welcome-open";
const THEME_WAIT_MS = 1500;
const STAY_MS = 20000;
const DATA_WAIT_MS = 6000;
const PICTURE_WAIT_MS = 1200; // one slow poster host must not hold the door

// Dev only: ?welcome=preview plays it on every load.
const IS_PREVIEW = process.env.NODE_ENV === "development"
  && new URLSearchParams(window.location.search).get("welcome") === "preview";

const seenKey = (season) => `cinephine:welcome-${season}`;
const unseenEdition = (season) => {
  const edition = WELCOMES[season]?.edition(Date.now());
  return edition && (IS_PREVIEW || localStorage.getItem(seenKey(season)) !== edition) ? edition : null;
};

/** True while a greeting covers the site. */
export const isBehindWelcome = () => document.documentElement.classList.contains(OPEN_CLASS);

const isInView = (element) => {
  const box = element.getBoundingClientRect();
  return box.width > 0 && box.bottom > 0 && box.top < window.innerHeight && box.right > 0 && box.left < window.innerWidth;
};
// Still waiting for a section's data or, for a moment, for a picture in view?
const isPageLoading = (waited) => {
  const root = document.getElementById("root");
  if (!root) return false;
  return (waited < DATA_WAIT_MS && Boolean(root.querySelector("[data-page-loader]")))
    || (waited < PICTURE_WAIT_MS && [...root.querySelectorAll("img")].some((image) => !image.complete && isInView(image)));
};

/** Keeps the site laid out and loading, but unseen and out of reach. */
function SiteHidden() {
  useLayoutEffect(() => {
    document.documentElement.classList.add(OPEN_CLASS);
    return () => document.documentElement.classList.remove(OPEN_CLASS);
  }, []);
  return null;
}

function Welcome({ season, edition, onDone }) {
  const { title, enterLabel, greetAfter, leaveFor, Scene } = WELCOMES[season];
  const [phase, setPhase] = useState("opening");
  const [isEntering, setIsEntering] = useState(false);
  const enterButton = useRef(null);
  const enter = useCallback(() => setIsEntering(true), []);

  useEffect(() => {
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const greet = setTimeout(() => setPhase((value) => (value === "opening" ? "greeting" : value)), still ? 0 : greetAfter);
    const leave = setTimeout(enter, STAY_MS);
    const onKey = (event) => { if (event.key === "Escape") enter(); };
    document.addEventListener("keydown", onKey);
    return () => { clearTimeout(greet); clearTimeout(leave); document.removeEventListener("keydown", onKey); };
  }, [enter, greetAfter]);

  useEffect(() => {
    if (!isEntering) return undefined;
    const since = Date.now();
    let timer = 0;
    const check = () => {
      if (isPageLoading(Date.now() - since)) { timer = setTimeout(check, 100); return; }
      localStorage.setItem(seenKey(season), edition);
      setPhase("leaving");
    };
    check();
    return () => clearTimeout(timer);
  }, [isEntering, season, edition]);

  useEffect(() => {
    if (phase === "greeting") enterButton.current?.focus({ preventScroll: true });
    if (phase !== "leaving") return undefined;
    const timer = setTimeout(onDone, leaveFor);
    return () => clearTimeout(timer);
  }, [phase, onDone, leaveFor]);

  return (
    <div role="dialog" aria-modal="true" aria-label={title(edition)} className="season-welcome" data-season={season} data-phase={phase}>
      {phase !== "leaving" && <SiteHidden />}
      <Scene edition={edition} phase={phase} />
      <button
        ref={enterButton}
        type="button"
        onClick={enter}
        disabled={isEntering}
        className={phase === "opening" ? "season-welcome-skip" : "season-welcome-enter"}
      >
        {isEntering ? "Đang mở cửa..." : phase === "opening" ? "Bỏ qua" : enterLabel}
      </button>
    </div>
  );
}

/** One per theme (keyed), so the edition is decided once and not re-read while it plays. */
function Greeting({ season }) {
  const [edition, setEdition] = useState(() => unseenEdition(season));
  const finish = useCallback(() => setEdition(null), []);
  return edition && createPortal(<Welcome season={season} edition={edition} onDone={finish} />, document.body);
}

export default function SeasonWelcome() {
  const { currentTheme, loading, isThemeEnabled } = useContext(ThemeContext);
  // A first-time visitor has no remembered theme: stay dark until the server names one.
  const [canWait, setCanWait] = useState(() => !localStorage.getItem("siteTheme") && Object.keys(WELCOMES).some(unseenEdition));

  useEffect(() => {
    const timer = setTimeout(() => setCanWait(false), THEME_WAIT_MS);
    return () => clearTimeout(timer);
  }, []);

  if (!isThemeEnabled) return null;
  if (WELCOMES[currentTheme]) return <Greeting key={currentTheme} season={currentTheme} />;
  return loading && canWait ? createPortal(<div className="season-welcome" aria-hidden="true"><SiteHidden /></div>, document.body) : null;
}
