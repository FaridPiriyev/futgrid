import { manualPhoto, norm } from "../data";
import { api } from "../api";
import { shuffle } from "../random";
import { GOAT_EXTRA, GOAT_PLAYERS } from "./goatPlayers";

import { tr } from "../../i18n";
export const SIZES = [16, 32, 64, 128];

/** Tournaments: everyone together, or one position. */
export const POSITIONS = ["all", "GK", "DF", "MF", "FW"];

const EVERYONE = [...GOAT_PLAYERS, ...GOAT_EXTRA];

/** The best-known `size` players of a tournament. */
export const rosterOf = (pos, size) =>
  (pos === "all" ? GOAT_PLAYERS : EVERYONE.filter((p) => p.pos === pos)).slice(0, size);

export const sizesOf = (pos) => (pos === "all" ? SIZES : SIZES.filter((n) => n <= 32 && rosterOf(pos, n).length === n));

/** The words of each tournament. */
export function goatWords(pos) {
  return {
    all: {
      question: tr("Tarixin ən yaxşısı kimdir?"),
      title: tr("Sənin tarixin ən yaxşısı"),
      share: (name) => tr("Mənim tarixin ən yaxşısı: {name} 👑 Sən kimi seçərdin? futgrid.az", { name }),
    },
    GK: {
      question: tr("Tarixin ən yaxşı qapıçısı kimdir?"),
      title: tr("Sənin ən yaxşı qapıçın"),
      share: (name) => tr("Tarixin ən yaxşı qapıçısı mənə görə: {name} 👑 Sən kimi seçərdin? futgrid.az", { name }),
    },
    DF: {
      question: tr("Tarixin ən yaxşı müdafiəçisi kimdir?"),
      title: tr("Sənin ən yaxşı müdafiəçin"),
      share: (name) => tr("Tarixin ən yaxşı müdafiəçisi mənə görə: {name} 👑 Sən kimi seçərdin? futgrid.az", { name }),
    },
    MF: {
      question: tr("Tarixin ən yaxşı yarımmüdafiəçisi kimdir?"),
      title: tr("Sənin ən yaxşı yarımmüdafiəçin"),
      share: (name) => tr("Tarixin ən yaxşı yarımmüdafiəçisi mənə görə: {name} 👑 Sən kimi seçərdin? futgrid.az", { name }),
    },
    FW: {
      question: tr("Tarixin ən yaxşı hücumçusu kimdir?"),
      title: tr("Sənin ən yaxşı hücumçun"),
      share: (name) => tr("Tarixin ən yaxşı hücumçusu mənə görə: {name} 👑 Sən kimi seçərdin? futgrid.az", { name }),
    },
  }[pos];
}
const HISTORY_KEY = "futgrid:goat:history";

export function roundName(size) {
  if (size === 2) return tr("Final");
  if (size === 4) return tr("Yarımfinal");
  if (size === 8) return tr("Çeyrək final");
  return tr("Son {n}", { n: size, half: size / 2 });
}

export function startBracket(size, pos = "all", random = Math.random) {
  const list = rosterOf(pos, size);
  return { alive: shuffle(list, random), winners: [], index: 0, out: {} };
}

export const pairOf = (state) => [state.alive[state.index * 2], state.alive[state.index * 2 + 1]];

export const matchesIn = (state) => state.alive.length / 2;

export function pick(state, winner) {
  const [a, b] = pairOf(state);
  const loser = winner.id === a.id ? b : a;
  const out = { ...state.out, [loser.id]: state.alive.length };
  const winners = [...state.winners, winner];
  if (state.index + 1 < matchesIn(state))
    return { ...state, winners, index: state.index + 1, out };
  if (winners.length === 1) return { alive: winners, winners: [], index: 0, out, champion: winner };
  return { alive: winners, winners: [], index: 0, out };
}

export function standings(state, size, pos = "all") {
  const list = rosterOf(pos, size);
  const groups = (n) => list.filter((p) => state.out[p.id] === n);
  return {
    champion: state.champion,
    final: groups(2),
    semi: groups(4),
    quarter: groups(8),
  };
}

const COMMONS = (file) =>
  file ? `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file.replace(/ /g, "_"))}?width=640` : null;
const base = (g) => [manualPhoto(g.id, g.name), COMMONS(g.photo)].filter(Boolean);

export function photoIndex(data) {
  if (!data) return new Map(EVERYONE.map((g) => [g.id, base(g)]));
  if (data._goatPhotos) return data._goatPhotos;
  const bySlug = new Map();
  const byName = new Map();
  for (const p of data.players) {
    if (!p.photo_url) continue;
    const better = (prev) => !prev || (p.market_value?.highest_eur ?? 0) > (prev.market_value?.highest_eur ?? 0);
    if (p.slug && better(bySlug.get(p.slug))) bySlug.set(p.slug, p);
    const k = norm(p.name);
    if (better(byName.get(k))) byName.set(k, p);
  }
  const out = new Map();
  for (const g of EVERYONE) {
    const hit =
      bySlug.get(g.id) ??
      [g.name, ...(g.aliases ?? [])].map((n) => byName.get(norm(n))).find(Boolean);
    out.set(g.id, [...new Set([...base(g), hit?.photo_url].filter(Boolean))]);
  }
  data._goatPhotos = out;
  return out;
}

export function readHistory() {
  try {
    const list = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? "[]");
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function saveResult(size, result, picks = [], pos = "all") {
  // standings() lists only who was knocked out in each round (final: the runner-up,
  // semi: the two semi-final losers). The server wants everyone who reached that round:
  // final = champion + runner-up (2), semi = the final pair + semi-final losers (4).
  // Sending only the losers failed validation, so no vote was ever saved.
  const champion = result.champion.id;
  const final = [...new Set([champion, ...result.final.map((p) => p.id)])];
  const semi = [...new Set([...final, ...result.semi.map((p) => p.id)])];
  const entry = {
    ...(pos === "all" ? {} : { pos }),
    size,
    champion,
    final,
    semi,
    picks: picks.map((pick) => ({ winner: pick.winner, loser: pick.loser })),
  };
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify([entry, ...readHistory()].slice(0, 30)));
  } catch {}
  // The server's ranking is for the general tournament only.
  if (pos === "all") api.post("/goat/votes", entry).catch(() => {});
  return entry;
}
