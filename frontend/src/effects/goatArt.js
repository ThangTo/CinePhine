// The golden goat, drawn joint by joint so it can run, jump, chew and sleep.
// Units: about 100 tall, feet on y = 0, facing right, x = 0 under its middle.

const TAU = Math.PI * 2;
const INK = "#6b3410";
const FUR = "#ffce55";
const LIGHT = "#ffe59a";
const SHADE = "#eda634";
const WOOL = [[-25, -43, 14], [-14, -55, 14], [2, -57, 14], [15, -48, 13], [13, -36, 13], [-2, -32, 14], [-18, -33, 13]];

const mix = (a, b, t) => a + (b - a) * t;

const disc = (g, x, y, rx, ry, color, turn = 0) => {
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x, y, rx, ry, turn, 0, TAU);
  g.fill();
};

const line = (g, color, width, draw) => {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.beginPath();
  draw();
  g.stroke();
};

const shape = (g, color, draw) => {
  g.beginPath();
  draw();
  g.closePath();
  g.fillStyle = color;
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 2.6;
  g.stroke();
};

const at = (g, x, y, turn, draw) => {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  draw();
  g.restore();
};

/** One leg: the knee bends while the foot is swinging forward. */
const leg = (g, x, phase, { run, air, sleep }, color) => {
  const swing = mix(Math.sin(phase) * 0.75 * run, x > 0 ? 0.95 : -0.95, air);
  const bend = mix(Math.max(0, Math.cos(phase)) * 1.1 * run, 0.35, air);
  const length = mix(13, 3, sleep);
  at(g, x, mix(-26, -14, sleep), -swing, () => {
    const foot = [-Math.sin(bend) * length, length + Math.cos(bend) * length];
    const limb = (to) => () => { g.moveTo(0, 0); g.lineTo(0, length); g.lineTo(foot[0] * to, length + (foot[1] - length) * to); };
    line(g, INK, 12.5, limb(1));
    line(g, color, 7.5, limb(0.55));
  });
};

const horn = (g, x, y, size) => {
  const curl = () => { g.moveTo(x, y); g.bezierCurveTo(x - 2 * size, y - 20 * size, x - 24 * size, y - 20 * size, x - 23 * size, y - 3 * size); };
  line(g, INK, 11 * size, curl);
  line(g, "#c98443", 6.4 * size, curl);
  line(g, "#f0bd7c", 2 * size, () => { g.moveTo(x - 2 * size, y - 5 * size); g.bezierCurveTo(x - 6 * size, y - 16 * size, x - 18 * size, y - 17 * size, x - 21 * size, y - 9 * size); });
};

const mai = (g, x, y, r) => at(g, x, y, 0.2, () => {
  for (let i = 0; i < 5; i += 1) {
    const a = (TAU / 5) * i;
    disc(g, Math.sin(a) * r, -Math.cos(a) * r, r * 0.72, r * 0.72, i % 2 ? "#ffef9e" : "#fff7cf");
  }
  disc(g, 0, 0, r * 0.55, r * 0.55, "#e0641e");
});

const head = (g, { ear, blink, chew, sleep }) => {
  horn(g, 1, -17, 0.9);
  // ear behind the cheek
  at(g, -14, -4, 0.35 + ear, () => {
    shape(g, FUR, () => { g.moveTo(3, -5); g.quadraticCurveTo(-20, -12, -24, 3); g.quadraticCurveTo(-12, 11, 3, 5); });
    disc(g, -11, 0, 7, 3, "#ffab8a", 0.1);
  });
  shape(g, FUR, () => {
    g.moveTo(-17, -2);
    g.bezierCurveTo(-18, -24, 12, -27, 18, -9);
    g.bezierCurveTo(29, -7, 33, 3, 28, 10);
    g.bezierCurveTo(22, 19, 4, 19, -5, 16);
    g.bezierCurveTo(-14, 13, -17, 7, -17, -2);
  });
  disc(g, 21, 5, 9.5, 8, "#fff0c9", 0.15); // muzzle
  // beard, moved by the chewing
  shape(g, LIGHT, () => { g.moveTo(8, 15 + chew); g.quadraticCurveTo(10, 29 + chew, 3, 31 + chew); g.quadraticCurveTo(0, 22, 1, 15); });
  horn(g, 9, -18, 1);
  [[-9, -17, 6], [-2, -21, 7], [6, -20, 6]].forEach(([x, y, r]) => disc(g, x, y, r, r * 0.8, LIGHT));
  disc(g, 27, 1, 2, 1.5, INK, 0.4); // nose
  line(g, INK, 2, () => { g.moveTo(28, 9); g.quadraticCurveTo(22, 13 + chew, 16, 9); });
  disc(g, 3, 6, 5, 3.4, "#ff8f6b");
  if (Math.max(blink, sleep) > 0.5) {
    line(g, INK, 2.6, () => { g.moveTo(4, -4); g.quadraticCurveTo(9, 1, 14, -4); });
  } else {
    disc(g, 9, -4, 4.8, 6, "#2b1409");
    disc(g, 10.800, -6.400, 1.900, 2.200, "#fff");
    disc(g, 7.400, -1.600, 1, 1, "#fff");
  }
  mai(g, -9, -13, 4.6);
};

