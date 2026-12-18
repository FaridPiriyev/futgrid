// Ultimate 11 on the server (online duels): the club and era reels, the four players offered each
// round and the eleven they make. The site's solo game has the same rules in
// futgrid_app/src/lib/games/ultimate.js (with ratings hidden until the end).
import { clubFameTier, playerFame } from "../fame.js";
import { playerRating } from "../rating.js";
import type { GameData, RawClub, RawPlayer } from "../types.js";
import { matchPlayer, matchTeam, type MatchTeam } from "./match.js";
import { LEGEND_SQUADS, type LegendSquad } from "./legendSquads.js";

export const ULTIMATE_ROUNDS = 11;
export const ULTIMATE_OPTIONS = 4;
const ERA_STEP = 5;
const FIRST_ERA = 1985;
const LEGEND_SHARE = 0.38;

export type UltimateFormation = "4-3-3" | "4-4-2" | "3-5-2";
export type UltimateLevel = "easy" | "normal" | "hard";

type SlotDef = [pos: string, label: string, x: number, y: number];

export const ULTIMATE_FORMATIONS: Record<UltimateFormation, SlotDef[]> = {
  "4-3-3": [
    ["GK", "GK", 50, 89],
    ["DF", "LB", 13, 67], ["DF", "CB", 37, 72], ["DF", "CB", 63, 72], ["DF", "RB", 87, 67],
    ["MF", "CM", 22, 46], ["MF", "CM", 50, 50], ["MF", "CM", 78, 46],
    ["FW", "LW", 16, 21], ["FW", "ST", 50, 15], ["FW", "RW", 84, 21],
  ],
  "4-4-2": [
    ["GK", "GK", 50, 89],
    ["DF", "LB", 13, 67], ["DF", "CB", 37, 72], ["DF", "CB", 63, 72], ["DF", "RB", 87, 67],
    ["MF", "LM", 13, 42], ["MF", "CM", 37, 47], ["MF", "CM", 63, 47], ["MF", "RM", 87, 42],
    ["FW", "ST", 34, 17], ["FW", "ST", 66, 17],
  ],
  "3-5-2": [
    ["GK", "GK", 50, 89],
    ["DF", "CB", 24, 70], ["DF", "CB", 50, 73], ["DF", "CB", 76, 70],
    ["MF", "LWB", 11, 45], ["MF", "CM", 31, 51], ["MF", "CAM", 50, 35], ["MF", "CM", 69, 51], ["MF", "RWB", 89, 45],
    ["FW", "ST", 34, 15], ["FW", "ST", 66, 15],
  ],
};

export interface UltimatePlayer extends RawPlayer {
  role?: string;
  _rating?: number;
  stub?: boolean;
}

export interface UltimateClub extends RawClub {
  nation?: string;
  baseId?: number;
}

export interface UltimateCombo {
  key: string;
  club: UltimateClub;
  era: number;
  eraText?: string;
  legend?: boolean;
  players: UltimatePlayer[];
}

export interface UltimatePick {
  player: UltimatePlayer;
  rating: number;
  club: UltimateClub;
  era: number;
  eraText: string;
  legend: boolean;
}

export interface UltimateSlot {
  pos: string;
  label: string;
  x: number;
  y: number;
  side: number;
  pick: UltimatePick | null;
}

const SIDE_OF = (label: string, x: number) => (/^L/.test(label) ? -1 : /^R/.test(label) ? 1 : x < 40 ? -0.5 : x > 60 ? 0.5 : 0);

export const newUltimateLineup = (formation: string): UltimateSlot[] =>
  (ULTIMATE_FORMATIONS[formation as UltimateFormation] ?? ULTIMATE_FORMATIONS["4-3-3"]).map(([pos, label, x, y]) => ({
    pos,
    label,
    x,
    y,
    side: SIDE_OF(label, x),
    pick: null,
  }));

const year = (d: unknown) => (d ? Number(String(d).slice(0, 4)) : null);
export const ultimateEraLabel = (start: number) =>
  `${start}–${String(Math.min(start + ERA_STEP - 1, new Date().getFullYear())).slice(2)}`;
