import { useSyncExternalStore } from "react";

/**
 * "Ana ekrana əlavə et" üçün ortaq məntiq: həm aşağıdan çıxan panel
 * (InstallPrompt), həm də ana səhifədəki daimi kart (InstallCard) bunu işlədir.
 *
 *  - Android / Chrome: brauzerin quraşdırma pəncərəsi birbaşa açılır.
 *  - iPhone / iPad: Apple buna icazə vermir, təlimat pəncərəsi açılır.
 *  - Instagram / TikTok daxili brauzeri: "brauzerdə aç" təlimatı.
 */

const KEY = "fg-install-v1";
const SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;
const browser = typeof window !== "undefined";

const read = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "null") || {};
  } catch {
    return {};
  }
};
const write = (patch) => {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...read(), ...patch }));
  } catch {
    /* özəl rejim: yadda saxlamaq olmur, problem deyil */
  }
};

export const isStandalone = () =>
  browser &&
  (Boolean(window.matchMedia?.("(display-mode: standalone)").matches) ||
    Boolean(window.matchMedia?.("(display-mode: fullscreen)").matches) ||
    window.navigator.standalone === true);

export const isPhone = () =>
  browser &&
  Boolean(window.matchMedia?.("(pointer: coarse)").matches) &&
  window.innerWidth < 900;

export function platform() {
  if (!browser) return { ios: false, inApp: false };
  const ua = navigator.userAgent || "";
  const ios =
    /iPhone|iPad|iPod/.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const inApp = /Instagram|FBAN|FBAV|TikTok|musical_ly|Line\/|Snapchat|; wv\)/i.test(ua);
  return { ios, inApp };
}

let deferred = null;
let state = { installed: browser ? isStandalone() || Boolean(read().installed) : false, guide: false };
const subs = new Set();
const set = (patch) => {
  state = { ...state, ...patch };
  subs.forEach((fn) => fn());
};

if (browser) {
  // Hadisə React yüklənməmiş də gələ bilər, ona görə modul səviyyəsində tutulur.
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e;
  });
  window.addEventListener("appinstalled", () => {
    write({ installed: true });
    set({ installed: true, guide: false });
  });
}

const subscribe = (fn) => {
  subs.add(fn);
  return () => subs.delete(fn);
};

/** { installed, guide } — dəyişəndə komponent yenilənir. */
export const useInstallState = () =>
  useSyncExternalStore(subscribe, () => state, () => state);

/** "Əlavə et" basılanda: ya sistem pəncərəsi, ya təlimat. */
export async function startInstall() {
  const { ios, inApp } = platform();
  if (!ios && !inApp && deferred) {
    const ev = deferred;
    deferred = null;
    try {
      await ev.prompt();
      const choice = await ev.userChoice;
      if (choice?.outcome === "accepted") {
        write({ installed: true });
        set({ installed: true });
        return;
      }
    } catch {
      /* brauzer rədd etdi */
    }
    return;
  }
  set({ guide: true });
}

export const closeGuide = () => set({ guide: false });

/** iPhone: Paylaş menyusunu birbaşa açır, istifadəçi yalnız "Ana ekrana əlavə et" seçir. */
export async function openShareSheet() {
  try {
    await navigator.share?.({ title: "FutGrid", url: window.location.origin });
  } catch {
    /* istifadəçi bağladı */
  }
}
export const canShare = () => browser && typeof navigator.share === "function";

/** Aşağıdakı panel: quraşdırılıbsa və ya "Sonra" deyilibsə göstərilmir. */
export const bannerAllowed = () => {
  const saved = read();
  return !saved.installed && !(saved.until && Date.now() < saved.until);
};
export const snoozeBanner = () => write({ until: Date.now() + SNOOZE_MS });
