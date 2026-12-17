/**
 * Rating in games against the bot: how many right answers give +1 and how many wrong ones take 1.
 * The server decides (backend/src/modules/ratings/outcomes.ts); keep the numbers the same.
 */
export const SOLO_RULES = {
  easy: { right: 5, wrong: 2 },
  normal: { right: 3, wrong: 3 },
  hard: { right: 2, wrong: 4 },
};

export const soloRule = (difficulty) => SOLO_RULES[difficulty] ?? SOLO_RULES.normal;
