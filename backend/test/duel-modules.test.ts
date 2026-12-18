// Duel rules driven directly, without sockets, Redis or the database.
import { describe, expect, it } from "vitest";
import { bestSpot, minuteAt, scoreOf } from "@futgrid/game-core";
import { getGameData } from "../src/lib/data.js";
import type { Room } from "../src/modules/duel/store.js";
import type { GameModule } from "../src/modules/duel/games/common.js";
import { auction } from "../src/modules/duel/games/auction.js";
import { ultimate } from "../src/modules/duel/games/ultimate.js";
import { clubColors, reng } from "../src/modules/duel/games/reng.js";
import { roundPoints, sekil } from "../src/modules/duel/games/sekil.js";
import { pairResults } from "../src/modules/duel/rating.js";

const data = getGameData();

function table(game: GameModule, name: string, seats: string[], settings: Record<string, unknown> = {}, seed = 11) {
  const clock = { now: 1_000_000 };
  const result: { done: boolean; winner: string | null; loser: string | null } = { done: false, winner: null, loser: null };
  const room = {
    v: 2,
    code: "123456",
    game: name,
    players: seats.map((seat) => ({ seat, identityId: seat, name: seat, guest: false, socketId: seat, connected: true })),
    hostSeat: seats[0],
    status: "playing",
    seed,
    rematch: [],
    state: {},
    settings: game.settings?.(settings) ?? settings,
    createdAt: 0,
  } as unknown as Room;
  const ctx = () => ({
    now: clock.now,
    data,
    finish(winner: string | null, _reason: string, loser?: string | null) {
      result.done = true;
      result.winner = winner;
      result.loser = loser !== undefined ? loser : winner ? (seats.find((seat) => seat !== winner) ?? null) : null;
      room.state.deadline = null;
    },
  });
  return {
    room,
    result,
    clock,
    start: () => game.start(room, ctx()),
    move: (seat: string, payload: Record<string, unknown>) => game.move(room, seat, payload, ctx()),
    view: () => game.view(room, ctx()) as Record<string, any>,
    tick: () => {
      clock.now = Number(room.state.deadline);
      game.tick?.(room, ctx());
    },
  };
}

function sellEverything(t: ReturnType<typeof table>) {
  t.start();
  for (let i = 0; i < 400 && t.room.state.phase !== "match"; i++) t.tick();
  expect(t.room.state.phase).toBe("match");
}

