import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Bot, Check, Scale, Shield, Swords } from "lucide-react";
import { LAND_MS, matchFrame } from "../../../lib/games/matchView";
import { DIRS, SIM, isGoal, spotRole } from "../../../lib/games/matchSim";
import { matchReport, teamTotals } from "../../../lib/games/matchStats";
import { useInView } from "../../../lib/games/useInView";
import { play, useCountdownTicks } from "../../../lib/sound";
import { FONT } from "../common/ui";
import { shortName } from "./AuctionParts";

import { tr } from "../../../i18n";

// The match screen. Three parts that never change size, whatever happens (a penalty, the break):
// the scoreboard; the stage (the pitch seen from above, which comes alive for the big moments
// and holds the penalty and the half-time talk); and the commentary, line by line, newest on top.

export const MATCH_KEYFRAMES = `
@keyframes mtScore { 0% { transform: scale(1); } 35% { transform: scale(1.45); } 100% { transform: scale(1); } }
@keyframes mtPulse { 0%,100% { opacity: 1; } 50% { opacity: .35; } }
@keyframes mtPath { 0% { left: var(--x0); top: var(--y0); } 40% { left: var(--x1); top: var(--y1); } 72% { left: var(--x2); top: var(--y2); } 100% { left: var(--x3); top: var(--y3); } }
@keyframes mtIdle { 0%,100% { left: 50%; top: 50%; } 25% { left: 44%; top: 40%; } 50% { left: 56%; top: 58%; } 75% { left: 47%; top: 63%; } }
@keyframes mtFade { from { opacity: 0; } to { opacity: 1; } }
@keyframes mtLine { from { opacity: 0; transform: translateY(-10px); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { [data-match] * { animation-duration: 1ms !important; animation-iteration-count: 1 !important; } }
`;

const CREST = "M30 2 56 9v27c0 16-13 25-26 30C17 61 4 52 4 36V9Z";
const FILL = { A: "#2b5dff", B: "#f5b83d" };

/** "Oyunçu 1" and "Oyunçu 2" would both be an "O": unnamed players get their number. */
const mark = (name) => (/\s\d$/.test(String(name)) ? String(name).slice(-1) : (String(name)[0] ?? "?").toUpperCase());

/** The team's crest is the player's own profile photo. */
export function Crest({ side, name, avatar, bot = false, logo = false, className = "h-16 w-14" }) {
  const id = useId();
  const [broken, setBroken] = useState(false);
  const photo = avatar && !broken;
  return (
    <span className={`relative block shrink-0 ${className}`}>
      <svg viewBox="0 0 60 68" className="h-full w-full drop-shadow-[0_3px_6px_rgba(0,0,0,.3)]" aria-hidden="true">
        <defs>
          <clipPath id={`${id}c`}>
            <path d={CREST} />
          </clipPath>
        </defs>
        <path d={CREST} fill={bot ? "#1a2336" : FILL[side]} />
        {photo && logo ? <path d={CREST} fill="#f4f6fb" /> : null}
        {photo ? (
          <image
            href={avatar}
            x={logo ? 13 : 2}
            y={logo ? 12 : 0}
            width={logo ? 34 : 56}
            height={logo ? 38 : 68}
            preserveAspectRatio={logo ? "xMidYMid meet" : "xMidYMid slice"}
            clipPath={`url(#${id}c)`}
            onError={() => setBroken(true)}
          />
        ) : null}
        <path d={CREST} fill="none" stroke="#fff" strokeOpacity=".85" strokeWidth="3" strokeLinejoin="round" />
      </svg>
      {!photo ? (
        <span className={`absolute inset-x-0 top-[44%] grid -translate-y-1/2 place-items-center ${FONT} text-lg font-black ${side === "B" && !bot ? "text-[#1c1300]" : "text-white"}`}>
          {bot ? <Bot className="h-1/2 w-1/2 min-h-4 min-w-4" /> : mark(name)}
        </span>
      ) : null}
    </span>
  );
}

function Ball({ className = "h-5 w-5" }) {
  return (
    <svg viewBox="0 0 24 24" className={`shrink-0 ${className}`} aria-hidden="true">
      <circle cx="12" cy="12" r="10.5" fill="#fff" stroke="#10151f" strokeWidth="1.4" />
      <path d="m12 7.3 4.3 3.1-1.6 5H9.3l-1.6-5Z" fill="#10151f" />
      <path d="M12 7.3V2M16.3 10.4l5-1.8M14.7 15.4l3.2 4.3M9.3 15.4l-3.2 4.3M7.7 10.4l-5-1.8" stroke="#10151f" strokeWidth="1.4" />
    </svg>
  );
}

/* ---------- Who did what ---------- */

/** A stable small number from an event, so the same moment always reads and moves the same way. */
const vary = (e, n) => (e.minute * 31 + String(e.playerId).length * 7 + String(e.playerId).charCodeAt(0)) % n;

function useNames(lookup) {
  return (id) => {
    const name = lookup(id)?.name ?? "";
    return shortName(name) || name;
  };
}

const DIR_LABEL = { L: () => tr("Sola"), C: () => tr("Ortaya"), R: () => tr("Sağa") };