const grass = (g, chew) => {
  line(g, "#4fae4e", 2.6, () => { g.moveTo(26, 10); g.quadraticCurveTo(35, 8 + chew * 2, 39, 15 + chew); });
  line(g, "#7ccf5e", 2.2, () => { g.moveTo(26, 10); g.quadraticCurveTo(33, 13, 34, 20 - chew); });
};

/**
 * Draw the goat at the context's origin.
 * @param {CanvasRenderingContext2D} g
 * @param {{run: number, phase: number, lift: number, sleep: number, blink: number, chew: number, time: number, grazing: boolean}} pose
 *   run, sleep and blink go from 0 to 1; lift is the height of a jump in units; phase is the stride in radians
 */
export const drawGoat = (g, pose) => {
  const { run, phase, lift, sleep, time, grazing } = pose;
  const air = Math.min(1, lift / 14);
  const bob = Math.abs(Math.sin(phase)) * 5 * run;
  const breath = Math.sin(time / (sleep > 0.5 ? 620 : 380)) * (1 - run);
  const limbs = { run: run * (1 - air), air, sleep };
  g.save();
  g.lineCap = "round";
  g.lineJoin = "round";
  disc(g, 0, 1, 34 - lift * 0.25, 5, `rgba(0, 0, 0, ${(0.3 - Math.min(0.2, lift * 0.004)).toFixed(3)})`);
  g.translate(0, -lift - bob);

  leg(g, 17, phase + 2.6, limbs, SHADE);
  leg(g, -17, phase + 0.6, limbs, SHADE);

  g.save();
  g.translate(0, sleep * 15);
  g.rotate(Math.sin(phase * 2) * 0.05 * run - air * 0.16);
  g.scale(1, 1 + breath * 0.015);
  // tail
  at(g, -35, -50, -0.25 + Math.sin(time / (run > 0.1 ? 70 : 240)) * 0.28 * (1 - sleep), () => {
    shape(g, LIGHT, () => { g.moveTo(4, 5); g.quadraticCurveTo(-16, 1, -12, -15); g.quadraticCurveTo(3, -14, 7, -3); });
  });
  // wool: one outline around all the curls, then the curls
  WOOL.forEach(([x, y, r]) => disc(g, x, y, r + 2.6, r + 2.6, INK));
  WOOL.forEach(([x, y, r]) => disc(g, x, y, r, r, FUR));
  disc(g, -4, -33, 24, 9, SHADE);
  disc(g, -4, -40, 26, 10, FUR);
  [[-16, -57, 8], [0, -61, 8], [-27, -46, 7]].forEach(([x, y, r]) => disc(g, x, y, r, r * 0.8, LIGHT));
  [[-20, -43], [-4, -49], [-7, -34]].forEach(([x, y]) => line(g, "#d98c22", 2.4, () => { g.arc(x, y, 5, 0.3, 2.9); }));
  g.restore();

  leg(g, 11, phase, limbs, FUR);
  leg(g, -23, phase + 3.2, limbs, FUR);

  const nod = Math.sin(phase * 2 + 0.6) * 0.07 * run + sleep * 0.3 - air * 0.18 + breath * 0.02;
  at(g, 25, -65 + sleep * 27 + breath * 0.8, nod, () => {
    // red scarf and its bell sit under the chin
    shape(g, "#dc2433", () => { g.moveTo(-17, 9); g.quadraticCurveTo(-2, 24, 13, 15); g.lineTo(11, 23); g.quadraticCurveTo(-5, 31, -20, 17); });
    shape(g, "#b3161f", () => { g.moveTo(-17, 15); g.quadraticCurveTo(-31 - run * 8, 17 + Math.sin(time / 90) * 4 * run, -34 - run * 8, 27 - run * 8); g.lineTo(-20, 25); });
    head(g, { ...pose, ear: Math.sin(phase * 2) * 0.35 * run + breath * 0.06 + air * 0.7 });
    if (grazing) grass(g, pose.chew);
    disc(g, -3, 26, 5.600, 5.600, INK);
    disc(g, -3, 26, 3.800, 3.800, "#fff0a8");
  });
  if (sleep > 0.9) {
    g.fillStyle = "#fff3c4";
    g.font = "800 15px Georgia, serif";
    [0, 1].forEach((i) => {
      const t = (time / 1900 + i * 0.5) % 1;
      g.globalAlpha = Math.sin(t * Math.PI);
      g.fillText("z", 48 + t * 12, -62 - t * 30);
    });
  }
  g.restore();
};
