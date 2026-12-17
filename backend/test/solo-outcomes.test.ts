import { describe, expect, it } from "vitest";
import { buildPuzzle, scoreResult, type Answer, type GameKey, type Puzzle } from "@futgrid/game-core";
import { getGameData } from "../src/lib/data.js";
import { soloDelta, soloOutcomes } from "../src/modules/ratings/outcomes.js";

const outcomes = (game: GameKey, puzzle: Puzzle, answers: Answer[]) =>
  soloOutcomes(game, puzzle, answers, scoreResult(game, puzzle, answers));

const right = (n: number) => Array.from({ length: n }, () => true);
const wrong = (n: number) => Array.from({ length: n }, () => false);

describe("solo rating rule", () => {
  it("easy: 5 right +1, 2 wrong −1 · normal: 3 and 3 · hard: 2 and 4", () => {
    for (const [level, r, w] of [["easy", 5, 2], ["normal", 3, 3], ["hard", 2, 4]] as const) {
      expect(soloDelta(right(r - 1), level).delta).toBe(0);
      expect(soloDelta(right(r), level).delta).toBe(1);
      expect(soloDelta(wrong(w - 1), level).delta).toBe(0);
      expect(soloDelta(wrong(w), level).delta).toBe(-1);
    }
  });

  it("right answers do not have to be in a row", () => {
    expect(soloDelta([true, false, true, false, true], "normal")).toEqual({
      delta: 1, plus: 1, minus: 0, right: 0, wrong: 2,
    });
  });

  it("gains and losses of one game add up, leftovers carry over", () => {
    expect(soloDelta([...right(7), ...wrong(3)], "easy")).toMatchObject({ plus: 1, minus: 1, delta: 0, right: 2, wrong: 1 });
    expect(soloDelta([true], "easy", { right: 4, wrong: 1 })).toMatchObject({ delta: 1, right: 0, wrong: 1 });
    expect(soloDelta([false], "easy", { right: 4, wrong: 1 })).toMatchObject({ delta: -1, right: 4, wrong: 0 });
  });
});

describe("solo outcomes", () => {
  it("orta: the right answers of a game stay right, a wrong one is only a wrong one", () => {
    const puzzle = buildPuzzle("orta", getGameData(), 8, { difficulty: "normal", rounds: 5, era: "active" });
    const pairs = puzzle.pairs as { a: { ids: Set<number> }; b: { ids: Set<number> } }[];
    const right = pairs.map((pair, round) => ({
      round,
      playerId: [...pair.a.ids].find((id) => pair.b.ids.has(id)),
    }));
    expect(outcomes("orta", puzzle, right)).toEqual([true, true, true, true, true]);
    expect(outcomes("orta", puzzle, [right[0]!, { round: 1, playerId: 1 }, right[1]!])).toEqual([true, false, true]);
  });

  it("the same right answer sent many times counts once in every game", () => {
    const data = getGameData();
    const career = buildPuzzle("career", data, 3, { difficulty: "easy" });
    const target = (career.targets as { playerId: number }[])[0]!;
    expect(outcomes("career", career, Array(100).fill({ round: 0, playerId: target.playerId }))).toEqual([true]);

    const five = buildPuzzle("fiveClubs", data, 3, { difficulty: "easy" });
    const found = (five.answers as { playerId: number }[])[0]!;
    const repeated = Array.from({ length: 100 }, (_, round) => ({ round, playerId: found.playerId }));
    expect(outcomes("fiveClubs", five, repeated)).toEqual([true]);
  });

  it("higher/lower stops at the first wrong answer", () => {
    const puzzle = buildPuzzle("higherLower", getGameData(), 3, { difficulty: "easy", rounds: 10, v: 2 });
    const sequence = puzzle.sequence as { aValue: number; bValue: number }[];
    const right = sequence.map((r, round) => ({ round, direction: r.bValue > r.aValue ? "up" : "down" }) as Answer);
    const wrong = { round: 2, direction: right[2]!.direction === "up" ? "down" : "up" } as Answer;
    expect(outcomes("higherLower", puzzle, [right[0]!, right[1]!, wrong, right[3]!])).toEqual([true, true, false]);
  });

  it("5 klub: the chosen clubs matter, and giving up is not a wrong answer", () => {
    const data = getGameData();
    const five = buildPuzzle("fiveClubs", data, 3, { difficulty: "easy" });
    const entry = (five.answers as { playerId: number; clubIds: number[] }[])[0]!;
    const other = (five.clubs as { id: number }[]).find((club) => !entry.clubIds.includes(club.id))!;
    expect(
      outcomes("fiveClubs", five, [
        { round: 0, playerId: entry.playerId, clubIds: [entry.clubIds[0]!, other.id] },
        { round: 0, playerId: entry.playerId, clubIds: entry.clubIds },
      ]),
    ).toEqual([false, true]);

    const order = buildPuzzle("clubOrder", data, 3, { difficulty: "easy" });
    const path = (order.targets as { path: number[] }[])[0]!.path;
    const empty = path.map(() => -1);
    expect(outcomes("clubOrder", order, [{ round: 0, clubIds: empty, skip: true }])).toEqual([]);
    expect(outcomes("clubOrder", order, [{ round: 0, clubIds: empty }])).toEqual([false]);
  });

  it("games the server cannot check give nothing in solo", () => {
    const puzzle = buildPuzzle("twoLetters", getGameData(), 3, { difficulty: "easy", rounds: 3 });
    expect(outcomes("twoLetters", puzzle, [{ round: 0, playerName: "abcdefghijklmnopqrstuvwxyz" }])).toEqual([]);
  });
});
