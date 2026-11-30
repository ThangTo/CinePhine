import React, { useEffect, useId, useRef, useState } from "react";
import { playLaugh, playSleighPass, stopSleigh } from "effects/christmasAudio";
import { createPortal } from "react-dom";
import ChristmasLandscape, { SLICE, TREE_LIGHTS, VIEW } from "./ChristmasLandscape";

// Footer finale: the painted night panorama (ChristmasLandscape) with Santa's sleigh crossing the moon.
// The footer renders an empty `.christmas-nightscape` slot; the art lives in this lazy chunk.

// Aurora and tree lights live in their own svgs (same viewBox) so they can fade by opacity without repainting the landscape.
// The aurora sits above the landscape (screen blend) because the sky gradient is opaque.
function Aurora({ id }) {
  return (
    <svg className="xm-scape-aurora" viewBox={VIEW} preserveAspectRatio={SLICE} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-aur`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#5fe3c0" stopOpacity="0" />
          <stop offset=".35" stopColor="#5fe3c0" />
          <stop offset=".7" stopColor="#7fb6ff" />
          <stop offset="1" stopColor="#7fb6ff" stopOpacity="0" />
        </linearGradient>
        <filter id={`${id}-soft`} x="-10%" y="-80%" width="120%" height="260%">
          <feGaussianBlur stdDeviation="16" />
        </filter>
      </defs>
      <g filter={`url(#${id}-soft)`} fill="none" stroke={`url(#${id}-aur)`} strokeLinecap="round">
        <path d="M-40 128C160 66 360 150 580 92C760 46 880 108 1000 74" strokeWidth="34" opacity=".5" />
        <path d="M60 84C240 40 420 104 640 58C780 30 860 60 920 44" strokeWidth="16" opacity=".35" />
      </g>
    </svg>
  );
}

function TreeLights({ phase }) {
  return (
    <svg className={`xm-scape-lights xm-scape-lights--${phase}`} viewBox={VIEW} preserveAspectRatio={SLICE} aria-hidden="true">
      {TREE_LIGHTS.filter((_, i) => i % 2 === (phase === "a" ? 0 : 1)).map(([x, y, color]) => (
        <g key={`${x}-${y}`}>
          <circle cx={x} cy={y} r="4" fill={color} opacity=".25" />
          <circle cx={x} cy={y} r="1.5" fill={color} />
        </g>
      ))}
    </svg>
  );
}

// A reindeer in a flying leap, facing right, in a 100x60 box (viewBox y from -14 for the antlers):
// deep chest, slim waist, long neck and muzzle, antlers swept back. Two leg poses swapped by opacity make the gallop.
const DEER_BODY = "M20 24C24 19 34 18 44 19C52 19.5 58 18 62 14C65 10 68 6 71 3.5C73 2 76 2 78 3.2L86 7.5"
  + "C88 8.5 88.5 10.5 86.5 11.5L80 12C77 12.3 75 13.5 73.5 15.5C71 19 69 24 66 28C64 31 60 33 55 33.5"
  + "C48 34 40 33.5 33 33C27 32.5 22 32 19 30C16.5 28.5 16.5 26 20 24Z"
  + "M74 4L71.5.5L76.5 3ZM20.5 24.5C18 22 16 21.5 14.5 22.5C16 24 18 25 19.5 26Z";
const DEER_ANTLERS = {
  near: "M75 3C73-3 68-7 62-9M70-4.5L69-10.5M66-7L63.5-12.5M73.5 0L76-5",
  far: "M77 2.6C77-3 73-8 68-11M74-5.5L74.5-11M71-8.5L70.5-13",
};
const DEER_LEGS = {
  // tucked front legs, hind legs stretched back
  a: { near: "M60 31L66.5 38.5L61 43M25 29L14 34L5 35.5", far: "M56 32L60.5 40L55 44.5M28 31L18 38L9 41" },
  // front legs reaching forward, hind legs gathered under
  b: { near: "M60 31L69 36L76 37M25 29L28 38L22 42", far: "M56 32L64 39L70 41.5M28 31L32 39L27 44" },
};
const INK = "#060d1f";
const FAR_INK = "#0b1734";
const RIM = { stroke: "#ffeecd", strokeOpacity: .32, strokeWidth: .7 };

function Deer({ pose }) {
  return (
    <svg className={`xm-deer-pose xm-deer-pose--${pose}`} viewBox="0 -14 100 60" aria-hidden="true">
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d={DEER_ANTLERS.far} stroke={FAR_INK} strokeWidth="1.5" />
        <path d={DEER_LEGS[pose].far} stroke={FAR_INK} strokeWidth="2.1" />
        <path d={DEER_LEGS[pose].near} stroke={INK} strokeWidth="2.3" />
        <path d={DEER_ANTLERS.near} stroke={INK} strokeWidth="1.8" />
      </g>
      <path d={DEER_BODY} fill={INK} {...RIM} />
    </svg>
  );
}

// Swan-neck sleigh with Santa holding the reins and his sack behind; 120x70 box, facing right.
function Sleigh() {
  return (
    <svg className="xm-sleigh-art" viewBox="0 -14 120 70" aria-hidden="true">
      <g fill={INK} {...RIM}>
        <path d="M14 19C9 6 17-4 27-2C35 0 38 9 34 19Z" />
        <path d="M38 27C36 16 40 8 48 7.5C56 7 60 14 60 27Z" />
        <circle cx="51" cy="3" r="5.5" />
        <path d="M45.5 4C46 10 50 12.5 55.5 9C56.5 7 56.5 5 56 4Z" />
        <path d="M46 0C46.5-6 52-9 57-6.5C59.5-5 61-2 63.5.5C61-.5 59-1 56.5-1Z" />
        <circle cx="64" cy="1.2" r="2" />
        <path d="M8 30C8 22 12 18 18 18L30 18C34 18 35 22 35 27L70 27C80 27 86 22 88 14C89.5 8 95 6 98 9C100.5 11.5 98 15 95 13.5C93 20 90 30 84 36C80 40 74 42 66 42L18 42C11 42 8 37 8 30Z" />
      </g>
      <g stroke={INK} strokeLinecap="round" fill="none">
        <path d="M23-2L21-6M25-2L28-6" strokeWidth="1.4" />
        <path d="M55 14C60 15 64 16 68 15" strokeWidth="3.2" />
        <path d="M18 42L16 52M46 42V52M72 42L74 52" strokeWidth="2" />
        <path d="M4 52H88C98 52 104 46 104 39C104 35 101 33.5 99 35" strokeWidth="2.4" />
        <path d="M95 13.5V19" strokeWidth="1.2" />
      </g>
      <path d="M12 34H80" stroke="#f2c464" strokeOpacity=".35" strokeWidth="1" />
      <path d="M68 15C140 10 240 6 343 6" stroke="#f2c464" strokeOpacity=".55" strokeWidth="1" fill="none" />
    </svg>
  );
}

const SPARKLES = [12, 24, 38, 52, 66, 80, 92];

// Must match .xm-flight / @keyframes xm-fly: a 14 s loop, in the sky for the first 72 %, over the moon at 36 %.
const CYCLE = 14;
const FLIGHT = CYCLE * .72;
const MOON_AT = CYCLE * .36;

// Bells follow the sleigh while the footer is on screen. Scrolling down to it restarts a pass
// unless the sleigh is already on its way in, so nobody waits through the sky's rest.
function useSleighSound(flightRef) {
  useEffect(() => {
    const flight = flightRef.current;
    const scene = flight?.parentElement;
    if (!scene || typeof IntersectionObserver === "undefined") return undefined;
    let visible = false;
    let soundingUntil = 0;
    const pass = (offset = 0) => {
      soundingUntil = performance.now() + (FLIGHT - offset) * 1000;
      playSleighPass({ flight: FLIGHT, moonAt: MOON_AT, offset });
    };
    const onEnter = () => {
      const anim = flight.getAnimations?.()[0];
      // Lazy rows above can bounce the footer in and out of view; a pass already ringing just carries on.
      if (!anim || performance.now() < soundingUntil) return;
      const at = ((Number(anim.currentTime) || 0) / 1000) % CYCLE;
      if (at > MOON_AT * 1.1) {
        anim.currentTime = 0;
        pass();
      } else {
        pass(at);
      }
    };
    // Scrolling away lets the sleigh fly off in sound too; leaving the page stops it (cleanup below).
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) onEnter();
    }, { threshold: .35 });
    // The deer, nose and stardust loop too and their iteration events bubble up here: only the flight counts.
    const onLoop = (event) => event.target === flight && visible && pass();
    observer.observe(scene);
    flight.addEventListener("animationiteration", onLoop);
    return () => {
      observer.disconnect();
      flight.removeEventListener("animationiteration", onLoop);
      stopSleigh();
    };
  }, [flightRef]);
}

