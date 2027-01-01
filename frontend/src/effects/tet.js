/**
 * Cursor Effect: Tet — Lộc Xuân
 *
 * Golden apricot petals flutter behind the cursor; every so often a blossom, a lucky coin or a red
 * envelope pops out, and a click sets off a small firework.
 * Reward for seven days of lucky rain (unlockType "event"). Sprites are drawn once, as in christmas.js.
 */

import { registerCursorEffect } from "contexts/CursorEffectContext";
import { drawGlow, drawSprite, pick, radial, rand, roundRect, sprite } from "./christmas";

export const TET_EFFECT_ID = "loc-xuan";

const TAU = Math.PI * 2;
const DUST = ["#ffe9a8", "#ffd24a", "#ffb13b"];
const SPARKS = ["#ffd24a", "#ff5a4f", "#ff9fb8", "#fff3c4"];
const PETAL_EVERY = 3; // 1 of every N emit steps is a petal
const TREASURE_EVERY_PX = 130;
const JUMP_PX = 200; // mouseRef starts at 0,0 -> the first move looks like a huge jump
const BURST = 22;
const MAX_PARTICLES = 500;

// ---------- Sprites ----------

// One notched petal pointing up from the origin.
const petalPath = (g, r) => {
  g.beginPath();
  g.moveTo(0, 0);
  g.bezierCurveTo(-r * 0.75, -r * 0.3, -r * 0.6, -r, -r * 0.14, -r * 0.96);
  g.quadraticCurveTo(0, -r * 0.84, r * 0.14, -r * 0.96);
  g.bezierCurveTo(r * 0.6, -r, r * 0.75, -r * 0.3, 0, 0);
};

const petalSprite = () =>
  sprite("tet-petal", 64, (g, r) => {
    g.translate(0, r * 0.5);
    const grad = g.createRadialGradient(0, 0, 0, 0, 0, r);
    grad.addColorStop(0, "#f59a1b");
    grad.addColorStop(0.45, "#ffcb33");
    grad.addColorStop(1, "#fff0a6");
    g.fillStyle = grad;
    petalPath(g, r);
    g.fill();
  });

const blossomSprite = () =>
  sprite("tet-blossom", 96, (g, r) => {
    radial(g, r, [[0, "#ffd24a55"], [1, "#ffd24a00"]]);
    for (let i = 0; i < 5; i++) {
      g.save();
      g.rotate((TAU / 5) * i);
      g.fillStyle = i % 2 ? "#ffd84f" : "#ffcb33";
      petalPath(g, r * 0.82);
      g.fill();
      g.restore();
    }
    g.fillStyle = "#e0641e";
    for (let i = 0; i < 8; i++) {
      g.beginPath();
      g.arc(Math.cos((TAU / 8) * i) * r * 0.24, Math.sin((TAU / 8) * i) * r * 0.24, r * 0.045, 0, TAU);
      g.fill();
    }
    g.beginPath();
    g.arc(0, 0, r * 0.13, 0, TAU);
    g.fill();
  });

export const coinSprite = () =>
  sprite("tet-coin", 64, (g, r) => {
    const disc = (radius, color) => {
      g.fillStyle = color;
      g.beginPath();
      g.arc(0, 0, radius, 0, TAU);
      g.fill();
    };
    disc(r * 0.86, "#c9820f");
    disc(r * 0.78, "#ffd85c");
    disc(r * 0.62, "#f2ad25");
    g.fillStyle = "#7a4306";
    g.fillRect(-r * 0.19, -r * 0.19, r * 0.38, r * 0.38);
    g.strokeStyle = "#fff6cf";
    g.lineWidth = 2.5;
    g.lineCap = "round";
    g.beginPath();
    g.arc(0, 0, r * 0.7, Math.PI * 1.05, Math.PI * 1.45);
    g.stroke();
  });

const envelopeSprite = () =>
  sprite("tet-envelope", 64, (g, r) => {
    const w = r * 1.16;
    const h = r * 1.66;
    g.lineWidth = 2;
    g.strokeStyle = "#ffcf5a";
    g.fillStyle = "#e8242f";
    roundRect(g, -w / 2, -h / 2, w, h, 4);
    g.fill();
    g.stroke();
    g.fillStyle = "#ff5650";
    g.beginPath();
    g.moveTo(-w / 2 + 1, -h / 2 + 2);
    g.quadraticCurveTo(0, h * 0.2, w / 2 - 1, -h / 2 + 2);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = "#ffd85c";
    g.beginPath();
    g.arc(0, r * 0.14, r * 0.26, 0, TAU);
    g.fill();
  });

// ---------- Particles ----------

const makeDust = (x, y, now, s) => ({
  glow: pick(DUST), x: x + rand(-5, 5) * s, y: y + rand(-5, 5) * s,
  vx: rand(-0.15, 0.15) * s, vy: rand(0.1, 0.5) * s, g: 0,
  size: rand(4, 8) * s, sway: rand(0, TAU), born: now, life: rand(700, 1200),
});

