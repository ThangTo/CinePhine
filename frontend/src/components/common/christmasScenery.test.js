import { MOON, forestBand, grove, mountainRange, spruce } from "./christmasScenery";

// y of every M/L point (V/H take one number, so plain pairing would drift).
const pointYs = (d) => [...d.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map((m) => Number(m[2]));
const clean = (d) => !/NaN|undefined|Infinity/.test(d);

test("a spruce is finite, seeded, and lit from the moon's side", () => {
  const left = spruce(200, 310, 120, 7);
  const right = spruce(1400, 310, 120, 7);
  [left, right].forEach((t) => ["body", "lit", "shade", "shadow"].forEach((k) => expect(clean(t[k])).toBe(true)));
  expect(spruce(200, 310, 120, 7).body).toBe(left.body);
  expect(left.litRight).toBe(true);
  expect(right.litRight).toBe(false);
  for (let h = 20; h <= 200; h += 7) {
    for (let seed = 0; seed < 12; seed += 1) {
      const t = spruce(500, 300, h, seed);
      ["body", "lit", "shade", "shadow"].forEach((k) => expect(clean(t[k])).toBe(true));
    }
  }
  const ys = pointYs(left.body);
  expect(Math.min(...ys)).toBeGreaterThan(310 - 120 - 6);
  expect(Math.max(...ys)).toBeLessThanOrEqual(310 + 1);
});

test("mountain shading stays inside the picture and groves keep one body per tree", () => {
  const range = mountainRange([[-20, 228], [260, 164], [560, 210], [1180, 170], [1620, 204]], { seed: 11, base: 300 });
  expect(clean(range.shade) && clean(range.ribs)).toBe(true);
  expect(range.shade.match(/M/g).length).toBe(2); // one shaded face per major peak
  pointYs(range.shade).forEach((y) => expect(y).toBeLessThanOrEqual(300));
  const g = grove([[100, 320, 60], [MOON.x + 300, 320, 60]], 3);
  expect(g.trees.map((t) => t.litRight)).toEqual([true, false]);
  expect(clean(forestBand([[0, 250], [1600, 250]], { from: 0, to: 1600, count: 20, depth: 20, size: 10, seed: 2 }).body)).toBe(true);
});
