import { tr } from "../i18n";
import { MANUAL_PHOTOS } from "./manualPhotos";
import DATA from "virtual:fg-data";
import { bakePlayer, norm } from "./textNorm";

export { norm } from "./textNorm";

let cache = null;

// Production files carry a content hash in their name (scripts/data-plugin.mjs), so the
// browser may keep them; the dev server's raw files are fetched fresh.
let worker;
let jobs = 0;
const waiting = new Map();

/** fetch() + text() in a worker when the browser has one, else here. */
function download(url, init) {
  if (typeof Worker === "undefined") return fetch(url, init).then(async (res) => ({ ok: res.ok, text: res.ok ? await res.text() : "" }));
  if (!worker) {
    try {
      worker = new Worker(new URL("./dataWorker.js", import.meta.url), { type: "module" });
      worker.onmessage = ({ data }) => {
        waiting.get(data.id)?.(data);
        waiting.delete(data.id);
      };
    } catch {
      worker = null;
      return fetch(url, init).then(async (res) => ({ ok: res.ok, text: res.ok ? await res.text() : "" }));
    }
  }
  const id = ++jobs;
  return new Promise((resolve) => {
    waiting.set(id, resolve);
    worker.postMessage({ id, url: new URL(url, location.href).href, init });
  });
}

const getJson = async (url, optional = false) => {
  const res = await download(url, DATA.baked ? undefined : { cache: "no-cache" });
  const text = res.ok ? res.text : "";
  if (!res.ok || text.trimStart().startsWith("<")) {
    if (optional) return null;
    throw new Error(tr("{file} tapılmadı", { file: url.split("/").pop() }));
  }
  // A big file is parsed in its own task, after the browser has had a moment to paint.
  await breath();
  return JSON.parse(text);
};

/** Lets the browser handle taps and paint between steps of heavy work (no long freezes). */
const breath = () =>
  globalThis.scheduler?.yield ? globalThis.scheduler.yield() : new Promise((resolve) => setTimeout(resolve, 0));

const manualBySlug = new Map(Object.entries(MANUAL_PHOTOS));
const manualByName = new Map(
  Object.entries(MANUAL_PHOTOS).map(([key, url]) => [norm(key), url]),
);

export function manualPhoto(slug, name) {
  return manualBySlug.get(slug) ?? manualByName.get(norm(name)) ?? null;
}

/** The dev server serves the raw data: it gets the build's per-player work here. */
async function devBake(players) {
  const [{ default: csv }, { default: bad }, { parseValueFixes, parseBadPhotos }] = await Promise.all([
    import("../data/market-values.csv?raw"),
    import("../data/bad-photos.txt?raw"),
    import("./textNorm"),
  ]);
  const options = { badPhotos: parseBadPhotos(bad), valueFixes: parseValueFixes(csv) };
  for (const p of players) bakePlayer(p, options);
}

/** Per player: the manual photo and the search words. Done in slices of ~25 ms. */
async function prepare(players) {
  let since = performance.now();
  for (let i = 0; i < players.length; i++) {
    const p = players[i];
    const manual = manualBySlug.get(p.slug) ?? manualByName.get(p._name);
    if (manual) p.photo_url = manual;
    p._aka ??= [];
    p._tokens = [...new Set([p._name, ...p._aka].join(" ").split(" "))];
    if ((i & 31) === 31 && performance.now() - since > 25) {
      await breath();
      since = performance.now();
    }
  }
}

function buildIndex({ clubs, players, trophies, countries, coaches }) {
  const clubsById = new Map(clubs.map((c) => [c.id, c]));
  const playersById = new Map();
  const playersByClub = new Map();

  for (const p of players) {
    playersById.set(p.id, p);
    for (const clubId of new Set(p.club_history ?? [])) {
      if (!playersByClub.has(clubId)) playersByClub.set(clubId, new Set());
      playersByClub.get(clubId).add(p.id);
    }
  }

  return {
    clubs,
    players,
    trophies: trophies ?? [],
    countries: countries ?? [],
    coaches: coaches ?? [],
    clubsById,
    playersById,
    playersByClub,
    trophiesById: new Map((trophies ?? []).map((t) => [t.id, t])),
    countriesByCode: new Map((countries ?? []).map((c) => [c.code, c])),
    coachesById: new Map((coaches ?? []).map((c) => [c.id, c])),
  };
}

let clubsCache = null;
export function loadClubs() {
  if (!clubsCache)
    clubsCache = getJson(DATA.clubs).catch((e) => {
      clubsCache = null;
      throw e;
    });
  return clubsCache;
}

async function loadPlayers() {
  const parts = await Promise.all(DATA.players.map((url) => getJson(url)));
  const players = parts.flat();
  if (!DATA.baked) await devBake(players);
  await prepare(players);
  return players;
}

/**
 * Starts loading the players when the visitor shows he is about to open a game (points at,
 * touches or focuses a game link). The home page itself no longer downloads them.
 */
export function prefetchOnIntent() {
  if (typeof window === "undefined" || cache) return () => {};
  if (navigator.connection?.saveData) return () => {};
  const onIntent = (event) => {
    const link = event.target?.closest?.("a[href]");
    const href = link?.getAttribute("href") ?? "";
    // Rəngi tap needs only the clubs.
    if (!/\/oyunlar\/[a-z0-9-]+/.test(href) || /rengi-tap/.test(href)) return;
    stop();
    loadData().catch(() => {});
  };
  const events = ["pointerover", "touchstart", "focusin"];
  const stop = () => events.forEach((name) => document.removeEventListener(name, onIntent, true));
  events.forEach((name) => document.addEventListener(name, onIntent, { capture: true, passive: true }));
  return stop;
}

