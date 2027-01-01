/**
 * Cursor Effect: Christmas — Tuyết Lấp Lánh
 *
 * Tuyết rơi lấp lánh theo con trỏ: hạt tuyết ánh băng, bông tuyết pha lê, sao vàng
 * nhấp nháy; cứ đi một quãng lại có hộp quà, cây kẹo hoặc nhành ô rô nảy ra.
 * Phần thưởng của Lịch Mùa Vọng (unlockType "event").
 * Mọi sprite vẽ sẵn một lần (offscreen canvas) -> mỗi hạt chỉ là một drawImage.
 */

import { registerCursorEffect } from "contexts/CursorEffectContext";

const GLINT_COLORS = ["#ffffff", "#dff1ff", "#a9d8ff"];
const GIFT_EVERY_PX = 110;
const FLAKE_EVERY = 4; // 1 of every N emit steps is a crystal flake
const JUMP_PX = 200; // mouseRef starts at 0,0 -> the first move looks like a huge jump
const MAX_PARTICLES = 500;
const TAU = Math.PI * 2;

export const rand = (min, max) => min + Math.random() * (max - min);
export const pick = (list) => list[Math.floor(Math.random() * list.length)];

// ---------- Sprites (built lazily, cached) ----------

const sprites = new Map();
export const sprite = (key, size, paint) => {
  if (!sprites.has(key)) {
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const g = c.getContext("2d");
    g.translate(size / 2, size / 2);
    paint(g, size / 2);
    sprites.set(key, c);
  }
  return sprites.get(key);
};

export const radial = (g, r, stops) => {
  const grad = g.createRadialGradient(0, 0, 0, 0, 0, r);
  stops.forEach(([at, color]) => grad.addColorStop(at, color));
  g.fillStyle = grad;
  g.fillRect(-r, -r, r * 2, r * 2);
};

const glowSprite = (color) =>
  sprite(`glow${color}`, 64, (g, r) =>
    radial(g, r, [[0.2, color], [0.4, `${color}55`], [1, `${color}00`]])
  );

export const drawGlow = (g, color, x, y, r) => g.drawImage(glowSprite(color), x - r, y - r, r * 2, r * 2);

const strokeLine = (g, x1, y1, x2, y2) => {
  g.beginPath();
  g.moveTo(x1, y1);
  g.lineTo(x2, y2);
  g.stroke();
};

// Six arms; each arm is drawn once pointing up and rotated, so branches stay symmetric.
const armsEach = (g, fn) => {
  for (let i = 0; i < 6; i++) {
    g.save();
    g.rotate((TAU / 6) * i);
    fn();
    g.restore();
  }
};

// Design A: dendrite with two pairs of side branches. Design B: plate with ring + forked arms + tip dots.
const flakePass = (g, R, design, width, color) => {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineCap = "round";
  if (design === 0) {
    armsEach(g, () => {
      strokeLine(g, 0, 0, 0, -R);
      [[0.42, 0.3], [0.68, 0.2]].forEach(([at, len]) => {
        const y = -R * at;
        strokeLine(g, 0, y, R * len * 0.87, y - R * len * 0.5);
        strokeLine(g, 0, y, -R * len * 0.87, y - R * len * 0.5);
      });
      strokeLine(g, 0, -R, R * 0.1, -R * 0.88);
      strokeLine(g, 0, -R, -R * 0.1, -R * 0.88);
    });
  } else {
    g.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (TAU / 6) * i;
      g[i ? "lineTo" : "moveTo"](Math.sin(a) * R * 0.34, -Math.cos(a) * R * 0.34);
    }
    g.closePath();
    g.stroke();
    armsEach(g, () => {
      strokeLine(g, 0, 0, 0, -R * 0.8);
      strokeLine(g, 0, -R * 0.52, R * 0.26, -R * 0.78);
      strokeLine(g, 0, -R * 0.52, -R * 0.26, -R * 0.78);
      g.fillStyle = color;
      g.beginPath();
      g.arc(0, -R * 0.9, R * 0.1, 0, TAU);
      g.fill();
    });
  }
};

