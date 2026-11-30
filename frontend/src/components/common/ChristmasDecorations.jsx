import React, { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import useAuth from "hooks/useAuth";
import ChristmasCursorTrail from "./ChristmasCursorTrail";
import ChristmasNightscape from "./ChristmasNightscape";
import ChristmasAdvent from "./ChristmasAdvent";
import ChristmasSound from "./ChristmasSound";
import { playChime } from "effects/christmasAudio";

const FONT_HREF = "https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@1,600;1,700&display=swap";
const BULB_COLORS = ["#ef4452", "#f6c86a", "#3fbf7f", "#a9d8ff"];
const FROST_SCALE = .5; // frost canvases render at half resolution; it is soft anyway
const FROST_HINT_KEY = "cinephine:xmas-frost-hint";
const TAU = Math.PI * 2;

// Deterministic flakes keep the scene stable across renders. Far snow is two tiled layers in CSS.
const FLAKES = Array.from({ length: 16 }, (_, i) => ({
  left: `${(i * 37 + 11) % 100}%`,
  size: `${3 + (i % 3)}px`,
  duration: `${13 + (i % 6) * 1.6}s`,
  delay: `${-((i * 5.3) % 20)}s`,
  drift: `${(i % 2 ? 1 : -1) * (18 + i * 3)}px`,
}));
const BOKEH = Array.from({ length: 5 }, (_, i) => ({
  left: `${(i * 23 + 7) % 100}%`,
  size: `${10 + (i % 3) * 4}px`,
  duration: `${9 + i * 1.3}s`,
  delay: `${-(i * 3.1)}s`,
  drift: `${(i % 2 ? 1 : -1) * (30 + i * 8)}px`,
}));

function useFestiveFont() {
  useEffect(() => {
    if (document.getElementById("xmas-font")) return;
    const link = Object.assign(document.createElement("link"), { id: "xmas-font", rel: "stylesheet", href: FONT_HREF });
    document.head.appendChild(link);
  }, []);
}

// String lights sagging under the header; bulbs sit on each sag at t = .2 / .5 / .8.
const garland = (width, span, dip) => {
  let d = "M0 2";
  const bulbs = [];
  for (let x = 0; x < width + span; x += span) {
    d += ` Q${x + span / 2} ${2 + dip * 2} ${x + span} 2`;
    for (const t of [.2, .5, .8]) {
      bulbs.push({
        x: Math.round(x + span * t),
        y: +(2 + dip * 4 * t * (1 - t)).toFixed(1),
        rot: Math.round(Math.atan((dip * 4 * (1 - 2 * t)) / span) * 180 / Math.PI),
      });
    }
  }
  return { d, bulbs };
};

function StringLights() {
  const [width, setWidth] = useState(() => window.innerWidth);
  const rootRef = useRef(null);
  const timers = useRef([]);

  useEffect(() => {
    let frame = null;
    const onResize = () => {
      if (frame === null) frame = requestAnimationFrame(() => { frame = null; setWidth(window.innerWidth); });
    };
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      if (frame !== null) cancelAnimationFrame(frame);
      timers.current.forEach(clearTimeout);
    };
  }, []);

  const narrow = width < 640;
  const { d, bulbs } = useMemo(() => garland(width, narrow ? 90 : 120, narrow ? 12 : 16), [width, narrow]);

  // Click a bulb: a flash ripples out along the wire (WAAPI on each bulb, no layout reads).
  const chase = (from) => {
    playChime();
    timers.current.forEach(clearTimeout);
    const glass = rootRef.current?.querySelectorAll(".xm-bulb i") || [];
    timers.current = [...glass].map((node, i) => setTimeout(() => node.animate?.(
      [{ transform: "scale(1.7)", opacity: 1 }, { transform: "scale(1)", opacity: .75 }],
      { duration: 520, easing: "ease-out" },
    ), Math.abs(i - from) * 32));
  };

  return (
    <div ref={rootRef} className="xm-lights">
      <svg width={width} height="40" aria-hidden="true"><path d={d} /></svg>
      {bulbs.map((bulb, i) => (
        <span
          key={`${bulb.x}-${i}`}
          className="xm-bulb"
          style={{
            left: bulb.x,
            top: bulb.y,
            transform: `rotate(${bulb.rot}deg)`,
            "--c": BULB_COLORS[i % 4],
            "--t": `${1.4 + (i % 5) * .35}s`,
            "--d": `${-((i * .37) % 3).toFixed(2)}s`,
          }}
          onClick={() => chase(i)}
        >
          <i />
        </span>
      ))}
    </div>
  );
}

function Snowfall() {
  return (
    <div className="xm-snow">
      <i className="xm-snow-far" />
      <i className="xm-snow-far xm-snow-far--2" />
      {FLAKES.map((flake, i) => (
        <i key={i} className="xm-flake" style={{ left: flake.left, width: flake.size, height: flake.size, "--dur": flake.duration, "--delay": flake.delay, "--drift": flake.drift }} />
      ))}
      {BOKEH.map((flake, i) => (
        <i key={`b${i}`} className="xm-flake xm-flake--near" style={{ left: flake.left, width: flake.size, height: flake.size, "--dur": flake.duration, "--delay": flake.delay, "--drift": flake.drift }} />
      ))}
    </div>
  );
}

