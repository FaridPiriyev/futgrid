import COLORS from "../../data/club-colors.json";
import { tr } from "../../i18n";
import { bestSpot, colorAt, hexToRgb, oklab } from "./colorMath";

export { accuracyOf, bestSpot, colorAt, hexToRgb, starsOf, VIVID } from "./colorMath";

const LEVEL = { easy: 1, normal: 2, hard: 3 };
const RECENT_KEY = "futgrid:reng:recent";
const BEST_KEY = "futgrid:reng:best";

const byId = new Map(COLORS.map((c) => [c.id, c]));
export const hexOf = (clubId) => byId.get(clubId)?.hex ?? "888888";
export const cssOf = (rgb) => `rgb(${rgb.join(" ")})`;

export function rengPool(data, level) {
  return COLORS.filter((c) => c.level <= (LEVEL[level] ?? 1) && data.clubsById.get(c.id)?.logo_url).map((c) =>
    data.clubsById.get(c.id),
  );
}

const readJson = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") ?? fallback;
  } catch {
    return fallback;
  }
};
const writeJson = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
};

/** `count` different clubs; the ones seen in the last games come back last. */
export function drawClubs(data, level, count) {
  const pool = rengPool(data, level);
  const recent = readJson(RECENT_KEY, []);
  const seen = new Set(recent.slice(0, Math.max(0, pool.length - count * 2)));
  const shuffled = [...pool];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const list = [...shuffled.filter((c) => !seen.has(c.id)), ...shuffled.filter((c) => seen.has(c.id))].slice(0, count);
  writeJson(RECENT_KEY, [...list.map((c) => c.id), ...recent.filter((id) => !list.some((c) => c.id === id))].slice(0, 120));
  return list;
}

export const readBest = (key) => Number(readJson(BEST_KEY, {})[key]) || 0;
export const writeBest = (key, value) => writeJson(BEST_KEY, { ...readJson(BEST_KEY, {}), [key]: value });

/* ---------- Recolouring the logo ---------- */

const logos = new Map();

/**
 * Splits a logo into "the club's colour" and everything else. Each pixel's share of the main
 * colour comes from its colour without grey: a half-transparent edge or a darker shade of the
 * main colour gets a smaller share, other colours get none. Painting is then one line per pixel,
 * and edges and shading stay clean with any colour.
 */
export function loadLogo(url, hex, size = 420) {
  const key = `${url}|${hex}`;
  if (!logos.has(key))
    logos.set(
      key,
      new Promise((resolve, reject) => {
        const img = new Image();
        img.onerror = () => reject(new Error("logo"));
        img.onload = () => {
          const scale = Math.min(size / img.naturalWidth, size / img.naturalHeight);
          const w = Math.max(1, Math.round(img.naturalWidth * scale));
          const h = Math.max(1, Math.round(img.naturalHeight * scale));
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          ctx.imageSmoothingQuality = "high";
          ctx.drawImage(img, 0, 0, w, h);
          const pixels = ctx.getImageData(0, 0, w, h);
          resolve({ w, h, src: pixels.data, share: shareOf(pixels.data, hexToRgb(hex)), main: hexToRgb(hex) });
        };
        img.src = url;
      }).catch((error) => {
        logos.delete(key);
        throw error;
      }),
    );
  return logos.get(key);
}

function shareOf(src, main) {
  const grey = (main[0] + main[1] + main[2]) / 3;
  const m = main.map((c) => c - grey);
  const mm = m[0] * m[0] + m[1] * m[1] + m[2] * m[2];
  const out = new Float32Array(src.length / 4);
  for (let i = 0, p = 0; i < src.length; i += 4, p++) {
    if (!src[i + 3]) continue;
    const g = (src[i] + src[i + 1] + src[i + 2]) / 3;
    const r = src[i] - g;
    const gg = src[i + 1] - g;
    const b = src[i + 2] - g;
    const dot = r * m[0] + gg * m[1] + b * m[2];
    const cos = dot / (Math.sqrt((r * r + gg * gg + b * b) * mm) + 1e-6);
    const t = Math.max(0, Math.min(1, (cos - 0.8) / 0.14));
    out[p] = Math.max(0, Math.min(1.25, dot / mm)) * t * t * (3 - 2 * t);
  }
  return out;
}