function SleighTeam() {
  const [hoho, setHoho] = useState(false);
  const timer = useRef(null);
  const flightRef = useRef(null);
  useSleighSound(flightRef);
  useEffect(() => () => clearTimeout(timer.current), []);
  const greet = () => {
    playLaugh();
    setHoho(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setHoho(false), 2600);
  };

  return (
    <div ref={flightRef} className="xm-flight">
      <div className="xm-team" onClick={greet}>
        <span className="xm-trail">
          {SPARKLES.map((left, i) => (
            <i key={left} style={{ left: `${left}%`, animationDelay: `${-i * .37}s` }} />
          ))}
        </span>
        <span className="xm-sleigh">
          <Sleigh />
          <i className="xm-lantern" />
        </span>
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={`xm-deer xm-deer--${i}`} style={{ "--gait": `${-i * .14}s` }}>
            <Deer pose="a" />
            <Deer pose="b" />
            {i === 3 && <i className="xm-nose" />}
          </span>
        ))}
        {hoho && <b className="xm-hoho">Ho ho ho! Giáng Sinh an lành!</b>}
      </div>
    </div>
  );
}

export default function ChristmasNightscape() {
  const [slot, setSlot] = useState(null);
  const sceneRef = useRef(null);
  const moonRef = useRef(null);
  const id = useId().replace(/:/g, "");

  useEffect(() => setSlot(document.querySelector(".christmas-nightscape")), []);

  // The sleigh path is aimed at the moon, whose spot shifts as `slice` crops the art; measure it on resize.
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene || typeof ResizeObserver === "undefined") return undefined;
    const aim = () => {
      const box = scene.getBoundingClientRect();
      const moon = moonRef.current?.getBoundingClientRect();
      if (!moon?.width) return;
      scene.style.setProperty("--moon-x", `${Math.round(moon.left - box.left + moon.width / 2)}px`);
      scene.style.setProperty("--moon-y", `${Math.round(moon.top - box.top + moon.height / 2)}px`);
    };
    const observer = new ResizeObserver(aim);
    observer.observe(scene);
    return () => observer.disconnect();
  }, [slot]);

  if (!slot) return null;
  return createPortal(
    <div ref={sceneRef} className="xm-scape">
      <ChristmasLandscape id={id} moonRef={moonRef} />
      <Aurora id={id} />
      <TreeLights phase="a" />
      <TreeLights phase="b" />
      <SleighTeam />
      <div className="xm-scape-greet">
        <p className="xm-scape-title">Giáng Sinh an lành</p>
        <p className="xm-scape-sub">Cảm ơn bạn đã cùng CinePhine đi qua một năm thật nhiều phim hay.</p>
      </div>
    </div>,
    slot,
  );
}
