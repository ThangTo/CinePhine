/**
 * Geometry for the Christmas footer panorama (viewBox 1600 x 360): seeded, so the art is the same on
 * every load, and computed once when the lazy Christmas chunk loads. All values are path strings.
 * Light comes from the moon, so mountains and trees know which of their sides is lit.
 */

export const MOON = { x: 1000, y: 102, r: 66 };

const f = (n) => Math.round(n * 10) / 10;
const pt = ([x, y]) => `${f(x)} ${f(y)}`;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export const rng = (seed) => {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
};

/** Midpoint-displacement ridge through anchor points; returns [[x, y], ...] sorted by x. */
export function ridge(anchors, { rough = 0.42, depth = 6, seed = 1 } = {}) {
  const rand = rng(seed);
  let pts = anchors.map(([x, y]) => [x, y]);
  for (let d = 0; d < depth; d += 1) {
    const next = [pts[0]];
    for (let i = 1; i < pts.length; i += 1) {
      const [x0, y0] = pts[i - 1];
      const [x1, y1] = pts[i];
      next.push([(x0 + x1) / 2, (y0 + y1) / 2 + (rand() - 0.5) * (x1 - x0) * rough], pts[i]);
    }
    pts = next;
  }
  return pts;
}

/** y of a ridge at x (linear between its points). */
export const ridgeY = (pts, x) => {
  const i = pts.findIndex(([px]) => px >= x);
  if (i <= 0) return (i === 0 ? pts[0] : pts[pts.length - 1])[1];
  const [x0, y0] = pts[i - 1];
  const [x1, y1] = pts[i];
  return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
};

/** Closed shape under a ridge, down to `bottom`. */
export const fillUnder = (pts, bottom = 362) => `M${pts.map(pt).join("L")}V${bottom}H${f(pts[0][0])}Z`;

/** Open line along a ridge (for crest highlights). */
export const line = (pts) => `M${pts.map(pt).join("L")}`;

/**
 * A mountain range lit by the moon: the fractal ridge, a shaded face for every major peak (the
 * slope turned away from the moon, bounded by a wandering spur line down to the base) and thin rock
 * ribs under the smaller summits. Returns { ridge, shade, ribs }.
 */
export function mountainRange(anchors, { seed, rough = 0.36, base = 300 }) {
  const pts = ridge(anchors, { rough, depth: 7, seed });
  const rand = rng(seed + 5);
  let shade = "";
  for (let i = 1; i < anchors.length - 1; i += 1) {
    const [px, py] = anchors[i];
    if (!(py < anchors[i - 1][1] && py < anchors[i + 1][1])) continue;
    const fromRight = px < MOON.x;
    const vx = (fromRight ? anchors[i - 1] : anchors[i + 1])[0];
    const seg = pts.filter(([x]) => (fromRight ? x >= vx && x <= px : x >= px && x <= vx));
    // The spur runs down and out towards the lit side, like a ridge coming at the viewer.
    const spur = [];
    let sx = px;
    for (let y = py + 4; y < base; y += 4) {
      sx += (rand() - 0.35) * 5 * (fromRight ? 1 : -1) + (fromRight ? 1.6 : -1.6);
      spur.push([sx, y]);
    }
    // The gully under the saddle falls the other way, so the shaded face widens towards its foot.
    const vy = (fromRight ? seg[0] : seg[seg.length - 1])[1];
    const gully = [];
    let gx = vx;
    for (let y = vy + 4; y < base; y += 4) {
      gx += (rand() - 0.5) * 4 + (fromRight ? -0.9 : 0.9);
      gully.push([gx, y]);
    }
    const edge = fromRight ? seg : seg.slice().reverse();
    shade += `M${f(gx)} ${base}L${gully.reverse().map(pt).join("L")}L${edge.map(pt).join("L")}`
      + `L${spur.map(pt).join("L")}L${f(sx)} ${base}Z`;
  }
  // Rock ribs: thin shaded wedges falling diagonally from the smaller summits, away from the moon.
  let ribs = "";
  for (let i = 2; i < pts.length - 2; i += 1) {
    const [x, y] = pts[i];
    if (!(y < pts[i - 1][1] && y < pts[i + 1][1]) || rand() > 0.38) continue;
    const away = x < MOON.x ? -1 : 1;
    const len = 6 + rand() * 22;
    const lean = away * (0.1 + rand() * 0.45);
    const wide = 1 + rand() * 1.6;
    ribs += `M${f(x)} ${f(y + 0.5)}L${f(x + lean * len + away * wide)} ${f(y + len)}L${f(x + lean * len - away * wide * 0.3)} ${f(y + len * 1.04)}Z`;
  }
  return { ridge: pts, shade, ribs };
}

