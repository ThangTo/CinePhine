/**
 * Cursor Effect: Goat — Dê Vàng Đinh Mùi
 *
 * A little golden goat trots after the cursor, leaving golden hoofprints. A click makes it jump and drop
 * coins; left alone it grazes, then falls asleep. Keepsake of Tết 2027 (unlockType "event").
 * On the page the goat has a small canvas of its own that is only moved, so a resting goat never
 * redraws the full-window canvas; in the shop's cards it is drawn straight into the card.
 */

import { registerCursorEffect } from "contexts/CursorEffectContext";
import { drawSprite, rand } from "./christmas";
import { drawGoat } from "./goatArt";
import { coinSprite } from "./tet";

export const GOAT_EFFECT_ID = "de-vang";

const SIZE = 0.54; // drawing units -> pixels: about 54px tall
const BOX = { width: 96, height: 110, footX: 48, footY: 84 };
const BEHIND = 50; // keeps this far beside the cursor, so it covers neither the pointer nor the target
const BELOW = 40;
const EDGE = 38; // half its body, so the window's edge never cuts it
const START_PX = 46; // the cursor may wander this much before the goat gets up
const MAX_SPEED = 15;
const STRIDE = 0.13; // radians of leg swing per pixel
const JUMP_MS = 620;
const JUMP_HEIGHT = 46;
const GRAZE_AFTER = 2500;
const SLEEP_AFTER = 11000;
const PRINT_EVERY = 30;
const PRINT_MS = 1100;
const COIN_MS = 900;

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export const newGoat = (x, y, now) => ({ x, y, dir: 1, speed: 0, run: 0, phase: 0, sleep: 0, moving: false, jumpAt: -Infinity, activeAt: now });

/** The goat one frame later; `f` is the frame's length in 60ths of a second. */
export const stepGoat = (goat, mouse, bounds, now, f) => {
  const side = Math.abs(mouse.x - goat.x) > 12 ? Math.sign(mouse.x - goat.x) : goat.dir;
  const fits = side > 0 ? mouse.x - BEHIND > EDGE : mouse.x + BEHIND < bounds.width - EDGE;
  const targetX = clamp(mouse.x - (fits ? side : -side) * BEHIND, EDGE, bounds.width - EDGE);
  const targetY = clamp(mouse.y + BELOW, 62, bounds.height - 4);
  const dx = targetX - goat.x;
  const dy = targetY - goat.y;
  const distance = Math.hypot(dx, dy);
  const moving = distance > (goat.moving ? 3 : START_PX);
  const wanted = moving ? Math.min(MAX_SPEED, 1.2 + distance * 0.07) : 0;
  const speed = goat.speed + (wanted - goat.speed) * Math.min(1, 0.22 * f);
  const travel = moving ? Math.min(distance, speed * f) : 0;
  const activeAt = moving || now - goat.jumpAt < JUMP_MS ? now : goat.activeAt;
  const idle = now - activeAt;
  const ease = (from, to, rate) => from + (to - from) * Math.min(1, rate * f);
  return {
    ...goat,
    x: goat.x + (distance ? (dx / distance) * travel : 0),
    y: goat.y + (distance ? (dy / distance) * travel : 0),
    dir: moving && Math.abs(dx) > 6 ? Math.sign(dx) : !moving && Math.abs(mouse.x - goat.x) > 12 ? Math.sign(mouse.x - goat.x) : goat.dir,
    moving,
    speed,
    travel,
    run: ease(goat.run, clamp(speed / 5, 0, 1), 0.25),
    phase: goat.phase + travel * STRIDE,
    sleep: ease(goat.sleep, idle > SLEEP_AFTER ? 1 : 0, idle > SLEEP_AFTER ? 0.06 : 0.3),
    activeAt,
    idle,
  };
};

const poseOf = (goat, now) => {
  const t = (now - goat.jumpAt) / JUMP_MS;
  const grazing = goat.idle > GRAZE_AFTER && goat.idle < SLEEP_AFTER;
  return {
    run: goat.run,
    phase: goat.phase,
    sleep: goat.sleep,
    lift: t < 1 ? 4 * t * (1 - t) * JUMP_HEIGHT : 0,
    blink: now % 3700 < 130 ? 1 : 0,
    chew: grazing ? 1.5 + Math.sin(now / 110) * 1.5 : 0,
    grazing,
    time: now,
  };
};

const paintGoat = (g, goat, now) => {
  g.scale(goat.dir * SIZE, SIZE);
  drawGoat(g, poseOf(goat, now));
};

