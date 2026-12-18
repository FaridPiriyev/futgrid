// Pure text helpers shared by the app and the build (vite.config.js bakes the game data with
// them, so the browser does not have to normalise 22 000 names on every visit).

export const norm = (s) =>
  String(s ?? "")
    .toLowerCase()
    .replace(/ø/g, "o")
    .replace(/ə/g, "e")
    .replace(/ı/g, "i")
    .replace(/æ/g, "ae")
    .replace(/ß/g, "ss")
    .replace(/đ/g, "d")
    .replace(/ł/g, "l")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** market-values.csv: `id;name;new_m` rows that override a player's market value (millions of €). */
export function parseValueFixes(text) {
  const byId = new Map();
  const byName = new Map();
  const lines = String(text ?? "")
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter((l) => l.trim());
  const header = lines.shift() ?? "";
  const sep = header.includes(";") ? ";" : ",";
  const head = header
    .split(sep)
    .map((h) => h.trim().replace(/^"|"$/g, "").toLowerCase());
  const iId = head.indexOf("id");
  const iName = head.indexOf("name");
  const iNew = head.indexOf("new_m");
  if (iNew < 0) return { byId, byName };
  for (const line of lines) {
    const cells = line.split(sep).map((c) => c.trim().replace(/^"|"$/g, ""));
    const raw = (cells[iNew] ?? "").replace(/\s/g, "").replace(",", ".");
    if (!raw) continue;
    const millions = Number(raw);
    if (!Number.isFinite(millions) || millions < 0) continue;
    const eur = Math.round(millions * 1e6);
    const id = iId >= 0 ? cells[iId] : "";
    if (id) byId.set(String(id), eur);
    else if (iName >= 0 && cells[iName]) byName.set(norm(cells[iName]), eur);
  }
  return { byId, byName };
}

/** bad-photos.txt: one slug or name per line, `#` starts a comment. */
export const parseBadPhotos = (text) =>
  new Set(
    String(text ?? "")
      .split(/\r?\n/)
      .map((l) => l.replace(/#.*/, "").trim())
      .filter(Boolean)
      .map(norm),
  );

/**
 * The work done once per player before the games can use him: search keys, the photo list and
 * the market value fixes. The build does it for production; the dev server's raw data gets it
 * in the browser.
 */
export function bakePlayer(p, { badPhotos, valueFixes }) {
  if (p._name === undefined) p._name = norm(p.name);
  if (p._aka === undefined) {
    const aka = (p.aka ?? []).map(norm).filter(Boolean);
    if (aka.length) p._aka = aka;
  }
  if (badPhotos && (badPhotos.has(norm(p.slug)) || badPhotos.has(p._name))) delete p.photo_url;
  const eur = valueFixes ? (valueFixes.byId.get(String(p.id)) ?? valueFixes.byName.get(p._name)) : undefined;
  if (eur !== undefined) {
    const mv = { ...(p.market_value ?? {}) };
    mv.amount_eur = eur;
    mv.highest_eur = Math.max(mv.highest_eur ?? 0, eur);
    p.market_value = mv;
  }
  return p;
}
