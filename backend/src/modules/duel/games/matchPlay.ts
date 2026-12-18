// The match two squads play at the end of a duel (Açıq Artırma, Ultimate 11), on the server:
// packages/game-core/src/games/match.ts moves it by the clock; the players send their tactic
// (at half-time or while the ball is rolling) and, at a penalty, their corner or dive.
import {
  TACTICS,
  changeTactic,
  matchDeadline,
  pickSpot,
  secondHalf,
  seeded,
  spotRole,
  startMatch,
  stepMatch,
  type Match,
  type MatchTeam,
  type Tactic,
} from "@futgrid/game-core";
import type { Room } from "../store.js";
import { voteReady, type Ctx } from "./common.js";

export type MatchTeams = Record<string, MatchTeam>;

const base = (room: Room) => room.seed + Number(room.state.lotNo ?? 0) * 7_368_787;

/** A fresh seeded random for each step of the match that needs one (half, kick, missing choice). */
export function matchRandom(room: Room) {
  room.state.rng = Number(room.state.rng ?? 0) + 1;
  return seeded((base(room) + 600 + Number(room.state.rng) * 97) >>> 0);
}

export function beginMatch(room: Room, ctx: Ctx, sides: readonly string[], teams: MatchTeams) {
  const state = room.state;
  state.match = startMatch({ sides, teams, now: ctx.now }, seeded((base(room) + 501) >>> 0));
  state.phase = "match";
  state.ready = [];
  state.deadline = matchDeadline(state.match as Match);
}

/** The deadline has passed: the match moves on (one or more steps). Returns true once it is over. */
export function advanceMatch(room: Room, ctx: Ctx, teams: MatchTeams): boolean {
  const state = room.state;
  let match = state.match as Match;
  for (let i = 0; i < 6 && match.phase !== "over" && matchDeadline(match) <= ctx.now; i++) {
    const before = match.phase;
    match = stepMatch(match, { teams, now: ctx.now, tactics: match.tactics }, matchRandom(room));
    if (match.phase === "break" && before !== "break") state.ready = [];
    if (match === state.match) break;
  }
  state.match = match;
  if (match.phase === "over") return true;
  state.deadline = matchDeadline(match);
  return false;
}

/**
 * A move of the match ("tactic", "spot"); `undefined` when the payload is not about the match.
 * A tactic at half-time also says "ready"; during play it replays the rest of the half.
 */
export function matchMove(room: Room, seat: string, payload: Record<string, unknown>, ctx: Ctx, teams: () => MatchTeams): string | null | undefined {
  const state = room.state;
  if (payload.action === "tactic") {
    const match = state.match as Match | null;
    if (state.phase !== "match" || !match) return "ROUND_OVER";
    if (!match.sides.includes(seat)) return "NOT_YOUR_TURN";
    if (!TACTICS.includes(payload.tactic as Tactic)) return "INVALID_MOVE";
    const tactic = payload.tactic as Tactic;
    if (match.phase === "break") {
      match.tactics = { ...match.tactics, [seat]: tactic };
      voteReady(room, seat);
      if (match.sides.every((side) => (state.ready as string[]).includes(side))) {
        state.match = secondHalf(match, { teams: teams(), tactics: match.tactics, now: ctx.now }, matchRandom(room));
        state.deadline = matchDeadline(state.match as Match);
      }
      return null;
    }
    if (match.phase !== "first" && match.phase !== "second") return "ROUND_OVER";
    state.match = changeTactic(match, seat, tactic, { teams: teams(), now: ctx.now }, matchRandom(room));
    state.deadline = matchDeadline(state.match as Match);
    return null;
  }
  if (payload.action === "spot") {
    const match = state.match as Match | null;
    if (state.phase !== "match" || !match?.spot || match.spot.result) return "ROUND_OVER";
    const role = spotRole(match, seat);
    if (!role) return "NOT_YOUR_TURN";
    if (match.spot.picks[role] || !["L", "C", "R"].includes(String(payload.dir))) return "INVALID_MOVE";
    state.match = pickSpot(match, seat, String(payload.dir), { teams: teams(), now: ctx.now }, matchRandom(room));
    state.deadline = matchDeadline(state.match as Match);
    return null;
  }
  return undefined;
}

/** What the players see: a penalty choice stays secret until both have chosen. */
export function matchView(room: Room) {
  const match = room.state.match as Match | null;
  if (!match?.spot || match.spot.result) return match;
  const { picks } = match.spot;
  return { ...match, spot: { ...match.spot, picks: { shot: Boolean(picks.shot), dive: Boolean(picks.dive) } } };
}