describe("auction match", () => {
  /** Ticks until the match reaches `phase` (penalties in between are left to run out). */
  const until = (t: ReturnType<typeof table>, phase: string) => {
    for (let i = 0; i < 60 && t.room.state.match.phase !== phase && !t.result.done; i++) t.tick();
  };

  it("plays two halves with a tactic at half-time and the match decides the winner", () => {
    let shootouts = 0;
    for (let seed = 1; seed <= 25; seed++) {
      const t = table(auction, "auction", ["a", "b"], {}, seed);
      sellEverything(t);
      const first = t.room.state.match;
      expect(first.sides).toEqual(["a", "b"]);
      expect(first.events.every((e: { minute: number }) => e.minute <= 45)).toBe(true);
      // A tactic can change while the ball is rolling (it plays the rest of the half again).
      expect(t.move("a", { action: "tactic", tactic: "attack" })).toBeNull();
      expect(t.room.state.match.tactics.a).toBe("attack");
      until(t, "break");
      expect(t.room.state.match.phase).toBe("break");
      expect(t.move("a", { action: "tactic", tactic: "catenaccio" })).toBe("INVALID_MOVE");
      expect(t.move("a", { action: "tactic", tactic: "attack" })).toBeNull();
      expect(t.room.state.match.phase).toBe("break");
      expect(t.move("b", { action: "tactic", tactic: "defend" })).toBeNull();
      expect(t.room.state.match.phase).toBe("second");
      expect(t.room.state.match.tactics).toEqual({ a: "attack", b: "defend" });
      expect(t.view().match.shootout).toBeNull();
      for (let i = 0; i < 120 && !t.result.done; i++) t.tick();
      expect(t.result.done).toBe(true);
      const match = t.room.state.match;
      const score = scoreOf(match.sides, match.events);
      expect(t.view().scores).toEqual(score);
      if (score.a === score.b) shootouts++;
      const by = score.a === score.b ? match.shootout.score : score;
      expect(t.result.winner).toBe(by.a > by.b ? "a" : "b");
      expect(t.result.loser).toBe(by.a > by.b ? "b" : "a");
    }
    expect(shootouts).toBeGreaterThan(0);
  });

  it("a tactic during play keeps what was played and replays the rest of the half", () => {
    for (let seed = 1; seed <= 12; seed++) {
      const t = table(auction, "auction", ["a", "b"], {}, seed);
      sellEverything(t);
      const match = t.room.state.match;
      // Minute 22 of the first half.
      t.clock.now = minuteAt(match, 22) + 10;
      const played = match.events.filter((e: { minute: number }) => e.minute <= 22);
      expect(t.move("b", { action: "tactic", tactic: "defend" })).toBeNull();
      const next = t.room.state.match;
      expect(next.tactics).toEqual({ a: "balance", b: "defend" });
      expect(next.events.filter((e: { minute: number }) => e.minute <= 22)).toEqual(played);
      expect(next.events.every((e: { minute: number }) => e.minute <= 45)).toBe(true);
      expect(t.move("c", { action: "tactic", tactic: "attack" })).toBe("NOT_YOUR_TURN");
      expect(t.move("a", { action: "tactic", tactic: "sideways" })).toBe("INVALID_MOVE");
      for (let i = 0; i < 160 && !t.result.done; i++) {
        if (t.room.state.match.phase === "break") {
          t.move("a", { action: "tactic", tactic: "balance" });
          t.move("b", { action: "tactic", tactic: "balance" });
        }
        t.tick();
      }
      expect(t.result.done).toBe(true);
    }
  });

  it("a penalty stops the clock: the kicker picks a corner, the keeper a dive, secretly", () => {
    let taken = 0;
    for (let seed = 1; seed <= 60 && taken < 3; seed++) {
      const t = table(auction, "auction", ["a", "b"], {}, seed);
      sellEverything(t);
      for (let i = 0; i < 200 && !t.result.done; i++) {
        const match = t.room.state.match;
        if ((match.phase === "spot" || match.phase === "pens") && match.spot && !match.spot.result) {
          const kicker = match.spot.side;
          const keeper = kicker === "a" ? "b" : "a";
          expect(t.move(kicker, { action: "spot", dir: "X" })).toBe("INVALID_MOVE");
          expect(t.move(kicker, { action: "spot", dir: "L" })).toBeNull();
          expect(t.move(kicker, { action: "spot", dir: "R" })).toBe("INVALID_MOVE");
          // The keeper's side sees that a choice was made, not which one.
          expect(t.view().match.spot.picks).toEqual({ shot: true, dive: false });
          expect(t.move(keeper, { action: "spot", dir: "L" })).toBeNull();
          const spot = t.room.state.match.spot;
          expect(spot.result).toMatchObject({ shot: "L", dive: "L" });
          expect(t.view().match.spot.picks).toEqual({ shot: "L", dive: "L" });
          taken++;
          break;
        }
        if (match.phase === "break") {
          t.move("a", { action: "tactic", tactic: "balance" });
          t.move("b", { action: "tactic", tactic: "balance" });
          continue;
        }
        t.tick();
      }
    }
    expect(taken).toBeGreaterThan(0);
  });

  it("nobody answers at half-time or at a penalty: the match goes on by itself", () => {
    const t = table(auction, "auction", ["a", "b"]);
    sellEverything(t);
    for (let i = 0; i < 200 && !t.result.done; i++) t.tick();
    expect(t.result.done).toBe(true);
  });

  it("three players: the two strongest squads play the final, the rating order follows it", () => {
    const t = table(auction, "auction", ["a", "b", "c"], {}, 5);
    sellEverything(t);
    const { match, strength } = t.room.state;
    const out = ["a", "b", "c"].find((seat) => !match.sides.includes(seat))!;
    for (const seat of match.sides) expect(strength[seat].total).toBeGreaterThanOrEqual(strength[out].total);
    for (let i = 0; i < 60 && t.room.state.match.phase !== "break"; i++) t.tick();
    expect(t.move(out, { action: "tactic", tactic: "attack" })).toBe("NOT_YOUR_TURN");
    for (let i = 0; i < 200 && !t.result.done; i++) t.tick();
    expect(t.result.loser).toBe(out);
    const pairs = pairResults({
      players: ["a", "b", "c"].map((seat) => ({ seat, id: seat, guest: false })),
      winnerSeat: t.result.winner,
      loserSeat: t.result.loser,
      endedReason: "win",
      strength: t.room.state.placement,
    });
    for (const { a, b, scoreA } of pairs) {
      if (a === t.result.winner) expect(scoreA).toBe(1);
      if (b === t.result.winner) expect(scoreA).toBe(0);
      if (a === out) expect(scoreA).toBe(0);
      if (b === out) expect(scoreA).toBe(1);
    }
  });
});

