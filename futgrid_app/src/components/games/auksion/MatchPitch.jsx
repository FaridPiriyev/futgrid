import { useEffect, useLayoutEffect, useRef } from "react";
import { Flag } from "lucide-react";
import { matchFrame } from "../../../lib/games/matchView";
import { pitchScene } from "../../../lib/games/matchScene";
import { FONT } from "../common/ui";

import { tr } from "../../../i18n";

// The pitch from above, alive: lib/games/matchScene works out where everybody is at each instant,
// and this draws it ~60 times a second straight into the page (no React render per frame).

function PitchLines() {
  return (
    <svg viewBox="0 0 800 420" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden="true">
      <g fill="none" stroke="#fff" strokeOpacity=".34" strokeWidth="2" vectorEffect="non-scaling-stroke">
        <rect x="16" y="14" width="768" height="392" rx="4" />
        <line x1="400" y1="14" x2="400" y2="406" />
        <circle cx="400" cy="210" r="56" />
        <circle cx="400" cy="210" r="3" fill="#fff" fillOpacity=".5" />
        <rect x="16" y="102" width="116" height="216" />
        <rect x="16" y="160" width="42" height="100" />
        <path d="M132 176a46 46 0 0 1 0 68" />
        <rect x="668" y="102" width="116" height="216" />
        <rect x="742" y="160" width="42" height="100" />
        <path d="M668 176a46 46 0 0 0 0 68" />
      </g>
    </svg>
  );
}

function Ball({ className }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="10.5" fill="#fff" stroke="#10151f" strokeWidth="1.4" />
      <path d="m12 7.3 4.3 3.1-1.6 5H9.3l-1.6-5Z" fill="#10151f" />
      <path d="M12 7.3V2M16.3 10.4l5-1.8M14.7 15.4l3.2 4.3M9.3 15.4l-3.2 4.3M7.7 10.4l-5-1.8" stroke="#10151f" strokeWidth="1.4" />
    </svg>
  );
}

const surname = (name) => String(name ?? "").replace(/^\S\.\s*/, "");

/**
 * @param squads match teams by side; `teams` left then right ({ key, name })
 * @param numbers id -> shirt number; `nameOf` id -> short name
 * @param caption what the commentator says now (shown over the pitch during a moment), side: whose line
 */