const flakeSprite = (design) =>
  sprite(`flake${design}`, 96, (g, r) => {
    radial(g, r, [[0, "#a9d8ff55"], [0.5, "#a9d8ff22"], [1, "#a9d8ff00"]]); // soft ice halo
    const R = r * 0.84;
    flakePass(g, R, design, 5, "#a9d8ff55"); // wide faint stroke = glow
    flakePass(g, R, design, 2.2, "#ffffff");
    g.fillStyle = "#ffffff";
    g.beginPath();
    g.arc(0, 0, R * 0.09, 0, TAU);
    g.fill();
  });

const starPath = (g, R, pinch) => {
  g.beginPath();
  g.moveTo(0, -R);
  g.quadraticCurveTo(R * pinch, -R * pinch, R, 0);
  g.quadraticCurveTo(R * pinch, R * pinch, 0, R);
  g.quadraticCurveTo(-R * pinch, R * pinch, -R, 0);
  g.quadraticCurveTo(-R * pinch, -R * pinch, 0, -R);
  g.closePath();
};

const twinkleSprite = () =>
  sprite("twinkle", 64, (g, r) => {
    radial(g, r, [[0.1, "#f6c86acc"], [0.35, "#f6c86a44"], [1, "#f6c86a00"]]);
    g.fillStyle = "#f6c86a";
    starPath(g, r * 0.9, 0.12);
    g.fill();
    g.fillStyle = "#fff4cf";
    starPath(g, r * 0.5, 0.15);
    g.fill();
  });

export const roundRect = (g, x, y, w, h, rad) => {
  g.beginPath();
  g.moveTo(x + rad, y);
  g.arcTo(x + w, y, x + w, y + h, rad);
  g.arcTo(x + w, y + h, x, y + h, rad);
  g.arcTo(x, y + h, x, y, rad);
  g.arcTo(x, y, x + w, y, rad);
  g.closePath();
};

// Gift box in a 2r x 2r sprite: body, lid, ribbon cross, two-loop bow.
const giftSprite = (key, box, boxHi, ribbon) =>
  sprite(key, 64, (g, r) => {
    const w = r * 1.3;
    const top = -r * 0.1;
    g.fillStyle = box;
    roundRect(g, -w / 2, top, w, r * 0.95, 3);
    g.fill();
    g.fillStyle = boxHi;
    roundRect(g, -w / 2 - 2, top - r * 0.22, w + 4, r * 0.34, 3);
    g.fill();
    g.fillStyle = ribbon;
    g.fillRect(-r * 0.1, top - r * 0.22, r * 0.2, r * 1.17);
    g.fillRect(-w / 2, top + r * 0.28, w, r * 0.16);
    g.beginPath(); // bow loops
    g.ellipse(-r * 0.22, top - r * 0.38, r * 0.24, r * 0.15, -0.5, 0, TAU);
    g.ellipse(r * 0.22, top - r * 0.38, r * 0.24, r * 0.15, 0.5, 0, TAU);
    g.fill();
    g.beginPath();
    g.arc(0, top - r * 0.26, r * 0.1, 0, TAU);
    g.fill();
    g.fillStyle = "#ffffff30"; // gloss
    g.fillRect(-w / 2 + 3, top + r * 0.5, r * 0.12, r * 0.35);
  });

const caneSprite = () =>
  sprite("cane", 64, (g, r) => {
    const path = () => {
      g.beginPath();
      g.moveTo(-r * 0.3, r * 0.85);
      g.lineTo(-r * 0.3, -r * 0.3);
      g.arc(0, -r * 0.3, r * 0.3, Math.PI, 0);
    };
    g.lineCap = "round";
    path();
    g.strokeStyle = "#ffffff";
    g.lineWidth = r * 0.34;
    g.stroke();
    // red stripes: dashed stroke clipped to the same path
    path();
    g.strokeStyle = "#d92d3a";
    g.setLineDash([r * 0.2, r * 0.3]);
    g.lineCap = "butt";
    g.stroke();
    g.setLineDash([]);
  });

