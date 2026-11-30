import React, { useEffect, useId, useRef, useState } from "react";
import { playLaugh, playSleighPass, stopSleigh } from "effects/christmasAudio";
import { createPortal } from "react-dom";

// Footer finale: snowy hills, a small village, a moonlit lake and Santa's sleigh crossing the moon.
// The footer renders an empty `.christmas-nightscape` slot; the art lives in this lazy chunk.
const VIEW = "0 0 1600 360";
const SLICE = "xMidYMax slice";
const f = (n) => +n.toFixed(1);

// Four-tier pine with snow resting on the upper slope of each tier; returns [body, snow] paths.
const pine = (x, y, h) => {
  let body = `M${f(x - h * .035)} ${y}h${f(h * .07)}v${f(-h * .14)}h${f(-h * .07)}Z`;
  let snow = "";
  for (let i = 0; i < 4; i++) {
    const top = y - h + i * h * .19;
    const bottom = top + h * .36;
    const half = h * (.13 + i * .065);
    body += `M${f(x)} ${f(top)}L${f(x + half)} ${f(bottom)}Q${f(x + half * .35)} ${f(bottom - h * .035)} ${f(x)} ${f(bottom - h * .015)}`
      + `Q${f(x - half * .35)} ${f(bottom - h * .035)} ${f(x - half)} ${f(bottom)}Z`;
    const sy = top + (bottom - top) * .52;
    snow += `M${f(x)} ${f(top)}L${f(x + half * .56)} ${f(sy)}Q${f(x)} ${f(sy - h * .045)} ${f(x - half * .4)} ${f(sy + h * .01)}Z`;
  }
  return [body, snow];
};

const forest = (list) => list.reduce(([body, snow], [x, y, h]) => {
  const [b, s] = pine(x, y, h);
  return [body + b, snow + s];
}, ["", ""]);

const DISTANT_PINES = forest([[140, 268, 26], [162, 266, 20], [186, 264, 30], [214, 262, 22], [238, 262, 18], [262, 263, 26],
  [900, 279, 22], [924, 279, 28], [950, 278, 18], [1130, 266, 24], [1152, 262, 30], [1176, 258, 20], [1200, 256, 26], [1226, 255, 22]]);
const NEAR_PINES = forest([[36, 314, 96], [84, 309, 124], [128, 305, 78], [170, 302, 104], [214, 300, 64], [252, 299, 50],
  [1310, 313, 60], [1350, 310, 88], [1398, 307, 120], [1446, 304, 84], [1494, 303, 140], [1540, 302, 96]]);
const FRAME_PINES = forest([[-6, 350, 230], [52, 346, 168], [1548, 344, 186], [1612, 348, 250]]);
const VILLAGE_TREE = pine(666, 263, 46);

// [x, width, height, roof height, windows as [dx, dy]]
const HOUSES = [
  [540, 28, 17, 14, [[6, 6], [17, 6]]],
  [572, 22, 14, 12, [[9, 5]]],
  [690, 30, 19, 15, [[6, 7], [19, 7]]],
  [724, 24, 15, 12, [[10, 5]]],
  [752, 20, 12, 10, [[8, 4]]],
];
const TREE_LIGHTS = [[660, 233, "#ef4452"], [672, 239, "#f6c86a"], [657, 245, "#a9d8ff"], [675, 249, "#ef4452"],
  [652, 254, "#f6c86a"], [668, 256, "#a9d8ff"], [680, 257, "#f6c86a"], [664, 226, "#a9d8ff"]];

