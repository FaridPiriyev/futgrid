// Vite plugin: the game data the browser downloads.
//
// public/data/*.json stay as they are (other tools read them). For production the build writes
// a second, smaller copy under dist/data/:
//   - no spaces, no fields the site never reads, search keys already worked out;
//   - players split into 4 files, so the phone parses them in short steps instead of one 1-second freeze;
//   - a hash of the content in every name, so the browser keeps them for a year and downloads
//     again only what changed;
//   - a .gz next to each file (nginx `gzip_static`), compressed once at the best level.
// The app reads the file names from `virtual:fg-data`. The dev server gets the raw files.
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { gzipSync, constants } from "node:zlib";
import { bakePlayer, parseBadPhotos, parseValueFixes } from "../src/lib/textNorm.js";

const ID = "virtual:fg-data";
const RESOLVED = `\0${ID}`;
const PLAYER_PARTS = 4;
const DROP = ["data_as_of"];

const hash = (text) => createHash("sha256").update(text).digest("hex").slice(0, 10);

export default function futgridData() {
  let root;
  let isBuild = false;
  let manifest = null;

  const read = (...parts) => readFileSync(resolve(root, ...parts), "utf8");
  const json = (name) => JSON.parse(read("public", "data", name));

  /** /images/players/x.png -> /images/players/x.webp when the deploy made one (deploy/webp.sh). */
  const webp = (url) => {
    if (typeof url !== "string" || !/^\/(images|logos)\/.+\.(png|jpe?g)$/i.test(url)) return url;
    const next = url.replace(/\.(png|jpe?g)$/i, ".webp");
    return existsSync(resolve(root, "public", `.${next}`)) ? next : url;
  };

  function build(emit) {
    const badPhotos = parseBadPhotos(read("src", "data", "bad-photos.txt"));
    const valueFixes = parseValueFixes(read("src", "data", "market-values.csv"));
    let webps = 0;

    const players = json("players.json").map((raw) => {
      const p = bakePlayer({ ...raw }, { badPhotos, valueFixes });
      for (const key of DROP) delete p[key];
      if (p.photo_url) {
        const next = webp(p.photo_url);
        if (next !== p.photo_url) webps += 1;
        p.photo_url = next;
      }
      return p;
    });
    const clubs = json("clubs.json").map((c) => (c.logo_url ? { ...c, logo_url: webp(c.logo_url) } : c));
    const coaches = json("coaches.json").map((c) => (c.photo_url ? { ...c, photo_url: webp(c.photo_url) } : c));

    const write = (name, value) => {
      const text = JSON.stringify(value);
      const file = `data/${name}.${hash(text)}.json`;
      emit(file, text);
      emit(`${file}.gz`, gzipSync(text, { level: constants.Z_BEST_COMPRESSION }));
      return `/${file}`;
    };

    // Parts of about the same size in bytes (famous players at the start carry more data).
    const lengths = players.map((p) => JSON.stringify(p).length);
    const target = lengths.reduce((a, b) => a + b, 0) / PLAYER_PARTS;
    const parts = [[]];
    let filled = 0;
    players.forEach((p, i) => {
      if (filled >= target && parts.length < PLAYER_PARTS) {
        parts.push([]);
        filled = 0;
      }
      parts[parts.length - 1].push(p);
      filled += lengths[i];
    });
    manifest = {
      baked: true,
      players: parts.map((part, i) => write(`players-${i + 1}`, part)),
      clubs: write("clubs", clubs),
      coaches: write("coaches", coaches),
      trophies: write("trophies", json("trophies.json")),
      countries: write("countries", json("countries.json")),
    };
    console.log(`fg-data: ${players.length} oyunçu ${PLAYER_PARTS} faylda, ${webps} şəkil WebP`);
  }

  return {
    name: "futgrid-data",
    configResolved(config) {
      root = config.root;
      isBuild = config.command === "build";
    },
    resolveId(id) {
      return id === ID ? RESOLVED : null;
    },
    buildStart() {
      if (!isBuild) return;
      build((fileName, source) => this.emitFile({ type: "asset", fileName, source }));
    },
    load(id) {
      if (id !== RESOLVED) return null;
      const value = isBuild
        ? manifest
        : {
            baked: false,
            players: ["/data/players.json"],
            clubs: "/data/clubs.json",
            coaches: "/data/coaches.json",
            trophies: "/data/trophies.json",
            countries: "/data/countries.json",
          };
      return `export default ${JSON.stringify(value)};`;
    },
  };
}