const holly = (g, r) => {
  g.fillStyle = "#1d6b4e";
  [-1, 1].forEach((d) => {
    g.save();
    g.rotate(d * 0.9);
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(r * 0.45, -r * 0.25, r * 0.8, -r * 0.05);
    g.quadraticCurveTo(r * 0.55, r * 0.3, 0, 0);
    g.fill();
    g.restore();
  });
  g.fillStyle = "#2d8a65"; // leaf highlight
  g.beginPath();
  g.ellipse(-r * 0.4, -r * 0.1, r * 0.2, r * 0.06, -0.6, 0, TAU);
  g.fill();
  g.fillStyle = "#d92d3a";
  [[-0.14, 0.18], [0.16, 0.2], [0.01, 0.4]].forEach(([x, y]) => {
    g.beginPath();
    g.arc(r * x, r * y, r * 0.17, 0, TAU);
    g.fill();
  });
  g.fillStyle = "#ffffff99";
  g.beginPath();
  g.arc(-r * 0.19, r * 0.13, r * 0.045, 0, TAU);
  g.fill();
};
const hollySprite = () => sprite("holly", 64, holly);

const GIFT_KINDS = {
  giftRed: () => giftSprite("giftRed", "#d92d3a", "#ef4452", "#f2c464"),
  giftPine: () => giftSprite("giftPine", "#1d6b4e", "#278a65", "#d92d3a"),
  cane: caneSprite,
  holly: hollySprite,
};

// ---------- Particles ----------

const makeGlint = (x, y, now, s) => ({
  kind: "glint",
  x: x + rand(-5, 5) * s,
  y: y + rand(-5, 5) * s,
  vx: rand(-0.15, 0.15) * s,
  vy: rand(0.25, 0.7) * s,
  size: rand(0.8, 1.9) * s,
  sway: rand(0, TAU),
  born: now,
  life: rand(1200, 1800),
  color: pick(GLINT_COLORS),
});

const makeFlake = (x, y, now, s) => ({
  kind: "flake",
  design: Math.random() < 0.5 ? 0 : 1,
  x: x + rand(-8, 8) * s,
  y: y + rand(-6, 6) * s,
  vx: 0,
  vy: rand(0.35, 0.8) * s,
  size: rand(10, 16) * s, // radius on screen
  angle: rand(0, TAU),
  spin: rand(-0.02, 0.02),
  sway: rand(0, TAU),
  born: now,
  life: rand(1500, 2100),
});

const makeTwinkle = (x, y, now, s) => ({
  kind: "twinkle",
  x: x + rand(-10, 10) * s,
  y: y + rand(-10, 10) * s,
  vx: 0,
  vy: rand(-0.1, 0.2) * s,
  size: rand(5, 8) * s,
  phase: rand(0, TAU),
  born: now,
  life: rand(600, 800),
});

const makeGift = (x, y, now, s) => ({
  kind: "gift",
  sprite: pick(Object.keys(GIFT_KINDS)),
  x,
  y,
  vx: rand(-0.8, 0.8) * s,
  vy: rand(-2.6, -1.8) * s,
  size: rand(8, 11) * s,
  angle: rand(-0.3, 0.3),
  spin: rand(-0.04, 0.04),
  born: now,
  life: 1400,
});

const step = (p, age, s) => {
  p.x += p.vx;
  p.y += p.vy;
  if (p.kind === "glint") {
    p.x += Math.sin(p.sway + age / 280) * 0.25 * s;
  } else if (p.kind === "flake") {
    p.x += Math.sin(p.sway + age / 350) * 0.45 * s;
    p.angle += p.spin;
  } else if (p.kind === "gift") {
    p.vy += 0.08 * s;
    p.angle += p.spin;
  }
};

