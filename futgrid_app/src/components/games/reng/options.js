import { tr } from "../../../i18n";

export const LEVELS = [
  { value: "easy", get label() { return tr("Asan"); }, get sub() { return tr("məşhur klublar"); } },
  { value: "normal", get label() { return tr("Orta"); }, get sub() { return tr("böyük liqalar"); } },
  { value: "hard", get label() { return tr("Çətin"); }, get sub() { return tr("bütün klublar"); } },
];
export const TIMES = [
  { value: 0, get label() { return tr("Limitsiz"); } },
  { value: 20, get label() { return tr("{n} san", { n: 20 }); } },
  { value: 10, get label() { return tr("{n} san", { n: 10 }); } },
];
export const DUEL_TIMES = [10, 20, 30].map((n) => ({ value: n, get label() { return tr("{n} san", { n }); } }));
export const ROUNDS = [5, 10].map((n) => ({ value: n, get label() { return tr("{n} loqo", { n }); } }));

export const DEFAULTS = { names: { A: "", B: "" }, level: "easy", time: 20, rounds: 10 };
const KEY = "futgrid:reng:settings";

export function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    const ok = (list, value, fallback) => (list.some((o) => o.value === value) ? value : fallback);
    return {
      names: { ...DEFAULTS.names, ...saved.names },
      level: ok(LEVELS, saved.level, DEFAULTS.level),
      time: ok(TIMES, saved.time, DEFAULTS.time),
      rounds: ok(ROUNDS, saved.rounds, DEFAULTS.rounds),
    };
  } catch {
    return DEFAULTS;
  }
}

export function saveSettings(settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {}
}