// Frost texture: haze thicker toward the edges, thinner behind the banner text, specks and fern crystals.
const frostTexture = (w, h, strength) => {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d");
  if (!g) return canvas;
  const haze = g.createRadialGradient(w * .62, h * .42, Math.min(w, h) * .12, w * .62, h * .42, Math.max(w, h) * .72);
  haze.addColorStop(0, `rgba(206,224,252,${.15 * strength})`);
  haze.addColorStop(.55, `rgba(214,230,255,${.32 * strength})`);
  haze.addColorStop(1, `rgba(230,240,255,${.66 * strength})`);
  g.fillStyle = haze;
  g.fillRect(0, 0, w, h);
  // Keep the title and buttons readable: thin the frost behind them.
  g.globalCompositeOperation = "destination-out";
  g.setTransform(w * .3, 0, 0, h * .36, w * .24, h * .64);
  const clear = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  clear.addColorStop(0, "rgba(0,0,0,.6)");
  clear.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = clear;
  g.beginPath();
  g.arc(0, 0, 1, 0, TAU);
  g.fill();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = "source-over";
  for (let i = 0, n = (w * h) / 90; i < n; i++) {
    g.fillStyle = `rgba(255,255,255,${Math.random() * .4 * strength})`;
    g.fillRect(Math.random() * w, Math.random() * h, 1, 1);
  }
  // Feathery fronds creeping in from the edges, denser at the corners: a wandering stem with alternating shoots.
  g.strokeStyle = `rgba(255,255,255,${.3 * strength})`;
  g.lineCap = "round";
  const frond = (x, y, angle, len, depth) => {
    let px = x;
    let py = y;
    let a = angle;
    for (let s = 1; s <= 6; s++) {
      a += (Math.random() - .5) * .3;
      const nx = px + Math.cos(a) * len / 6;
      const ny = py + Math.sin(a) * len / 6;
      g.lineWidth = Math.max(.3, (1 - s / 7) * (depth + 1) * .32);
      g.beginPath();
      g.moveTo(px, py);
      g.lineTo(nx, ny);
      g.stroke();
      if (depth > 0) frond(nx, ny, a + (s % 2 ? 1 : -1) * (.85 + Math.random() * .35), len * (.42 - s * .035), depth - 1);
      px = nx;
      py = ny;
    }
  };
  const reach = Math.min(1, w / 640);
  for (let i = 0; i < 26; i++) {
    const edge = i % 4;
    const corner = Math.random() < .6;
    const t = corner ? (Math.random() < .5 ? Math.random() * .16 : 1 - Math.random() * .16) : Math.random();
    const [x, y, angle] = [[t * w, 0, Math.PI / 2], [w, t * h, Math.PI], [t * w, h, -Math.PI / 2], [0, t * h, 0]][edge];
    frond(x, y, angle + (Math.random() - .5) * 1.1, (36 + Math.random() * (corner ? 70 : 40)) * reach, 2);
  }
  return canvas;
};