/**
 * The commentator: the build-up (`lead`, shown at once) and how it ends (`end`, once the ball has
 * arrived, so a line never gives a goal away before it happens).
 */
function commentary(e, nameOf, keeperOf) {
  const p = nameOf(e.playerId);
  const a = e.assistId ? nameOf(e.assistId) : "";
  const v = vary(e, 3);
  const line = (lead, end = "") => ({ lead, end });
  switch (e.type) {
    case "chance":
      return line(
        {
          pass: tr("{p} dəqiq ötürmə ilə hücumu başladır", { p }),
          dribble: [tr("{p} topla irəliləyir, rəqibi keçir", { p }), tr("{p} driblinqlə cərimə meydançasına yaxınlaşır", { p })][v % 2],
          cross: tr("{p} cinahdan topu cərimə meydançasına asır", { p }),
          run: tr("{p} müdafiənin arxasına qaçış edir", { p }),
        }[e.kind] ?? tr("{p} topla irəliləyir, rəqibi keçir", { p }),
        [tr("Amma müdafiə topu uzaqlaşdırır"), tr("Top auta çıxır"), tr("Qapıçı topu götürür")][v],
      );
    case "goal": {
      const lead =
        e.how === "header"
          ? tr("{a} çarpaz ötürür, {p} başla vurur", { a, p })
          : e.how === "long"
            ? tr("{p} uzaqdan vurur", { p })
            : e.how === "solo"
              ? tr("{p} iki müdafiəçini keçir və vurur", { p })
              : e.how === "tap"
                ? tr("Qarışıqlıq! {p} topu qapıya itələyir", { p })
                : a
                  ? tr("{a} ötürür, {p} vurur", { a, p })
                  : tr("{p} vurur", { p });
      return line(lead, tr("QOL!"));
    }
    case "save":
      return line(tr("{p} qapıya zərbə endirir", { p }), [tr("{k} topu qurtarır!", { k: a }), tr("{k} yerindədir!", { k: a })][v % 2]);
    case "miss":
      return v % 2
        ? line(tr("{p} üstdən vurur", { p }), tr("top tribunaya uçdu"))
        : line(tr("{p} vurur", { p }), tr("top qapının yanından keçdi"));
    case "post":
      return line(tr("{p} vurur", { p }), tr("DİRƏK! Top qapı dirəyinə dəydi"));
    case "offside":
      return e.goal
        ? line(tr("{p} topu tora göndərir", { p }), tr("amma bayraq qalxır — ofsayd, qol sayılmır!"))
        : line(tr("{p} qapıya doğru qaçır", { p }), tr("ofsayd! Hakim oyunu dayandırır"));
    case "corner":
      return line(tr("Künc zərbəsi"), tr("{p} topu cərimə meydançasına göndərir", { p }));
    case "freekick":
      return line(tr("Kobud oyun, cərimə zərbəsi"), tr("{p} topu divarın üstündən vurur", { p }));
    case "yellow":
      return line(tr("Sarı vərəqə: {p} kobud oynadı", { p }));
    case "red":
      return line(e.second ? tr("İkinci sarı — qırmızı! {p} meydanı tərk edir", { p }) : tr("Qırmızı vərəqə! {p} meydanı tərk edir", { p }));
    case "penalty":
      if (e.ok === undefined) return line(tr("PENALTİ! Cərimə meydançasında kobud oyun — {p} topu ağ nöqtəyə qoyur", { p }));
      if (e.ok) return line(tr("{p} penaltini vurur", { p }), tr("QOL!"));
      if (e.how === "save") return line(tr("{p} penaltini vurur", { p }), tr("{k} qurtarır!", { k: keeperOf(e) }));
      if (e.how === "post") return line(tr("{p} penaltini vurur", { p }), tr("DİRƏK!"));
      return line(tr("{p} penaltini vurur", { p }), tr("top qapıdan kənara getdi"));
    default:
      return line("");
  }
}

/* ---------- The commentary feed ---------- */

/**
 * Lines grouped by event, newest event first; within one, in the order they were said.
 * The event still in the air (the moment) has only its build-up.
 */