// A soft mound of snow resting on a branch at (cx, cy), tilted with the branch slope.
const clump = (cx, cy, r, slope) => {
  const dx = r * 1.25;
  const l = [cx - dx, cy - slope * dx + r * 0.15];
  const rt = [cx + dx, cy + slope * dx + r * 0.15];
  return `M${pt(l)}C${f(l[0] + r * 0.1)} ${f(l[1] - r * 1.05)} ${f(rt[0] - r * 0.1)} ${f(rt[1] - r * 1.05)} ${pt(rt)}`
    + `Q${f(cx + r * 0.3)} ${f(cy + r * 0.7)} ${f(cx)} ${f(cy + r * 0.45)}Q${f(cx - r * 0.4)} ${f(cy + r * 0.75)} ${pt(l)}Z`;
};

/**
 * A snow-laden spruce. Every tier is two drooping arms with a ragged, needled top edge, tips that
 * hang down and a hem of needle tufts; soft clumps of snow rest on the exposed part of each arm
 * (bright on the moon side, blue on the far side). Returns { body, lit, shade, shadow, litRight }.
 */
export function spruce(x, base, h, seed, { tiers, detail = 1 } = {}) {
  const rand = rng(seed);
  const n = tiers || clamp(Math.round(h / 8), 5, 18);
  const top = base - h;
  const crownBase = base - h * 0.08;
  const span = crownBase - top;
  const litRight = x < MOON.x;
  const list = [];
  for (let i = 0; i < n; i += 1) {
    const t1 = (i + 1) / n;
    const w = (h * 0.32 * t1 ** 0.85 + h * 0.012) * (0.82 + rand() * 0.32);
    list.push({
      attach: top + span * (i / n) - (i ? (span / n) * 0.8 : 0),
      tip: top + span * t1 + (rand() - 0.5) * (span / n) * 0.35,
      w: [w * (0.86 + rand() * 0.28), w * (0.86 + rand() * 0.28)],
    });
  }

  let body = `M${f(x - h * 0.018)} ${f(base)}V${f(crownBase - 3)}H${f(x + h * 0.018)}V${f(base)}Z`;
  let lit = "";
  let shade = "";
  list.forEach(({ attach, tip, w }, i) => {
    const depth = tip - attach;
    const needle = Math.max(0.7, depth * 0.13);
    const edgeY = (s) => attach + depth * 0.58 * s ** 0.72;
    const arm = (side, ww) => {
      const m = clamp(Math.round((ww / 2.4) * detail), 4, 16);
      const upper = [];
      for (let j = 1; j <= m; j += 1) {
        const s = j / m;
        const spike = j % 2 ? -needle * (0.4 + rand() * 0.7) : needle * 0.25;
        upper.push([x + side * (ww * s + (rand() - 0.5) * 0.7), edgeY(s) + spike]);
      }
      const tipPt = [x + side * (ww + depth * 0.06), tip + depth * (0.14 + rand() * 0.1)];
      const k = clamp(Math.round((ww / 2.2) * detail), 4, 16);
      const hem = [];
      for (let j = 1; j < k; j += 1) {
        const s = 1 - j / k;
        const tuft = (j % 2 ? 1 : 0.25) * needle * (0.9 + rand() * 0.9);
        hem.push([x + side * (ww * s + (rand() - 0.5) * 0.8), tip + depth * 0.1 * s - (1 - s) * depth * 0.3 + tuft]);
      }
      return { upper, tipPt, hem };
    };
    const right = arm(1, w[0]);
    const left = arm(-1, w[1]);
    body += `M${f(x)} ${f(attach - needle * 0.6)}L${right.upper.map(pt).join("L")}L${pt(right.tipPt)}L${right.hem.map(pt).join("L")}`
      + `L${f(x)} ${f(tip - depth * 0.28)}L${left.hem.slice().reverse().map(pt).join("L")}L${pt(left.tipPt)}`
      + `L${left.upper.slice().reverse().map(pt).join("L")}Z`;

    // Snow only where the tier above leaves the arm uncovered.
    [[1, w[0]], [-1, w[1]]].forEach(([side, ww]) => {
      const above = i ? list[i - 1].w[side === 1 ? 0 : 1] : 0;
      const from = clamp((above / ww) * 0.45, 0.1, 0.55);
      // A blanket lying along the branch: lumpy top, drips underneath, thin at both ends. Long arms
      // break into two pieces so the needles show between them; tiny arms just get one clump.
      let d = "";
      const reach = ww * (0.94 - from);
      if (reach < 3) {
        const s = (from + 0.94) / 2;
        d += clump(x + side * ww * s, edgeY(s), Math.max(0.6, depth * 0.2), 0);
      } else {
        const gap = reach > 14 && rand() < 0.7 ? from + (0.94 - from) * (0.4 + rand() * 0.25) : null;
        const pieces = gap ? [[from, gap - 0.04], [gap + 0.04, 0.94]] : [[from, 0.94]];
        pieces.forEach(([s0, s1]) => {
          const steps = clamp(Math.round((ww * (s1 - s0)) / 2.2), 3, 14);
          const upper = [];
          const under = [];
          for (let j = 0; j <= steps; j += 1) {
            const s = s0 + ((s1 - s0) * j) / steps;
            // max(0): sin(PI * steps / steps) can round to -1e-16, and a negative ** 0.8 is NaN.
            const taper = Math.max(0, Math.sin((Math.PI * j) / steps)) ** 0.8;
            const px = x + side * ww * s;
            const py = edgeY(s);
            upper.push([px, py - depth * 0.16 * taper, depth * (0.14 + rand() * 0.18) * taper]);
            under.push([px + side * 0.3, py + depth * (0.2 + rand() * 0.16) * taper + (j % 3 === 1 ? depth * 0.12 * taper : 0)]);
          }
          d += `M${pt(upper[0])}`;
          for (let j = 1; j < upper.length; j += 1) {
            const [ax, ay] = upper[j - 1];
            const [bx, by, bump] = upper[j];
            d += `Q${f((ax + bx) / 2)} ${f((ay + by) / 2 - bump * 1.6)} ${f(bx)} ${f(by)}`;
          }
          // The underside sags softly between drips (midpoint-smoothed curve).
          const back = under.reverse();
          d += `L${pt(back[0])}`;
          for (let j = 1; j < back.length - 1; j += 1) {
            d += `Q${pt(back[j])} ${f((back[j][0] + back[j + 1][0]) / 2)} ${f((back[j][1] + back[j + 1][1]) / 2)}`;
          }
          d += `L${pt(back[back.length - 1])}Z`;
        });
      }
      if ((side === 1) === litRight) lit += d;
      else shade += d;
    });
  });
  lit += clump(x, top + h * 0.012, Math.max(0.8, h * 0.012), 0);

  const dir = litRight ? -1 : 1;
  const foot = h * 0.1;
  const shadow = `M${f(x - foot)} ${f(base)}Q${f(x + dir * h * 0.5)} ${f(base + h * 0.03)} ${f(x + dir * h * 1.05)} ${f(base + h * 0.07)}`
    + `Q${f(x + dir * h * 0.45)} ${f(base + h * 0.07)} ${f(x + foot)} ${f(base + h * 0.012)}Z`;
  return { body, lit, shade, shadow, litRight };
}

