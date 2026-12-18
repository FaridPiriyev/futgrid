import { Link, useLocation } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { GAME_CATALOG } from "../../../lib/games/catalog";
import { FONT } from "./ui";
import { tr } from "../../../i18n";
import { smallCover } from "../../../lib/cover";

const DAY = 24 * 60 * 60 * 1000;

/** Two other games to play next. The pair changes with the game you are in and with
 *  the day, so over a week every game gets suggested from every result screen. */
function pick(pathname, count) {
  const live = GAME_CATALOG.filter((g) => g.status === "live");
  const here = live.findIndex((g) => pathname === g.href || pathname.startsWith(`${g.href}/`));
  const others = live.filter((_, i) => i !== here);
  if (!others.length) return [];
  const start = (Math.max(here, 0) + Math.floor(Date.now() / DAY)) % others.length;
  return Array.from({ length: Math.min(count, others.length) }, (_, i) => others[(start + i) % others.length]);
}

// A finished round used to end on a dead end ("Yeni oyunçu sabah gələcək", a closed modal).
// This puts the next step on the same screen, the way chess puzzle sites keep you going
// with "next puzzle" right where the last one ended.
export default function NextGames({ className = "", count = 2 }) {
  const { pathname } = useLocation();
  const games = pick(pathname, count);
  if (!games.length) return null;

  return (
    <nav aria-label={tr("Bunu da sına")} className={`text-left ${className}`}>
      <p className={`${FONT} text-base font-bold text-ink`}>{tr("Bunu da sına")}</p>
      <ul className="mt-2.5 grid gap-2 p-0 sm:grid-cols-2">
        {games.map((g) => (
          <li key={g.key} className="list-none">
            <Link
              to={g.href}
              className="group flex items-center gap-3 rounded-xl border border-line/10 bg-line/4 p-2 pr-3 transition-colors duration-200 hover:border-accent/50 hover:bg-accent/8"
            >
              <img
                src={smallCover(g.image)}
                alt=""
                loading="lazy"
                decoding="async"
                className="h-12 w-16 shrink-0 rounded-lg object-cover"
              />
              <span className="min-w-0 flex-1">
                <span className={`block truncate ${FONT} text-[17px] font-bold leading-tight text-ink`}>{g.title}</span>
                <span className="mt-0.5 block truncate text-[13px] text-muted">{g.genre}</span>
              </span>
              <ArrowRight
                aria-hidden="true"
                className="h-4.5 w-4.5 shrink-0 text-faint transition-[color,translate] duration-200 group-hover:translate-x-0.5 group-hover:text-accent"
              />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