function feedOf({ match, frame, now, nameOf, keeperOf }) {
  const groups = [];
  const score = Object.fromEntries(match.sides.map((s) => [s, 0]));
  const add = (e, landed) => {
    const { lead, end } = commentary(e, nameOf, keeperOf);
    const lines = [];
    if (lead) lines.push({ text: lead });
    if (e.type === "penalty" && e.ok !== undefined)
      lines.push({ text: tr("{p}: {shot} — {k}: {dive}", { p: nameOf(e.playerId), shot: DIR_LABEL[e.shot](), k: keeperOf(e), dive: DIR_LABEL[e.dive]() }) });
    if (end && landed) {
      const goal = isGoal(e);
      if (goal) score[e.side]++;
      lines.push(
        goal
          ? { text: end, goal: true, sub: `${nameOf(e.playerId)} · ${score[match.sides[0]]}:${score[match.sides[1]]}` }
          : { text: end },
      );
    } else if (isGoal(e)) score[e.side]++;
    if (e.type === "yellow" || e.type === "red") lines[lines.length - 1].card = e.type;
    // One event a minute at most: minute, side and type name it (the same while in the air and after).
    groups.push({ key: `${e.minute}-${e.side}-${e.type}`, side: e.side, minute: e.minute, lines });
  };
  frame.events.forEach((e) => add(e, true));
  if (frame.moment && now - frame.moment.at < LAND_MS) add(frame.moment.event, false);
  frame.kicks.forEach((k, i) => {
    const how = k.ok ? tr("QOL!") : k.how === "save" ? tr("Qurtardı") : k.how === "post" ? tr("Dirək") : tr("Yan keçdi");
    groups.push({
      key: `k${i}`,
      side: k.side,
      minute: null,
      lines: [{ text: `${nameOf(k.playerId)}: ${DIR_LABEL[k.shot]()} — ${k.keeperId != null ? nameOf(k.keeperId) : tr("Qapıçı yoxdur")}: ${DIR_LABEL[k.dive]()}` }, { text: how, goal: k.ok }],
    });
  });
  return groups.reverse().slice(0, 16);
}

function Feed({ groups, teams, className }) {
  const [a] = teams;
  return (
    <ol aria-live="polite" className={`flex flex-col gap-1.5 overflow-y-auto overscroll-contain p-0 pr-0.5 ${className}`}>
      {groups.length === 0 ? (
        <li className={`grid flex-1 list-none place-items-center rounded-2xl border border-dashed border-edge p-4 text-center ${FONT} text-sm text-muted`}>
          {tr("Oyun başladı, top ortadadır")}
        </li>
      ) : null}
      {groups.map((g, gi) =>
        g.lines.map((l, li) => {
          const mine = g.side === a.key;
          const newest = gi === 0 && li === g.lines.length - 1;
          return (
            <li
              key={`${g.key}-${li}`}
              className={`relative flex min-h-11 list-none flex-col items-center justify-center rounded-2xl px-12 py-1.5 text-center ${
                mine ? "bg-accent text-white" : "bg-yellow text-on-yellow"
              } ${newest ? "shadow-[0_0_0_2px_var(--fg-surface),0_0_0_4px_var(--fg-ink)]" : ""} ${gi > 5 ? "opacity-70" : ""}`}
              style={{ animation: "mtLine .35s ease-out both" }}
            >
              {li === 0 && g.minute != null ? (
                <span
                  className={`absolute left-1.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full border-2 ${FONT} text-xs font-bold ${
                    mine ? "border-white/85" : "border-on-yellow/70"
                  }`}
                >
                  {g.minute}'
                </span>
              ) : null}
              <span className={`${FONT} leading-tight ${l.goal ? "text-xl font-black uppercase tracking-[0.1em]" : "text-sm font-semibold sm:text-[15px]"}`}>{l.text}</span>
              {l.sub ? <span className={`${FONT} text-xs font-semibold opacity-80`}>{l.sub}</span> : null}
              {l.goal ? <Ball className="absolute right-2 top-1/2 h-7 w-7 -translate-y-1/2" /> : null}
              {l.card ? (
                <span className={`absolute right-3 top-1/2 h-6 w-4 -translate-y-1/2 rounded-[3px] shadow ${l.card === "red" ? "bg-[#e5322d]" : "bg-[#ffd52e] ring-1 ring-black/20"}`} />
              ) : null}
            </li>
          );
        }),
      )}
    </ol>
  );
}

/* ---------- The stage: the pitch ---------- */

function PitchLines() {
  return (
    <svg viewBox="0 0 800 420" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden="true">
      <g fill="none" stroke="#fff" strokeOpacity=".32" strokeWidth="2" vectorEffect="non-scaling-stroke">
        <rect x="20" y="16" width="760" height="388" rx="4" />
        <line x1="400" y1="16" x2="400" y2="404" />
        <circle cx="400" cy="210" r="56" />
        <rect x="20" y="104" width="112" height="212" />
        <rect x="20" y="160" width="40" height="100" />
        <rect x="668" y="104" width="112" height="212" />
        <rect x="740" y="160" width="40" height="100" />
      </g>
    </svg>
  );
}

/** Moments played out on the pitch: a shot and where it ends. The rest is told in words only. */
const LIVE = new Set(["goal", "save", "post", "miss"]);
const isLive = (e) => LIVE.has(e.type) || (e.type === "offside" && e.goal);

const LANES = [28, 50, 72];

/** Four points of the ball's path for a team attacking to the right (x, y in % of the pitch). */
function pathOf(e) {
  const y = LANES[vary(e, 3)];
  const wing = y < 50 ? 10 : 90;
  switch (e.type) {
    case "goal":
      if (e.how === "header") return [[66, wing], [82, wing < 50 ? 24 : 76], [89, 46], [98.5, 49]];
      if (e.how === "long") return [[52, y], [68, y], [96, 42], [98.5, 43]];
      if (e.how === "solo") return [[54, y], [76, y < 50 ? y + 10 : y - 10], [88, 50], [98.5, 51]];
      if (e.how === "tap") return [[80, 38], [89, 58], [93, 47], [98.5, 49]];
      return [[56, y], [78, y], [95, 48], [98.5, 50]];
    case "save":
      return [[58, y], [79, y], [95, 47], [90, y < 50 ? 34 : 66]];
    case "post":
      return [[58, y], [79, y], [97, 40], [86, 22]];
    case "miss":
      return [[58, y], [79, y], [97, y < 50 ? 30 : 70], [101, y < 50 ? 16 : 84]];
    case "offside":
      return [[54, y], [74, y], [90, 50], [98.5, 50]];
    default:
      return [[50, y], [52, y], [54, y], [55, y]];
  }
}

