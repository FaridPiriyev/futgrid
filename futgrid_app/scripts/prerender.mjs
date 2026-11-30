import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SITE, SITE_NAME, GAMES, ROUTES } from "../src/seo/routes.js";

// Every page is written once per language: futgrid.az/... (Azerbaijani) and /en, /ru, /tr.
const LANGS = ["az", "en", "ru", "tr"];
const OG_LOCALE = { az: "az_AZ", en: "en_US", ru: "ru_RU", tr: "tr_TR" };

// AdSense: publisher id such as "ca-pub-1234567890123456" (set on the server, passed to the build).
// Azerbaijani is not an AdSense-supported language, so the ad code goes only on en/ru/tr pages.
const ADSENSE = (process.env.VITE_ADSENSE_CLIENT || "").trim();
const ADS_LANGS = new Set(["en", "ru", "tr"]);

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const templatePath = path.join(dist, "index.html");

if (!fs.existsSync(templatePath)) {
  console.error("prerender: dist/index.html tapılmadı. Əvvəl `vite build` işlət.");
  process.exit(1);
}

const template = fs.readFileSync(templatePath, "utf8");
const DICTS = Object.fromEntries(
  LANGS.filter((l) => l !== "az").map((l) => [
    l,
    JSON.parse(fs.readFileSync(path.join(root, "src", "i18n", `${l}.json`), "utf8")),
  ]),
);
const t = (lang, text) => (lang === "az" || !text ? text : (DICTS[lang][text] ?? text));
// "Futbol X0X | FutGrid" -> translate the part before the site name.
const tTitle = (lang, title) =>
  title.endsWith(" | FutGrid") ? `${t(lang, title.slice(0, -10))} | FutGrid` : t(lang, title);
const pathFor = (p, lang) => (lang === "az" ? p : p === "/" ? `/${lang}` : `/${lang}${p}`);
const urlFor = (p, lang) => {
  const local = pathFor(p, lang);
  return local === "/" ? `${SITE}/` : `${SITE}${local}`;
};

if (template.includes('name="robots"')) {
  console.error("prerender: dist artıq emal olunub. Əvvəl `vite build` işlət.");
  process.exit(1);
}

const escapeHtml = (value) =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function setMeta(html, attr, key, content) {
  const tag = `<meta ${attr}="${key}" content="${escapeHtml(content)}" />`;
  const pattern = new RegExp(`<meta\\s+${attr}="${escapeRegExp(key)}"[\\s\\S]*?/?>`);
  return pattern.test(html) ? html.replace(pattern, tag) : html.replace("</head>", `    ${tag}\n  </head>`);
}

function setCanonical(html, url) {
  const tag = `<link rel="canonical" href="${url}" />`;
  const pattern = /<link\s+rel="canonical"[^>]*>/;
  return pattern.test(html) ? html.replace(pattern, tag) : html.replace("</head>", `    ${tag}\n  </head>`);
}

function jsonLd(route, url, lang) {
  const crumbs = [{ name: SITE_NAME, url: urlFor("/", lang) }];
  if (route.path !== "/") {
    if (route.game) crumbs.push({ name: t(lang, "Oyunlar"), url: urlFor("/oyunlar", lang) });
    crumbs.push({ name: t(lang, route.h1), url });
  }
  const graph = [
    {
      "@type": "BreadcrumbList",
      itemListElement: crumbs.map((crumb, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: crumb.name,
        item: crumb.url,
      })),
    },
  ];
  if (route.game) {
    graph.push({
      "@type": "VideoGame",
      name: t(lang, route.game.title),
      description: t(lang, route.game.description),
      url,
      genre: t(lang, route.game.genre),
      inLanguage: LANGS,
      applicationCategory: "Game",
      operatingSystem: "Any",
      isAccessibleForFree: true,
      offers: { "@type": "Offer", price: "0", priceCurrency: "AZN" },
      publisher: { "@type": "Organization", name: SITE_NAME, url: SITE },
    });
  }
  return `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@graph": graph })}</script>`;
}

function intro(route, lang) {
  if (!route.game) return t(lang, route.intro);
  const g = route.game;
  return `${t(lang, g.description)} ${t(lang, g.genre)}. ${t(lang, "FutGrid-də pulsuz oyna.")}`;
}

