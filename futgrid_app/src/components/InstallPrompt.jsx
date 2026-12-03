import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { useLang } from "../i18n";
import {
  bannerAllowed,
  canShare,
  closeGuide,
  isPhone,
  openShareSheet,
  platform,
  snoozeBanner,
  startInstall,
  useInstallState,
} from "../lib/install";
import { INSTALL_TEXT } from "./installText";

/**
 * Telefonda aşağıdan çıxan "Ana ekrana əlavə et" paneli (yalnız əsas səhifələrdə)
 * və hamı üçün açıla bilən təlimat pəncərəsi. Daimi düymə: InstallCard.
 */

const SHOW_AFTER_MS = 6000;
const PAGES = ["/", "/oyunlar"];

const FONT_HEAD = "font-['Roboto_Condensed',sans-serif]";
const FONT_BODY = "font-['Roboto',sans-serif]";

export default function InstallPrompt() {
  const { lang } = useLang();
  const { pathname } = useLocation();
  const t = INSTALL_TEXT[lang] ?? INSTALL_TEXT.az;
  const { installed, guide } = useInstallState();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (installed || !isPhone() || !bannerAllowed()) return;
    const timer = setTimeout(() => setReady(true), SHOW_AFTER_MS);
    return () => clearTimeout(timer);
  }, [installed]);

  const showBanner = ready && !installed && !guide && PAGES.includes(pathname);

  const later = () => {
    snoozeBanner();
    setReady(false);
  };

  const { ios, inApp } = platform();
  const steps = inApp
    ? { title: t.inAppTitle, list: t.inApp }
    : ios
      ? { title: t.iosTitle, list: t.ios }
      : { title: t.androidTitle, list: t.android };

  if (guide) {
    return (
      <div
        className="fixed inset-0 z-80 flex items-end justify-center bg-black/60 px-3 md:items-center"
        style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
        role="dialog"
        aria-modal="true"
        aria-label={steps.title}
        onClick={closeGuide}
      >
        <div
          className="relative w-full max-w-md rounded-2xl border border-line bg-surface p-5 shadow-[0_12px_40px_rgba(0,0,0,0.45)]"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={closeGuide}
            aria-label={t.close}
            className="absolute right-2 top-2 flex h-9 w-9 items-center justify-center rounded-full text-muted"
          >
            ✕
          </button>
          <p className={`pr-8 ${FONT_HEAD} text-2xl font-extrabold text-ink`}>{steps.title}</p>
          <ol className="mt-4 space-y-3">
            {steps.list.map((line, i) => (
              <li key={line} className={`flex items-start gap-3 ${FONT_BODY} text-sm text-soft`}>
                <span className="mt-px flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-bold text-white">
                  {i + 1}
                </span>
                <span>{line}</span>
              </li>
            ))}
          </ol>
          {ios && !inApp && canShare() ? (
            <button
              type="button"
              onClick={openShareSheet}
              className={`mt-5 h-12 w-full rounded-xl bg-gold ${FONT_HEAD} text-base font-extrabold uppercase tracking-wide text-[#0b1430]`}
            >
              {t.openShare}
            </button>
          ) : null}
          <button
            type="button"
            onClick={closeGuide}
            className={`mt-3 h-11 w-full rounded-xl border border-line ${FONT_BODY} text-sm font-medium text-soft`}
          >
            {t.ok}
          </button>
        </div>
      </div>
    );
  }

  if (!showBanner) return null;

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-70 px-3 md:hidden"
      style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
      role="dialog"
      aria-label={t.title}
    >
      <div className="relative mx-auto max-w-md rounded-2xl border border-line bg-surface p-4 shadow-[0_12px_40px_rgba(0,0,0,0.45)]">
        <button
          type="button"
          onClick={later}
          aria-label={t.close}
          className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full text-muted"
        >
          ✕
        </button>
        <div className="flex items-center gap-3">
          <img src="/icon-192.png" alt="" width="52" height="52" className="h-13 w-13 shrink-0 rounded-xl" />
          <div className="min-w-0 flex-1 pr-6">
            <p className={`${FONT_HEAD} text-lg font-extrabold leading-tight text-ink`}>{t.title}</p>
            <p className={`mt-0.5 ${FONT_BODY} text-xs leading-snug text-muted`}>{t.lead}</p>
          </div>
        </div>
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={later}
            className={`h-11 flex-1 rounded-xl border border-line ${FONT_BODY} text-sm font-medium text-soft`}
          >
            {t.later}
          </button>
          <button
            type="button"
            onClick={() => {
              setReady(false);
              startInstall();
            }}
            className={`h-11 flex-[1.4] rounded-xl bg-accent ${FONT_HEAD} text-base font-extrabold uppercase tracking-wide text-white`}
          >
            {t.install}
          </button>
        </div>
      </div>
    </div>
  );
}
