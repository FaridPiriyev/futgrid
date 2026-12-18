import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { FlaskConical, MessageSquareWarning, X } from "lucide-react";
import { tr } from "../i18n";
import { CONTACT_EMAIL } from "../lib/contact";

const FONT = "font-display";
const BODY = "font-sans";
const STORAGE_KEY = "futgrid:beta-notice";
const HIDE_FOR_MS = 14 * 24 * 60 * 60 * 1000;
const PLAYED_KEY = "futgrid:beta-played";

/** The card waits until the visitor has opened a game in this visit: the first screen stays clean. */
function playedThisVisit() {
  try {
    return sessionStorage.getItem(PLAYED_KEY) === "1";
  } catch {
    return false;
  }
}

function dismissedRecently() {
  try {
    const at = Number(localStorage.getItem(STORAGE_KEY));
    return Number.isFinite(at) && at > 0 && Date.now() - at < HIDE_FOR_MS;
  } catch {
    return false;
  }
}

function rememberDismiss() {
  try {
    localStorage.setItem(STORAGE_KEY, String(Date.now()));
  } catch {
    return;
  }
}

export default function BetaNotice() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(false);

  const [shown, setShown] = useState(false);
  useEffect(() => {
    const inGame = /\/oyunlar\/[^/]+/.test(pathname);
    if (inGame) {
      try {
        sessionStorage.setItem(PLAYED_KEY, "1");
      } catch {}
    }
    const timer = setTimeout(() => {
      // Opens by itself once per visit, back on the home page or the games list after playing
      // one: on the first visit it covered "İndi oyna", inside a game the board and buttons,
      // on the account page the sign-in button.
      const calm = pathname === "/" || pathname === "/oyunlar";
      if (!shown && calm && playedThisVisit() && !dismissedRecently()) {
        setOpen(true);
        setShown(true);
      }
      setReady(true);
    }, 1200);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  if (!ready || pathname.startsWith("/admin")) return null;
  // On a phone the edge tab sat on top of game controls (Wordle's "A" key, answer buttons).
  const inGame = pathname.includes("/oyunlar/");

  const close = () => {
    rememberDismiss();
    setOpen(false);
  };

  return (
    <>
      <style>{`
        @keyframes fgBetaIn { from { opacity: 0; transform: translateY(24px); } to { opacity: 1; transform: none; } }
        @keyframes fgBetaTab { from { transform: translateX(-100%); } to { transform: translateX(0); } }
        @media (prefers-reduced-motion: reduce) { .fg-beta-anim { animation: none !important; } }
      `}</style>

      {open ? (
        <aside
          role="status"
          aria-label={tr("Test mərhələsi")}
          className="fg-beta-anim fixed inset-x-3 bottom-[80px] z-40 animate-[fgBetaIn_0.5s_cubic-bezier(0.2,0.8,0.2,1)_both] sm:inset-x-auto sm:left-auto sm:right-5 sm:w-[22rem] md:bottom-5"
        >
          <div className="rounded-2xl border border-yellow/35 bg-surface p-2.5 shadow-[0_16px_40px_-20px_rgba(0,0,0,0.6)] sm:p-4">
            <div className="flex items-center gap-2.5 sm:gap-3">
              <FlaskConical className="h-5 w-5 shrink-0 text-yellow light:text-gold-hi" strokeWidth={1.9} aria-hidden="true" />
              <p className={`min-w-0 flex-1 ${FONT} text-sm font-bold leading-tight text-ink sm:text-base`}>
                {tr("Sayt hələ test rejimindədir")}
              </p>
              <Link
                to="/#contact"
                onClick={close}
                className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[10px] bg-yellow px-3 ${FONT} text-sm font-bold text-on-yellow sm:hidden`}
              >
                <MessageSquareWarning className="h-4 w-4" />
                {tr("Bildir")}
              </Link>
              <button
                type="button"
                onClick={close}
                aria-label={tr("Bağla")}
                className="-mr-1 grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-line/10 hover:text-ink"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
            {/* The longer explanation only where there is room for it. */}
            <p className={`mt-2 hidden ${BODY} text-sm leading-relaxed text-muted sm:block`}>
              {tr(
                "Bəzi oyunlarda xəta (bug) və ya yavaşlıq ola bilər. Gördüyün problemi anketdə yazmağı unutma — hər mesajı oxuyuruq.",
              )}
            </p>
            <div className="mt-3 hidden items-center gap-2 sm:flex">
              <Link
                to="/#contact"
                onClick={close}
                className={`inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-[10px] bg-yellow px-4 ${FONT} text-[15px] font-bold text-on-yellow transition-[filter] hover:brightness-105`}
              >
                <MessageSquareWarning className="h-4 w-4" />
                {tr("Problemi bildir")}
              </Link>
              <button
                type="button"
                onClick={close}
                className={`h-10 rounded-[10px] border border-line/15 px-4 ${FONT} text-[15px] font-semibold text-muted transition-colors hover:border-line/30 hover:text-ink`}
              >
                {tr("Anladım")}
              </button>
            </div>
            <p className={`mt-2.5 hidden ${BODY} text-xs text-faint sm:block`}>
              {tr("və ya yaz:")}{" "}
              <a href={`mailto:${CONTACT_EMAIL}`} className="font-semibold text-muted underline-offset-2 hover:text-ink hover:underline">
                {CONTACT_EMAIL}
              </a>
            </p>
          </div>
        </aside>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={tr("Test mərhələsi haqqında")}
          className={`fg-beta-anim fixed bottom-24 left-0 z-40 ${inGame ? "max-md:hidden" : ""} flex animate-[fgBetaTab_0.4s_ease-out_both] items-center gap-1.5 rounded-r-lg border border-l-0 border-yellow/40 bg-surface/90 py-2 pl-1 pr-1.5 ${FONT} text-[11px] font-bold uppercase tracking-[0.14em] text-yellow shadow-lg backdrop-blur transition-[padding] hover:pl-3 md:bottom-24 md:pl-1.5 md:pr-2`}
        >
          <FlaskConical className="h-3.5 w-3.5" />
          {/* On phones only the icon: the word covered game buttons at the left edge. */}
          <span className="hidden md:inline">Beta</span>
        </button>
      )}
    </>
  );
}