export const comboEraText = (combo: UltimateCombo) => combo.eraText ?? ultimateEraLabel(combo.era);

/** A legend's rating is the one on the sheet; everybody else's comes from the data. */
export const ultimateRating = (player: UltimatePlayer) => player._rating ?? playerRating(player);

const MIN_FAME: Record<UltimateLevel, number> = { easy: 2.2, normal: 1.4, hard: 0.6 };
const CLUB_TIER: Record<UltimateLevel, number> = { easy: 1, normal: 2, hard: 3 };

const nameKey = (s: unknown) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/ø/g, "o")
    .replace(/ł/g, "l")
    .replace(/ı/g, "i")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

function nameIndex(data: GameData): Map<string, RawPlayer[]> {
  if (data._u11Names) return data._u11Names as Map<string, RawPlayer[]>;
  const map = new Map<string, RawPlayer[]>();
  for (const p of data.players) {
    const k = nameKey(p.name);
    if (!map.has(k)) map.set(k, []);
    map.get(k)!.push(p);
  }
  data._u11Names = map;
  return map;
}

function resolveLegend(data: GameData, squad: LegendSquad, names: string[]): RawPlayer | null {
  const index = nameIndex(data);
  let best: RawPlayer | null = null;
  let bestScore = -Infinity;
  for (const n of names)
    for (const p of index.get(nameKey(n)) ?? []) {
      let s = 0;
      if (squad.club) s += p.club_history?.includes(squad.club) ? 4 : -10;
      if (squad.nation) s += p.nationality_code === squad.nation ? 4 : -10;
      const by = year(p.birth_date);
      if (by) s += by >= squad.year - 41 && by <= squad.year - 16 ? 2 : -6;
      if (p.photo_url) s += 0.5;
      if (s > bestScore) {
        best = p;
        bestScore = s;
      }
    }
  return bestScore >= 0 ? best : null;
}

const slug = (s: string) => nameKey(s).replace(/ /g, "-");

const ROLE_POS: Record<string, string> = { GK: "GK", CB: "DF", LB: "DF", RB: "DF", DF: "DF", MF: "MF", LM: "MF", RM: "MF", FW: "FW", ST: "FW", LW: "FW", RW: "FW" };
const ROLE_SIDE: Record<string, number> = { GK: 0, CB: 0, LB: -1, RB: 1, MF: 0, LM: -1, RM: 1, ST: 0, LW: -1, RW: 1 };

export function buildUltimateLegends(data: GameData): UltimateCombo[] {
  if (data._u11Legends) return data._u11Legends as UltimateCombo[];
  const out: UltimateCombo[] = [];
  for (const sq of LEGEND_SQUADS) {
    let club: UltimateClub;
    if (sq.club) {
      const c = data.clubsById.get(sq.club);
      if (!c) continue;
      club = { ...c, id: `legend:${sq.id}` as unknown as number, baseId: c.id };
    } else {
      const code = sq.nation!;
      const info = data.countriesByCode.get(code);
      const name = String(info?.name ?? code);
      club = {
        id: `legend:${sq.id}` as unknown as number,
        name,
        short_name: name,
        logo_url: String(info?.flag_url ?? `https://flagcdn.com/${code.toLowerCase()}.svg`),
        nation: code,
      };
    }
    const players: UltimatePlayer[] = [];
    for (const line of sq.players) {
      const [role = "", rating, ...rest] = line.split(" ");
      const pos = ROLE_POS[role];
      if (!pos) continue;
      const [label = "", nat] = rest.join(" ").split("@");
      const names = label.split("/");
      const found = resolveLegend(data, sq, names);
      const base: UltimatePlayer = found ?? {
        id: `legend:${slug(names[0]!)}` as unknown as number,
        name: names[0]!,
        nationality_code: nat ?? sq.nation,
        stub: true,
      };
      players.push({ ...base, position: pos, role, _rating: Number(rating) });
    }
    if (players.length < 8) continue;
    out.push({ key: `legend:${sq.id}`, club, era: sq.year, eraText: sq.season, legend: true, players });
  }
  data._u11Legends = out;
  return out;
}

