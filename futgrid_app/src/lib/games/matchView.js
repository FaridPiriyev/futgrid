// What the match screen shows at a given moment. Online and local matches share it:
// `match` is either the server's state or the one LocalMatch keeps (lib/games/matchSim.js).
import {
  isGoal,
  matchDeadline,
  matchMinute,
  matchPlayer,
  matchTeam,
  matchWinner,
  minuteAt,
  scoreOf,
  SIM,
  stepMatch,
} from "./matchSim";
import { teamStrength } from "./auction";

/** How long one moment of play stays on the pitch (the clock stands still meanwhile). */
export const MOMENT_MS = SIM.momentMs;
/** When the ball of a moment reaches its end (the goal, the keeper's gloves…): until then its result is not told. */
export const LAND_MS = 1500;

export function matchFrame(match, now) {
  const { sides, phase } = match;
  const minute = matchMinute(match, now);
  const intro = phase === "first" && now < match.startAt;
  const shown = match.events.filter((e) => e.minute <= minute);
  const kicks = match.shootout?.kicks ?? [];
  const made = Object.fromEntries(sides.map((s) => [s, kicks.filter((k) => k.side === s && k.ok).length]));
  const deadline = matchDeadline(match);

  // The moment being played on the pitch: the latest event of this half, for MOMENT_MS.
  let moment = null;
  if ((phase === "first" || phase === "second") && !intro) {
    const last = shown[shown.length - 1];
    // A penalty has had its own screen (the kick and the dive): no replay on the pitch.
    if (last && last.type !== "penalty" && (match.half === 1 ? last.minute <= 45 : last.minute > 45)) {
      const at = minuteAt(match, last.minute);
      if (now - at < MOMENT_MS) moment = { event: last, at };
    }
  }

  // Until the ball of the moment has arrived, its event is not on the board yet (no spoiler).
  const settled = moment && now - moment.at < LAND_MS ? shown.filter((e) => e !== moment.event) : shown;

  return {
    intro,
    phase,
    minute,
    events: settled,
    score: scoreOf(sides, settled),
    kicks,
    made,
    spot: match.spot ?? null,
    moment,
    deadline,
    left: Math.max(0, Math.ceil((deadline - now) / 1000)),
    lastGoal: [...settled].reverse().find(isGoal) ?? null,
  };
}

/** Final line for the result screen. */
export function matchResult(match) {
  const score = scoreOf(match.sides, match.events);
  return {
    score,
    pens: match.shootout?.kicks?.length ? match.shootout.score : null,
    winner: matchWinner(match.sides, match.events, match.shootout),
    events: match.events,
  };
}

/** Moves a local match on to `now`, as far as the clock allows. */
export function runMatch(match, { teams, now, tactics }, random) {
  let current = match;
  for (let i = 0; i < 12 && current.phase !== "over" && matchDeadline(current) <= now; i++) {
    const next = stepMatch(current, { teams, now, tactics: tactics?.(current) }, random);
    if (next === current) break;
    current = next;
  }
  return current;
}

/** Plays whatever is left at once ("straight to the score"): missing choices are made at random. */
export function finishMatch(match, { teams, tactics }, random) {
  let current = match;
  let clock = Date.now();
  for (let i = 0; i < 3000 && current.phase !== "over"; i++) {
    clock = Math.max(clock, matchDeadline(current));
    current = stepMatch(current, { teams, now: clock, tactics: tactics?.(current) }, random);
  }
  return current;
}

/* ---------- Squads ---------- */

const SIDES = ["A", "B"];

/** The two auction squads as the match engine sees them. */
export function auctionSquads(teams, data) {
  return Object.fromEntries(
    SIDES.map((side) => {
      const picks = teams[side].slots.map((s) => s.pick).filter(Boolean);
      return [side, matchTeam(picks.map((p) => matchPlayer(p.player, p.rating)), teamStrength(teams[side], data).total)];
    }),
  );
}
