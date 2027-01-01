import blossomUrl from "assets/images/tet/hoa-mai.svg";
import { burst, drawSparks, move } from "utils/fireworks";

// Seconds from the start. The first landing and the hop length decide when the 6 is kicked away.
const FIRST_LANDING = 3;
const HOP = 0.46;
export const TURN_AT = FIRST_LANDING + HOP * 3;
export const GREET_AT = TURN_AT + 0.9;
export const LEAVE_FOR = 1.3;
const PETALS = 18;
const STEPS = 10;

const random = (from, to) => from + Math.random() * (to - from);

/** Fireworks from the moment the year turns, then falling mai blossoms. Returns a stop function. */
export function playSky(canvas) {
  const ctx = canvas.getContext("2d");
  const blossom = new Image();
  blossom.src = blossomUrl;
  const petals = Array.from({ length: PETALS }, () => ({ x: Math.random(), y: random(-1, 0), r: random(6, 13), speed: random(30, 64), sway: random(0, 6.28), spin: random(-1, 1) }));
  let sparks = [];
  let nextBurst = TURN_AT;
  const resize = () => { canvas.width = window.innerWidth; canvas.height = window.innerHeight; };
  resize();
  window.addEventListener("resize", resize);

  const start = performance.now();
  let last = start;
  let frame = requestAnimationFrame(function draw(time) {
    frame = requestAnimationFrame(draw);
    const now = (time - start) / 1000;
    const dt = Math.min((time - last) / 1000, 0.05);
    last = time;
    if (now < TURN_AT) return;
    const { width, height } = canvas;
    if (now >= nextBurst) {
      // The turn of the year goes up as a salvo.
      const shells = now < TURN_AT + 0.1 ? 4 : 1;
      for (let i = 0; i < shells; i += 1) sparks = [...sparks, ...burst(width, height)];
      nextBurst = now + random(0.35, 0.9);
    }
    sparks = sparks.map((spark) => move(spark, dt * 60)).filter((spark) => spark.life > 0);
    ctx.clearRect(0, 0, width, height);
    drawSparks(ctx, sparks);
    if (!blossom.complete || !blossom.naturalWidth) return;
    petals.forEach((petal) => {
      const y = ((petal.y * height + petal.speed * (now - TURN_AT)) % (height + 40)) - 20;
      if (petal.y * height + petal.speed * (now - TURN_AT) < -20) return;
      ctx.save();
      ctx.translate(petal.x * width + Math.sin(now + petal.sway) * 26, y);
      ctx.rotate(now * petal.spin + petal.sway);
      ctx.drawImage(blossom, -petal.r, -petal.r, petal.r * 2, petal.r * 2);
      ctx.restore();
    });
  });
  return () => {
    cancelAnimationFrame(frame);
    window.removeEventListener("resize", resize);
  };
}

/** The goat hops along the numerals, squashing each, and once more when the last one springs up. */
export function playGoat(goat, cells) {
  const { offsetWidth: width, offsetHeight: height } = goat;
  const perchOn = (cell) => {
    const box = cell.getBoundingClientRect();
    return { x: box.left + box.width * (cell.classList.contains("is-last") ? 0.42 : 0.5) - width / 2, y: box.top + box.height * 0.06 - height };
  };
  const perches = cells.map(perchOn);
  const end = perches[perches.length - 1];
  const stops = [{ x: -width * 1.5, y: perches[0].y + height * 2 }, ...perches, end];
  const frames = stops.slice(1).flatMap((to, hop) => {
    const from = stops[hop];
    const leap = hop === stops.length - 2 ? height * 1.5 : height * 0.85 + Math.max(0, to.y - from.y) * 0.1;
    return Array.from({ length: STEPS }, (_, i) => {
      const t = (i + 1) / STEPS;
      const x = from.x + (to.x - from.x) * t;
      const y = from.y + (to.y - from.y) * t - 4 * leap * t * (1 - t);
      const spin = hop === stops.length - 2 ? -360 * t : 22 * (2 * t - 1);
      return { transform: `translate(${x}px, ${y}px) rotate(${t === 1 ? 0 : spin}deg)` };
    });
  });
  const animations = [
    goat.animate(frames, { delay: (FIRST_LANDING - HOP) * 1000, duration: HOP * 1000 * (stops.length - 1), fill: "both" }),
    ...cells.map((cell, i) => cell.animate(
      [{ transform: "none" }, { transform: "scale(1.07, .86)" }, { transform: "scale(.97, 1.05)" }, { transform: "none" }],
      { delay: (FIRST_LANDING + HOP * i) * 1000, duration: 420, easing: "ease-out" },
    )),
  ];
  const settle = () => {
    const { x, y } = perchOn(cells[cells.length - 1]);
    animations.forEach((animation) => animation.cancel());
    goat.style.transform = `translate(${x}px, ${y}px)`;
  };
  window.addEventListener("resize", settle);
  return () => {
    animations.forEach((animation) => animation.cancel());
    window.removeEventListener("resize", settle);
  };
}