export default function MatchPitch({ match, now, squads, teams, nameOf, numbers, caption }) {
  const left = teams[0].key;
  const live = useRef(null);
  // The clock the parent ticks with (server time online), as an offset from this device's clock.
  useLayoutEffect(() => {
    live.current = { match, squads, left, offset: now - Date.now() };
  });
  const dots = useRef(new Map());
  const ballRef = useRef(null);
  const cardRef = useRef(null);
  const flagRef = useRef(null);

  useEffect(() => {
    let raf = 0;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    let last = 0;
    const draw = (stamp) => {
      raf = requestAnimationFrame(draw);
      // Reduced motion: a few pictures a second instead of a smooth film.
      if (calm.matches && stamp - last < 400) return;
      last = stamp;
      const p = live.current;
      if (!p?.match) return;
      const at = Date.now() + p.offset;
      const scene = pitchScene({ match: p.match, frame: matchFrame(p.match, at), squads: p.squads, left: p.left, now: at });
      const seen = new Set();
      for (const pl of scene.players) {
        const el = dots.current.get(`${pl.side}:${pl.id}`);
        if (!el) continue;
        seen.add(el);
        el.style.left = `${pl.x}%`;
        el.style.top = `${pl.y}%`;
        el.style.display = "";
        if (el.dataset.star !== (pl.star ? "1" : "0")) el.dataset.star = pl.star ? "1" : "0";
      }
      for (const el of dots.current.values()) if (!seen.has(el)) el.style.display = "none";
      if (ballRef.current) {
        ballRef.current.style.left = `${scene.ball[0]}%`;
        ballRef.current.style.top = `${scene.ball[1]}%`;
      }
      if (cardRef.current) {
        cardRef.current.style.display = scene.card ? "" : "none";
        if (scene.card) {
          cardRef.current.style.left = `${scene.card.x}%`;
          cardRef.current.style.top = `${scene.card.y}%`;
          cardRef.current.dataset.type = scene.card.type;
        }
      }
      if (flagRef.current) {
        flagRef.current.style.display = scene.flag ? "" : "none";
        if (scene.flag) flagRef.current.style.left = `${scene.flag.x}%`;
      }
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  const everyone = teams.flatMap((team) => (squads?.[team.key]?.players ?? []).map((p) => ({ ...p, side: team.key })));

  return (
    <div className="relative h-full overflow-hidden rounded-2xl bg-[repeating-linear-gradient(90deg,#2f6b2c_0_6.25%,#367833_6.25%_12.5%)] shadow-[inset_0_0_60px_rgba(0,0,0,.35)]">
      <PitchLines />
      <span aria-hidden="true" className="absolute left-0 top-[41%] h-[18%] w-[1.6%] rounded-r-sm border-y-2 border-r-2 border-white/85 bg-white/10" />
      <span aria-hidden="true" className="absolute right-0 top-[41%] h-[18%] w-[1.6%] rounded-l-sm border-y-2 border-l-2 border-white/85 bg-white/10" />

      {everyone.map((p) => {
        const mine = p.side === left;
        return (
          <span
            key={`${p.side}:${p.id}`}
            ref={(el) => {
              if (el) dots.current.set(`${p.side}:${p.id}`, el);
              else dots.current.delete(`${p.side}:${p.id}`);
            }}
            data-star="0"
            className="group absolute z-10 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center data-[star=1]:z-20"
            style={{ left: "50%", top: "50%" }}
          >
            <span
              className={`grid h-5 w-5 place-items-center rounded-full border-2 ${FONT} text-[10px] font-black leading-none shadow-[0_2px_4px_rgba(0,0,0,.45)] group-data-[star=1]:ring-2 group-data-[star=1]:ring-white sm:h-6 sm:w-6 sm:text-[11px] ${
                mine
                  ? p.pos === "GK"
                    ? "border-white bg-[#0d1530] text-white"
                    : "border-white bg-[#2b5dff] text-white"
                  : p.pos === "GK"
                    ? "border-[#1c1300] bg-white text-[#1c1300]"
                    : "border-[#1c1300]/70 bg-[#f5b83d] text-[#1c1300]"
              }`}
            >
              {numbers?.get(p.id) ?? ""}
            </span>
            <span
              className={`mt-px max-w-16 truncate rounded px-1 ${FONT} text-[8.5px] font-semibold leading-tight text-white [text-shadow:0_1px_2px_rgb(0_0_0/.9)] group-data-[star=1]:bg-black/70 group-data-[star=1]:text-[10px] group-data-[star=1]:font-bold sm:text-[10px] sm:group-data-[star=1]:text-xs`}
            >
              {surname(nameOf(p.id))}
            </span>
          </span>
        );
      })}

      <span ref={ballRef} aria-hidden="true" className="absolute z-20 -ml-2 -mt-2 block h-4 w-4" style={{ left: "50%", top: "50%" }}>
        <Ball className="h-4 w-4 drop-shadow-[0_2px_3px_rgba(0,0,0,.55)]" />
      </span>

      {/* the referee's card over the booked player */}
      <span
        ref={cardRef}
        aria-hidden="true"
        className="absolute z-30 -ml-2 -mt-9 block h-6 w-4 rounded-[3px] bg-[#ffd52e] shadow-lg ring-1 ring-black/25 data-[type=red]:bg-[#e5322d]"
        style={{ display: "none" }}
      />
      {/* the assistant's flag: offside */}
      <span ref={flagRef} aria-hidden="true" className="absolute top-0.5 z-30 -ml-2" style={{ display: "none" }}>
        <Flag className="h-5 w-5 fill-[#ffd52e] text-[#ffd52e] drop-shadow" />
      </span>

      {caption ? (
        <span
          key={caption.text}
          className={`absolute inset-x-3 top-2.5 z-30 mx-auto flex w-fit max-w-[calc(100%-1.5rem)] items-center gap-2 rounded-2xl px-2.5 py-1 text-center ${FONT} text-xs font-bold leading-snug shadow-lg sm:px-3.5 sm:py-1.5 sm:text-base ${
            caption.side === left ? "bg-accent/92 text-white" : "bg-yellow/92 text-on-yellow"
          }`}
          style={{ animation: "mtFade .25s ease-out both" }}
        >
          <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-[#ff5252]" style={{ animation: "mtPulse 1s ease-in-out infinite" }} />
          <span className="sr-only">{tr("Canlı")}: </span>
          {caption.text}
        </span>
      ) : null}
    </div>
  );
}