describe("Rəngi tap duel", () => {
  it("the closer colour takes the round; picks stay hidden until both are in", () => {
    const t = table(reng, "reng", ["a", "b"], { level: "easy", time: 20, rounds: 5 });
    t.start();
    expect(t.move("a", { action: "pick", x: 0.5, y: 0.5 })).toBe("NOT_STARTED");
    const seen = new Set<number>();
    for (let round = 1; round <= 5; round++) {
      t.clock.now = t.room.state.startAt + 10;
      const club = clubColors(data).find((entry) => entry.id === t.room.state.clubId)!;
      expect(club.level).toBe(1);
      expect(seen.has(club.id)).toBe(false);
      seen.add(club.id);
      const { x, y } = bestSpot(club.hex);
      expect(t.move("a", { action: "pick", x: 5, y: 0 })).toBe("INVALID_MOVE");
      expect(t.move("a", { action: "pick", x, y })).toBeNull();
      expect(t.move("a", { action: "pick", x, y })).toBe("ALREADY_ANSWERED");
      const hidden = t.view();
      expect(hidden.picked).toEqual(["a"]);
      expect(hidden.result).toBeNull();
      expect(JSON.stringify(hidden)).not.toContain(club.hex);
      expect(t.move("b", { action: "pick", x: (x + 0.4) % 1, y: 0.3 })).toBeNull();
      const { result } = t.view();
      expect(result.winner).toBe("a");
      expect(result.accuracy.a).toBeGreaterThan(98);
      if (round < 5) {
        t.move("a", { action: "next" });
        t.move("b", { action: "next" });
      }
    }
    expect(t.result).toEqual({ done: true, winner: "a", loser: "b" });
    expect(t.view().scores).toEqual({ a: 5, b: 0 });
  });

  it("time runs out: whoever picked wins the round, nobody picked is nobody's round", () => {
    const t = table(reng, "reng", ["a", "b"], { rounds: 5 });
    t.start();
    t.clock.now = t.room.state.startAt + 10;
    t.move("b", { action: "pick", x: 0.3, y: 0.6 });
    t.tick();
    expect(t.view().result.winner).toBe("b");
    t.tick();
    t.tick();
    expect(t.view().result.winner).toBeNull();
    for (let i = 0; i < 20 && !t.result.done; i++) t.tick();
    expect(t.result.winner).toBe("b");
  });
});

describe("Kimdir bu duel", () => {
  it("fewer open tiles are worth more points", () => {
    expect([0, 5, 6, 10, 11, 16].map((n) => roundPoints(16, n))).toEqual([3, 3, 2, 2, 1, 1]);
    expect([8, 9, 16, 17, 24].map((n) => roundPoints(24, n))).toEqual([3, 2, 2, 1, 1]);
    const t = table(sekil, "sekil", ["a", "b"], { grid: 16, target: 5 });
    t.start();
    for (const points of [3, 6]) {
      t.clock.now = t.room.state.startAt + 10;
      expect(t.move("a", { action: "buzz" })).toBeNull();
      expect(t.move("a", { action: "answer", playerId: t.room.state.playerId })).toBeNull();
      expect(t.view().result.points).toBe(3);
      expect(t.view().scores.a).toBe(points);
      if (!t.result.done) {
        t.move("a", { action: "next" });
        t.move("b", { action: "next" });
      }
    }
    expect(t.result.winner).toBe("a");
  });
});