export const drawSprite = (g, img, size) => g.drawImage(img, -size, -size, size * 2, size * 2);

const draw = (g, p, prog, age) => {
  if (p.kind === "glint") {
    g.globalAlpha = (1 - prog) * (0.65 + 0.35 * Math.sin(p.sway * 3 + age / 90));
    return drawGlow(g, p.color, p.x, p.y, p.size * 4);
  }
  g.translate(p.x, p.y);
  if (p.kind === "flake") {
    g.globalAlpha = (prog < 0.1 ? prog / 0.1 : (1 - prog) / 0.9) * 0.95;
    g.rotate(p.angle);
    return drawSprite(g, flakeSprite(p.design), p.size);
  }
  if (p.kind === "twinkle") {
    g.globalAlpha = Math.sin(prog * Math.PI);
    const pulse = 0.55 + 0.45 * Math.abs(Math.sin(p.phase + age / 90));
    g.rotate(Math.PI / 12);
    return drawSprite(g, twinkleSprite(), p.size * pulse);
  }
  g.globalAlpha = prog < 0.1 ? prog / 0.1 : prog > 0.65 ? (1 - prog) / 0.35 : 1;
  g.rotate(p.angle);
  const pop = Math.min(1, 0.4 + prog * 4);
  return drawSprite(g, GIFT_KINDS[p.sprite](), p.size * pop);
};

export const ChristmasEffectFactory = (ctx) => {
  const particles = [];
  const { canvas, mouseRef, needsEmitRef } = ctx;
  const s = ctx.scale || 1;
  let travel = 0;
  let emits = 0;
  let painted = false;

  const emit = (now) => {
    const m = mouseRef.current;
    const dx = m.x - m.px;
    const dy = m.y - m.py;
    const dist = Math.hypot(dx, dy);
    m.px = m.x;
    m.py = m.y;
    if (dist > JUMP_PX * s) {
      particles.push(makeGlint(m.x, m.y, now, s));
      return;
    }
    const steps = Math.max(1, Math.min(Math.ceil(dist / (10 * s)), 5));
    for (let i = 1; i <= steps; i++) {
      const t = 1 - i / steps;
      const x = m.x - dx * t;
      const y = m.y - dy * t;
      particles.push(makeGlint(x, y, now, s));
      if (++emits % FLAKE_EVERY === 0) particles.push(makeFlake(x, y, now, s));
      if (Math.random() < 0.12) particles.push(makeTwinkle(x, y, now, s));
    }
    travel += dist;
    if (travel >= GIFT_EVERY_PX * s) {
      travel = 0;
      particles.push(makeGift(m.x, m.y, now, s));
    }
    if (particles.length > MAX_PARTICLES) particles.splice(0, particles.length - MAX_PARTICLES);
  };

  const animate = () => {
    if (!canvas) return;
    const g = canvas.getContext("2d");
    const now = performance.now();
    if (needsEmitRef.current) {
      needsEmitRef.current = false;
      emit(now);
    }
    // Idle: leave the blank canvas untouched (any draw call re-uploads the full-viewport layer).
    if (!particles.length && !painted) return;
    painted = particles.length > 0;

    g.clearRect(0, 0, canvas.width, canvas.height);
    const alive = particles.filter((p) => now - p.born < p.life);
    particles.length = 0;
    alive.forEach((p) => {
      const age = now - p.born;
      step(p, age, s);
      g.save();
      draw(g, p, age / p.life, age);
      g.restore();
      particles.push(p);
    });
  };

  ctx.registerAnimation(animate);
  return () => {
    particles.length = 0;
  };
};

registerCursorEffect("christmas", ChristmasEffectFactory);
