import { Smartphone } from "lucide-react";
import { useLang } from "../i18n";
import { isPhone, startInstall, useInstallState } from "../lib/install";
import { INSTALL_TEXT } from "./installText";

/**
 * Ana səhifədə daimi "Ana ekrana əlavə et" kartı. Yalnız telefonda göstərilir,
 * tətbiq artıq quraşdırılıbsa yox olur.
 */
export default function InstallCard() {
  const { lang } = useLang();
  const { installed } = useInstallState();
  if (installed || !isPhone()) return null;
  const t = INSTALL_TEXT[lang] ?? INSTALL_TEXT.az;

  return (
    <section aria-label={t.cardTitle} className="relative w-full bg-page px-4 pb-4 pt-2 md:hidden">
      <button
        type="button"
        onClick={startInstall}
        className="flex w-full items-center gap-4 rounded-2xl border border-line bg-surface p-4 text-left active:scale-[0.99]"
      >
        <img src="/icon-192.png" alt="" width="56" height="56" className="h-14 w-14 shrink-0 rounded-xl" />
        <span className="min-w-0 flex-1">
          <span className="block font-['Roboto_Condensed',sans-serif] text-xl font-extrabold uppercase leading-tight text-ink">
            {t.cardTitle}
          </span>
          <span className="mt-0.5 block font-['Roboto',sans-serif] text-sm leading-snug text-muted">
            {t.cardLead}
          </span>
        </span>
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent text-white">
          <Smartphone size={20} aria-hidden="true" />
        </span>
      </button>
    </section>
  );
}