describe("Ultimate 11 online", () => {
  it("each round the two players get different clubs and eras, and both elevens fill up", () => {
    for (const formation of ["4-3-3", "3-5-2"]) {
      const t = table(ultimate, "ultimate", ["a", "b"], { formation, level: "normal", time: 15 }, 5);
      t.start();
      const seen = { a: new Set<string>(), b: new Set<string>() };
      for (let round = 1; round <= 11; round++) {
        const view = t.view();
        expect(view.phase).toBe("draft");
        expect(view.round).toBe(round);
        const { a, b } = view.spins;
        expect(a.combo.key).not.toBe(b.combo.key);
        expect(seen.a.has(a.combo.key)).toBe(false);
        seen.a.add(a.combo.key);
        seen.b.add(b.combo.key);
        expect(a.options.length).toBeGreaterThan(0);
        expect(t.move("a", { action: "pick", index: 0 })).toBe("NOT_STARTED");
        t.clock.now = view.startAt;
        expect(t.move("a", { action: "pick", index: 9 })).toBe("INVALID_MOVE");
        expect(t.move("a", { action: "pick", index: 0 })).toBeNull();
        expect(t.move("a", { action: "pick", index: 1 })).toBe("ALREADY_ANSWERED");
        // b is too slow every other round: the server picks for him when time is up
        if (round % 2) expect(t.move("b", { action: "pick", index: a.options.length > 1 ? 1 : 0 })).toBeNull();
        else t.tick();
      }
      const view = t.view();
      expect(view.phase).toBe("lineups");
      for (const seat of ["a", "b"]) {
        expect(view.lineups[seat].every((slot: { pick: unknown }) => slot.pick)).toBe(true);
        expect(view.strength[seat].total).toBeGreaterThan(50);
      }
      expect(t.move("a", { action: "ready" })).toBeNull();
      expect(t.room.state.phase).toBe("lineups");
      expect(t.move("b", { action: "ready" })).toBeNull();
      expect(t.room.state.phase).toBe("match");
      expect(t.view().squads.a.players).toHaveLength(11);
      expect(t.view().squads.a.players.map((p: { label: string }) => p.label)).toEqual(view.lineups.a.map((s: { label: string }) => s.label));
      for (let i = 0; i < 200 && !t.result.done; i++) {
        if (t.room.state.match.phase === "break") {
          t.move("a", { action: "tactic", tactic: "attack" });
          t.move("b", { action: "tactic", tactic: "balance" });
        }
        t.tick();
      }
      expect(t.result.done).toBe(true);
      expect(t.room.state.phase).toBe("done");
      const { match } = t.room.state;
      const score = scoreOf(match.sides, match.events);
      if (score.a !== score.b) expect(t.result.winner).toBe(score.a > score.b ? "a" : "b");
    }
  });

  it("a tactic can be changed while the ball is rolling", () => {
    const t = table(ultimate, "ultimate", ["a", "b"], {}, 9);
    t.start();
    for (let i = 0; i < 11; i++) t.tick();
    expect(t.room.state.phase).toBe("lineups");
    t.tick();
    expect(t.room.state.phase).toBe("match");
    const match = t.room.state.match;
    t.clock.now = minuteAt(match, 30) + 5;
    const played = match.events.filter((e: { minute: number }) => e.minute <= 30);
    expect(t.move("a", { action: "tactic", tactic: "defend" })).toBeNull();
    expect(t.room.state.match.tactics.a).toBe("defend");
    expect(t.room.state.match.events.filter((e: { minute: number }) => e.minute <= 30)).toEqual(played);
  });
});