export function paintLogo(canvas, logo, rgb) {
  if (canvas.width !== logo.w) canvas.width = logo.w;
  if (canvas.height !== logo.h) canvas.height = logo.h;
  const ctx = canvas.getContext("2d");
  const image = ctx.createImageData(logo.w, logo.h);
  const { src, share, main } = logo;
  const dr = rgb[0] - main[0];
  const dg = rgb[1] - main[1];
  const db = rgb[2] - main[2];
  for (let i = 0, p = 0; i < src.length; i += 4, p++) {
    const s = share[p];
    image.data[i] = src[i] + s * dr;
    image.data[i + 1] = src[i + 1] + s * dg;
    image.data[i + 2] = src[i + 2] + s * db;
    image.data[i + 3] = src[i + 3];
  }
  ctx.putImageData(image, 0, 0);
}

/* ---------- Words ---------- */

function hsl([r, g, b]) {
  const max = Math.max(r, g, b) / 255;
  const min = Math.min(r, g, b) / 255;
  const l = (max + min) / 2;
  const d = max - min;
  if (!d) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  const [R, G, B] = [r / 255, g / 255, b / 255];
  const h = max === R ? ((G - B) / d + 6) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
  return { h: h * 60, s, l };
}

const HUES = [
  [14, () => tr("qırmızı")],
  [42, () => tr("narıncı")],
  [68, () => tr("sarı")],
  [160, () => tr("yaşıl")],
  [190, () => tr("firuzəyi")],
  [212, () => tr("mavi")],
  [256, () => tr("göy")],
  [292, () => tr("bənövşəyi")],
  [336, () => tr("çəhrayı")],
  [361, () => tr("qırmızı")],
];
const hueName = (h) => HUES.find(([end]) => h < end)[1]();
const capital = (s) => s.charAt(0).toLocaleUpperCase() + s.slice(1);

/** "Tünd göy", "Canlı qırmızı", … */
export function colorName(rgb) {
  const { h, s, l } = hsl(rgb);
  if (l < 0.06) return capital(tr("qara"));
  if (l > 0.95) return capital(tr("ağ"));
  if (s < 0.12) return capital(tr("boz"));
  if (h >= 12 && h < 45 && l < 0.3) return capital(tr("qəhvəyi"));
  const c = (h < 14 || h >= 345) && l > 0.74 ? tr("çəhrayı") : hueName(h);
  if (l < 0.3) return capital(tr("tünd {c}", { c }));
  if (l > 0.66) return capital(tr("açıq {c}", { c }));
  if (s > 0.75 && l > 0.36) return capital(tr("canlı {c}", { c }));
  return capital(c);
}

/** What to change next time: "Əsl rəng daha açıqdır və göy tərəfə çəkir." */
export function hintFor(pick, hex) {
  if (!pick) return tr("Vaxt bitdi, rəng seçilmədi.");
  const mine = colorAt(pick.x, pick.y);
  const spot = bestSpot(hex);
  const goal = colorAt(spot.x, spot.y);
  const [l1, a1, b1] = oklab(mine);
  const [l2, a2, b2] = oklab(goal);
  const light = Math.abs(l2 - l1) > 0.035 ? (l2 > l1 ? 1 : -1) : 0;
  const c1 = Math.hypot(a1, b1);
  const c2 = Math.hypot(a2, b2);
  const turn = Math.abs(((Math.atan2(b2, a2) - Math.atan2(b1, a1) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
  const c = hueName(hsl(goal).h);
  const tilted = c1 > 0.03 && c2 > 0.03 && turn > 0.12;
  if (light && tilted)
    return light > 0
      ? tr("Əsl rəng daha açıqdır və {c} tərəfə çəkir.", { c })
      : tr("Əsl rəng daha tünddür və {c} tərəfə çəkir.", { c });
  if (light) return light > 0 ? tr("Əsl rəng daha açıqdır.") : tr("Əsl rəng daha tünddür.");
  if (tilted) return tr("Əsl rəng {c} tərəfə çəkir.", { c });
  return tr("Demək olar eyni rəngdir.");
}

export function praise(accuracy) {
  if (accuracy >= 96) return tr("Mükəmməl!");
  if (accuracy >= 88) return tr("Demək olar mükəmməl!");
  if (accuracy >= 72) return tr("Tam tonunda!");
  if (accuracy >= 50) return tr("Yol düzdür, bir az da dəqiqlik lazımdır.");
  return tr("Bu dəfə uzaq düşdü.");
}

export function finalPraise(average) {
  if (average >= 88) return tr("Rəng ustası!");
  if (average >= 72) return tr("Əla oyun!");
  if (average >= 50) return tr("Yaxşı oyun!");
  return tr("Növbəti dəfə daha yaxşı olacaq!");
}

export const percent = (value) => {
  const [whole, part] = value.toFixed(1).split(".");
  return { whole, part };
};
