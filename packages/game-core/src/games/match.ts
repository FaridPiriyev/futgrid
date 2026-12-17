// The match after the auction: two five-a-side squads play 90 minutes.
// Server copy of futgrid_app/src/lib/games/matchSim.js; test/parity.test.ts checks that both agree.
import type { RawPlayer } from "../types.js";

type Rnd = () => number;
type Pos = "GK" | "DF" | "MF" | "FW";
export type Tactic = "attack" | "balance" | "defend";

export interface MatchPlayer {
  id: number;
  pos: Pos;
  rating: number;
  score: number;
  assist: number;
  card: number;
}
export interface MatchTeam {
  players: MatchPlayer[];
  power: number;
}
export interface MatchEvent {
  minute: number;
  side: string;
  type: "goal" | "penalty" | "save" | "miss" | "yellow" | "red";
  playerId: number;
  /** goal: who passed; save: the goalkeeper */
  assistId: number | null;
}
export interface Shootout {
  kicks: { side: string; playerId: number; ok: boolean }[];
  score: Record<string, number>;
}
export type Sides = readonly [string, string];
type Teams = Record<string, MatchTeam>;

export const TACTICS: readonly Tactic[] = ["attack", "balance", "defend"];
export const SIM = {
  introMs: 3000,
  halfMs: 20000,
  breakMs: 12000,
  kickMs: 1300,
  endMs: 1800,
  goals: 1.45,
  edge: 0.23,
};

const SCORE_BASE: Record<Pos, number> = { FW: 1, MF: 0.62, DF: 0.22, GK: 0 };
const ASSIST_BASE: Record<Pos, number> = { FW: 0.8, MF: 1, DF: 0.5, GK: 0.05 };
const CARD_BASE: Record<Pos, number> = { FW: 0.5, MF: 1, DF: 1.2, GK: 0.12 };
const RATE: Record<Pos, [number, number]> = { FW: [0.35, 0.16], MF: [0.11, 0.13], DF: [0.05, 0.05], GK: [0, 0] };
const ATTACK_SHAPE: Record<Pos, number> = { FW: 1, MF: 0.6, DF: 0.2, GK: 0 };
const DEFENCE_SHAPE: Record<Pos, number> = { FW: 0.1, MF: 0.5, DF: 1, GK: 1.4 };
/** [own goals, goals conceded] */
const TACTIC: Record<Tactic, [number, number]> = { attack: [1.3, 1.25], balance: [1, 1], defend: [0.72, 0.68] };

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** One player as the match sees him: his real career numbers decide who scores and who gets booked. */
export function matchPlayer(player: RawPlayer | undefined, rating: number): MatchPlayer {
  const known = player?.position as Pos | undefined;
  const pos: Pos = known && SCORE_BASE[known] !== undefined ? known : "MF";
  const career = (player as { stats?: { career?: Record<string, number> } } | undefined)?.stats?.career;
  const games = career?.appearances ?? 0;
  const rate = (value: number | undefined, fallback: number, max: number) => (games >= 20 ? clamp((value ?? 0) / games, 0, max) : fallback);
  const goals = rate(career?.goals, RATE[pos][0], 1.1);
  const assists = rate(career?.assists, RATE[pos][1], 0.6);
  const cards = rate(career?.yellow_cards, 0.14, 0.4);
  return {
    id: player?.id ?? 0,
    pos,
    rating,
    score: SCORE_BASE[pos] * (0.3 + goals * 1.6) * (rating / 85) ** 3,
    assist: ASSIST_BASE[pos] * (0.25 + assists * 2.5),
    card: CARD_BASE[pos] * (0.4 + cards * 3),
  };
}

/** @param total the auction strength: ratings + chemistry */
export function matchTeam(players: MatchPlayer[], total: number): MatchTeam {
  return { players, power: total / Math.max(1, players.length) };
}

const sum = <T>(list: readonly T[], of: (item: T) => number) => list.reduce((s, item) => s + of(item), 0);

function pickBy<T>(list: readonly T[], weight: (item: T) => number, random: Rnd): T | null {
  const total = sum(list, weight);
  if (!list.length) return null;
  if (total <= 0) return list[Math.floor(random() * list.length)] ?? null;
  let r = random() * total;
  for (const item of list) {
    r -= weight(item);
    if (r < 0) return item;
  }
  return list[list.length - 1] ?? null;
}

/** Expected goals over 90 minutes for `team` against `rival`. */
export function expectedGoals(
  team: MatchTeam,
  rival: MatchTeam,
  tactic: Tactic = "balance",
  rivalTactic: Tactic = "balance",
): number {
  const attack = (sum(team.players, (p) => ATTACK_SHAPE[p.pos]) / 2.8) ** 0.5;
  const keeper = rival.players.some((p) => p.pos === "GK") ? 1 : 1.2;
  const leak = clamp((Math.max(0.3, sum(rival.players, (p) => DEFENCE_SHAPE[p.pos])) / 3.1) ** -0.5 * keeper, 0.6, 2);
  const edge = Math.exp(SIM.edge * clamp(team.power - rival.power, -6, 6));
  return clamp(SIM.goals * attack * leak * edge * TACTIC[tactic][0] * TACTIC[rivalTactic][1], 0.15, 5.5);
}