function Landscape({ id, moonRef }) {
  return (
    <svg className="xm-scape-art" viewBox={VIEW} preserveAspectRatio={SLICE} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0a1224" stopOpacity="0" />
          <stop offset=".35" stopColor="#0d1834" />
          <stop offset=".78" stopColor="#1a2c5c" />
          <stop offset="1" stopColor="#2a3e74" />
        </linearGradient>
        <radialGradient id={`${id}-halo`}>
          <stop offset="0" stopColor="#fff4dc" stopOpacity=".34" />
          <stop offset=".3" stopColor="#fff4dc" stopOpacity=".13" />
          <stop offset="1" stopColor="#fff4dc" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${id}-moon`} cx=".38" cy=".34" r=".7">
          <stop offset="0" stopColor="#fffdf6" />
          <stop offset=".72" stopColor="#f6e8c3" />
          <stop offset="1" stopColor="#e6cf98" />
        </radialGradient>
        <radialGradient id={`${id}-warm`}>
          <stop offset="0" stopColor="#f2c464" stopOpacity=".2" />
          <stop offset="1" stopColor="#f2c464" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}-mid`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#a9bde6" />
          <stop offset=".22" stopColor="#5a6fa5" />
          <stop offset="1" stopColor="#22345f" />
        </linearGradient>
        <linearGradient id={`${id}-near`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6d84ba" />
          <stop offset=".3" stopColor="#24375f" />
          <stop offset="1" stopColor="#141f3d" />
        </linearGradient>
        <linearGradient id={`${id}-bank`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1b2a50" />
          <stop offset=".6" stopColor="#121c33" />
        </linearGradient>
        <linearGradient id={`${id}-mist`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#a9bfee" stopOpacity="0" />
          <stop offset=".6" stopColor="#a9bfee" stopOpacity=".16" />
          <stop offset="1" stopColor="#a9bfee" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`${id}-lake`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4a63a0" />
          <stop offset="1" stopColor="#1f3061" />
        </linearGradient>
      </defs>

      <rect width="1600" height="360" fill={`url(#${id}-sky)`} />
      <circle cx="1000" cy="102" r="260" fill={`url(#${id}-halo)`} />
      <circle ref={moonRef} cx="1000" cy="102" r="66" fill={`url(#${id}-moon)`} />
      <g fill="#dcc590" opacity=".4">
        <ellipse cx="981" cy="88" rx="13" ry="9" />
        <ellipse cx="1019" cy="119" rx="9" ry="7" />
        <ellipse cx="1012" cy="82" rx="6" ry="4.5" />
        <ellipse cx="974" cy="122" rx="5" ry="3.5" />
        <ellipse cx="1032" cy="96" rx="3.5" ry="2.5" />
      </g>
      {/* Mist hugging the far ridge */}
      <rect x="0" y="206" width="1600" height="70" fill={`url(#${id}-mist)`} />

      {/* Far ridge with snowcaps */}
      <path d="M0 252L90 216L150 238L232 196L320 234L418 206L520 240L640 214L742 236L860 202L962 238L1080 212L1190 240L1290 208L1400 236L1500 214L1600 232V360H0Z" fill="#1b2b57" />
      <path d="M232 196L214 205L226 207L240 203L252 207ZM860 202L846 210L858 212L870 209L880 212ZM1290 208L1276 216L1288 218L1300 215L1310 218ZM418 206L406 213L420 214L430 212Z" fill="#8fa3d1" opacity=".55" />

      {/* Moonlit lake */}
      <ellipse cx="1000" cy="291" rx="170" ry="10" fill={`url(#${id}-lake)`} />
      <g stroke="#fff3d6" strokeLinecap="round" opacity=".55">
        <path d="M986 286h28M980 290h40M990 294h20" strokeWidth="1.6" />
        <path d="M960 288h8M1032 289h10" strokeWidth="1" opacity=".6" />
      </g>

      {/* Middle hills, distant pines, village */}
      <path d="M0 286C120 264 230 258 340 268C430 276 520 262 640 262C760 262 860 278 980 280C1010 281 1030 284 1060 284C1090 284 1110 281 1140 276C1220 262 1260 252 1320 256C1440 260 1520 274 1600 268V360H0Z" fill={`url(#${id}-mid)`} />
      <path d={DISTANT_PINES[0]} fill="#16264f" />
      <path d={DISTANT_PINES[1]} fill="#9fb2dc" opacity=".5" />
      <ellipse cx="650" cy="262" rx="190" ry="46" fill={`url(#${id}-warm)`} />
      <g stroke="#c8d6f5" strokeOpacity=".16" strokeWidth="3.5" strokeLinecap="round" fill="none">
        <path d="M560 228c-4-8 6-14 0-22c-5-7 4-12 1-20" />
        <path d="M712 226c-4-8 6-14 0-22c-5-7 4-12 1-20" />
      </g>
      <g>
        <rect x="557" y="228" width="5" height="10" fill="#0e1a38" />
        <rect x="709" y="226" width="5" height="10" fill="#0e1a38" />
        {HOUSES.map(([x, w, h, roof, windows]) => (
          <g key={x}>
            <rect x={x} y={262 - h} width={w} height={h + 2} fill="#0e1a38" />
            <path d={`M${x - 3} ${262 - h}L${x + w / 2} ${262 - h - roof}L${x + w + 3} ${262 - h}Z`} fill="#cfdcf4" />
            <path d={`M${x - 3} ${262 - h}h${w + 6}`} stroke="#7e92c2" strokeWidth="1.2" />
            {windows.map(([dx, dy]) => (
              <g key={dx}>
                <circle cx={x + dx + 1.8} cy={262 - h + dy + 2.2} r="6" fill="#ffd27a" opacity=".14" />
                <rect x={x + dx} y={262 - h + dy} width="3.6" height="4.6" rx=".6" fill="#ffd27a" />
              </g>
            ))}
          </g>
        ))}
        {/* Little church */}
        <rect x="600" y="232" width="26" height="32" fill="#0e1a38" />
        <path d="M597 232L613 220L629 232Z" fill="#cfdcf4" />
        <rect x="608" y="204" width="10" height="28" fill="#0e1a38" />
        <path d="M605.5 205L613 182L620.5 205Z" fill="#cfdcf4" />
        <circle cx="613" cy="214" r="6" fill="#ffd27a" opacity=".16" />
        <circle cx="613" cy="214" r="2.6" fill="#ffd27a" />
        <rect x="604" y="242" width="4" height="7" rx="2" fill="#ffb35c" />
        <rect x="618" y="242" width="4" height="7" rx="2" fill="#ffb35c" />
        <path d="M609 264v-8a4 4 0 0 1 8 0v8Z" fill="#ffc46b" />
        {/* Village Christmas tree */}
        <circle cx="666" cy="215" r="12" fill="#ffe08a" opacity=".16" />
        <path d={VILLAGE_TREE[0]} fill="#0f3326" />
        <path d={VILLAGE_TREE[1]} fill="#cfe0f0" opacity=".7" />
        <path d="M666 209l1.6 3.6 3.9.4-2.9 2.6.9 3.8-3.5-2-3.5 2 .9-3.8-2.9-2.6 3.9-.4Z" fill="#ffe08a" />
      </g>

      {/* Near hills with forests */}
      <path d="M0 318C140 302 300 296 460 306C620 316 760 302 920 304C1080 306 1240 318 1400 306C1480 300 1560 302 1600 306V360H0Z" fill={`url(#${id}-near)`} />
      <path d="M0 318C140 302 300 296 460 306C620 316 760 302 920 304C1080 306 1240 318 1400 306C1480 300 1560 302 1600 306" fill="none" stroke="#c4d4f5" strokeOpacity=".28" strokeWidth="1.5" />
      <path d={NEAR_PINES[0]} fill="#0b1530" />
      <path d={NEAR_PINES[1]} fill="#d5e1f7" opacity=".9" />

      {/* Foreground snowbank and framing pines */}
      <path d="M0 340C200 326 420 332 640 342C860 352 1080 332 1300 336C1440 338 1540 332 1600 334V360H0Z" fill={`url(#${id}-bank)`} />
      <path d="M0 340C200 326 420 332 640 342C860 352 1080 332 1300 336C1440 338 1540 332 1600 334" fill="none" stroke="#b8cbf2" strokeOpacity=".22" strokeWidth="1.5" />
      <g fill="#eef4ff">
        {[[230, 334, .7], [388, 333, .5], [702, 344, .6], [858, 347, .45], [1180, 336, .6], [1262, 337, .5]].map(([x, y, o]) => (
          <circle key={x} cx={x} cy={y} r="1.1" opacity={o} />
        ))}
      </g>
      <path d={FRAME_PINES[0]} fill="#060c1c" />
      <path d={FRAME_PINES[1]} fill="#bccbea" opacity=".88" />
    </svg>
  );
}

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
      <Landscape id={id} moonRef={moonRef} />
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
