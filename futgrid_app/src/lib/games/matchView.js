// What the match screen shows at a given moment. Online and local matches share it:
// `match` is either the server's state or the one LocalMatch keeps.
import { SIM, isGoal, matchPlayer, matchTeam, matchWinner, playHalf, playShootout, scoreOf } from "./matchSim";
import { teamStrength } from "./auction";

export function matchFrame(match, now) {
  const { sides, phase, startAt, endsAt, events, shootout } = match;
  const run = Math.max(0, now - startAt);
  let minute = 90;
  if (phase === "first") minute = Math.min(45, Math.floor((run / SIM.halfMs) * 45));
  else if (phase === "break") minute = 45;
  else if (phase === "second") minute = Math.min(90, 45 + Math.floor((run / SIM.halfMs) * 45));
  const shown = events.filter((e) => e.minute <= minute);
  const kicks =
    phase === "pens"
      ? (shootout?.kicks ?? []).slice(0, Math.floor(run / SIM.kickMs))
      : phase === "end"
        ? (shootout?.kicks ?? [])
        : [];
  const made = Object.fromEntries(sides.map((s) => [s, kicks.filter((k) => k.side === s && k.ok).length]));
  return {
    intro: phase === "first" && now < startAt,
    phase,
    minute,
    events: shown,
    score: scoreOf(sides, shown),
    kicks,
    made,
    nextKick: phase === "pens" ? (shootout?.kicks?.[kicks.length] ?? null) : null,
    left: Math.max(0, Math.ceil((endsAt - now) / 1000)),
    lastGoal: [...shown].reverse().find(isGoal) ?? null,
  };
}

/** Final line for the result screen. */
export function matchResult(match) {
  const score = scoreOf(match.sides, match.events);
  return {
    score,
    pens: match.shootout?.score ?? null,
    winner: matchWinner(match.sides, match.events, match.shootout),
    events: match.events,
  };
}

/* ---------- Local matches (against the bot, on one screen) ---------- */

const SIDES = ["A", "B"];

function teamsOf(teams, data) {
  return Object.fromEntries(
    SIDES.map((side) => {
      const picks = teams[side].slots.map((s) => s.pick).filter(Boolean);
      return [side, matchTeam(picks.map((p) => matchPlayer(p.player, p.rating)), teamStrength(teams[side], data).total)];
    }),
  );
}

export function kickOff(teams, data, now) {
  const tactics = { A: "balance", B: "balance" };
  const startAt = now + SIM.introMs;
  const squads = teamsOf(teams, data);
  return {
    sides: SIDES,
    squads,
    phase: "first",
    startAt,
    endsAt: startAt + SIM.halfMs,
    events: playHalf({ sides: SIDES, teams: squads, tactics, half: 1 }, Math.random),
    tactics,
    shootout: null,
  };
}

export function secondHalf(match, tactics, now) {
  const { sides, squads } = match;
  const events = [...match.events, ...playHalf({ sides, teams: squads, tactics, half: 2, events: match.events }, Math.random)];
  const score = scoreOf(sides, events);
  const startAt = now + 600;
  return {
    ...match,
    tactics,
    events,
    shootout: score.A === score.B ? playShootout({ sides, teams: squads, events }, Math.random) : null,
    phase: "second",
    startAt,
    endsAt: startAt + SIM.halfMs,
  };
}

/** The running part is over (or skipped): go to the next one. Half-time waits for the tactics. */
export function advance(match, now) {
  if (match.phase === "first") return { ...match, phase: "break", startAt: now, endsAt: now + SIM.breakMs };
  if (match.phase === "second" && match.shootout)
    return { ...match, phase: "pens", startAt: now, endsAt: now + match.shootout.kicks.length * SIM.kickMs + SIM.endMs };
  if (match.phase === "second") return { ...match, phase: "end", startAt: now, endsAt: now + SIM.endMs };
  return { ...match, phase: "over" };
}
