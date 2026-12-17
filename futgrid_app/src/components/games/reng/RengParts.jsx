import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, Moon, Star, Sun } from "lucide-react";
import { VIVID, bestSpot, colorAt, colorName, cssOf, hexToRgb, hintFor, loadLogo, paintLogo, percent, praise, starsOf } from "../../../lib/games/reng";
import { FONT } from "../common/ui";

import { tr } from "../../../i18n";

export const RENG_KEYFRAMES = `
@keyframes rgIn { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
@keyframes rgDrop { from { transform: translateY(-100%); } to { transform: none; } }
@keyframes rgRise { from { transform: translateY(100%); } to { transform: none; } }
@keyframes rgPop { 0% { transform: scale(.4); opacity: 0; } 65% { transform: scale(1.2); opacity: 1; } 100% { transform: scale(1); } }
@keyframes rgTag { from { opacity: 0; transform: rotate(0deg) scale(.7); } to { opacity: 1; transform: rotate(-4deg) scale(1); } }
`;

const GREY = [176, 180, 188];
const NEXT_BTN = `group/next inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-white px-5 ${FONT} text-base font-bold text-[#0b0d12] transition-[background-color,translate,opacity] duration-200 enabled:hover:-translate-y-0.5 enabled:hover:bg-[#e8ebf2] disabled:opacity-40`;

/** The black board both halves of the game sit on. */
export function Board({ children, boardRef, className = "" }) {
  return (
    <div
      ref={boardRef}
      data-theme="dark"
      className={`rounded-[22px] border-[3px] border-white/90 bg-[#0a0c10] p-2.5 shadow-[0_40px_80px_-50px_#000] light:border-navy sm:p-3.5 ${className}`}
    >
      {children}
    </div>
  );
}

/** Map height: shorter phones still get the logo, the map and the button on one screen. */
export const MAP_SIZE = "h-48 [@media(min-height:740px)]:h-60 sm:h-72 md:h-auto md:min-h-0 md:flex-1";

/** The club's logo with its main colour replaced. Grey until a colour is chosen. */
export function LogoPaint({ club, hex, rgb, onReady, onBroken, className = "" }) {
  const ref = useRef(null);
  const [logo, setLogo] = useState(null);
  const callbacks = useRef({});
  callbacks.current = { onReady, onBroken };
  useEffect(() => {
    let live = true;
    setLogo(null);
    loadLogo(club.logo_url, hex)
      .then((next) => {
        if (!live) return;
        setLogo(next);
        callbacks.current.onReady?.();
      })
      .catch(() => live && callbacks.current.onBroken?.());
    return () => {
      live = false;
    };
  }, [club, hex]);
  const color = (rgb ?? GREY).join();
  useEffect(() => {
    if (logo && ref.current) paintLogo(ref.current, logo, color.split(",").map(Number));
  }, [logo, color]);
  return (
    <canvas
      ref={ref}
      role="img"
      aria-label={club.name}
      className={`h-full w-full object-contain transition-opacity duration-200 ${logo ? "" : "opacity-0"} ${className}`}
    />
  );
}

export function LogoCard({ club, hex, pick, onReady, onBroken, children }) {
  return (
    <div className="relative flex h-full min-h-0 flex-col items-center justify-between rounded-2xl bg-white p-3 sm:p-5">
      {children}
      <div className="grid min-h-0 w-full flex-1 place-items-center">
        <div className="h-28 w-full max-w-64 [@media(min-height:740px)]:h-36 sm:h-48 md:h-60">
          <LogoPaint club={club} hex={hex} rgb={pick ? colorAt(pick.x, pick.y) : null} onReady={onReady} onBroken={onBroken} />
        </div>
      </div>
      <p className={`mt-1.5 max-w-full truncate ${FONT} text-sm font-bold text-[#0b0d12] sm:mt-3 sm:text-base`}>{club.name}</p>
    </div>
  );
}

const MAP_STYLE = {
  backgroundImage: [
    `linear-gradient(to bottom, #000 0%, transparent ${VIVID * 100}%)`,
    `linear-gradient(to bottom, transparent ${VIVID * 100}%, #fff 100%)`,
    "linear-gradient(to right, #f00 0%, #ff0 16.667%, #0f0 33.333%, #0ff 50%, #00f 66.667%, #f0f 83.333%, #f00 100%)",
  ].join(", "),
};