export function loadData() {
  if (!cache) {
    cache = Promise.all([
      loadClubs(),
      loadPlayers(),
      getJson(DATA.trophies, true),
      getJson(DATA.countries, true),
      getJson(DATA.coaches, true),
    ])
      .then(async ([clubs, players, trophies, countries, coaches]) => {
        await breath();
        return buildIndex({ clubs, players, trophies, countries, coaches });
      })
      .catch((e) => {
        cache = null;
        throw e;
      });
  }
  return cache;
}

export function datasetFor(data, era) {
  if (era === "all") return data;
  data._active ??= buildIndex({
    ...data,
    players: data.players.filter((p) => p.is_active !== false),
  });
  return data._active;
}

const SEARCH_TROPHY = { ballon_dor: 2, world_cup: 1.5, ucl: 1, euro: 0.8, copa_america: 0.8 };

export function searchPlayers(data, query, limit = 8) {
  const q = norm(query);
  if (q.length < 2) return [];
  const words = q.split(" ");
  const hits = [];

  for (const p of data.players) {
    if (!words.every((w) => p._tokens.some((t) => t.startsWith(w)))) continue;
    const mv = p.market_value ?? {};
    const money = Math.max(mv.amount_eur ?? 0, (mv.highest_eur ?? 0) * 0.5);
    const legend = !money && p.is_active === false ? 8 : 0;
    let cups = 0;
    for (const t of p.trophies ?? []) cups += SEARCH_TROPHY[t.id] ?? 0;
    const fame =
      Math.max(Math.log10(money + 1e4), legend) +
      Math.min(p.international?.caps ?? 0, 150) / 60 +
      Math.min(cups, 2);
    const names = [p._name, ...p._aka];
    const lastWord = words[words.length - 1];
    const bonus = names.some((n) => n.startsWith(q))
      ? 1
      : names.some((n) => n.split(" ").at(-1).startsWith(lastWord))
        ? 0.8
        : 0;
    hits.push({ p, rank: names.includes(q) ? 0 : 1, score: fame + bonus });
  }

  hits.sort((a, b) => a.rank - b.rank || b.score - a.score);
  return hits.slice(0, limit).map((h) => h.p);
}

export const birthYear = (p) => p.birth_date?.slice(0, 4) ?? null;

function editDistance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(
        prev[j] + 1,
        cur[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      if (cur[j] < best) best = cur[j];
    }
    if (best > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

function fullNameIndex(data) {
  if (data._fullNames) return data._fullNames;
  const map = new Map();
  const add = (key, p) => {
    if (!key) return;
    if (!map.has(key)) map.set(key, []);
    if (!map.get(key).includes(p)) map.get(key).push(p);
  };
  for (const p of data.players) {
    for (const name of [p._name ?? norm(p.name), ...(p._aka ?? [])]) {
      add(name, p);
      const t = name.split(" ");
      if (t.length > 2) add(`${t[0]} ${t[t.length - 1]}`, p);
    }
  }
  data._fullNames = map;
  return map;
}

// Surnames ("messi", "de bruyne", "van dijk"), so a player can be named without the first name.
// "ronaldo" is both a full name (R9) and a surname (Cristiano), so both lists are kept.
function surnameIndex(data) {
  if (data._surnames) return data._surnames;
  const map = new Map();
  const add = (key, p) => {
    if (!key || key.length < 3) return;
    if (!map.has(key)) map.set(key, []);
    if (!map.get(key).includes(p)) map.get(key).push(p);
  };
  for (const p of data.players) {
    for (const name of [p._name ?? norm(p.name), ...(p._aka ?? [])]) {
      const t = name.split(" ");
      if (t.length < 2) continue;
      add(t[t.length - 1], p);
      if (t.length > 2) add(t.slice(-2).join(" "), p);
    }
  }
  data._surnames = map;
  return map;
}

const marketValue = (p) =>
  Math.max(p.market_value?.amount_eur ?? 0, p.market_value?.highest_eur ?? 0);

function fuzzyHits(map, q, max) {
  let best = max + 1;
  let hits = [];
  const words = q.split(" ").length;
  for (const [key, list] of map) {
    if (key.split(" ").length !== words) continue;
    const d = editDistance(q, key, Math.min(max, best));
    if (d < best) {
      best = d;
      hits = [...list];
    } else if (d === best && d <= max) hits.push(...list);
  }
  return best <= max ? hits : [];
}

/**
 * Players for a typed name: the full name ("Lionel Messi"), a known short name, or just the
 * surname ("Messi"). Full names win over surnames; small typos are forgiven. Most valuable first,
 * so a common surname ("Silva") resolves to the best-known players — callers pick among them.
 */
export function findByFullName(data, text) {
  const q = norm(text);
  if (q.length < 3) return [];
  const byValue = (list) => [...new Set(list)].sort((a, b) => marketValue(b) - marketValue(a));
  const full = fullNameIndex(data);
  const surnames = surnameIndex(data);
  const exact = full.get(q) ?? [];
  const bySurname = surnames.get(q) ?? [];
  if (exact.length || bySurname.length) return [...new Set([...byValue(exact), ...byValue(bySurname)])];
  const max = q.length >= 12 ? 2 : q.length >= 6 ? 1 : 0;
  if (!max) return [];
  const hits = fuzzyHits(full, q, max);
  return byValue(hits.length ? hits : fuzzyHits(surnames, q, max));
}
