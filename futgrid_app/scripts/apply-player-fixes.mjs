// Hand-made corrections to players.json that the sources get wrong:
//
//  - "stints": club spells that are missing, e.g. a loan to an Azerbaijani club whose name the
//    Transfermarkt mapping did not recognise (Elvin Cəfərquliyev → Sumqayıt, 2019/20).
//    Each spell is [club name exactly as in clubs.json, from, to]. The club is also added to
//    club_history, so the player counts for that club in X0X, Ortaq oyunçu, etc.
//  - "merge": duplicates, { "<duplicate slug>": "<slug to keep>" }. The duplicate is removed and
//    its clubs are added to the kept player.
//  - "trophies": counts the computation gets wrong, { "<slug>": { "<trophy id>": count } }.
//    The count is set exactly (0 removes the trophy), e.g. Messi's first La Liga (2004-05),
//    when Transfermarkt still filed him under Barcelona's B team.
//
// Fixes are matched by slug, so they survive a full data rebuild (build-players.mjs runs this).
// Safe to run repeatedly.
//
// Usage (from futgrid_app/):  node scripts/apply-player-fixes.mjs
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

/** Rebuilds club_history (consecutive duplicates collapsed) from dated spells, keeping undated clubs. */
function rebuildHistory(p) {
  p.club_stints?.sort((a, b) => (a.from ?? "").localeCompare(b.from ?? ""));
  const dated = (p.club_stints ?? []).filter((s) => s.from).sort((a, b) => a.from.localeCompare(b.from));
  const order = [];
  for (const s of dated) if (order.at(-1) !== s.club_id) order.push(s.club_id);
  for (const id of p.club_history ?? []) if (!order.includes(id)) order.push(id);
  p.club_history = order;
}

/** Mutates `players` (array) in place. Returns { added, merged, trophies, unknown } for logging. */
export function applyPlayerFixes({ players, clubs, fixes }) {
  const bySlug = new Map(players.map((p) => [p.slug, p]));
  const clubId = new Map(clubs.map((c) => [c.name, c.id]));
  const unknown = [];
  let added = 0;
  let merged = 0;

  for (const [slug, list] of Object.entries(fixes.stints ?? {})) {
    const p = bySlug.get(slug);
    if (!p) {
      unknown.push(`player:${slug}`);
      continue;
    }
    p.club_stints ??= [];
    for (const [clubName, from, to] of list) {
      const id = clubId.get(clubName);
      if (!id) {
        unknown.push(`club:${clubName}`);
        continue;
      }
      if (p.club_stints.some((s) => s.club_id === id && s.from === from)) continue;
      p.club_stints.push(to ? { club_id: id, from, to, source: "manual" } : { club_id: id, from, source: "manual" });
      added++;
    }
    rebuildHistory(p);
  }

  for (const [dupSlug, keepSlug] of Object.entries(fixes.merge ?? {})) {
    const dup = bySlug.get(dupSlug);
    const keep = bySlug.get(keepSlug);
    if (!keep) {
      unknown.push(`player:${keepSlug}`);
      continue;
    }
    if (!dup) continue; // already merged
    for (const id of dup.club_history ?? []) if (!(keep.club_history ?? []).includes(id)) (keep.club_history ??= []).push(id);
    // Squad imports often carry the current club the older record lost.
    if (!keep.current_club_id && dup.current_club_id) {
      keep.current_club_id = dup.current_club_id;
      const last = (keep.club_stints ?? []).filter((s) => s.from).sort((a, b) => a.from.localeCompare(b.from)).at(-1);
      if (last?.club_id === dup.current_club_id) delete last.to;
      else (keep.club_stints ??= []).push({ club_id: dup.current_club_id, from: dup.club_stints?.[0]?.from ?? null, source: "manual" });
      rebuildHistory(keep);
    }
    const at = players.indexOf(dup);
    if (at >= 0) players.splice(at, 1);
    bySlug.delete(dupSlug);
    merged++;
  }

  let trophies = 0;
  for (const [slug, counts] of Object.entries(fixes.trophies ?? {})) {
    const p = bySlug.get(slug);
    if (!p) {
      unknown.push(`player:${slug}`);
      continue;
    }
    const tro = new Map((p.trophies ?? []).map((t) => [t.id, t.count]));
    for (const [id, count] of Object.entries(counts)) {
      if ((tro.get(id) ?? 0) === count) continue;
      if (count > 0) tro.set(id, count);
      else tro.delete(id);
      trophies++;
    }
    if (tro.size) p.trophies = [...tro].map(([id, count]) => ({ id, count }));
    else delete p.trophies;
  }

  return { added, merged, trophies, unknown: [...new Set(unknown)] };
}

const readJson = async (p) => JSON.parse((await readFile(p, "utf8")).replace(/^﻿/, ""));
const writeJson = (p, v) => writeFile(p, JSON.stringify(v, null, 2) + "\n", "utf8");

async function main() {
  const root = process.cwd();
  const fixes = await readJson(path.resolve(root, "../packages/game-core/data/player-fixes.json"));
  for (const dir of [path.resolve(root, "public/data"), path.resolve(root, "../packages/game-core/data")]) {
    const file = path.join(dir, "players.json");
    const players = await readJson(file);
    const clubs = await readJson(path.join(dir, "clubs.json"));
    const r = applyPlayerFixes({ players, clubs, fixes });
    await writeJson(file, players);
    console.log(
      `${dir}: +${r.added} klub dövrü, ${r.merged} dublikat silindi, ${r.trophies} kubok düzəlişi` +
        (r.unknown.length ? ` · tapılmadı: ${r.unknown.join(", ")}` : ""),
    );
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
