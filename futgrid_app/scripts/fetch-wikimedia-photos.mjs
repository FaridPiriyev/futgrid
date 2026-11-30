// Finds better player photos on Wikimedia Commons and saves them for review.
//
// For every player in scripts/photo-replace-list.json it searches Commons for a picture whose
// file name contains the player's name, preferring "(cropped)" files — Commons editors make
// those as face/shoulders crops, which fit the round avatars. Found photos go to
//   futgrid_app/src/assets/players/<slug>.jpg     (the site uses them automatically)
// and a review page is written to
//   futgrid_app/scripts/photo-review.html          (old vs new, side by side)
// Open the review page, and delete from src/assets/players/ any new photo you don't like.
// Author and licence of every saved photo are recorded in src/assets/players/CREDITS.json.
//
// Usage (from futgrid_app/):
//   node scripts/fetch-wikimedia-photos.mjs            only "(cropped)" photos (safest)
//   node scripts/fetch-wikimedia-photos.mjs --any      also other photos with the name
// Players that already have a photo in src/assets/players/ are skipped, so it can be re-run.
import { readFile, writeFile, readdir } from "node:fs/promises";
import path from "node:path";

const ROOT = process.cwd();
const LIST = path.join(ROOT, "scripts/photo-replace-list.json");
const OUT_DIR = path.join(ROOT, "src/assets/players");
const REVIEW = path.join(ROOT, "scripts/photo-review.html");
const CREDITS = path.join(OUT_DIR, "CREDITS.json");
const ANY = process.argv.includes("--any");
const API = "https://commons.wikimedia.org/w/api.php";
const HEADERS = { "User-Agent": "FutGrid photo helper (https://futgrid.az; faridpiriyev.developer@gmail.com)" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const fold = (s) =>
  String(s ?? "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/ə/g, "e")
    .replace(/ı/g, "i")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const FOOTBALL = /football|soccer|fútbol|futbol|calcio|fußball|voetbal|footballer|goalkeeper|F\.C\.|\bFC\b|\bAFC\b|national .*team|Premier League|La Liga|Serie A|Bundesliga|Ligue 1|UEFA|FIFA/i;
const BAD_WORDS = /\b(with|and|et|e|y|und|vs|v|team|squad|match|celebrat|training|fans|stadium|group|signing|press|award|trophy|kit|shirt|jersey|autograph|logo|wedding|family)\b/;

function score(title, name) {
  const t = fold(title.replace(/^File:/, "").replace(/\.[a-z]+$/i, ""));
  const tokens = fold(name).split(" ").filter((x) => x.length > 1);
  const surname = tokens.at(-1);
  if (!surname || !t.includes(surname)) return -1;
  let s = tokens.every((x) => t.includes(x)) ? 3 : 1;
  if (/\bcropped\b/.test(t)) s += 4;
  else if (!ANY) return -1;
  if (/\bportrait\b|\bheadshot\b/.test(t)) s += 1;
  if (BAD_WORDS.test(t)) s -= 3;
  return s;
}

async function api(params) {
  const url = `${API}?${new URLSearchParams({ format: "json", origin: "*", ...params })}`;
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(url, { headers: HEADERS });
    if (res.status === 429) {
      await sleep(3000 * (attempt + 1));
      continue;
    }
    if (!res.ok) throw new Error(`Commons ${res.status}`);
    return res.json();
  }
  throw new Error("Commons: too many requests");
}

async function findPhoto(name) {
  const search = await api({
    action: "query",
    list: "search",
    srnamespace: "6",
    srlimit: "25",
    srsearch: `"${name}" filetype:bitmap`,
  });
  const ranked = (search.query?.search ?? [])
    .map((r) => ({ title: r.title, s: score(r.title, name) }))
    .filter((r) => r.s >= 3 && /\.(jpe?g|png|webp)$/i.test(r.title))
    .sort((a, b) => b.s - a.s);
  if (!ranked.length) return null;
  // A file named after the player can still show someone else with the same name (a poet, a
  // politician...). Only accept files Commons files under a football category.
  const top = ranked.slice(0, 5);
  const cats = await api({ action: "query", titles: top.map((r) => r.title).join("|"), prop: "categories", cllimit: "max" });
  const football = new Set(
    Object.values(cats.query?.pages ?? {})
      .filter((pg) => (pg.categories ?? []).some((c) => FOOTBALL.test(c.title)))
      .map((pg) => pg.title),
  );
  const pick = top.find((r) => football.has(r.title));
  if (!pick) return null;
  const info = await api({
    action: "query",
    titles: pick.title,
    prop: "imageinfo",
    iiprop: "url|extmetadata",
    iiurlwidth: "500",
  });
  const page = Object.values(info.query?.pages ?? {})[0];
  const ii = page?.imageinfo?.[0];
  if (!ii?.thumburl) return null;
  const meta = ii.extmetadata ?? {};
  const strip = (html) => String(html ?? "").replace(/<[^>]+>/g, "").trim();
  return {
    title: pick.title,
    url: ii.thumburl,
    page: ii.descriptionurl,
    author: strip(meta.Artist?.value),
    license: strip(meta.LicenseShortName?.value),
  };
}

async function main() {
  const list = JSON.parse(await readFile(LIST, "utf8"));
  const existing = new Set((await readdir(OUT_DIR)).map((f) => f.replace(/\.[^.]+$/, "")));
  let credits = {};
  try {
    credits = JSON.parse(await readFile(CREDITS, "utf8"));
  } catch {}

  const review = [];
  let saved = 0;
  for (const [i, p] of list.entries()) {
    const label = `[${i + 1}/${list.length}] ${p.name}`;
    if (p.name.trim().split(/\s+/).length < 2) {
      console.log(`${label}: tək adlı oyunçu, avtomatik axtarılmır (əl ilə qoy)`);
      review.push({ ...p, found: null });
      continue;
    }
    if (existing.has(p.slug)) {
      console.log(`${label}: artıq var, keçildi`);
      continue;
    }
    try {
      const found = await findPhoto(p.name);
      if (!found) {
        console.log(`${label}: tapılmadı`);
        review.push({ ...p, found: null });
        continue;
      }
      const img = await fetch(found.url, { headers: HEADERS });
      if (!img.ok) throw new Error(`şəkil ${img.status}`);
      const type = img.headers.get("content-type") ?? "";
      const ext = type.includes("png") ? "png" : type.includes("webp") ? "webp" : "jpg";
      const file = `${p.slug}.${ext}`;
      await writeFile(path.join(OUT_DIR, file), Buffer.from(await img.arrayBuffer()));
      credits[file] = { source: found.page, author: found.author, license: found.license };
      review.push({ ...p, found: { ...found, file } });
      saved++;
      console.log(`${label}: ✓ ${found.title}`);
    } catch (err) {
      console.log(`${label}: xəta — ${err.message}`);
    }
    await sleep(400); // be polite to Wikimedia
  }

  await writeFile(CREDITS, JSON.stringify(credits, null, 2) + "\n");
  const embed = async (file) => {
    try {
      const buf = await readFile(file);
      const ext = path.extname(file).slice(1).toLowerCase().replace("jpg", "jpeg");
      return `data:image/${ext};base64,${buf.toString("base64")}`;
    } catch {
      return "";
    }
  };
  for (const r of review) {
    r.oldSrc = r.photo ? await embed(path.join(ROOT, "public", r.photo)) : "";
    r.newSrc = r.found ? await embed(path.join(OUT_DIR, r.found.file)) : "";
  }
  const card = (r) => `
    <div class="row">
      <div class="name">${r.name}<small>${r.reason ?? ""}</small></div>
      <figure><img src="${r.oldSrc}" alt=""><figcaption>indiki</figcaption></figure>
      ${
        r.found
          ? `<figure><img src="${r.newSrc}" alt=""><figcaption>yeni · <a href="${r.found.page}" target="_blank">${r.found.license || "mənbə"}</a><br><code>${r.found.file}</code></figcaption></figure>`
          : `<figure class="none"><figcaption>Commons-da tapılmadı</figcaption></figure>`
      }
    </div>`;
  await writeFile(
    REVIEW,
    `<!doctype html><meta charset="utf-8"><title>FutGrid — yeni şəkillər</title>
<style>
body{font:14px system-ui;background:#0b1220;color:#e5e7eb;margin:24px}
h1{font-size:20px}.row{display:flex;gap:16px;align-items:center;border-bottom:1px solid #1f2937;padding:10px 0}
.name{width:220px;font-weight:700}.name small{display:block;font-weight:400;color:#9ca3af}
figure{margin:0;text-align:center}img{width:120px;height:120px;object-fit:cover;object-position:top;border-radius:50%;background:#1f2937}
figcaption{font-size:12px;color:#9ca3af;max-width:200px}a{color:#60a5fa}.none{width:120px;color:#f87171}
</style>
<h1>Yeni şəkillər: ${saved} tapıldı</h1>
<p>Bəyənmədiyin yeni şəkli <code>futgrid_app/src/assets/players/</code> qovluğundan sil. Qalanları sayt avtomatik istifadə edir.</p>
${review.map(card).join("")}`,
  );
  console.log(`\n${saved} şəkil saxlanıldı. Bax: ${REVIEW}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
