import { useEffect, useRef } from "react";
import { getLang, tr } from "../i18n";

// Google AdSense. Both values come from the build (server .env -> Docker build args):
//   VITE_ADSENSE_CLIENT  publisher id, e.g. ca-pub-1234567890123456
//   VITE_ADSENSE_SLOT    id of a "Display" ad unit created in AdSense
// Without them nothing renders, so the site looks exactly as before until AdSense is approved.
const CLIENT = (import.meta.env.VITE_ADSENSE_CLIENT || "").trim();
const SLOT = (import.meta.env.VITE_ADSENSE_SLOT || "").trim();

// Azerbaijani is not an AdSense-supported language: no ads on Azerbaijani pages.
const SUPPORTED = new Set(["en", "ru", "tr"]);

export const adsEnabled = () => Boolean(CLIENT && SLOT) && SUPPORTED.has(getLang());

let scriptAdded = false;
function ensureScript() {
  if (scriptAdded || document.querySelector('script[src*="adsbygoogle.js"]')) {
    scriptAdded = true;
    return;
  }
  const script = document.createElement("script");
  script.async = true;
  script.crossOrigin = "anonymous";
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${CLIENT}`;
  document.head.appendChild(script);
  scriptAdded = true;
}

/**
 * One responsive display ad, clearly labelled. Placed only between page sections and on
 * game start pages, never next to game controls (AdSense forbids ads that invite accidental clicks).
 */
export default function AdSlot({ className = "" }) {
  const ref = useRef(null);
  const enabled = adsEnabled();

  useEffect(() => {
    if (!enabled || !ref.current || ref.current.dataset.adsbygoogleStatus) return;
    ensureScript();
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {
      // blocked by an ad blocker: leave the empty box
    }
  }, [enabled]);

  if (!enabled) return null;
  return (
    <aside aria-label={tr("Reklam")} className={`mx-auto w-full max-w-5xl px-4 md:px-6 ${className}`}>
      <p className="mb-1.5 text-center font-['Roboto_Condensed',sans-serif] text-[10px] font-bold uppercase tracking-[0.2em] text-faint">
        {tr("Reklam")}
      </p>
      <ins
        ref={ref}
        className="adsbygoogle block min-h-[100px] w-full overflow-hidden rounded-xl"
        style={{ display: "block" }}
        data-ad-client={CLIENT}
        data-ad-slot={SLOT}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </aside>
  );
}
