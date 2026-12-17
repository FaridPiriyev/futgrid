import { describe, expect, it } from "vitest";
import { buildPuzzle, scoreResult, type Answer, type GameKey, type Puzzle } from "@futgrid/game-core";
import { getGameData } from "../src/lib/data.js";
import { soloOutcomes } from "../src/modules/ratings/outcomes.js";

const outcomes = (game: GameKey, puzzle: Puzzle, answers: Answer[]) =>
  soloOutcomes(game, puzzle, answers, scoreResult(game, puzzle, answers));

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

  it("games the server cannot check give nothing in solo", () => {
    const puzzle = buildPuzzle("twoLetters", getGameData(), 3, { difficulty: "easy", rounds: 3 });
    expect(outcomes("twoLetters", puzzle, [{ round: 0, playerName: "abcdefghijklmnopqrstuvwxyz" }])).toEqual([]);
  });
});