function Dot({ spot, label, ring = "border-white", small = false }) {
  return (
    <span
      className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 ${small ? "animate-[rgIn_0.3s_ease-out]" : ""}`}
      style={{ left: `${spot.x * 100}%`, top: `${spot.y * 100}%` }}
    >
      <span
        className={`block rounded-full border-[3px] ${ring} shadow-[0_0_0_1.5px_rgb(0_0_0/.55),0_2px_10px_rgb(0_0_0/.5)] ${small ? "h-5 w-5" : "h-7 w-7"}`}
        style={{ backgroundColor: cssOf(colorAt(spot.x, spot.y)) }}
      />
      {label ? (
        <span className={`absolute left-1/2 top-full mt-1 -translate-x-1/2 whitespace-nowrap rounded bg-black/75 px-1.5 py-0.5 ${FONT} text-[10px] font-bold leading-none text-white`}>
          {label}
        </span>
      ) : null}
    </span>
  );
}

/** Drag anywhere on the map; arrow keys move the pointer in small steps. */
export function ColorMap({ value, onChange, disabled = false, dots = null, className = "" }) {
  const ref = useRef(null);
  const set = (e) => {
    const box = ref.current.getBoundingClientRect();
    const clamp = (v) => Math.max(0, Math.min(1, v));
    onChange({ x: clamp((e.clientX - box.left) / box.width), y: clamp((e.clientY - box.top) / box.height) });
  };
  const onKey = (e) => {
    const step = e.shiftKey ? 0.04 : 0.01;
    const move = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!move || disabled) return;
    e.preventDefault();
    const from = value ?? { x: 0.5, y: VIVID };
    const clamp = (v) => Math.max(0, Math.min(1, v));
    onChange({ x: clamp(from.x + move[0]), y: clamp(from.y + move[1]) });
  };
  return (
    <div className={`flex gap-2 ${className}`}>
      <div aria-hidden="true" className={`relative hidden w-10 shrink-0 ${FONT} text-[11px] text-white/55 ${dots ? "" : "sm:block"}`}>
        <span className="absolute right-0 top-0 flex flex-col items-end gap-0.5">
          <Moon className="h-3.5 w-3.5" />
          {tr("tünd")}
        </span>
        <span className="absolute right-0 -translate-y-1/2" style={{ top: `${VIVID * 100}%` }}>
          {tr("canlı")}
        </span>
        <span className="absolute bottom-0 right-0 flex flex-col items-end gap-0.5">
          {tr("açıq")}
          <Sun className="h-3.5 w-3.5" />
        </span>
      </div>
      <div
        ref={ref}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={tr("Rəng xəritəsi")}
        aria-valuetext={value ? colorName(colorAt(value.x, value.y)) : tr("Rəng seçilməyib")}
        aria-valuenow={value ? Math.round(value.x * 360) : 0}
        aria-valuemin={0}
        aria-valuemax={360}
        aria-disabled={disabled}
        onPointerDown={(e) => {
          if (disabled) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          set(e);
        }}
        onPointerMove={(e) => {
          if (!disabled && e.currentTarget.hasPointerCapture(e.pointerId)) set(e);
        }}
        onKeyDown={onKey}
        className={`relative min-h-0 flex-1 touch-none select-none rounded-xl outline-none ring-white/80 focus-visible:ring-2 ${disabled ? "" : "cursor-crosshair"}`}
        style={MAP_STYLE}
      >
        {dots?.map((d) => <Dot key={d.key} {...d} small />)}
        {!dots && value ? <Dot spot={value} /> : null}
        {!dots && !value ? (
          <span className={`pointer-events-none absolute inset-0 grid place-items-center text-center ${FONT} text-sm font-bold text-white`}>
            <span className="rounded-full bg-black/60 px-4 py-2">{tr("Rəngi seçmək üçün xəritəyə toxun")}</span>
          </span>
        ) : null}
      </div>
    </div>
  );
}

export function ConfirmButton({ onClick, disabled, children }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className={NEXT_BTN}>
      <Check className="h-4.5 w-4.5" strokeWidth={3} />
      {children ?? tr("Təsdiqlə")}
    </button>
  );
}

export function NextButton({ onClick, disabled, autoFocus, children }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} autoFocus={autoFocus} className={NEXT_BTN}>
      {children}
      <ArrowRight className="h-4.5 w-4.5 transition-transform duration-200 group-hover/next:translate-x-1" />
    </button>
  );
}

export function Stars({ count, className = "h-5 w-5" }) {
  return (
    <span className="inline-flex gap-1" role="img" aria-label={tr("{n} ulduz", { n: count })}>
      {[0, 1, 2].map((i) => (
        <Star
          key={i}
          className={`${className} ${i < count ? "fill-yellow text-yellow animate-[rgPop_0.4s_ease-out_both]" : "fill-white/20 text-white/20"}`}
          style={{ animationDelay: `${250 + i * 130}ms` }}
        />
      ))}
    </span>
  );
}

const inkOn = (rgb) => (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2] > 150 ? "text-black/80" : "text-white");

export function Swatch({ rgb, label, name, right, className = "", style }) {
  return (
    <div className={`flex min-h-0 flex-1 flex-col px-4 py-3 ${inkOn(rgb)} ${className}`} style={{ backgroundColor: cssOf(rgb), ...style }}>
      <span className="flex items-start justify-between gap-2">
        <span className="min-w-0">
          <span className={`block ${FONT} text-xs font-bold opacity-75`}>{label}</span>
          <span className={`block ${FONT} text-base font-bold leading-tight sm:text-lg`}>{name}</span>
        </span>
        {right}
      </span>
    </div>
  );
}

export function Accuracy({ value, className = "text-6xl sm:text-7xl" }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setShown(value);
      return undefined;
    }
    let frame;
    let start;
    const step = (t) => {
      start ??= t;
      const p = Math.min(1, (t - start) / 700);
      setShown(value * (1 - (1 - p) ** 3));
      if (p < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  const { whole, part } = percent(shown);
  return (
    <span className={`${FONT} font-bold leading-none tabular-nums ${className} ${value >= 88 ? "text-[#3ddc5b]" : "text-white"}`}>
      {whole}
      <span className="text-white/45">
        ,{part}
        <span className="ml-1 text-[0.45em]">%</span>
      </span>
    </span>
  );
}

/** Solo reveal: my colour above, the real one below; the score on the right. */
export function Reveal({ club, hex, pick, accuracy, onNext, nextLabel }) {
  const mine = pick ? colorAt(pick.x, pick.y) : [42, 46, 54];
  const real = hexToRgb(hex);
  return (
    <div className="grid grid-cols-1 gap-3 sm:gap-4 md:grid-cols-[minmax(0,0.85fr)_minmax(0,1fr)]">
      <div className="flex h-56 flex-col gap-1 overflow-hidden rounded-2xl sm:h-72 md:h-[25rem]">
        <Swatch
          rgb={mine}
          label={tr("Sənin rəngin")}
          name={pick ? colorName(mine) : tr("seçilmədi")}
          className="animate-[rgDrop_0.45s_cubic-bezier(.2,.8,.2,1)_both]"
        />
        <Swatch rgb={real} label={tr("Əsl rəng")} name={colorName(real)} className="animate-[rgRise_0.45s_cubic-bezier(.2,.8,.2,1)_both]" />
      </div>
      <div className="flex min-w-0 flex-col px-1 pb-1 md:py-2">
        <p className={`${FONT} text-sm text-white/55`}>{tr("Uyğunluq")}</p>
        <div className="mt-1 flex items-end justify-between gap-3">
          <Accuracy value={accuracy} />
          <span className="hidden h-24 w-24 shrink-0 rounded-xl bg-white p-2.5 shadow-lg animate-[rgTag_0.4s_0.25s_ease-out_both] sm:block">
            <img src={club.logo_url} alt={club.name} className="h-full w-full object-contain" />
          </span>
        </div>
        <div className="mt-3">
          <Stars count={starsOf(accuracy)} />
        </div>
        <p className={`mt-3 ${FONT} text-xl font-bold leading-tight text-white`}>{praise(accuracy)}</p>
        <p className={`mt-1 ${FONT} text-sm text-white/60`}>{hintFor(pick, hex)}</p>
        <ColorMap
          disabled
          className="mt-4 h-24 md:h-auto md:flex-1"
          dots={[
            ...(pick ? [{ key: "me", spot: pick, label: tr("sən") }] : []),
            { key: "real", spot: bestSpot(hex), label: tr("əsl"), ring: "border-yellow" },
          ]}
        />
        <div className="mt-4">
          <NextButton onClick={onNext} autoFocus>
            {nextLabel}
          </NextButton>
        </div>
      </div>
    </div>
  );
}

/** Two players: both colours around the real one, the closer takes the round. */
export function VersusReveal({ club, hex, players, winner, footer }) {
  const real = hexToRgb(hex);
  const row = (p, i) => {
    const rgb = p.pick ? colorAt(p.pick.x, p.pick.y) : [42, 46, 54];
    const { whole, part } = percent(p.accuracy);
    return (
      <Swatch
        key={p.key}
        rgb={rgb}
        label={p.name}
        name={p.pick ? colorName(rgb) : tr("seçilmədi")}
        className={`${i ? "animate-[rgRise_0.45s_ease-out_both]" : "animate-[rgDrop_0.45s_ease-out_both]"} ${winner === p.key ? "flex-[1.35]" : ""}`}
        right={
          <span className="shrink-0 text-right">
            <span className={`block ${FONT} text-2xl font-bold leading-none tabular-nums sm:text-3xl`}>
              {whole},{part}%
            </span>
            {winner === p.key ? (
              <span className={`mt-1.5 inline-flex items-center gap-1 rounded-full bg-black/75 px-2 py-0.5 ${FONT} text-xs font-bold text-yellow`}>
                <Star className="h-3 w-3 fill-yellow" />
                {tr("+1 xal")}
              </span>
            ) : null}
          </span>
        }
      />
    );
  };
  return (
    <div className="grid grid-cols-1 gap-3 sm:gap-4 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <div className="flex h-72 flex-col gap-1 overflow-hidden rounded-2xl md:h-[25rem]">
        {row(players[0], 0)}
        <Swatch rgb={real} label={tr("Əsl rəng")} name={colorName(real)} />
        {row(players[1], 1)}
      </div>
      <div className="flex min-w-0 flex-col px-1 pb-1 md:py-2">
        <div className="flex items-center gap-3">
          <span className="h-16 w-16 shrink-0 rounded-xl bg-white p-2 animate-[rgTag_0.4s_0.2s_ease-out_both] sm:h-20 sm:w-20">
            <img src={club.logo_url} alt="" className="h-full w-full object-contain" />
          </span>
          <div className="min-w-0">
            <p className={`${FONT} text-sm text-white/55`}>{club.name}</p>
            <p className={`${FONT} text-xl font-bold leading-tight text-white [overflow-wrap:anywhere] sm:text-2xl`}>
              {winner
                ? tr("Raund {name} tərəfindədir", { name: players.find((p) => p.key === winner)?.name })
                : tr("Raund bərabər bitdi")}
            </p>
          </div>
        </div>
        <ColorMap
          disabled
          className="mt-4 h-28 md:h-auto md:flex-1"
          dots={[
            ...players.filter((p) => p.pick).map((p) => ({ key: p.key, spot: p.pick, label: p.name.slice(0, 12), ring: p.ring })),
            { key: "real", spot: bestSpot(hex), label: tr("əsl") },
          ]}
        />
        <div className="mt-4">{footer}</div>
      </div>
    </div>
  );
}

/** All rounds side by side: guess on top, the real colour below. */
export function RoundGrid({ rounds, data }) {
  const best = rounds.reduce((top, r, i) => (r.accuracy > (rounds[top]?.accuracy ?? -1) ? i : top), 0);
  return (
    <ul className="grid grid-cols-5 gap-2 p-0">
      {rounds.map((r, i) => {
        const mine = r.pick ? colorAt(r.pick.x, r.pick.y) : [42, 46, 54];
        const club = data.clubsById.get(r.clubId);
        return (
          <li
            key={i}
            title={`${club?.name}: ${r.accuracy}%`}
            className={`list-none overflow-hidden rounded-xl animate-[rgIn_0.35s_ease-out_both] ${i === best ? "ring-2 ring-white ring-offset-2 ring-offset-[#0a0c10]" : ""}`}
            style={{ animationDelay: `${i * 45}ms` }}
          >
            <span className={`block h-9 px-2 pt-1 ${FONT} text-sm font-bold sm:h-11 ${inkOn(mine)}`} style={{ backgroundColor: cssOf(mine) }}>
              {Math.round(r.accuracy)}
            </span>
            <span className="block h-9 sm:h-11" style={{ backgroundColor: `#${r.hex}` }} />
            <span className="relative block h-9 bg-white sm:h-11">
              <img src={club?.logo_url} alt={club?.name ?? ""} className="absolute inset-1 h-[calc(100%-0.5rem)] w-[calc(100%-0.5rem)] object-contain" />
            </span>
          </li>
        );
      })}
    </ul>
  );
}
