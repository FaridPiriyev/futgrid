// "Rəngi tap" maths: the colour map, how close two colours look, and the score.
// No imports on purpose: packages/game-core/src/games/colors.ts is the server's copy and
// packages/game-core/test/parity.test.ts checks that both give the same numbers.

/** Height of the map where a colour is at full strength: black above it, white below it. */
export const VIVID = 0.64;

const clamp01 = (v) => Math.max(0, Math.min(1, v));

export function hexToRgb(hex) {
  const n = parseInt(String(hex).replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Colour under the pointer. x: hue (left to right), y: black → full colour → white. */
export function colorAt(x, y) {
  const h = (clamp01(x) * 6) % 6;
  const f = h - Math.floor(h);
  const pure = [
    [1, f, 0],
    [1 - f, 1, 0],
    [0, 1, f],
    [0, 1 - f, 1],
    [f, 0, 1],
    [1, 0, 1 - f],
  ][Math.floor(h)];
  const v = clamp01(y);
  const mix = v <= VIVID ? (c) => (c * v) / VIVID : (c) => c + ((1 - c) * (v - VIVID)) / (1 - VIVID);
  return pure.map((c) => Math.round(mix(c) * 255));
}

const linear = (c) => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};

/** OKLab: distances in it follow what the eye sees as "close". */
export function oklab(rgb) {
  const [r, g, b] = rgb.map(linear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

export function colorDistance(a, b) {
  const p = oklab(a);
  const q = oklab(b);
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}

const spots = new Map();

/** The place on the map closest to a club colour. A muted colour isn't on the map itself,
 *  so the score is measured from this spot: a perfect pick is always worth 100%. */
export function bestSpot(hex) {
  const cached = spots.get(hex);
  if (cached) return cached;
  const goal = hexToRgb(hex);
  let best = { x: 0, y: 0, d: Infinity };
  const scan = (x0, x1, y0, y1, step) => {
    for (let x = x0; x <= x1 + 1e-9; x += step)
      for (let y = y0; y <= y1 + 1e-9; y += step) {
        const px = clamp01(x);
        const py = clamp01(y);
        const d = colorDistance(colorAt(px, py), goal);
        if (d < best.d - 1e-9) best = { x: px, y: py, d };
      }
  };
  scan(0, 1, 0, 1, 1 / 64);
  const { x, y } = best;
  scan(x - 1 / 64, x + 1 / 64, y - 1 / 64, y + 1 / 64, 1 / 512);
  spots.set(hex, best);
  return best;
}

/** 0–100 with one decimal. */
export function accuracyOf(pick, hex) {
  if (!pick) return 0;
  const spot = bestSpot(hex);
  const d = Math.max(0, colorDistance(colorAt(pick.x, pick.y), colorAt(spot.x, spot.y)) - 0.006);
  return Math.round(1000 * Math.exp(-((d / 0.36) ** 1.1))) / 10;
}

export const starsOf = (accuracy) => (accuracy >= 88 ? 3 : accuracy >= 72 ? 2 : accuracy >= 50 ? 1 : 0);
