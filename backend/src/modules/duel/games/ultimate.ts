import {
  buildUltimateCombos,
  matchWinner,
  scoreOf,
  seeded,
  shuffle,
  ultimateBestSlot,
  ultimateComplete,
  ultimateRating,
  ultimateScore,
  ultimateSpin,
  ultimateTeam,
  comboEraText,
  newUltimateLineup,
  ULTIMATE_ROUNDS,
  type GameData,
  type Match,
  type UltimateCombo,
  type UltimatePlayer,
  type UltimateSlot,
} from "@futgrid/game-core";
import type { Room } from "../store.js";
import { asObject, event, oneOf, seats, voteReady, zeroScores, type Ctx, type GameModule } from "./common.js";
import { advanceMatch, beginMatch, matchMove, matchView, type MatchTeams } from "./matchPlay.js";

/**
 * Ultimate 11 with a friend or an online rival: 11 rounds, and each round the reels stop on a
 * different club and era for each player (one gets Barcelona 2011, the other Real Madrid 2016);
 * each takes one of four players into his eleven. Then the two elevens play the match.
 */
const SPIN_MS = 1_600;
const LINEUPS_MS = 9_000;

export interface UltimateSettings {
  formation: "4-3-3" | "4-4-2" | "3-5-2";
  level: "easy" | "normal" | "hard";
  time: 15 | 25 | 40;
}

function normalize(raw: unknown): UltimateSettings {
  const s = asObject(raw);
  return {
    formation: oneOf(s.formation, ["4-3-3", "4-4-2", "3-5-2"] as const, "4-3-3"),
    level: oneOf(s.level ?? s.difficulty, ["easy", "normal", "hard"] as const, "normal"),
    time: oneOf(Number(s.time), [15, 25, 40] as const, 25),
  };
}

const settingsOf = (room: Room) => normalize(room.settings);

/** What the room keeps of a player: enough to show him, place him and play the match. */
function compactPlayer(p: UltimatePlayer) {
  return {
    id: p.id,
    name: p.name,
    position: p.position,
    ...(p.role ? { role: p.role } : {}),
    ...(p.nationality_code ? { nationality_code: p.nationality_code } : {}),
    ...(p.photo_url ? { photo_url: p.photo_url } : {}),
    ...(p.preferred_foot ? { preferred_foot: p.preferred_foot } : {}),
    ...(p.height_cm ? { height_cm: p.height_cm } : {}),
    ...(p.stub ? { stub: true } : {}),
    rating: ultimateRating(p),
  };
}

function compactCombo(combo: UltimateCombo) {
  const c = combo.club;
  return {
    key: combo.key,
    club: {
      id: c.id,
      name: c.name,
      ...(c.short_name ? { short_name: c.short_name } : {}),
      ...(c.logo_url ? { logo_url: c.logo_url } : {}),
      ...(c.nation ? { nation: c.nation } : {}),
      ...(c.baseId ? { baseId: c.baseId } : {}),
    },
    era: combo.era,
    eraText: comboEraText(combo),
    legend: Boolean(combo.legend),
  };
}

type Compact = ReturnType<typeof compactPlayer>;
type Spin = { combo: ReturnType<typeof compactCombo>; options: Compact[] };

function startRound(room: Room, ctx: Ctx) {
  const state = room.state;
  const { level, time } = settingsOf(room);
  state.round += 1;
  const combos = buildUltimateCombos(ctx.data, level);
  const spins: Record<string, Spin> = {};
  const taken: string[] = [];
  seats(room).forEach((seat, i) => {
    const random = seeded((room.seed + state.round * 104_729 + i * 7_919) >>> 0);
    const lineup = state.lineups[seat] as UltimateSlot[];
    // Never the same club and era for both players in a round, nor twice for one player.
    const spin = ultimateSpin(combos, lineup, random, [...(state.seen[seat] ?? []), ...taken]);
    if (!spin) throw new Error("ULTIMATE_NO_COMBO");
    taken.push(spin.combo.key);
    state.seen[seat] = [...(state.seen[seat] ?? []), spin.combo.key];
    spins[seat] = { combo: compactCombo(spin.combo), options: spin.options.map(compactPlayer) };
  });
  state.spins = spins;
  state.picks = {};
  state.phase = "draft";
  state.ready = [];
  state.startAt = ctx.now + SPIN_MS;
  state.deadline = state.startAt + time * 1000;
}

/** Puts option `index` of the seat's spin into its eleven (in `slot`, or the place that suits him). */
function take(room: Room, seat: string, index: number, slot: number | null) {
  const state = room.state;
  const spin = state.spins[seat] as Spin;
  const player = spin.options[index];
  if (!player) return false;
  const lineup = state.lineups[seat] as UltimateSlot[];
  const fits = (i: number) => lineup[i] && !lineup[i]!.pick && lineup[i]!.pos === player.position;
  const at = slot !== null && fits(slot) ? slot : ultimateBestSlot(lineup, player as unknown as UltimatePlayer);
  if (at < 0) return false;
  const next = [...lineup];
  next[at] = {
    ...lineup[at]!,
    pick: {
      player: player as unknown as UltimatePlayer,
      rating: player.rating,
      club: spin.combo.club as unknown as UltimateCombo["club"],
      era: spin.combo.era,
      eraText: spin.combo.eraText,
      legend: spin.combo.legend,
    },
  };
  state.lineups[seat] = next;
  state.picks[seat] = { index, slot: at };
  return true;
}

