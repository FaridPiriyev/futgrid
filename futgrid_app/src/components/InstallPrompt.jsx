import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useLang } from "../i18n";

/**
 * "Ana ekrana əlavə et" paneli (yalnız telefonda, yalnız əsas səhifələrdə).
 *
 *  - Android / Chrome: brauzerin quraşdırma pəncərəsini bir toxunuşla açır.
 *  - iPhone / iPad: Apple saytın özü quraşdırma açmasına icazə vermir,
 *    ona görə 3 addımlıq təlimat göstərilir.
 *  - Instagram / TikTok / Facebook daxili brauzeri: orada quraşdırmaq olmur,
 *    "brauzerdə aç" deyilir.
 *
 * Tətbiq artıq quraşdırılıbsa göstərilmir. "Sonra" deyilsə 7 gün göstərilmir.
 */

const KEY = "fg-install-v1";
const SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;
const SHOW_AFTER_MS = 6000;
const PAGES = ["/", "/oyunlar"];

const TEXT = {
  az: {
    title: "FutGrid-i ana ekrana əlavə et",
    lead: "Tətbiq kimi bir toxunuşla aç, brauzer zolağı olmadan.",
    install: "Əlavə et",
    later: "Sonra",
    close: "Bağla",
    iosTitle: "Ana ekrana əlavə et",
    ios: [
      "Aşağıdakı Paylaş düyməsinə bas",
      "“Ana ekrana əlavə et” seç",
      "Sağ yuxarıda “Əlavə et” düyməsinə bas",
    ],
    androidTitle: "Ana ekrana əlavə et",
    android: ["Brauzer menyusunu aç (⋮)", "“Ana ekrana əlavə et” və ya “Tətbiqi quraşdır” seç"],
    inAppTitle: "Əvvəl brauzerdə aç",
    inApp: [
      "Sağ yuxarıdakı ⋯ düyməsinə bas",
      "“Brauzerdə aç” seç",
      "Orada yenidən “Əlavə et” düyməsinə bas",
    ],
    ok: "Aydındır",
  },
  en: {
    title: "Add FutGrid to your home screen",
    lead: "Open it like an app with one tap, without the browser bar.",
    install: "Add",
    later: "Not now",
    close: "Close",
    iosTitle: "Add to Home Screen",
    ios: ["Tap the Share button below", "Choose “Add to Home Screen”", "Tap “Add” at the top right"],
    androidTitle: "Add to Home Screen",
    android: ["Open the browser menu (⋮)", "Choose “Add to Home screen” or “Install app”"],
    inAppTitle: "Open in your browser first",
    inApp: ["Tap the ⋯ button at the top right", "Choose “Open in browser”", "Tap “Add” there again"],
    ok: "Got it",
  },
  ru: {
    title: "Добавьте FutGrid на главный экран",
    lead: "Открывайте как приложение одним касанием, без строки браузера.",
    install: "Добавить",
    later: "Позже",
    close: "Закрыть",
    iosTitle: "На экран «Домой»",
    ios: ["Нажмите кнопку «Поделиться» внизу", "Выберите «На экран Домой»", "Нажмите «Добавить» справа вверху"],
    androidTitle: "На главный экран",
    android: ["Откройте меню браузера (⋮)", "Выберите «Добавить на главный экран» или «Установить приложение»"],
    inAppTitle: "Сначала откройте в браузере",
    inApp: ["Нажмите ⋯ справа вверху", "Выберите «Открыть в браузере»", "Нажмите «Добавить» уже там"],
    ok: "Понятно",
  },
};

const safeGet = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "null");
  } catch {
    return null;
  }
};
const safeSet = (value) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(value));
  } catch {
    /* özəl rejim: yadda saxlamaq olmur, problem deyil */
  }
};

const isStandalone = () =>
  window.matchMedia?.("(display-mode: standalone)").matches ||
  window.matchMedia?.("(display-mode: fullscreen)").matches ||
  window.navigator.standalone === true;

const isPhone = () =>
  window.matchMedia?.("(pointer: coarse)").matches && window.innerWidth < 900;

function platform() {
  const ua = navigator.userAgent || "";
  const ios =
    /iPhone|iPad|iPod/.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const inApp = /Instagram|FBAN|FBAV|TikTok|musical_ly|Line\/|Snapchat|; wv\)/i.test(ua);
  return { ios, inApp };
}