/** A group of spruces: one body per tree (each gets its own moonlit gradient), merged snow and shadows. */
export function grove(trees, seed, opts) {
  return trees.reduce((acc, [x, base, h], i) => {
    const t = spruce(x, base, h, seed + i * 101, opts);
    return {
      trees: [...acc.trees, { body: t.body, litRight: t.litRight }],
      lit: acc.lit + t.lit,
      shade: acc.shade + t.shade,
      shadow: acc.shadow + t.shadow,
    };
  }, { trees: [], lit: "", shade: "", shadow: "" });
}

/**
 * Distant forest as texture: hundreds of tiny spires scattered below a ridge, smaller (further)
 * near the crest. Returns { body, snow }.
 */
export function forestBand(crest, { from, to, count, depth, size, seed }) {
  const rand = rng(seed);
  const trees = [];
  for (let i = 0; i < count; i += 1) {
    const x = from + rand() * (to - from);
    const down = rand() ** 1.6;
    const y = ridgeY(crest, x) + 2 + down * depth;
    trees.push([x, y, size * (0.55 + down * 0.7) * (0.75 + rand() * 0.5)]);
  }
  trees.sort((a, b) => a[1] - b[1]);
  let body = "";
  let snow = "";
  trees.forEach(([x, y, h]) => {
    const w = h * 0.3;
    body += `M${f(x)} ${f(y - h)}L${f(x + w * 0.55)} ${f(y - h * 0.5)}L${f(x + w * 0.35)} ${f(y - h * 0.48)}L${f(x + w)} ${f(y)}H${f(x - w)}`
      + `L${f(x - w * 0.35)} ${f(y - h * 0.48)}L${f(x - w * 0.55)} ${f(y - h * 0.5)}Z`;
    const side = x < MOON.x ? 1 : -1;
    snow += `M${f(x)} ${f(y - h)}L${f(x + side * w * 0.5)} ${f(y - h * 0.52)}L${f(x + side * w * 0.12)} ${f(y - h * 0.6)}Z`;
  });
  return { body, snow };
}

/** Lights on the village tree: a loose spiral down its tiers. */
export function treeLights(x, base, h, colors) {
  const lights = [];
  const n = 11;
  for (let i = 0; i < n; i += 1) {
    const t = 0.16 + (i / (n - 1)) * 0.74;
    const y = base - h + h * t;
    const half = h * 0.3 * t;
    const swing = Math.sin(i * 2.4) * 0.85;
    lights.push([f(x + half * swing), f(y + 1), colors[i % colors.length]]);
  }
  return lights;
}
