import { GoatEffectFactory, newGoat, stepGoat } from "./goat";

const bounds = { width: 1000, height: 600 };
const run = (goat, mouse, from, ms) => {
  let now = from;
  for (; now < from + ms; now += 16.7) goat = stepGoat(goat, mouse, bounds, now, 1);
  return goat;
};

describe("stepGoat", () => {
  it("runs to the cursor, stops beside it and looks at it", () => {
    const mouse = { x: 700, y: 300 };
    const onTheWay = run(newGoat(100, 300, 0), mouse, 0, 300);
    expect(onTheWay.run).toBeGreaterThan(0.5);
    const there = run(onTheWay, mouse, 300, 3000);
    expect(there.moving).toBe(false);
    expect(Math.abs(there.x - 650)).toBeLessThan(6);
    expect(there.dir).toBe(1);
    expect(there.run).toBeLessThan(0.05);
  });

  it("stays put while the cursor only wiggles", () => {
    const resting = run(newGoat(650, 340, 0), { x: 700, y: 300 }, 0, 500);
    expect(run(resting, { x: 715, y: 310 }, 500, 500).x).toBe(resting.x);
  });

  it("keeps inside the window in every corner", () => {
    [[0, 0], [1000, 0], [0, 600], [1000, 600]].forEach(([x, y]) => {
      const goat = run(newGoat(500, 300, 0), { x, y }, 0, 4000);
      expect(goat.moving).toBe(false);
      expect(goat.x >= 24 && goat.x <= 976 && goat.y >= 62 && goat.y <= 596).toBe(true);
    });
  });

  it("falls asleep when left alone and wakes when the cursor leaves", () => {
    const mouse = { x: 700, y: 300 };
    const asleep = run(newGoat(650, 340, 0), mouse, 0, 14000);
    expect(asleep.sleep).toBeGreaterThan(0.9);
    expect(run(asleep, { x: 200, y: 300 }, 14000, 600).sleep).toBeLessThan(0.1);
  });
});

describe("GoatEffectFactory", () => {
  const start = (fine) => {
    window.matchMedia = () => ({ matches: fine });
    const registerAnimation = jest.fn();
    const stop = GoatEffectFactory({ canvas: document.createElement("canvas"), mouseRef: { current: {} }, needsEmitRef: { current: false }, registerAnimation });
    return { registerAnimation, stop };
  };

  it("brings its own canvas and takes it away again", () => {
    const { stop } = start(true);
    expect(document.querySelectorAll("body > canvas")).toHaveLength(1);
    stop();
    expect(document.querySelector("body > canvas")).toBeNull();
  });

  it("does nothing on a touch-only device", () => {
    const { registerAnimation } = start(false);
    expect(registerAnimation).not.toHaveBeenCalled();
    expect(document.querySelector("body > canvas")).toBeNull();
  });
});
