import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, Lock } from "lucide-react";
import { achievementInfo } from "../../lib/achievements";
import { tr } from "../../i18n";

const FONT = "font-['Roboto_Condensed',sans-serif]";
const TIP_W = 264;

/** Floating card next to a badge: what it is, how to unlock it and the current progress. */
function AchievementTip({ item, rect }) {
  const ref = useRef(null);
  const [pos, setPos] = useState(null);
  const info = achievementInfo(item.key);
  const Icon = info.Icon;
  const pct = Math.min(100, Math.round((item.progress / item.target) * 100));

  useEffect(() => {
    const h = ref.current?.offsetHeight ?? 160;
    const vw = window.innerWidth;
    const left = Math.max(8, Math.min(vw - TIP_W - 8, rect.left + rect.width / 2 - TIP_W / 2));
    const above = rect.top - h - 10 > 8;
    const top = above ? rect.top - h - 10 : rect.bottom + 10;
    const arrow = Math.max(14, Math.min(TIP_W - 14, rect.left + rect.width / 2 - left));
    setPos({ left, top, above, arrow });
  }, [rect]);

  return createPortal(
    <div
      ref={ref}
      role="tooltip"
      style={{ width: TIP_W, left: pos?.left ?? -9999, top: pos?.top ?? 0, opacity: pos ? 1 : 0 }}
      className="pointer-events-none fixed z-[90] rounded-2xl border border-line/15 bg-surface p-3.5 shadow-[0_18px_40px_-12px_rgba(0,0,0,0.6)] transition-opacity duration-150"
    >
      {pos ? (
        <span
          aria-hidden="true"
          style={{ left: pos.arrow - 6 }}
          className={`absolute h-3 w-3 rotate-45 border-line/15 bg-surface ${pos.above ? "-bottom-1.5 border-b border-r" : "-top-1.5 border-l border-t"}`}
        />
      ) : null}
      <div className="flex items-center gap-2.5">
        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${item.unlocked ? `bg-linear-to-br ${info.tone} text-white` : "bg-line/10 text-faint"}`}>
          <Icon className="h-4.5 w-4.5" />
        </span>
        <div className="min-w-0">
          <p className={`truncate ${FONT} text-sm font-extrabold uppercase leading-tight text-ink`}>{info.title()}</p>
          <p className={`${FONT} text-xs ${item.unlocked ? "text-good-hi" : "text-muted"}`}>{info.text()}</p>
        </div>
      </div>
      {info.how() ? (
        <p className={`mt-2.5 border-t border-line/10 pt-2.5 ${FONT} text-[13px] leading-snug text-muted`}>
          <span className="font-bold text-ink">{tr("Necə açılır:")}</span> {info.how()}
        </p>
      ) : null}
      <div className="mt-2.5">
        {item.unlocked ? (
          <p className={`inline-flex items-center gap-1.5 ${FONT} text-xs font-bold uppercase tracking-wider text-good-hi`}>
            <CheckCircle2 className="h-4 w-4" />
            {tr("Açılıb")}
          </p>
        ) : (
          <>
            <div className={`flex justify-between ${FONT} text-[11px] font-bold uppercase tracking-wider text-faint`}>
              <span>{tr("İrəliləyiş")}</span>
              <span className="text-ink">
                {item.progress}/{item.target}
              </span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-line/12">
              <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}

/** Showcase of earned (coloured) and locked (grey, with progress) achievements. */
export default function AchievementGrid({ items = [], compact = false }) {
  const [active, setActive] = useState(null);
  const gridRef = useRef(null);

  // Tap elsewhere, scroll or resize closes the card (it is positioned on screen, not in the page).
  useEffect(() => {
    if (!active) return undefined;
    const close = () => setActive(null);
    const onDown = (e) => {
      if (!gridRef.current?.contains(e.target)) close();
    };
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [active]);

  if (!items.length) return null;
  const sorted = [...items].sort((a, b) => Number(b.unlocked) - Number(a.unlocked));
  const earned = items.filter((a) => a.unlocked).length;
  const show = (item, el) => setActive({ item, rect: el.getBoundingClientRect() });

  return (
    <div ref={gridRef}>
      <p className={`flex items-center justify-between ${FONT} text-xs font-bold uppercase tracking-[0.14em] text-muted`}>
        <span>{tr("Nişanlar")}</span>
        <span className="text-ink">
          {earned}/{items.length}
        </span>
      </p>
      <ul className={`mt-2 grid gap-2 ${compact ? "grid-cols-5" : "grid-cols-4 sm:grid-cols-5"}`}>
        {sorted.map((item) => {
          const info = achievementInfo(item.key);
          const Icon = info.Icon;
          const pct = Math.round((item.progress / item.target) * 100);
          const on = active?.item.key === item.key;
          return (
            <li key={item.key}>
              <button
                type="button"
                aria-label={`${info.title()} — ${info.text()}`}
                aria-expanded={on}
                onPointerEnter={(e) => e.pointerType === "mouse" && show(item, e.currentTarget)}
                onPointerLeave={(e) => e.pointerType === "mouse" && setActive(null)}
                onFocus={(e) => show(item, e.currentTarget)}
                onBlur={() => setActive(null)}
                onClick={(e) => show(item, e.currentTarget)}
                className="group flex w-full flex-col items-center gap-1 rounded-xl text-center outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <span
                  className={`relative grid h-12 w-12 place-items-center rounded-2xl transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:scale-105 ${
                    item.unlocked ? `bg-linear-to-br ${info.tone} text-white shadow-lg` : "bg-line/8 text-faint"
                  } ${on ? "ring-2 ring-accent ring-offset-2 ring-offset-surface" : ""}`}
                >
                  <Icon className="h-6 w-6" strokeWidth={2} />
                  {!item.unlocked ? (
                    <>
                      <Lock className="absolute -bottom-1 -right-1 h-4 w-4 rounded-full bg-surface p-0.5 text-faint" />
                      <span className="absolute inset-x-1.5 bottom-1 h-1 overflow-hidden rounded-full bg-line/15">
                        <span className="block h-full bg-accent/70" style={{ width: `${pct}%` }} />
                      </span>
                    </>
                  ) : null}
                </span>
                {!compact ? (
                  <span className={`line-clamp-2 ${FONT} text-[10px] font-bold uppercase leading-tight ${item.unlocked ? "text-ink" : "text-faint"}`}>
                    {info.title()}
                  </span>
                ) : null}
              </button>
            </li>
          );
        })}
      </ul>
      {active ? <AchievementTip key={active.item.key} item={active.item} rect={active.rect} /> : null}
    </div>
  );
}