const makePetal = (x, y, now, s) => ({
  img: petalSprite, flutter: rand(0, TAU), x: x + rand(-8, 8) * s, y: y + rand(-6, 6) * s,
  vx: rand(-0.35, 0.35) * s, vy: rand(0.5, 1) * s, g: 0,
  size: rand(10, 15) * s, angle: rand(0, TAU), spin: rand(-0.03, 0.03), sway: rand(0, TAU), born: now, life: rand(1500, 2200),
});

const makeTreasure = (x, y, now, s) => {
  const img = pick([blossomSprite, coinSprite, envelopeSprite]);
  return {
    img, flutter: img === coinSprite ? 0 : undefined, x, y,
    vx: rand(-0.8, 0.8) * s, vy: rand(-2.6, -1.8) * s, g: 0.08 * s,
    size: rand(15, 19) * s, angle: rand(-0.3, 0.3), spin: rand(-0.04, 0.04), born: now, life: 1400,
  };
};

const makeBurst = (x, y, now, s) =>
  Array.from({ length: BURST }, (_, i) => {
    const angle = (TAU / BURST) * i + rand(-0.1, 0.1);
    const speed = (i % 2 ? rand(1.8, 2.6) : rand(3.4, 4.4)) * s;
    return {
      glow: pick(SPARKS), x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, g: 0.045 * s, drag: 0.965,
      size: rand(8, 12) * s, sway: 0, born: now, life: rand(650, 950),
    };
  });

const step = (p, age) => {
  p.vx *= p.drag || 1;
  p.vy = p.vy * (p.drag || 1) + p.g;
  p.x += p.vx + (p.sway ? Math.sin(p.sway + age / 320) * 0.4 : 0);
  p.y += p.vy;
  if (p.spin) p.angle += p.spin;
};

const draw = (g, p, prog, age) => {
  if (p.glow) {
    g.globalAlpha = 1 - prog;
    return drawGlow(g, p.glow, p.x, p.y, p.size);
  }
  g.globalAlpha = prog < 0.1 ? prog / 0.1 : prog > 0.6 ? (1 - prog) / 0.4 : 1;
  g.translate(p.x, p.y);
  g.rotate(p.angle);
  // Turning in the air: squeeze the sprite sideways, never quite to a line.
  if (p.flutter !== undefined) g.scale(0.3 + 0.7 * Math.abs(Math.cos(p.flutter + age / 260)), 1);
  return drawSprite(g, p.img(), p.size * Math.min(1, 0.4 + prog * 5));
};

export const TetEffectFactory = (ctx) => {
  let particles = [];
  const { canvas, mouseRef, needsEmitRef } = ctx;
  const s = ctx.scale || 1;
  let travel = 0;
  let emits = 0;
  let painted = false;

  const add = (...list) => { particles = [...particles, ...list].slice(-MAX_PARTICLES); };

  const emit = (now) => {
    const m = mouseRef.current;
    const dx = m.x - m.px;
    const dy = m.y - m.py;
    const dist = Math.hypot(dx, dy);
    m.px = m.x;
    m.py = m.y;
    if (dist > JUMP_PX * s) {
      add(makeDust(m.x, m.y, now, s));
      return;
    }
    const steps = Math.max(1, Math.min(Math.ceil(dist / (12 * s)), 5));
    for (let i = 1; i <= steps; i++) {
      const t = 1 - i / steps;
      const x = m.x - dx * t;
      const y = m.y - dy * t;
      add(makeDust(x, y, now, s));
      if (++emits % PETAL_EVERY === 0) add(makePetal(x, y, now, s));
    }
    travel += dist;
    if (travel >= TREASURE_EVERY_PX * s) {
      travel = 0;
      add(makeTreasure(m.x, m.y, now, s));
    }
  };

  // The shop draws this effect inside a card too, so only clicks on this canvas count.
  const onClick = (event) => {
    const box = canvas.getBoundingClientRect();
    const x = event.clientX - box.left;
    const y = event.clientY - box.top;
    if (x < 0 || y < 0 || x > box.width || y > box.height) return;
    add(...makeBurst((x * canvas.width) / box.width, (y * canvas.height) / box.height, performance.now(), s));
  };

  const animate = () => {
    if (!canvas) return;
    const now = performance.now();
    if (needsEmitRef.current) {
      needsEmitRef.current = false;
      emit(now);
    }
    // Idle: leave the blank canvas untouched (any draw call re-uploads the full-viewport layer).
    if (!particles.length && !painted) return;
    painted = particles.length > 0;

    const g = canvas.getContext("2d");
    g.clearRect(0, 0, canvas.width, canvas.height);
    particles = particles.filter((p) => now - p.born < p.life);
    particles.forEach((p) => {
      const age = now - p.born;
      step(p, age);
      g.save();
      draw(g, p, age / p.life, age);
      g.restore();
    });
  };

  window.addEventListener("pointerdown", onClick);
  ctx.registerAnimation(animate);
  return () => {
    window.removeEventListener("pointerdown", onClick);
    particles = [];
  };
};

registerCursorEffect(TET_EFFECT_ID, TetEffectFactory);
