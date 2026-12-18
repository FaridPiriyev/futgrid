import { useEffect, useRef } from "react";

/**
 * Falling snow over the whole site: the "Klasik Kar" effect of the Snowveil app, a little bigger
 * and denser than its medium ("Orta") intensity, drawn on a canvas. Nothing to configure. It never
 * takes clicks, stops while the tab is hidden and stays off for visitors who ask their system for
 * less motion.
 */

// Flakes on a 1920×1080 screen (Snowveil: medium 145, heavy 250), scaled by area: phones get
// fewer, large screens more.
const FLAKES = 220;
// The light theme gets more flakes: on a pale page fewer of them catch the eye.
const LIGHT_DENSITY = 1.6;
// Flake size against Snowveil's own.
const SIZE = 1.3;
const BASE_AREA = 1920 * 1080;
const MIN_SCALE = 0.3;
const MAX_SCALE = 2;

const BUCKETS = 5;
const rand = (min, max) => min + Math.random() * (max - min);
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const smoothstep = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

const isLight = () => document.documentElement.dataset.theme === "light";
const flakeCount = (w, h, light) =>
  Math.round(FLAKES * (light ? LIGHT_DENSITY : 1) * clamp((w * h) / BASE_AREA, MIN_SCALE, MAX_SCALE));

/** depth 0.28 (far: small, faint, slow) … 1 (near: bigger, brighter, faster). */
function makeFlake(w, h, anywhere) {
  const depth = 0.28 + 0.72 * Math.random() ** 1.3;
  return {
    depth,
    x: rand(-20, w + 20),
    y: anywhere ? rand(0, h) : rand(-30, -4),
    fall: (22 + 42 * depth) * rand(0.85, 1.15),
    alpha: 0.34 + 0.56 * depth,
    sway: (6 + 14 * depth) * 0.55,
    swaySpeed: rand(0.45, 1.15),
    phase: rand(0, Math.PI * 2),
  };
}

const bucketDepth = (i) => 0.28 + (0.72 * (i + 0.5)) / BUCKETS;
const bucketOf = (depth) => clamp(Math.floor(((depth - 0.28) / 0.72) * BUCKETS), 0, BUCKETS - 1);

/** One flake picture per depth: a crisp core with a soft halo. */
function makeSprites(dpr, light) {
  return Array.from({ length: BUCKETS }, (_, i) => {
    const depth = bucketDepth(i);
    const radius = SIZE * (0.95 + 1.85 * depth);
    const size = Math.ceil(radius * 2 * dpr) + 2;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    const image = ctx.createImageData(size, size);
    // White snow cannot be seen on the light theme's white cards, so there it is a deeper blue.
    const rgb = light
      ? [58, 92, 178]
      : [255 * (0.84 + 0.13 * depth), 255 * (0.92 + 0.07 * depth), 255];
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const d = Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) / (radius * dpr);
        const core = 1 - smoothstep(0.18, 0.62, d);
        const halo = (1 - smoothstep(0.15, 1, d)) * 0.42;
        const at = (y * size + x) * 4;
        image.data[at] = rgb[0];
        image.data[at + 1] = rgb[1];
        image.data[at + 2] = rgb[2];
        image.data[at + 3] = 255 * Math.min(1, core + halo);
      }
    }
    ctx.putImageData(image, 0, 0);
    return { canvas, size: size / dpr };
  });
}

export default function Snow() {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!ctx) return undefined;

    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    let flakes = [];
    let sprites = [];
    let w = 0;
    let h = 0;
    let frame = 0;
    let last = 0;
    let time = 0;

    const paintSprites = () => {
      const dpr = canvas.width / (w || 1) || 1;
      sprites = makeSprites(dpr, isLight());
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = flakeCount(w, h, isLight());
      flakes.length = Math.min(flakes.length, count);
      while (flakes.length < count) flakes.push(makeFlake(w, h, true));
      paintSprites();
    };

    const draw = (now) => {
      frame = requestAnimationFrame(draw);
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      time += dt;

      // A slow breeze that changes direction; near flakes feel it more.
      const wind = 9 * Math.sin(time * 0.28) + 3.5 * Math.sin(time * 0.73);
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < flakes.length; i += 1) {
        let f = flakes[i];
        f.x += dt * (wind * f.depth + f.sway * Math.sin(f.phase + time * f.swaySpeed));
        f.y += dt * f.fall;
        if (f.x < -60) f.x = w + 50;
        else if (f.x > w + 60) f.x = -50;
        if (f.y > h + 28) {
          f = makeFlake(w, h, false);
          flakes[i] = f;
        }
        const sprite = sprites[bucketOf(f.depth)];
        ctx.globalAlpha = f.alpha * (0.88 + 0.12 * Math.sin(time * 2.2 + f.phase));
        ctx.drawImage(
          sprite.canvas,
          f.x - sprite.size / 2,
          f.y - sprite.size / 2,
          sprite.size,
          sprite.size,
        );
      }
    };

    const sync = () => {
      cancelAnimationFrame(frame);
      if (calm.matches) ctx.clearRect(0, 0, w, h);
      if (calm.matches || document.hidden) return;
      last = performance.now();
      frame = requestAnimationFrame(draw);
    };

    resize();
    sync();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    document.addEventListener("visibilitychange", sync);
    calm.addEventListener("change", sync);
    // A theme switch changes both the colour and how many flakes fall.
    window.addEventListener("fg-theme", resize);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
      calm.removeEventListener("change", sync);
      window.removeEventListener("fg-theme", resize);
    };
  }, []);

  // Over the page, under the navbar, the tab bar and every pop-up (z-50 and up).
  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[45] h-full w-full"
    />
  );
}