function fallbackContent(route, lang) {
  const a = (p, text) => `<a href="${pathFor(p, lang)}">${escapeHtml(text)}</a>`;
  const links = GAMES.map((game) => `<li>${a(game.path, t(lang, game.title))}: ${escapeHtml(t(lang, game.description))}</li>`).join("");
  const body = [`<h1>${escapeHtml(t(lang, route.h1))}</h1>`];
  const text = intro(route, lang);
  if (text) body.push(`<p>${escapeHtml(text)}</p>`);
  if (route.path === "/" || route.path === "/oyunlar") body.push(`<ul>${links}</ul>`);
  else if (route.game) body.push(`<p>${a("/oyunlar", t(lang, "Bütün oyunlar"))}</p>`);
  body.push(`<p>${a("/", "FutGrid")} · ${a("/mexfilik-siyaseti", t(lang, "Məxfilik siyasəti"))} · ${a("/istifade-sertleri", t(lang, "İstifadə şərtləri"))}</p>`);
  return `<noscript>${body.join("")}</noscript>`;
}

function alternates(route) {
  return [...LANGS.map((l) => [l, urlFor(route.path, l)]), ["x-default", urlFor(route.path, "az")]]
    .map(([l, href]) => `<link rel="alternate" hreflang="${l}" href="${href}" />`)
    .join("\n    ");
}

function render(route, lang) {
  const url = urlFor(route.path, lang);
  const indexable = route.index !== false;
  const title = tTitle(lang, route.title);
  const description = t(lang, route.description);
  let html = template;
  html = html.replace(/<html lang="[^"]*"/, `<html lang="${lang}"`);
  // Site-wide WebSite schema in index.html: its description in this page's language.
  html = html.replace(/("@type": "WebSite",[\s\S]*?"description": ")([^"]*)(")/, (m, a, text, b) => `${a}${escapeHtml(t(lang, text))}${b}`);
  html = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(title)}</title>`);
  html = setMeta(html, "name", "description", description);
  html = setCanonical(html, url);
  html = setMeta(html, "property", "og:title", title);
  html = setMeta(html, "property", "og:description", description);
  html = setMeta(html, "property", "og:url", url);
  html = setMeta(html, "property", "og:locale", OG_LOCALE[lang]);
  if (indexable) html = html.replace("</head>", `    ${alternates(route)}\n  </head>`);
  if (ADSENSE) {
    // Ownership tag on every page; the ad script itself only on supported-language pages.
    html = setMeta(html, "name", "google-adsense-account", ADSENSE);
    if (ADS_LANGS.has(lang) && indexable) {
      html = html.replace(
        "</head>",
        `    <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE}" crossorigin="anonymous"></script>\n  </head>`,
      );
    }
  }
  // Per-game preview image so shared invite links show the game, not the generic card.
  if (route.game) {
    const slug = route.path.split("/").pop();
    if (fs.existsSync(path.join(dist, "og", `${slug}.jpg`))) {
      html = setMeta(html, "property", "og:image", `${SITE}/og/${slug}.jpg`);
    }
  }
  html = setMeta(
    html,
    "name",
    "robots",
    indexable ? "index,follow,max-image-preview:large" : "noindex,nofollow",
  );
  if (indexable) html = html.replace("</head>", `    ${jsonLd(route, url, lang)}\n  </head>`);
  html = html.replace(/<div id="root"><\/div>/, `<div id="root"></div>\n    ${fallbackContent(route, lang)}`);
  return html;
}

function sitemap() {
  const urls = [];
  for (const route of ROUTES.filter((r) => r.index !== false)) {
    const links = [...LANGS.map((l) => [l, urlFor(route.path, l)]), ["x-default", urlFor(route.path, "az")]]
      .map(([l, href]) => `<xhtml:link rel="alternate" hreflang="${l}" href="${href}"/>`)
      .join("");
    for (const lang of LANGS) {
      urls.push(`  <url><loc>${urlFor(route.path, lang)}</loc>${links}<priority>${route.priority ?? "0.5"}</priority></url>`);
    }
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join("\n")}\n</urlset>\n`;
}

let written = 0;
// Non-Azerbaijani pages first: the root index.html is the template and gets overwritten last.
for (const lang of ["en", "ru", "tr", "az"]) {
  for (const route of ROUTES) {
    const local = pathFor(route.path, lang);
    const file = local === "/" ? templatePath : path.join(dist, local, "index.html");
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, render(route, lang));
    written += 1;
  }
}
fs.writeFileSync(path.join(dist, "sitemap.xml"), sitemap());
// ads.txt tells ad buyers which AdSense account may sell ads on futgrid.az.
if (ADSENSE) {
  const pub = ADSENSE.replace(/^ca-/, "");
  fs.writeFileSync(path.join(dist, "ads.txt"), `google.com, ${pub}, DIRECT, f08c47fec0942fa0\n`);
}
console.log(`prerender: ${written} səhifə, sitemap.xml${ADSENSE ? " və ads.txt" : ""} yazıldı`);
