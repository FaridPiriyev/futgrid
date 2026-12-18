import { createContext, useCallback, useContext, useEffect, useState } from "react";

// Only the visitor's own language is downloaded (Azerbaijani needs no dictionary at all).
// main.jsx waits for it before the app's modules run, so every tr() sees it.
const DICTS = {};
const LOADERS = {
  en: () => import("./en.json"),
  ru: () => import("./ru.json"),
  tr: () => import("./tr.json"),
};
const KEY = "fg-lang";

export const LANGS = [
  { code: "az", label: "AZ", name: "Azərbaycanca" },
  { code: "en", label: "EN", name: "English" },
  { code: "ru", label: "RU", name: "Русский" },
  { code: "tr", label: "TR", name: "Türkçe" },
];

// The language lives in the URL: futgrid.az/... is Azerbaijani, /en/..., /ru/..., /tr/... the
// others. Search engines (and AdSense) can then see and index every language separately.
export const PREFIXED = ["en", "ru", "tr"];
const PREFIX_RE = /^\/(en|ru|tr)(?=\/|$)/;

/** Language named by a path's prefix ("az" when there is none). */
export const langOfPath = (pathname = "/") => pathname.match(PREFIX_RE)?.[1] ?? "az";

/** The path inside the app, without the language prefix: "/en/oyunlar" -> "/oyunlar". */
export const stripLang = (pathname = "/") => pathname.replace(PREFIX_RE, "") || "/";

/** A path with the prefix for `lang`: ("/oyunlar", "en") -> "/en/oyunlar". */
export const withLang = (pathname, lang) => {
  const path = stripLang(pathname);
  if (lang === "az") return path;
  return path === "/" ? `/${lang}` : `/${lang}${path}`;
};

/** Router basename for the current page ("/en" or "" for Azerbaijani). */
export const langBase = () => (current === "az" ? "" : `/${current}`);

const stored = () => {
  try {
    const v = localStorage.getItem(KEY);
    return LANGS.some((l) => l.code === v) ? v : null;
  } catch {
    return null;
  }
};

const read = () => {
  if (typeof window === "undefined") return "az";
  const fromUrl = langOfPath(window.location.pathname);
  if (fromUrl !== "az") return fromUrl;
  // Unprefixed URL: a returning visitor who chose another language goes to that version.
  // Crawlers have no saved choice, so they always see the Azerbaijani page here.
  const saved = stored();
  if (saved && saved !== "az") {
    const { pathname, search, hash } = window.location;
    window.history.replaceState(null, "", `${withLang(pathname, saved)}${search}${hash}`);
    return saved;
  }
  return "az";
};

let current = read();

export const getLang = () => current;

/** Loads the current language's dictionary; resolves at once for Azerbaijani. */
export async function loadLanguage() {
  const load = LOADERS[current];
  if (!load || DICTS[current]) return;
  try {
    DICTS[current] = (await load()).default;
  } catch {
    // Offline or a stale deploy: the page still works, in Azerbaijani.
  }
}

export function tr(text, vars, context) {
  if (text == null || typeof text !== "string") return text;
  const dict = DICTS[current];
  let out =
    current === "az"
      ? text
      : ((context && dict?.[`${context}|${text}`]) ?? dict?.[text] ?? text);
  if (vars)
    out = out.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
  return out;
}

const LangContext = createContext({ lang: current, setLang: () => {} });

export function LanguageProvider({ children }) {
  const [lang] = useState(current);

  const setLang = useCallback((next) => {
    if (!LANGS.some((l) => l.code === next) || next === current) return;
    try {
      localStorage.setItem(KEY, next);
    } catch {}
    // Same page in the other language. A full load keeps routing, meta tags and ad code simple.
    const { pathname, search, hash } = window.location;
    window.location.assign(`${withLang(pathname, next)}${search}${hash}`);
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  return (
    <LangContext.Provider value={{ lang, setLang }}>
      {children}
    </LangContext.Provider>
  );
}

export const useLang = () => useContext(LangContext);
