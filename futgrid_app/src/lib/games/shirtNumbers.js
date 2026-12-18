// Shirt numbers for the match: the classic ones by position (1 in goal, 4 and 5 at the back,
// 9 up front, 11 on the left wing…), and now and then one of the odd numbers players pick
// today (56, 77, 99…). The same player always gets the same number in the same squad.

/** By the slot's label when the game has one (Ultimate 11: "LB", "ST"…). */
const BY_LABEL = { GK: [1], LB: [3], LWB: [3], RB: [2], RWB: [2], CB: [4, 5, 6], CDM: [6], CM: [8, 6], CAM: [10], LM: [11], RM: [7], LW: [11], RW: [7], ST: [9, 10], CF: [9] };

/** By position and how many share the line, top to bottom. */
const BY_LINE = {
  GK: [[1]],
  DF: [[4], [4, 5], [4, 5, 6], [3, 4, 5, 2], [3, 4, 5, 6, 2]],
  MF: [[8], [6, 8], [8, 6, 10], [11, 6, 8, 7], [14, 8, 10, 6, 2]],
  FW: [[9], [9, 10], [11, 9, 7], [11, 9, 10, 7]],
};

/** About one player in eight gets an odd number, two at most in a squad. */
const ODD_SHARE = 13;
const MAX_ODD = 2;

/** The odd ones, by position. */
const ODD = {
  GK: [13, 12, 23, 25, 31, 99],
  DF: [15, 22, 24, 33, 44, 56, 26, 34],
  MF: [14, 16, 17, 18, 20, 21, 23, 28, 47],
  FW: [19, 29, 70, 77, 99, 21, 17],
};

function hashOf(value) {
  let h = 2166136261;
  for (const ch of String(value)) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * @param players a squad's players in order ({ id, pos, label? }); lines are read in that order
 * @returns Map id -> number, no number twice in the squad
 */
export function shirtNumbers(players) {
  const out = new Map();
  const taken = new Set();
  const take = (id, wanted) => {
    let n = wanted.find((x) => !taken.has(x));
    for (let k = 1; n === undefined; k++) if (!taken.has(k)) n = k;
    taken.add(n);
    out.set(id, n);
  };
  // The odd numbers first (they are rare), so a classic one is never needed twice.
  const odd = new Map();
  for (const p of players) {
    if (odd.size >= MAX_ODD) break;
    const pos = ODD[p.pos] ? p.pos : "MF";
    const h = hashOf(p.id);
    if (h % 100 < ODD_SHARE) odd.set(p.id, ODD[pos][(h >>> 8) % ODD[pos].length]);
  }
  for (const [id, n] of odd) if (!taken.has(n)) take(id, [n]);
  const lines = {};
  for (const p of players) (lines[ODD[p.pos] ? p.pos : "MF"] ??= []).push(p);
  for (const [pos, line] of Object.entries(lines)) {
    const classic = BY_LINE[pos][Math.min(line.length, BY_LINE[pos].length) - 1] ?? [];
    line.forEach((p, i) => {
      if (out.has(p.id)) return;
      const byLabel = p.label ? BY_LABEL[p.label] : null;
      take(p.id, [...(byLabel ?? []), classic[i] ?? classic[classic.length - 1] ?? 1, ...classic]);
    });
  }
  return out;
}
