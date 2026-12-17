import { accuracyOf, seeded, type GameData, type Spot } from "@futgrid/game-core";
import { readGameDataFile } from "../../../lib/data.js";
import type { Room } from "../store.js";
import {
  asObject,
  event,
  leaderOf,
  oneOf,
  seats,
  voteReady,
  zeroScores,
  type Ctx,
  type GameModule,
} from "./common.js";

/** "Rəngi tap": both players recolour the same club logo, the closer colour takes the round. */
const START_MS = 1_500;
const NEXT_MS = 9_000;

export interface RengSettings {
  level: "easy" | "normal" | "hard";
  time: 10 | 20 | 30;
  rounds: 5 | 10;
}

interface ClubColor {
  id: number;
  hex: string;
  /** 1: famous clubs, 2: top leagues, 3: everyone else */
  level: number;
}

const LEVEL = { easy: 1, normal: 2, hard: 3 } as const;

function normalize(raw: unknown): RengSettings {
  const s = asObject(raw);
  return {
    level: oneOf(s.level, ["easy", "normal", "hard"] as const, "easy"),
    time: oneOf(Number(s.time), [10, 20, 30] as const, 20),
    rounds: oneOf(Number(s.rounds), [5, 10] as const, 5),
  };
}

const settingsOf = (room: Room) => normalize(room.settings);

let colors: ClubColor[] | null = null;
export function clubColors(data: GameData): ClubColor[] {
  colors ??= readGameDataFile<ClubColor[]>("club-colors.json");
  return colors.filter((entry) => data.clubsById.has(entry.id));
}

const hexOf = (data: GameData, clubId: number) =>
  clubColors(data).find((entry) => entry.id === clubId)?.hex ?? "000000";

function parseSpot(payload: Record<string, unknown>): Spot | null {
  const x = Number(payload.x);
  const y = Number(payload.y);
  if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 1 || y < 0 || y > 1) return null;
  return { x: Math.round(x * 10_000) / 10_000, y: Math.round(y * 10_000) / 10_000 };
}

function startRound(room: Room, ctx: Ctx) {
  const state = room.state;
  const { level, time } = settingsOf(room);
  state.round += 1;
  const random = seeded((room.seed + state.round * 104_729) >>> 0);
  const used = new Set<number>(state.used);
  const list = clubColors(ctx.data).filter((entry) => entry.level <= LEVEL[level]);
  const fresh = list.filter((entry) => !used.has(entry.id));
  const options = fresh.length ? fresh : list;
  const club = options[Math.floor(random() * options.length)];
  if (!club) throw new Error("CLUB_COLORS_UNAVAILABLE");
  state.clubId = club.id;
  state.used = [...used, club.id];
  state.picks = {};
  state.phase = "play";
  state.result = null;
  state.ready = [];
  state.startAt = ctx.now + START_MS;
  state.deadline = state.startAt + time * 1000;
}

function endRound(room: Room, ctx: Ctx) {
  const state = room.state;
  const hex = hexOf(ctx.data, state.clubId);
  const picks = state.picks as Record<string, Spot>;
  const accuracy = Object.fromEntries(seats(room).map((seat) => [seat, accuracyOf(picks[seat], hex)]));
  const winner = leaderOf(accuracy);
  if (winner) state.scores[winner] += 1;
  for (const seat of seats(room))
    state.totals[seat] = Math.round((state.totals[seat] + accuracy[seat]!) * 10) / 10;
  state.phase = "round";
  state.result = { clubId: state.clubId, hex, picks, accuracy, winner };
  state.history.push({ clubId: state.clubId, hex, picks, accuracy, winner });
  state.lastEvent = event(ctx, "round", winner, {});
  state.ready = [];
  if (state.round >= settingsOf(room).rounds) {
    state.deadline = null;
    // Level on rounds: the better total accuracy decides.
    const champion = leaderOf(state.scores) ?? leaderOf(state.totals);
    ctx.finish(champion, champion ? "win" : "draw");
    return;
  }
  state.deadline = ctx.now + NEXT_MS;
}

export const reng: GameModule = {
  settings: normalize,
  online: { level: "easy", time: 20, rounds: 5 },

  start(room, ctx) {
    room.state = {
      round: 0,
      used: [],
      history: [],
      scores: zeroScores(room),
      totals: zeroScores(room),
      lastEvent: null,
    };
    startRound(room, ctx);
  },

  move(room, seat, payload, ctx) {
    const state = room.state;
    if (payload.action === "next") {
      if (state.phase !== "round") return "ROUND_OVER";
      if (voteReady(room, seat)) startRound(room, ctx);
      return null;
    }
    if (payload.action !== "pick") return "INVALID_MOVE";
    if (state.phase !== "play") return "ROUND_OVER";
    if (ctx.now < state.startAt) return "NOT_STARTED";
    if (state.picks[seat]) return "ALREADY_ANSWERED";
    const spot = parseSpot(payload);
    if (!spot) return "INVALID_MOVE";
    state.picks[seat] = spot;
    state.lastEvent = event(ctx, "picked", seat);
    if (seats(room).every((entry) => state.picks[entry])) endRound(room, ctx);
    return null;
  },

  tick(room, ctx) {
    if (room.state.phase === "round") startRound(room, ctx);
    else if (room.state.phase === "play") endRound(room, ctx);
  },

  view(room) {
    const { round, scores, totals, phase, clubId, picks, result, history, startAt, deadline, ready, lastEvent } = room.state;
    const settings = settingsOf(room);
    return {
      round,
      rounds: settings.rounds,
      scores,
      totals,
      phase,
      clubId,
      // The room hears who has locked in, never which colour, until the round is over.
      picked: Object.keys(picks ?? {}),
      result,
      history,
      startAt,
      deadline,
      ready: ready ?? [],
      lastEvent,
      pickMs: settings.time * 1000,
      nextMs: NEXT_MS,
    };
  },
};
