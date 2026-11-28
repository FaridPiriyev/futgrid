import { Check, UserPlus, X } from "lucide-react";
import { tr } from "../../i18n";

const FONT = "font-['Roboto_Condensed',sans-serif]";

/** Live friend notices: a new request (accept / decline right here) or an accepted request. */
export default function FriendToast({ notices, onAccept, onDecline, onOpen, onDismiss }) {
  return (
    <div className="pointer-events-none fixed inset-x-3 top-20 z-[70] flex flex-col items-end gap-2 sm:inset-x-auto sm:right-5">
      {notices.map((notice) => {
        const from = notice.from ?? {};
        const name = from.displayName || from.username || "?";
        return (
          <div
            key={notice.id}
            role="status"
            className="pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-[16px] border border-good/40 bg-surface p-3.5 shadow-2xl sm:w-96"
          >
            <button type="button" onClick={() => onOpen(notice)} className="shrink-0" aria-label={tr("Profilə bax")}>
              {from.avatarUrl ? (
                <img src={from.avatarUrl} alt="" className="h-11 w-11 rounded-full object-cover" />
              ) : (
                <span className="grid h-11 w-11 place-items-center rounded-full bg-good/15 text-good-hi">
                  <UserPlus className="h-5 w-5" />
                </span>
              )}
            </button>
            <div className="min-w-0 flex-1">
              <p className={`truncate ${FONT} text-sm font-extrabold uppercase text-ink`}>
                {notice.type === "request" ? tr("{name} dostluq istəyir", { name }) : tr("{name} dostluğu qəbul etdi", { name })}
              </p>
              <p className={`truncate ${FONT} text-xs text-muted`}>@{from.username}</p>
            </div>
            {notice.type === "request" ? (
              <>
                <button
                  type="button"
                  onClick={() => onAccept(notice)}
                  aria-label={tr("Qəbul et")}
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-good/20 text-good-hi hover:bg-good/30"
                >
                  <Check className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onDecline(notice)}
                  aria-label={tr("Rədd et")}
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-line/8 text-muted hover:text-bad-hi"
                >
                  <X className="h-4 w-4" />
                </button>
              </>
            ) : (
              <button type="button" onClick={() => onDismiss(notice.id)} aria-label={tr("Bağla")} className="shrink-0 text-faint hover:text-ink">
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