/**
 * Plays one half. `sides` are the two keys of `teams`; `events` are those of the first half,
 * so bookings and red cards carry over. Returns only the new events, at most one per minute.
 */
export function playHalf(
  {
    sides,
    teams,
    tactics,
    half,
    events = [],
  }: { sides: Sides; teams: Teams; tactics: Record<string, Tactic>; half: 1 | 2; events?: MatchEvent[] },
  random: Rnd,
): MatchEvent[] {
  const out: MatchEvent[] = [];
  const all = () => [...events, ...out];
  const first = half === 1 ? 1 : 46;
  const last = half === 1 ? 45 : 90;
  for (let minute = first; minute <= last; minute++) {
    const order: Sides = random() < 0.5 ? sides : [sides[1], sides[0]];
    for (const side of order) {
      const other = side === sides[0] ? sides[1] : sides[0];
      const off = new Set(all().filter((e) => e.type === "red").map((e) => e.playerId));
      const mine = teams[side]!;
      const rival = teams[other]!;
      const team = { ...mine, players: mine.players.filter((p) => !off.has(p.id)) };
      const reds = mine.players.length - team.players.length;
      const rivalReds = rival.players.filter((p) => off.has(p.id)).length;
      const goal =
        (expectedGoals(mine, rival, tactics[side], tactics[other]) / 90) * 0.72 ** reds * 1.25 ** rivalReds;
      const r = random();
      const field = team.players.filter((p) => p.pos !== "GK");
      const shooters = field.length ? field : team.players;
      if (r < goal) {
        const penalty = random() < 0.09;
        const scorer = pickBy(shooters, (p) => p.score + 0.01, random)!;
        const helper =
          !penalty && random() < 0.72
            ? pickBy(team.players.filter((p) => p.id !== scorer.id), (p) => p.assist, random)
            : null;
        out.push({ minute, side, type: penalty ? "penalty" : "goal", playerId: scorer.id, assistId: helper?.id ?? null });
        break;
      }
      if (r < goal + 0.028) {
        const shooter = pickBy(shooters, (p) => p.score + 0.05, random)!;
        const keeper = rival.players.find((p) => p.pos === "GK" && !off.has(p.id));
        const saved = Boolean(keeper) && random() < 0.55;
        out.push({ minute, side, type: saved ? "save" : "miss", playerId: shooter.id, assistId: saved ? keeper!.id : null });
        break;
      }
      if (r < goal + 0.028 + 0.011 && team.players.length > 3) {
        const booked = pickBy(team.players, (p) => p.card, random)!;
        const before = all().some((e) => e.type === "yellow" && e.playerId === booked.id);
        // A second booking is rare: most of the time the referee only talks to him.
        if (before && random() > 0.35) break;
        const red = before || random() < 0.03;
        out.push({ minute, side, type: red ? "red" : "yellow", playerId: booked.id, assistId: null });
        break;
      }
    }
  }
  return out;
}

export const isGoal = (event: MatchEvent) => event.type === "goal" || event.type === "penalty";

export function scoreOf(sides: Sides, events: readonly MatchEvent[]): Record<string, number> {
  return Object.fromEntries(sides.map((side) => [side, events.filter((e) => e.side === side && isGoal(e)).length]));
}

/** Penalty shoot-out: five each, then one by one until somebody misses. */
export function playShootout(
  { sides, teams, events = [] }: { sides: Sides; teams: Teams; events?: MatchEvent[] },
  random: Rnd,
): Shootout {
  const off = new Set(events.filter((e) => e.type === "red").map((e) => e.playerId));
  const takers = Object.fromEntries(
    sides.map((side) => [
      side,
      teams[side]!.players.filter((p) => !off.has(p.id)).sort((a, b) => b.score - a.score || b.rating - a.rating),
    ]),
  );
  const kicks: Shootout["kicks"] = [];
  const made: Record<string, number> = { [sides[0]]: 0, [sides[1]]: 0 };
  for (let round = 0; round < 300; round++) {
    for (const side of sides) {
      const other = side === sides[0] ? sides[1] : sides[0];
      const list = takers[side]!;
      const taker = list[round % list.length]!;
      const keeper = teams[other]!.players.find((p) => p.pos === "GK" && !off.has(p.id));
      const chance = clamp(0.76 + (taker.rating - 85) * 0.006 - ((keeper?.rating ?? 70) - 85) * 0.006, 0.5, 0.93);
      const ok = random() < chance;
      if (ok) made[side]! += 1;
      kicks.push({ side, playerId: taker.id, ok });
      if (round < 5) {
        const left = (s: string) => 5 - kicks.filter((k) => k.side === s).length;
        const [a, b] = sides;
        if (made[a]! > made[b]! + left(b) || made[b]! > made[a]! + left(a)) return { kicks, score: made };
      }
    }
    if (round >= 4 && made[sides[0]] !== made[sides[1]]) break;
  }
  return { kicks, score: made };
}

/** Winner's key; after a shoot-out the shoot-out decides. */
export function matchWinner(
  sides: Sides,
  events: readonly MatchEvent[],
  shootout: Shootout | null,
): string | null {
  const score = scoreOf(sides, events);
  const by = score[sides[0]] !== score[sides[1]] ? score : shootout?.score;
  if (!by || by[sides[0]] === by[sides[1]]) return null;
  return by[sides[0]]! > by[sides[1]]! ? sides[0] : sides[1];
}