/** Every club-and-era reel stop of a level (the legendary sides included). */
export function buildUltimateCombos(data: GameData, level: UltimateLevel = "normal"): UltimateCombo[] {
  const cacheKey = `_ultimate2_${level}`;
  if (data[cacheKey]) return data[cacheKey] as UltimateCombo[];
  const nowYear = new Date().getFullYear();
  const minFame = MIN_FAME[level] ?? MIN_FAME.normal;
  const maxTier = CLUB_TIER[level] ?? 2;
  const map = new Map<string, UltimateCombo>();

  for (const p of data.players) {
    if (!p.position || !p.club_stints?.length) continue;
    if (playerFame(p) < minFame) continue;
    for (const s of p.club_stints) {
      const club = data.clubsById.get(s.club_id);
      if (!club?.logo_url || clubFameTier(club) > maxTier) continue;
      const from = year(s.from);
      const to = year(s.to) ?? (p.is_active === false ? from : nowYear);
      if (!from || !to || to < FIRST_ERA) continue;
      const first = Math.max(FIRST_ERA, from - ((from - FIRST_ERA) % ERA_STEP));
      for (let e = first; e <= to; e += ERA_STEP) {
        if (Math.min(to, e + ERA_STEP - 1) - Math.max(from, e) < 1) continue;
        const key = `${club.id}|${e}`;
        let combo = map.get(key);
        if (!combo) map.set(key, (combo = { key, club, era: e, players: [] }));
        if (!combo.players.includes(p)) combo.players.push(p);
      }
    }
  }

  const regular = [...map.values()].filter((c) => {
    const pos = new Set(c.players.map((p) => p.position));
    return c.players.length >= 6 && pos.size >= 3;
  });
  for (const c of regular) c.players = c.players.sort((a, b) => playerRating(b) - playerRating(a)).slice(0, 14);
  const combos = [...regular, ...buildUltimateLegends(data)];
  data[cacheKey] = combos;
  return combos;
}

const openPositions = (lineup: UltimateSlot[]) => new Set(lineup.filter((s) => !s.pick).map((s) => s.pos));
const usedIds = (lineup: UltimateSlot[]) => new Set(lineup.filter((s) => s.pick).map((s) => String(s.pick!.player.id)));

function pickWeighted<T>(list: T[], weight: (x: T) => number, random: () => number): T {
  let total = 0;
  for (const x of list) total += weight(x);
  let r = random() * total;
  for (const x of list) {
    r -= weight(x);
    if (r <= 0) return x;
  }
  return list[list.length - 1]!;
}