export default function InstallPrompt() {
  const { lang } = useLang();
  const { pathname } = useLocation();
  const t = TEXT[lang] ?? TEXT.az;
  const deferred = useRef(null);
  const [ready, setReady] = useState(false);
  const [steps, setSteps] = useState(false);

  // Android: brauzer quraşdırmanı təklif etməyə hazır olanda hadisəni tut.
  useEffect(() => {
    const onPrompt = (e) => {
      e.preventDefault();
      deferred.current = e;
    };
    const onInstalled = () => {
      safeSet({ installed: true });
      setReady(false);
      setSteps(false);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  // Göstərib-göstərməməyə bir dəfə, qısa gecikmədən sonra qərar ver.
  useEffect(() => {
    if (isStandalone() || !isPhone()) return;
    const saved = safeGet();
    if (saved?.installed) return;
    if (saved?.until && Date.now() < saved.until) return;
    const timer = setTimeout(() => setReady(true), SHOW_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);

  const snooze = () => {
    safeSet({ until: Date.now() + SNOOZE_MS });
    setReady(false);
    setSteps(false);
  };

  const add = async () => {
    const { ios, inApp } = platform();
    if (!ios && !inApp && deferred.current) {
      const ev = deferred.current;
      deferred.current = null;
      try {
        await ev.prompt();
        const choice = await ev.userChoice;
        if (choice?.outcome === "accepted") safeSet({ installed: true });
        else safeSet({ until: Date.now() + SNOOZE_MS });
      } catch {
        /* brauzer rədd etdi */
      }
      setReady(false);
      return;
    }
    setSteps(true);
  };

  if (!ready || !(PAGES.includes(pathname) || steps)) return null;

  const { ios, inApp } = platform();
  const guide = inApp
    ? { title: t.inAppTitle, list: t.inApp }
    : ios
      ? { title: t.iosTitle, list: t.ios }
      : { title: t.androidTitle, list: t.android };

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-70 px-3 md:hidden"
      style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
      role="dialog"
      aria-label={steps ? guide.title : t.title}
    >
      <div className="relative mx-auto max-w-md rounded-2xl border border-line bg-surface p-4 shadow-[0_12px_40px_rgba(0,0,0,0.45)]">
        <button
          type="button"
          onClick={snooze}
          aria-label={t.close}
          className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full text-muted"
        >
          ✕
        </button>

        {steps ? (
          <>
            <p className="pr-8 font-['Roboto_Condensed',sans-serif] text-xl font-extrabold text-ink">
              {guide.title}
            </p>
            <ol className="mt-3 space-y-2.5">
              {guide.list.map((line, i) => (
                <li key={line} className="flex items-start gap-3 font-['Roboto',sans-serif] text-sm text-soft">
                  <span className="mt-px flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-bold text-white">
                    {i + 1}
                  </span>
                  <span>{line}</span>
                </li>
              ))}
            </ol>
            <button
              type="button"
              onClick={snooze}
              className="mt-4 h-11 w-full rounded-xl bg-accent font-['Roboto_Condensed',sans-serif] text-base font-extrabold uppercase tracking-wide text-white"
            >
              {t.ok}
            </button>
          </>
        ) : (
          <div className="flex items-center gap-3">
            <img
              src="/icon-192.png"
              alt=""
              width="52"
              height="52"
              className="h-13 w-13 shrink-0 rounded-xl"
            />
            <div className="min-w-0 flex-1 pr-6">
              <p className="font-['Roboto_Condensed',sans-serif] text-lg font-extrabold leading-tight text-ink">
                {t.title}
              </p>
              <p className="mt-0.5 font-['Roboto',sans-serif] text-xs leading-snug text-muted">
                {t.lead}
              </p>
            </div>
          </div>
        )}

        {!steps ? (
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={snooze}
              className="h-11 flex-1 rounded-xl border border-line font-['Roboto',sans-serif] text-sm font-medium text-soft"
            >
              {t.later}
            </button>
            <button
              type="button"
              onClick={add}
              className="h-11 flex-[1.4] rounded-xl bg-accent font-['Roboto_Condensed',sans-serif] text-base font-extrabold uppercase tracking-wide text-white"
            >
              {t.install}
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