function endRound(room: Room, ctx: Ctx) {
  const state = room.state;
  // Time is up: whoever has not chosen gets one of his four at random.
  seats(room).forEach((seat, i) => {
    if (state.picks[seat]) return;
    const options = (state.spins[seat] as Spin).options;
    const random = seeded((room.seed + state.round * 51_407 + i * 389) >>> 0);
    const order = shuffle(options.map((_, n) => n), random);
    for (const n of order) if (take(room, seat, n, null)) break;
  });
  if (state.round < ULTIMATE_ROUNDS && !seats(room).every((seat) => ultimateComplete(state.lineups[seat]))) {
    startRound(room, ctx);
    return;
  }
  // Both elevens are ready: the ratings come out, then the match.
  state.phase = "lineups";
  state.spins = {};
  state.ready = [];
  state.strength = Object.fromEntries(seats(room).map((seat) => [seat, { total: ultimateScore(state.lineups[seat]).overall }]));
  state.lastEvent = event(ctx, "lineups", null);
  state.deadline = ctx.now + LINEUPS_MS;
}

/** The elevens with the full data of each player (his goals and assists shape the match). */
function teamsOf(room: Room, data: GameData): MatchTeams {
  const teams: MatchTeams = Object.fromEntries(
    seats(room).map((seat) => {
      const lineup = (room.state.lineups[seat] as UltimateSlot[]).map((slot) => {
        if (!slot.pick) return slot;
        const full = typeof slot.pick.player.id === "number" ? data.playersById.get(slot.pick.player.id) : undefined;
        return { ...slot, pick: { ...slot.pick, player: { ...(full ?? {}), ...slot.pick.player, position: slot.pick.player.position } as UltimatePlayer } };
      });
      return [seat, ultimateTeam(lineup)];
    }),
  );
  // Both may have the same star (Messi of 2011 and Messi of 2015): one id per side on the pitch.
  const [first, second] = seats(room);
  if (first && second && teams[first] && teams[second]) {
    const taken = new Set(teams[first].players.map((p) => String(p.id)));
    teams[second] = {
      ...teams[second],
      players: teams[second].players.map((p) => (taken.has(String(p.id)) ? { ...p, id: `2:${p.id}` } : p)),
    };
  }
  return teams;
}

function kickOff(room: Room, ctx: Ctx) {
  const state = room.state;
  const sides = seats(room);
  const teams = teamsOf(room, ctx.data);
  // The players see the squads as the engine plays them (numbers, positions, live ratings).
  state.squads = teams;
  beginMatch(room, ctx, sides, teams);
}

function finishMatch(room: Room, ctx: Ctx) {
  const state = room.state;
  const match = { ...(state.match as Match), phase: "end" as const };
  state.match = match;
  state.phase = "done";
  state.scores = scoreOf(match.sides, match.events);
  const winner = matchWinner(match.sides, match.events, match.shootout);
  state.deadline = null;
  ctx.finish(winner, winner ? "win" : "draw");
}

export const ultimate: GameModule = {
  settings: normalize,
  online: { formation: "4-3-3", level: "normal", time: 25 },

  start(room, ctx) {
    const { formation } = settingsOf(room);
    room.state = {
      round: 0,
      lineups: Object.fromEntries(seats(room).map((seat) => [seat, newUltimateLineup(formation)])),
      seen: {},
      spins: {},
      picks: {},
      scores: zeroScores(room),
      strength: null,
      match: null,
      squads: null,
      lastEvent: null,
    };
    startRound(room, ctx);
  },

  move(room, seat, payload, ctx) {
    const state = room.state;
    const played = matchMove(room, seat, payload, ctx, () => state.squads as MatchTeams);
    if (played !== undefined) return played;
    if (payload.action === "ready") {
      if (state.phase !== "lineups") return "ROUND_OVER";
      if (voteReady(room, seat)) kickOff(room, ctx);
      return null;
    }
    if (payload.action !== "pick") return "INVALID_MOVE";
    if (state.phase !== "draft") return "ROUND_OVER";
    if (ctx.now < state.startAt) return "NOT_STARTED";
    if (state.picks[seat]) return "ALREADY_ANSWERED";
    const index = Number(payload.index);
    const slot = payload.slot === undefined || payload.slot === null ? null : Number(payload.slot);
    if (!Number.isInteger(index) || (slot !== null && !Number.isInteger(slot))) return "INVALID_MOVE";
    if (!take(room, seat, index, slot)) return "INVALID_MOVE";
    state.lastEvent = event(ctx, "picked", seat, { round: state.round });
    if (seats(room).every((entry) => state.picks[entry])) endRound(room, ctx);
    return null;
  },

  tick(room, ctx) {
    const state = room.state;
    if (state.phase === "draft") endRound(room, ctx);
    else if (state.phase === "lineups") kickOff(room, ctx);
    else if (state.phase === "match" && advanceMatch(room, ctx, state.squads as MatchTeams)) finishMatch(room, ctx);
  },

  view(room) {
    const { round, phase, lineups, spins, picks, startAt, deadline, ready, lastEvent, scores, strength, squads } = room.state;
    const settings = settingsOf(room);
    return {
      round,
      rounds: ULTIMATE_ROUNDS,
      phase,
      lineups,
      spins,
      // who has chosen this round (both see both spins: each gets his own club and era)
      picked: Object.keys(picks ?? {}),
      startAt,
      deadline,
      ready: ready ?? [],
      lastEvent,
      scores,
      strength,
      squads,
      match: matchView(room),
      formation: settings.formation,
      pickMs: settings.time * 1000,
      spinMs: SPIN_MS,
      lineupsMs: LINEUPS_MS,
    };
  },
};