// Frosted window over the home banner: the mouse wipes the glass, fog creeps back, a few drops run down.
// The banner renders an empty `.christmas-frost` slot; a CSS animation on it announces each insert (animationstart).
function FrostWindow() {
  useEffect(() => {
    const mask = document.createElement("canvas");
    const m = mask.getContext("2d");
    if (!m) return undefined;
    const finePointer = window.matchMedia("(any-pointer: fine)");
    const resizer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => build());
    const drips = [];
    let slot = null;
    let canvas = null;
    let g = null;
    let tex = null;
    let hint = null;
    let w = 0;
    let h = 0;
    let frame = null;
    let pending = null;
    let point = null;
    let last = null;
    let lastWipe = 0;
    let ticks = 0;

    const render = () => {
      g.globalCompositeOperation = "source-over";
      g.clearRect(0, 0, w, h);
      g.drawImage(tex, 0, 0);
      g.globalCompositeOperation = "destination-out";
      g.drawImage(mask, 0, 0);
    };
    function build() {
      if (!slot?.isConnected || !g) return;
      const rect = slot.getBoundingClientRect();
      const nw = Math.max(1, Math.round(rect.width * FROST_SCALE));
      const nh = Math.max(1, Math.round(rect.height * FROST_SCALE));
      if (nw === w && nh === h && tex) return;
      w = canvas.width = mask.width = nw;
      h = canvas.height = mask.height = nh;
      tex = frostTexture(w, h, finePointer.matches ? 1 : .6);
      render();
    }
    const attach = (node) => {
      if (!node || node === slot) return;
      resizer?.disconnect();
      slot = node;
      canvas = Object.assign(document.createElement("canvas"), { className: "xm-frost-canvas" });
      slot.replaceChildren(canvas);
      g = canvas.getContext("2d");
      w = h = 0;
      tex = null;
      if (!g) return;
      resizer?.observe(slot);
      build();
      let seen = false;
      try {
        seen = localStorage.getItem(FROST_HINT_KEY) === "1";
      } catch {
        // ponytail: storage blocked -> the hint just shows again next visit.
      }
      if (finePointer.matches && !seen) {
        hint = Object.assign(document.createElement("span"), { className: "xm-frost-hint", textContent: "Rê chuột để lau lớp kính sương" });
        slot.appendChild(hint);
      }
    };
    const dab = (x, y, r) => {
      const brush = m.createRadialGradient(x, y, 0, x, y, r);
      brush.addColorStop(0, "rgba(0,0,0,1)");
      brush.addColorStop(.55, "rgba(0,0,0,.85)");
      brush.addColorStop(1, "rgba(0,0,0,0)");
      m.fillStyle = brush;
      m.beginPath();
      m.arc(x, y, r, 0, TAU);
      m.fill();
      if (drips.length < 6 && Math.random() < .035) drips.push({ x, y: y + r * .5, len: 0, max: 18 + Math.random() * 40, speed: .5 + Math.random() * .6, r: 1.1 + Math.random() * .5 });
    };
    const tick = (now) => {
      frame = null;
      if (!slot?.isConnected || !g) return;
      // Fog creeps back in steps of 4.5% every 3rd frame: a smaller step rounds to zero on an 8-bit mask
      // and leaves a faint clear patch that only snaps back when the loop stops.
      if (++ticks % 3 === 0) {
        m.globalCompositeOperation = "destination-out";
        m.fillStyle = "rgba(0,0,0,.045)";
        m.fillRect(0, 0, w, h);
      }
      m.globalCompositeOperation = "source-over";
      m.fillStyle = "rgba(0,0,0,.9)";
      for (let i = drips.length - 1; i >= 0; i--) {
        const drop = drips[i];
        m.beginPath();
        m.arc(drop.x + Math.sin(drop.len * .15) * .6, drop.y + drop.len, drop.r, 0, TAU);
        m.fill();
        drop.len += drop.speed;
        if (drop.len > drop.max) drips.splice(i, 1);
      }
      render();
      if (now - lastWipe < 4500 || drips.length) frame = requestAnimationFrame(tick);
      else {
        m.clearRect(0, 0, w, h);
        render();
      }
    };
    // One rect read per frame, however fast pointermove fires.
    const wipe = () => {
      pending = null;
      if (!slot?.isConnected || !g || !tex) return;
      const rect = slot.getBoundingClientRect();
      const p = { x: (point.x - rect.left) * FROST_SCALE, y: (point.y - rect.top) * FROST_SCALE };
      if (p.x < 0 || p.y < 0 || p.x > w || p.y > h) {
        last = null;
        return;
      }
      const from = last && performance.now() - lastWipe < 120 ? last : p;
      const steps = Math.max(1, Math.ceil(Math.hypot(p.x - from.x, p.y - from.y) / 7));
      const r = Math.max(22, Math.min(36, w / 26));
      m.globalCompositeOperation = "source-over";
      for (let i = 1; i <= steps; i++) dab(from.x + (p.x - from.x) * i / steps, from.y + (p.y - from.y) * i / steps, r);
      last = p;
      lastWipe = performance.now();
      if (hint) {
        hint.classList.add("is-gone");
        hint = null;
        try {
          localStorage.setItem(FROST_HINT_KEY, "1");
        } catch {
          // ponytail: see attach.
        }
      }
      if (frame === null) frame = requestAnimationFrame(tick);
    };
    const onMove = (event) => {
      if (event.pointerType === "touch" || !slot?.isConnected) return;
      point = { x: event.clientX, y: event.clientY };
      if (pending === null) pending = requestAnimationFrame(wipe);
    };
    const onInsert = (event) => {
      if (event.animationName === "xm-frost-ready") attach(event.target);
    };

    attach(document.querySelector(".christmas-frost"));
    document.addEventListener("animationstart", onInsert);
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      document.removeEventListener("animationstart", onInsert);
      window.removeEventListener("pointermove", onMove);
      resizer?.disconnect();
      if (frame !== null) cancelAnimationFrame(frame);
      if (pending !== null) cancelAnimationFrame(pending);
      if (slot?.isConnected) slot.replaceChildren();
    };
  }, []);
  return null;
}

export default function ChristmasDecorations() {
  const { pathname } = useLocation();
  const watching = pathname.startsWith("/watch/");
  const { user } = useAuth();
  useFestiveFont();
  return (
    <>
      <div className="xm-scene" aria-hidden="true">
        <ChristmasCursorTrail />
        <StringLights />
        <Snowfall />
      </div>
      <ChristmasSound watching={watching} />
      {!watching && (
        <>
          <FrostWindow />
          <ChristmasNightscape />
          {/* Remount on account switch so a late response never shows the previous user's doors. */}
          {!pathname.startsWith("/account") && <ChristmasAdvent key={user?._id || user?.id || "guest"} />}
        </>
      )}
    </>
  );
}
