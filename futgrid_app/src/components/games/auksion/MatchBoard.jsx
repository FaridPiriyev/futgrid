import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Bot, Check, Scale, Shield, Swords } from "lucide-react";
import { TACTICS } from "../../../lib/games/matchSim";
import { LAND_MS, matchFrame } from "../../../lib/games/matchView";
import { DIRS, SIM, isGoal, spotRole } from "../../../lib/games/matchSim";
import { matchReport, teamTotals } from "../../../lib/games/matchStats";
import { vary } from "../../../lib/games/matchScene";
import { shirtNumbers } from "../../../lib/games/shirtNumbers";
import MatchPitch from "./MatchPitch";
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
@keyframes gsBall { 0%,28% { left: 50%; top: 136%; transform: translate(-50%,-50%) scale(1.35); } 100% { left: var(--bx); top: var(--by); transform: translate(-50%,-50%) scale(.6); } }
@keyframes gsBallOff { 0%,26% { left: 50%; top: 136%; transform: translate(-50%,-50%) scale(1.35); } 64% { left: var(--bx); top: var(--by); transform: translate(-50%,-50%) scale(.6); } 100% { left: var(--rx); top: var(--ry); transform: translate(-50%,-50%) scale(var(--rs)); } }
@keyframes gsDive { 0%,30% { left: 50%; bottom: 2%; transform: translateX(-50%) rotate(0deg); } 100% { left: var(--kx); bottom: var(--ky); transform: translateX(-50%) rotate(var(--kr)); } }
@keyframes gsSway { 0%,100% { transform: translateX(-56%); } 50% { transform: translateX(-44%); } }
@keyframes gsNet { 0%,62% { transform: scale(1); } 74% { transform: scale(1.03,1.07); } 100% { transform: scale(1); } }
@keyframes gsWord { 0%,62% { opacity: 0; transform: translate(-50%,-50%) scale(.5); } 76% { opacity: 1; transform: translate(-50%,-50%) scale(1.12); } 100% { opacity: 1; transform: translate(-50%,-50%) scale(1); } }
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
      // the same pick as the pitch (lib/games/matchScene.js): over the bar or past the post
      return vary(e, 2) === 1
        ? line(tr("{p} üstdən vurur", { p }), tr("top tribunaya uçdu"))
        : line(tr("{p} vurur", { p }), tr("top qapının yanından keçdi"));
    case "post":
      return line(tr("{p} vurur", { p }), tr("DİRƏK! Top qapı dirəyinə dəydi"));
    case "offside":
      return e.goal
        ? line(tr("{p} topu tora göndərir", { p }), tr("amma bayraq qalxır — ofsayd, qol sayılmır!"))
        : line(tr("{p} qapıya doğru qaçır", { p }), tr("ofsayd! Hakim oyunu dayandırır"));
    case "corner":
      return line(tr("Künc zərbəsi: {p} topu cərimə meydançasına göndərir", { p }), tr("Müdafiə başla uzaqlaşdırır"));
    case "freekick":
      return line(tr("Cərimə zərbəsi: {p} topu divarın üstündən vurur", { p }), tr("top qapının üstündən keçir"));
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
  return (
    <div className="grid grid-cols-2 gap-x-3">
      {teams.map((team) => {
        const kicks = frame.kicks.filter((k) => k.side === team.key);
        const shown = Array.from({ length: Math.max(5, kicks.length) }, (_, i) => kicks[i] ?? null).slice(-7);
        return (
          <div key={team.key} className="flex min-w-0 items-center gap-1.5">
            <span className={`min-w-0 truncate ${FONT} text-xs font-bold text-ink`}>{team.name}</span>
            <span className="ml-auto flex shrink-0 gap-0.5">
              {shown.map((k, i) => (
                <span
                  key={i}
                  className={`grid h-4 w-4 place-items-center rounded-full ${FONT} text-[9px] font-black ${
                    !k ? "border-2 border-line/20" : k.ok ? "bg-good text-white" : "bg-bad text-white"
                  }`}
                >
                  {k ? (k.ok ? "✓" : "✕") : ""}
                </span>
              ))}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** The keeper, from behind the kicker: gloves up, feet at the bottom (he dives around his feet). */
function Keeper() {
  return (
    <svg viewBox="0 0 60 84" className="h-full w-auto" aria-hidden="true">
      <circle cx="30" cy="12" r="8.5" fill="#f1c7a0" />
      <path d="M25 6c2-4 8-4 10 0" stroke="#3a2a1d" strokeWidth="3" fill="none" />
      <path d="M17 23h26l3 30H14Z" fill="#20c07a" />
      <path d="M30 23v30" stroke="#139a5e" strokeWidth="2" />
      <path d="M18 25 6 9M42 25l12-16" stroke="#20c07a" strokeWidth="7" strokeLinecap="round" />
      <circle cx="5" cy="7" r="5.2" fill="#f4f6fb" stroke="#0d1530" strokeWidth="1.4" />
      <circle cx="55" cy="7" r="5.2" fill="#f4f6fb" stroke="#0d1530" strokeWidth="1.4" />
      <path d="M16 53h12v28H17ZM32 53h12l-1 28H32Z" fill="#0d1530" />
    </svg>
  );
}

const ZONE_X = { L: 15, C: 50, R: 85 };

/**
 * The kick, played out: the keeper dives (or stays), the ball flies to the corner and ends in the
 * net, in his gloves, against the post or past it. Positions in % of the goal frame.
 */
function GoalScene({ spot, seed }) {
  const r = spot.result;
  const high = seed % 2 === 0;
  let ball = null;
  let keeper = null;
  if (r) {
    const sx = ZONE_X[r.shot];
    const dive = { L: ["30%", "10%", "-72deg"], C: ["50%", "16%", "0deg"], R: ["70%", "10%", "72deg"] }[r.dive];
    keeper = { "--kx": dive[0], "--ky": dive[1], "--kr": dive[2] };
    if (r.how === "save") {
      // into his gloves: he reaches the corner he guessed
      const glove = r.shot === "C" ? [50, 34] : [r.shot === "L" ? 13 : 87, 56];
      ball = { name: "gsBall", vars: { "--bx": `${glove[0]}%`, "--by": `${glove[1]}%` } };
    } else if (r.how === "goal") {
      // past him (or past his fingertips into the very corner when he guessed right)
      const corner = r.shot === r.dive && r.shot !== "C" ? [r.shot === "L" ? 7 : 93, 18] : [sx, high ? 26 : 70];
      ball = { name: "gsBall", vars: { "--bx": `${corner[0]}%`, "--by": `${corner[1]}%` } };
    } else if (r.how === "post") {
      const right = r.shot === "R";
      ball = { name: "gsBallOff", vars: { "--bx": right ? "99%" : "1%", "--by": "36%", "--rx": right ? "118%" : "-18%", "--ry": "120%", "--rs": ".9" } };
    } else {
      const right = r.shot === "R" || (r.shot === "C" && seed % 3 === 0);
      ball = { name: "gsBallOff", vars: { "--bx": right ? "108%" : "-8%", "--by": "8%", "--rx": right ? "125%" : "-25%", "--ry": "-30%", "--rs": ".3" } };
    }
  }
  return (
    <div className="relative h-full overflow-hidden rounded-xl bg-[linear-gradient(#0e1631_0,#16244d_38%,#2f6b2c_38%,#367833_100%)]">
      {/* the crowd behind the goal */}
      <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[36%] opacity-40 [background:radial-gradient(circle,#fff_1px,transparent_1.5px)_0_0/9px_7px]" />
      <div className="absolute left-1/2 top-[8%] h-[58%] w-[78%] max-w-[30rem] -translate-x-1/2">
        {/* the net */}
        <span
          aria-hidden="true"
          className="absolute inset-0 border-x-[5px] border-t-[5px] border-white bg-[repeating-linear-gradient(90deg,rgb(255_255_255/.18)_0_1px,transparent_1px_9px),repeating-linear-gradient(0deg,rgb(255_255_255/.18)_0_1px,transparent_1px_9px)] shadow-[0_6px_14px_rgba(0,0,0,.35)]"
          style={r?.ok ? { animation: "gsNet 1.2s ease-out both", transformOrigin: "50% 0" } : undefined}
        />
        <span aria-hidden="true" className="absolute inset-x-[-6%] bottom-0 h-px bg-white/60" />
        <span
          className="absolute bottom-[2%] left-1/2 h-[72%]"
          style={
            keeper
              ? { ...keeper, animation: "gsDive 1.1s cubic-bezier(.3,.6,.3,1) both", transformOrigin: "50% 100%" }
              : { animation: "gsSway 2.4s ease-in-out infinite" }
          }
        >
          <Keeper />
        </span>
        <span
          key={r ? "kick" : "wait"}
          aria-hidden="true"
          className="absolute z-10 block h-6 w-6 sm:h-7 sm:w-7"
          style={ball ? { ...ball.vars, animation: `${ball.name} 1.1s cubic-bezier(.25,.6,.35,1) both` } : { left: "50%", top: "136%", transform: "translate(-50%,-50%) scale(1.35)" }}
        >
          <Ball className="h-full w-full drop-shadow-[0_3px_4px_rgba(0,0,0,.5)]" />
        </span>
      </div>
      {/* the spot */}
      <span aria-hidden="true" className="absolute bottom-[10%] left-1/2 h-1 w-3 -translate-x-1/2 rounded-full bg-white/80" />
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
  const prompt = chooser
    ? chooser.role === "shot"
      ? sameScreen
        ? tr("{team}: topu hara vurursan? (rəqib baxmasın)", { team: chooser.team.name })
        : tr("Hara vurursan?")
      : sameScreen
        ? tr("{team}: qapıçı hara tullanır?", { team: chooser.team.name })
        : tr("Qapıçı hara tullansın?")
    : result
      ? tr("{p}: {shot} — {k}: {dive}", { p: nameOf(spot.takerId), shot: DIR_LABEL[result.shot](), k: keeperName, dive: DIR_LABEL[result.dive]() })
      : mine
        ? tr("Seçimin qəbul olundu, rəqib seçir…")
        : tr("Oyunçular seçir…");
  const picked = (dir) =>
    !chooser && ((kicker?.controls && spot.picks.shot === dir) || (keeperTeam?.controls && spot.picks.dive === dir));

  return (
    <div className="flex h-full flex-col gap-2 rounded-2xl border border-edge bg-surface-2 p-2.5 sm:gap-2.5 sm:p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className={`truncate ${FONT} text-xl font-black uppercase leading-none text-ink sm:text-2xl`}>
            {shootout ? tr("Penaltilər") : tr("Penalti!")}
            {event ? <span className="ml-2 text-muted">{event.minute}'</span> : null}
            <span className={`ml-2 align-middle ${FONT} text-xs font-semibold normal-case text-muted sm:text-sm`}>
              {tr("{p} vurur · {k} qapıda", { p: nameOf(spot.takerId), k: keeperName })}
            </span>
          </p>
          <p className={`mt-1 truncate ${FONT} text-sm font-bold ${chooser ? "text-accent-hi" : "text-ink-soft"}`}>{prompt}</p>
        </div>
        {!result ? <TimerRing leftMs={leftMs} total={SIM.spotMs} /> : null}
      </div>
      {shootout ? <ShootoutTally frame={frame} teams={teams} /> : null}

      <div className="relative min-h-0 flex-1">
        <GoalScene key={`${spot.kind}-${spot.index}`} spot={spot} seed={spot.index + (event?.minute ?? 0)} />
        {result ? (
          <span
            className={`absolute left-1/2 top-[42%] z-20 rounded-xl px-4 py-1 ${FONT} text-3xl font-black uppercase tracking-[0.06em] shadow-xl sm:text-5xl ${
              result.ok ? "bg-good text-white" : "bg-bad text-white"
            }`}
            style={{ animation: "gsWord 1.4s ease-out both" }}
          >
            {word}
          </span>
        ) : null}
      </div>

      {!result ? (
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {DIRS.map((dir) => {
            const chosen = picked(dir);
            return (
              <button
                key={dir}
                type="button"
                disabled={!chooser}
                onClick={() => {
                  play("tap");
                  onSpot?.(chooser.team.key, dir);
                }}
                className={`relative h-12 rounded-xl border-2 ${FONT} text-base font-black uppercase transition-colors duration-150 sm:h-14 sm:text-xl ${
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
      ) : null}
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

/* ---------- The tactic while the ball is rolling ---------- */

function TacticBar({ teams, match, onTactic, disabled }) {
  const mine = teams.filter((t) => t.controls);
  const rival = teams.filter((t) => !t.controls);
  const name = { attack: () => tr("Hücum"), balance: () => tr("Balans"), defend: () => tr("Müdafiə") };
  const Icon = { attack: Swords, balance: Scale, defend: Shield };
  if (!mine.length) return null;
  return (
    <div className={`grid gap-2 ${mine.length > 1 ? "md:grid-cols-2" : ""}`}>
      {mine.map((team) => (
        <div key={team.key} className="flex flex-wrap items-center gap-2 rounded-2xl border border-edge bg-surface-2 px-3 py-2">
          <span className={`${FONT} text-xs font-bold uppercase tracking-wider text-muted`}>
            {mine.length > 1 ? team.name : tr("Taktika")}
          </span>
          <div role="group" aria-label={tr("Taktika")} className="flex flex-1 gap-1.5">
            {TACTICS.map((key) => {
              const T = Icon[key];
              const on = (match.tactics?.[team.key] ?? "balance") === key;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={on}
                  disabled={disabled}
                  onClick={() => {
                    if (on) return;
                    play("tap");
                    onTactic?.(team.key, key);
                  }}
                  className={`inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border-2 px-2 ${FONT} text-sm font-bold transition-colors duration-150 ${
                    on ? "border-accent bg-accent text-white" : "border-edge bg-surface text-ink enabled:hover:border-accent/60"
                  } disabled:opacity-50`}
                >
                  <T className="h-4 w-4" />
                  {name[key]()}
                </button>
              );
            })}
          </div>
          {mine.length === 1 && rival[0] ? (
            <span className={`${FONT} text-xs text-muted`}>
              {tr("Rəqib: {tactic}", { tactic: name[match.tactics?.[rival[0].key] ?? "balance"]() })}
            </span>
          ) : null}
        </div>
      ))}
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
  // Shirt numbers: the same for a player all match (and on the ratings card after it).
  const numbers = useMemo(() => {
    const out = new Map();
    for (const side of sides) for (const [id, n] of shirtNumbers(squads?.[side]?.players ?? [])) out.set(id, n);
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [squads]);
  // What the commentator is saying now, over the pitch: the build-up, then how it ended.
  const moment = frame.moment;
  const caption = (() => {
    if (!moment || frame.phase === "spot" || frame.phase === "pens") return null;
    const line = commentary(moment.event, nameOf, keeperOf);
    const landed = now - moment.at >= LAND_MS;
    const attack = moment.event.type === "yellow" || moment.event.type === "red" ? sides.find((x) => x !== moment.event.side) : moment.event.side;
    return { text: landed && line.end ? line.end : line.end ? `${line.lead}…` : line.lead, side: attack };
  })();
  const playing = (frame.phase === "first" || frame.phase === "second") && !frame.intro;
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
        <MatchPitch match={match} now={now} squads={squads} teams={teams} nameOf={nameOf} numbers={numbers} caption={caption} />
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

      {frame.phase === "first" || frame.phase === "second" || frame.phase === "spot" ? (
        <TacticBar teams={teams} match={match} onTactic={onTactic} disabled={!playing} />
      ) : null}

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