function mix<T>(list: readonly T[], random: () => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

const fitting = (combo: UltimateCombo, lineup: UltimateSlot[]) => {
  const used = usedIds(lineup);
  const open = openPositions(lineup);
  return combo.players.filter((p) => !used.has(String(p.id)) && open.has(String(p.position)));
};

function drawOptions(combo: UltimateCombo, lineup: UltimateSlot[], random: () => number): UltimatePlayer[] {
  const pool = fitting(combo, lineup);
  const out: UltimatePlayer[] = [];
  const byPos = new Map<string, UltimatePlayer[]>();
  for (const p of pool) {
    const pos = String(p.position);
    if (!byPos.has(pos)) byPos.set(pos, []);
    byPos.get(pos)!.push(p);
  }
  const weight = (p: UltimatePlayer) => Math.max(1, ultimateRating(p) - 60);
  for (const list of mix([...byPos.values()], random)) {
    if (out.length >= Math.min(2, ULTIMATE_OPTIONS)) break;
    out.push(pickWeighted(list, weight, random));
  }
  while (out.length < ULTIMATE_OPTIONS && out.length < pool.length) {
    const rest = pool.filter((p) => !out.includes(p));
    out.push(pickWeighted(rest, weight, random));
  }
  return mix(out, random);
}

/** One spin of the reels: a club and era with players for the open places, and four of them offered. */
export function ultimateSpin(
  combos: UltimateCombo[],
  lineup: UltimateSlot[],
  random: () => number,
  avoid: Iterable<string> = [],
): { combo: UltimateCombo; options: UltimatePlayer[] } | null {
  const skip = new Set(avoid);
  const scored = combos
    .filter((c) => !skip.has(c.key))
    .map((c) => ({ c, n: fitting(c, lineup).length }))
    .filter((x) => x.n > 0);
  if (!scored.length) return skip.size ? ultimateSpin(combos, lineup, random) : null;
  const need = Math.min(ULTIMATE_OPTIONS, Math.max(...scored.map((x) => x.n)));
  let list = scored.filter((x) => x.n >= Math.min(need, 3));
  if (!list.length) list = scored;
  const legends = list.filter((x) => x.c.legend);
  const regular = list.filter((x) => !x.c.legend);
  const pool = legends.length && (!regular.length || random() < LEGEND_SHARE) ? legends : regular;
  const { c: combo } = pickWeighted(pool, (x) => Math.sqrt(x.c.players.length), random);
  return { combo, options: drawOptions(combo, lineup, random) };
}

/** The open place that suits a player best (his side of the pitch, his foot, his height). */
export function ultimateBestSlot(lineup: UltimateSlot[], player: UltimatePlayer): number {
  const roleSide = player.role ? ROLE_SIDE[player.role] : undefined;
  const foot = player.preferred_foot === "left" ? -1 : player.preferred_foot === "right" ? 1 : 0;
  const h = Number(player.height_cm ?? 0);
  const wide = player.position === "DF" && h ? (h <= 180 ? 2.5 : h >= 185 ? -1 : 0) : 0;
  let best = -1;
  let bestScore = -Infinity;
  lineup.forEach((s, i) => {
    if (s.pick || s.pos !== player.position) return;
    let score: number;
    if (roleSide !== undefined) score = -Math.abs(s.side - roleSide) * 3;
    else {
      score = -Math.abs(s.side) * 2 + (s.side ? wide : 0);
      if (foot && s.side) score += Math.sign(s.side) === foot ? 1.5 : -0.5;
    }
    if (score > bestScore) {
      best = i;
      bestScore = score;
    }
  });
  return best;
}

export function ultimatePlace(lineup: UltimateSlot[], player: UltimatePlayer, combo: UltimateCombo, slotIndex: number | null = null): UltimateSlot[] {
  const idx = slotIndex ?? ultimateBestSlot(lineup, player);
  const slot = lineup[idx];
  if (!slot || slot.pick || slot.pos !== player.position) return lineup;
  const next = [...lineup];
  next[idx] = {
    ...slot,
    pick: { player, rating: ultimateRating(player), club: combo.club, era: combo.era, eraText: comboEraText(combo), legend: Boolean(combo.legend) },
  };
  return next;
}

export const ultimateComplete = (lineup: UltimateSlot[]) => lineup.every((s) => s.pick);

/** Average rating plus chemistry: team-mates of the same club and era, then compatriots. */
export function ultimateScore(lineup: UltimateSlot[]): { overall: number; avg: number; chem: number } {
  const picks = lineup.filter((s) => s.pick).map((s) => s.pick!);
  if (!picks.length) return { overall: 0, avg: 0, chem: 0 };
  const avg = picks.reduce((s, p) => s + p.rating, 0) / picks.length;
  let chem = 0;
  for (let i = 0; i < picks.length; i++)
    for (let j = i + 1; j < picks.length; j++) {
      const a = picks[i]!;
      const b = picks[j]!;
      if (a.club.id === b.club.id && a.era === b.era) chem += 0.75;
      else if (a.player.nationality_code && a.player.nationality_code === b.player.nationality_code) chem += 0.25;
    }
  chem = Math.round(Math.min(5, chem) * 10) / 10;
  return { overall: Math.min(99, Math.round(avg + chem)), avg: Math.round(avg * 10) / 10, chem };
}

/** An eleven as the match engine sees it; the slot's label ("LB", "ST"…) gives the shirt number. */
export function ultimateTeam(lineup: UltimateSlot[]): MatchTeam {
  const filled = lineup.filter((s) => s.pick);
  const overall = ultimateScore(lineup).overall;
  return matchTeam(
    filled.map((s) => ({ ...matchPlayer(s.pick!.player, s.pick!.rating), label: s.label })),
    overall * filled.length,
  );
}