const LINE_X = { GK: 5, DF: 20, MF: 34, FW: 46 };

/** Where everybody stands; `push` moves an attacking side up and pulls a defending one back. */
function formation(players, push) {
  const out = new Map();
  for (const pos of ["GK", "DF", "MF", "FW"]) {
    const line = players.filter((p) => (LINE_X[p.pos] === undefined ? "MF" : p.pos) === pos);
    const gap = Math.min(22, 76 / Math.max(1, line.length));
    line.forEach((p, i) => {
      let x = LINE_X[pos];
      // Attacking: up the pitch. Defending: back, and standing between the attackers, not on them.
      if (push > 0) x = { GK: 9, DF: 44, MF: 60, FW: 75 }[pos];
      if (push < 0) x = { GK: 4, DF: 11, MF: 22, FW: 38 }[pos];
      const y = 50 + (i - (line.length - 1) / 2) * gap + (push < 0 && pos !== "GK" ? gap / 2 : 0);
      out.set(p.id, [x, Math.max(9, Math.min(91, y))]);
    });
  }
  return out;
}

function Stage({ frame, now, teams, squads, sides, nameOf }) {
  const moment = frame.moment && isLive(frame.moment.event) ? frame.moment : null;
  const e = moment?.event;
  const landed = moment ? now - moment.at >= LAND_MS : false;
  const left = teams[0].key;
  const right = (side) => side === left; // the left team attacks to the right
  const flip = (side, [x, y]) => (right(side) ? [x, y] : [100 - x, y]);
  const sentOff = new Set(frame.events.filter((x) => x.type === "red").map((x) => x.playerId));

  // Everybody's spot this instant.
  const dots = [];
  for (const side of sides) {
    const players = (squads?.[side]?.players ?? []).filter((p) => !sentOff.has(p.id));
    const push = !e ? 0 : e.side === side ? 1 : -1;
    const spots = formation(players, push);
    for (const p of players) dots.push({ id: p.id, side, gk: p.pos === "GK", at: flip(side, spots.get(p.id)) });
  }
  let path = null;
  if (e) {
    path = pathOf(e).map((pt) => flip(e.side, pt));
    const shooter = dots.find((d) => d.id === e.playerId);
    if (shooter) shooter.at = path[e.how === "header" ? 2 : 1];
    const helper = e.type === "goal" && e.assistId ? dots.find((d) => d.id === e.assistId) : null;
    if (helper) helper.at = path[0];
    for (const d of dots) if (d.id === e.playerId || d.id === helper?.id) d.star = true;
  }
  const vars = path ? Object.fromEntries(path.flatMap(([x, y], i) => [[`--x${i}`, `${x}%`], [`--y${i}`, `${y}%`]])) : null;
  const caption = e ? commentary(e, nameOf, () => "") : null;

  return (
    <div className="relative h-full overflow-hidden rounded-2xl bg-[repeating-linear-gradient(90deg,#2f6b2c_0_6.25%,#357632_6.25%_12.5%)] shadow-[inset_0_0_50px_rgba(0,0,0,.35)]">
      <PitchLines />
      <span aria-hidden="true" className="absolute left-0 top-[40%] h-[20%] w-[1.6%] rounded-r-sm border-y-2 border-r-2 border-white/80" />
      <span aria-hidden="true" className="absolute right-0 top-[40%] h-[20%] w-[1.6%] rounded-l-sm border-y-2 border-l-2 border-white/80" />

      {dots.map((d) => (
        <span
          key={`${d.side}-${d.id}`}
          className="absolute z-10 -translate-x-1/2 -translate-y-1/2 transition-[left,top] duration-700 ease-out"
          style={{ left: `${d.at[0]}%`, top: `${d.at[1]}%` }}
        >
          <span
            className={`grid h-5 w-5 place-items-center rounded-full border-2 ${FONT} text-[10px] font-black shadow-[0_2px_4px_rgba(0,0,0,.4)] sm:h-6 sm:w-6 sm:text-[11px] ${
              d.side === left
                ? d.gk
                  ? "border-white bg-[#0d1530] text-white"
                  : "border-white bg-[#2b5dff] text-white"
                : d.gk
                  ? "border-[#1c1300] bg-white text-[#1c1300]"
                  : "border-[#1c1300]/70 bg-[#f5b83d] text-[#1c1300]"
            } ${d.star ? "ring-2 ring-white ring-offset-1 ring-offset-black/30" : ""}`}
          >
            {mark(nameOf(d.id).replace(/^\S\.\s*/, ""))}
          </span>
          {d.star ? (
            <span className={`absolute left-1/2 top-full mt-0.5 -translate-x-1/2 whitespace-nowrap rounded bg-black/70 px-1.5 ${FONT} text-[10px] font-bold text-white sm:text-xs`}>
              {nameOf(d.id)}
            </span>
          ) : null}
        </span>
      ))}

      {path ? (
        <span
          key={`${e.minute}-${e.type}-${e.playerId}`}
          aria-hidden="true"
          className="absolute z-20 -ml-2 -mt-2 block h-4 w-4"
          style={{ ...vars, animation: `mtPath ${LAND_MS + 100}ms cubic-bezier(.35,.6,.45,1) both` }}
        >
          <Ball className="h-4 w-4 drop-shadow-[0_0_6px_rgba(255,255,255,.8)]" />
        </span>
      ) : (
        <span aria-hidden="true" className="absolute z-20 -ml-2 -mt-2 block h-4 w-4" style={{ animation: "mtIdle 8s ease-in-out infinite" }}>
          <Ball className="h-4 w-4 drop-shadow-[0_2px_3px_rgba(0,0,0,.5)]" />
        </span>
      )}

      {/* Live: a badge and the line being said, over the pitch */}
      {moment ? (
        <>
          <span className={`absolute left-2.5 top-2.5 z-30 inline-flex items-center gap-1.5 rounded-full bg-black/65 px-2.5 py-1 ${FONT} text-[11px] font-bold uppercase tracking-wider text-white`}>
            <span className="h-2 w-2 rounded-full bg-[#ff5252]" style={{ animation: "mtPulse 1s ease-in-out infinite" }} />
            {tr("Canlı an")}
          </span>
          <span
            key={landed ? "end" : "lead"}
            className={`absolute inset-x-3 bottom-3 z-30 mx-auto w-fit max-w-[calc(100%-1.5rem)] rounded-2xl px-4 py-2 text-center ${FONT} text-sm font-bold leading-snug shadow-lg sm:text-base ${
              e.side === left ? "bg-accent text-white" : "bg-yellow text-on-yellow"
            }`}
            style={{ animation: "mtFade .3s ease-out both" }}
          >
            {landed && caption.end ? caption.end : `${caption.lead}…`}
          </span>
        </>
      ) : null}

      <span className={`absolute bottom-1 left-3 ${moment ? "hidden" : ""} max-w-[40%] truncate ${FONT} text-[10px] font-bold uppercase tracking-wider text-white/60 sm:text-xs`}>
        {teams[0].name} ⟶
      </span>
      <span className={`absolute bottom-1 right-3 ${moment ? "hidden" : ""} max-w-[40%] truncate text-right ${FONT} text-[10px] font-bold uppercase tracking-wider text-white/60 sm:text-xs`}>
        ⟵ {teams[1].name}
      </span>
    </div>
  );
}