// The goat's own canvas, sharp on dense screens.
const makePet = () => {
  const pet = document.createElement("canvas");
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  pet.width = BOX.width * ratio;
  pet.height = BOX.height * ratio;
  pet.setAttribute("aria-hidden", "true");
  pet.style.cssText = `position:fixed;left:0;top:0;width:${BOX.width}px;height:${BOX.height}px;pointer-events:none;z-index:99998;will-change:transform`;
  document.body.appendChild(pet);
  return {
    draw: (goat, now) => {
      const g = pet.getContext("2d");
      g.setTransform(ratio, 0, 0, ratio, 0, 0);
      g.clearRect(0, 0, BOX.width, BOX.height);
      g.translate(BOX.footX, BOX.footY);
      paintGoat(g, goat, now);
      pet.style.transform = `translate(${goat.x - BOX.footX}px, ${goat.y - BOX.footY}px)`;
    },
    show: (visible) => { pet.style.visibility = visible ? "visible" : "hidden"; },
    remove: () => pet.remove(),
  };
};

export const GoatEffectFactory = (ctx) => {
  const { canvas, mouseRef, needsEmitRef } = ctx;
  const inCard = Boolean(ctx.scale);
  // No pointer, nothing to follow.
  if (!inCard && !window.matchMedia("(any-pointer: fine)").matches) return () => {};

  const pet = inCard ? null : makePet();
  let goat = null;
  let trail = []; // hoofprints and coins
  let printAt = 0;
  let last = 0;
  let painted = false;

  const onDown = (event) => {
    if (!goat) return;
    const box = canvas.getBoundingClientRect();
    if (event.clientX < box.left || event.clientY < box.top || event.clientX > box.left + box.width || event.clientY > box.top + box.height) return;
    const now = performance.now();
    goat = { ...goat, jumpAt: now, activeAt: now };
    const coins = Array.from({ length: 5 }, (_, i) => ({
      coin: true, x: goat.x, y: goat.y - 30, vx: (i - 2) * 0.9 + rand(-0.3, 0.3), vy: rand(-4.4, -3), spin: rand(0, 6), born: now, life: COIN_MS,
    }));
    trail = [...trail, ...coins];
  };

  const drawTrail = (g, now, f) => {
    trail = trail.filter((p) => now - p.born < p.life);
    trail.forEach((p) => {
      const t = (now - p.born) / p.life;
      g.save();
      g.globalAlpha = p.coin ? Math.min(1, (1 - t) * 3) : (1 - t) * 0.8;
      if (p.coin) {
        p.vy += 0.2 * f;
        p.x += p.vx * f;
        p.y += p.vy * f;
        g.translate(p.x, p.y);
        g.scale(0.25 + 0.75 * Math.abs(Math.cos(p.spin + t * 9)), 1);
        drawSprite(g, coinSprite(), 8);
      } else {
        g.fillStyle = "#ffcf4d";
        [-2.2, 2.2].forEach((y) => { g.beginPath(); g.ellipse(p.x, p.y + y * 0.8, 3.4, 1.5, p.dir * 0.2 * Math.sign(y), 0, Math.PI * 2); g.fill(); });
      }
      g.restore();
    });
  };

  const animate = () => {
    if (!canvas) return;
    const now = performance.now();
    const f = Math.min(3, (now - last) / 16.7);
    last = now;
    const watching = !inCard && window.location.pathname.startsWith("/watch/");
    pet?.show(Boolean(goat) && !watching);
    if (watching && !trail.length && !painted) return;
    if (needsEmitRef.current) {
      needsEmitRef.current = false;
      // It runs in from the nearer edge the first time the mouse moves.
      if (!goat) goat = newGoat(mouseRef.current.x < canvas.width / 2 ? -50 : canvas.width + 50, mouseRef.current.y + BELOW, now);
    }
    if (!goat) return;

    goat = stepGoat(goat, mouseRef.current, canvas, now, f);
    printAt += goat.travel;
    if (printAt > PRINT_EVERY && !watching) {
      printAt = 0;
      trail = [...trail, { x: goat.x - goat.dir * 12, y: goat.y, dir: goat.dir, born: now, life: PRINT_MS }];
    }

    const g = canvas.getContext("2d");
    // Nothing on the ground: leave the big canvas untouched (any draw call re-uploads the whole layer).
    if (inCard || trail.length || painted) {
      painted = trail.length > 0;
      g.clearRect(0, 0, canvas.width, canvas.height);
      drawTrail(g, now, f);
    }
    if (pet) {
      if (!watching) pet.draw(goat, now);
      return;
    }
    g.save();
    g.translate(goat.x, goat.y);
    paintGoat(g, goat, now);
    g.restore();
  };

  window.addEventListener("pointerdown", onDown);
  ctx.registerAnimation(animate);
  return () => {
    window.removeEventListener("pointerdown", onDown);
    pet?.remove();
    trail = [];
    goat = null;
  };
};

registerCursorEffect(GOAT_EFFECT_ID, GoatEffectFactory);