/* ---------- The stage: a penalty ---------- */

function TimerRing({ leftMs, total }) {
  const r = 20;
  const c = 2 * Math.PI * r;
  return (
    <span className="relative block h-14 w-14 shrink-0">
      <svg viewBox="0 0 48 48" className="h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="24" cy="24" r={r} fill="none" stroke="currentColor" strokeWidth="4" className="text-line/15" />
        <circle cx="24" cy="24" r={r} fill="none" stroke="var(--fg-accent)" strokeWidth="4" strokeLinecap="round" strokeDasharray={`${(c * leftMs) / total} ${c}`} />
      </svg>
      <span className={`absolute inset-0 grid place-items-center ${FONT} text-xl font-black text-ink`}>{Math.ceil(leftMs / 1000)}</span>
    </span>
  );
}

function ShootoutTally({ frame, teams }) {
  const rows = Math.max(5, Math.ceil(frame.kicks.length / 2));
  return (
    <div className="space-y-1">
      {teams.map((team) => {
        const kicks = frame.kicks.filter((k) => k.side === team.key);
        return (
          <div key={team.key} className="flex items-center gap-2">
            <span className={`w-20 shrink-0 truncate ${FONT} text-xs font-bold text-ink sm:w-32 sm:text-sm`}>{team.name}</span>
            <span className="flex flex-wrap gap-1">
              {Array.from({ length: Math.max(rows, kicks.length) }, (_, i) => (
                <span
                  key={i}
                  className={`grid h-5 w-5 place-items-center rounded-full ${FONT} text-[10px] font-black ${
                    !kicks[i] ? "border-2 border-line/20" : kicks[i].ok ? "bg-good text-white" : "bg-bad text-white"
                  }`}
                >
                  {kicks[i] ? (kicks[i].ok ? "✓" : "✕") : ""}
                </span>
              ))}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function Penalty({ frame, match, now, teams, nameOf, onSpot, sameScreen }) {
  const spot = frame.spot;
  const kicker = teams.find((t) => t.key === spot.side);
  const keeperTeam = teams.find((t) => t.key !== spot.side);
  const shootout = spot.kind === "shootout";
  const event = shootout ? null : match.events[spot.index];

  // Who chooses now on this screen. On one screen the kicker goes first, then the keeper.
  const needs = (team, role) => team?.controls && !spot.picks[role];
  let chooser = null;
  if (!spot.result) {
    if (needs(kicker, "shot")) chooser = { team: kicker, role: "shot" };
    else if (needs(keeperTeam, "dive") && (!sameScreen || spot.picks.shot)) chooser = { team: keeperTeam, role: "dive" };
  }
  const mine = (kicker?.controls && spot.picks.shot) || (keeperTeam?.controls && spot.picks.dive);
  const leftMs = Math.max(0, spot.until - now);
  useCountdownTicks(Math.ceil(leftMs / 1000), Boolean(chooser));
  const keeperName = spot.keeperId != null ? nameOf(spot.keeperId) : tr("Qapıçı yoxdur");
  const result = spot.result;
  const word = result ? (result.ok ? tr("QOL!") : result.how === "save" ? tr("QURTARDI!") : result.how === "post" ? tr("DİRƏK!") : tr("YAN KEÇDİ!")) : "";
  const picked = chooser ? null : spot.picks;

  return (
    <div className="flex h-full flex-col gap-2.5 overflow-y-auto rounded-2xl border border-edge bg-surface-2 p-3 sm:gap-3 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={`${FONT} text-2xl font-black uppercase leading-none text-ink sm:text-3xl`}>
            {shootout ? tr("Penaltilər") : tr("Penalti!")}
            {event ? <span className="ml-2 text-muted">{event.minute}'</span> : null}
          </p>
          <p className={`mt-1 truncate ${FONT} text-sm text-muted`}>
            {tr("{p} vurur · {k} qapıda", { p: nameOf(spot.takerId), k: keeperName })}
          </p>
        </div>
        {!result ? <TimerRing leftMs={leftMs} total={SIM.spotMs} /> : null}
      </div>
      {shootout ? <ShootoutTally frame={frame} teams={teams} /> : null}

      {result ? (
        <div className="grid flex-1 place-content-center gap-2 text-center">
          <p className={`${FONT} text-base font-semibold text-ink-soft`}>
            {tr("{p}: {shot} — {k}: {dive}", { p: nameOf(spot.takerId), shot: DIR_LABEL[result.shot](), k: keeperName, dive: DIR_LABEL[result.dive]() })}
          </p>
          <p className={`${FONT} text-4xl font-black uppercase tracking-[0.08em] sm:text-5xl ${result.ok ? "text-good-hi" : "text-bad-hi"}`}>{word}</p>
        </div>
      ) : (
        <>
          <p className={`${FONT} text-base font-bold text-ink sm:text-lg`}>
            {chooser
              ? chooser.role === "shot"
                ? sameScreen
                  ? tr("{team}: topu hara vurursan? (rəqib baxmasın)", { team: chooser.team.name })
                  : tr("Hara vurursan?")
                : sameScreen
                  ? tr("{team}: qapıçı hara tullanır?", { team: chooser.team.name })
                  : tr("Qapıçı hara tullansın?")
              : mine
                ? tr("Seçimin qəbul olundu, rəqib seçir…")
                : tr("Oyunçular seçir…")}
          </p>
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            {DIRS.map((dir) => {
              const chosen = picked && ((kicker?.controls && picked.shot === dir) || (keeperTeam?.controls && picked.dive === dir));
              return (
                <button
                  key={dir}
                  type="button"
                  disabled={!chooser}
                  onClick={() => {
                    play("tap");
                    onSpot?.(chooser.team.key, dir);
                  }}
                  className={`relative h-14 rounded-xl border-2 ${FONT} text-lg font-black uppercase transition-colors duration-150 sm:h-20 sm:text-2xl ${
                    chosen
                      ? "border-accent bg-accent text-white"
                      : "border-edge bg-surface text-ink enabled:hover:border-accent enabled:hover:text-accent-hi disabled:opacity-50"
                  }`}
                >
                  {DIR_LABEL[dir]()}
                  {chosen ? <Check className="absolute right-1.5 top-1.5 h-4 w-4" strokeWidth={3} /> : null}
                </button>
              );
            })}
          </div>
          <p className={`${FONT} text-xs text-muted`}>{tr("Seçməsən, vaxt bitəndə təsadüfi seçilir.")}</p>
        </>
      )}
    </div>
  );
}

/* ---------- The stage: half-time ---------- */

const TACTIC_LIST = [
  { key: "attack", Icon: Swords, label: () => tr("Hücum"), sub: () => tr("çox qol, çox risk") },
  { key: "balance", Icon: Scale, label: () => tr("Balans"), sub: () => tr("olduğu kimi") },
  { key: "defend", Icon: Shield, label: () => tr("Müdafiə"), sub: () => tr("hesabı qoru") },
];

function TacticPicker({ team, value, done, onPick, many }) {
  return (
    <div className="min-w-0">
      {many ? <p className={`mb-1 truncate ${FONT} text-sm font-bold text-ink`}>{team.name}</p> : null}
      <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
        {TACTIC_LIST.map(({ key, Icon, label, sub }) => {
          const on = value === key;
          return (
            <button
              key={key}
              type="button"
              disabled={done}
              aria-pressed={on}
              onClick={() => onPick(team.key, key)}
              className={`relative flex min-w-0 flex-col items-center gap-0.5 rounded-xl border-2 px-1 py-2 text-center transition-[border-color,background-color,opacity] duration-200 ${
                on ? "border-accent bg-accent/15" : "border-edge bg-surface enabled:hover:border-accent/60"
              } ${done && !on ? "opacity-40" : ""}`}
            >
              <Icon className={`h-5 w-5 ${on ? "text-accent-hi" : "text-ink"}`} />
              <span className={`${FONT} text-sm font-bold leading-none text-ink sm:text-base`}>{label()}</span>
              <span className={`${FONT} text-[11px] leading-tight text-muted`}>{sub()}</span>
              {on ? <Check className="absolute right-1.5 top-1.5 h-3.5 w-3.5 text-accent-hi" strokeWidth={3.5} /> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Break({ frame, teams, picks, onTactic }) {
  const mine = teams.filter((t) => t.controls);
  useCountdownTicks(frame.left, true);
  return (
    <div className="flex h-full flex-col gap-2.5 overflow-y-auto rounded-2xl border border-edge bg-surface-2 p-3 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <p className={`${FONT} text-lg font-bold text-ink sm:text-xl`}>
          {mine.length ? tr("Fasilə: ikinci hissə üçün taktika seç") : tr("Fasilə")}
        </p>
        <span className={`shrink-0 ${FONT} text-2xl font-black ${frame.left <= 5 ? "text-bad-hi" : "text-ink"}`}>{frame.left}</span>
      </div>
      <div className={`grid gap-2.5 ${mine.length > 1 ? "sm:grid-cols-2" : ""}`}>
        {mine.map((team) => (
          <TacticPicker key={team.key} team={team} value={picks[team.key]} done={Boolean(picks[team.key])} onPick={onTactic} many={mine.length > 1} />
        ))}
      </div>
      <p className={`${FONT} text-sm text-muted`}>
        {mine.some((t) => !picks[t.key])
          ? tr("Seçməsən, komandan olduğu kimi oynayacaq.")
          : mine.length
            ? tr("Seçimin qəbul olundu, komandalar meydana qayıdır…")
            : tr("Komandalar taktika seçir…")}
      </p>
    </div>
  );
}

/* ---------- The scoreboard ---------- */

function MinuteRing({ frame }) {
  const r = 19;
  const c = 2 * Math.PI * r;
  const label = frame.intro
    ? "0'"
    : { first: `${frame.minute}'`, second: `${frame.minute}'`, spot: `${frame.minute}'`, break: tr("FS"), pens: tr("PEN") }[frame.phase] ?? tr("SON");
  return (
    <span className="relative block h-12 w-12 sm:h-14 sm:w-14">
      <svg viewBox="0 0 44 44" className="h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="22" cy="22" r={r} fill="none" stroke="currentColor" strokeWidth="3.5" className="text-line/15" />
        <circle cx="22" cy="22" r={r} fill="none" stroke="var(--fg-ink)" strokeWidth="3.5" strokeLinecap="round" strokeDasharray={`${(c * Math.min(90, frame.intro ? 0 : frame.minute)) / 90} ${c}`} />
      </svg>
      <span className={`absolute inset-0 grid place-items-center ${FONT} text-sm font-black text-ink sm:text-base`}>{label}</span>
    </span>
  );
}

/**
 * @param teams two entries, left then right: { key, name, avatar, bot, controls, total, logo }
 * @param squads the match teams by side key, for the players on the pitch and the live ratings
 * @param picks tactic already chosen per team key (half-time)
 * @param onSpot (teamKey, "L" | "C" | "R") at a penalty: the kicker's corner or the keeper's dive
 * @param lookup id -> player (defaults to the game data); Ultimate 11's legends are not all in it
 */
export default function MatchBoard({ data, match, now, teams, squads, picks = {}, onTactic, onSpot, sameScreen = false, lookup, actions = null }) {
  const frame = matchFrame(match, now);
  const { score, events } = frame;
  const [a, b] = teams;
  const sides = [a.key, b.key];
  const find = lookup ?? ((id) => data.playersById.get(id));
  const nameOf = useNames(find);
  const keeperOf = (e) => (e.keeperId != null ? nameOf(e.keeperId) : tr("Müdafiəçi"));
  // The score on top matters most; keep the board on screen when the phase changes.
  const board = useInView(`${match.phase}`, 420);

  // Sounds follow what is on screen, so a reconnect in the 60th minute doesn't replay the first half.
  const seen = useRef(null);
  const count = events.length;
  useEffect(() => {
    if (seen.current !== null && count > seen.current) {
      const last = events[events.length - 1];
      play(
        { goal: "goal", save: "ooh", miss: "ooh", post: "ooh", yellow: "whistle", red: "whistle", penalty: "whistle", offside: "whistle" }[last?.type] ?? "pop",
      );
    }
    seen.current = count;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count]);
  // A penalty (in the match or the shoot-out) sounds when it is taken.
  const spotKey = frame.spot?.result ? `${frame.spot.kind}-${frame.spot.index}` : "";
  useEffect(() => {
    if (spotKey) play(frame.spot.result.ok ? "goal" : "ooh");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spotKey]);
  const whistleKey = frame.intro ? "intro" : frame.phase;
  const firstWhistle = useRef(true);
  useEffect(() => {
    if (!firstWhistle.current && whistleKey !== "intro") play("whistle");
    firstWhistle.current = false;
  }, [whistleKey]);

  const groups = feedOf({ match, frame, now, nameOf, keeperOf });
  const totals = teamTotals(sides, events);
  // The best player so far: worked out again only when something new has happened.
  const best = useMemo(() => {
    if (!squads) return null;
    const live = matchReport(match, squads, events);
    return live.mvp && events.length ? live.mvp : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [squads, events.length, match.phase]);

  const block = (team, right) => (
    <div
      className={`flex min-w-0 items-center gap-2 px-2.5 py-2 sm:gap-3 sm:px-4 ${right ? "flex-row-reverse bg-yellow text-on-yellow" : "bg-accent text-white"}`}
    >
      <Crest side={right ? "B" : "A"} name={team.name} avatar={team.avatar} bot={team.bot} logo={team.logo} className="h-9 w-8 sm:h-12 sm:w-10" />
      <span className={`min-w-0 flex-1 truncate ${FONT} text-sm font-bold uppercase leading-tight sm:text-lg ${right ? "text-right" : ""}`}>{team.name}</span>
      <span key={`${team.key}${score[team.key]}`} className={`${FONT} text-3xl font-black leading-none sm:text-5xl ${score[team.key] ? "animate-[mtScore_0.6s_ease-out]" : ""}`}>
        {score[team.key]}
      </span>
    </div>
  );

  const tile = (label, value) => (
    <div className="min-w-0 rounded-2xl border border-edge bg-surface-2 px-3 py-2">
      <p className={`truncate ${FONT} text-lg font-black leading-tight text-ink sm:text-xl`}>{value}</p>
      <p className={`truncate ${FONT} text-[11px] font-bold uppercase tracking-wider text-muted`}>{label}</p>
    </div>
  );

  let stage;
  if ((frame.phase === "spot" || frame.phase === "pens") && frame.spot)
    stage = <Penalty frame={frame} match={match} now={now} teams={teams} nameOf={nameOf} onSpot={onSpot} sameScreen={sameScreen} />;
  else if (frame.phase === "break") stage = <Break frame={frame} teams={teams} picks={picks} onTactic={onTactic} />;
  else
    stage = (
      <div className="relative h-full">
        <Stage frame={frame} now={now} teams={teams} squads={squads} sides={sides} nameOf={nameOf} />
        {frame.intro || frame.phase === "end" || frame.phase === "over" || frame.phase === "pens" ? (
          <div className="absolute inset-0 z-40 grid place-items-center rounded-2xl bg-black/55 p-4 text-center" style={{ animation: "mtFade .4s ease-out both" }}>
            <div>
              <p className={`${FONT} text-3xl font-black uppercase text-white sm:text-5xl`}>{frame.intro ? tr("Heyətlər meydanda!") : tr("Son fit!")}</p>
              <p className={`mt-2 ${FONT} text-sm font-bold text-white/85 sm:text-lg`}>
                {frame.intro
                  ? tr("Komanda gücü: {a} – {b}", { a: a.total, b: b.total })
                  : `${a.name} ${score[a.key]} : ${score[b.key]} ${b.name}`}
              </p>
              {frame.intro ? <p className={`mx-auto mt-1 max-w-sm ${FONT} text-xs text-white/70 sm:text-sm`}>{tr("Güclü heyətin şansı çoxdur, amma top dairəvidir.")}</p> : null}
            </div>
          </div>
        ) : null}
      </div>
    );

  return (
    <section ref={board} data-match="" className="space-y-3 rounded-2xl border border-edge bg-surface p-2.5 sm:p-4">
      <style>{MATCH_KEYFRAMES}</style>
      <header className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-stretch overflow-hidden rounded-2xl border border-edge">
        {block(a, false)}
        <div className="grid place-items-center bg-surface-2 px-1.5 sm:px-3">
          <MinuteRing frame={frame} />
        </div>
        {block(b, true)}
      </header>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="h-72 sm:h-80 lg:h-[26rem]">{stage}</div>
        <Feed groups={groups} teams={teams} className="h-72 sm:h-80 lg:h-[26rem]" />
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {tile(tr("Zərbə"), `${totals[a.key].shots} · ${totals[b.key].shots}`)}
        {tile(tr("Qapıya"), `${totals[a.key].onTarget} · ${totals[b.key].onTarget}`)}
        {tile(tr("Künc"), `${totals[a.key].corners} · ${totals[b.key].corners}`)}
        {tile(tr("Ən yaxşı oyunçu"), best ? `${nameOf(best.id)} ${best.rating.toFixed(1)}` : "—")}
      </div>
      {actions ? <footer className="flex flex-wrap items-center justify-center gap-3 pt-1">{actions}</footer> : null}
    </section>
  );
}

export { spotRole };
