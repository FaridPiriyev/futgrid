import { Check, Swords, X } from "lucide-react";
import { gameName } from "../../lib/games/names";
import { tr } from "../../i18n";

const FONT = "font-display";

/**
 * Incoming game invites, shown at the top like friend requests: who invites you to which
 * game, ✓ to join right away, ✕ to decline (the inviter's room is told). The invite also
 * stays in the friends dock until it expires.
 */
export default function InviteToast({ invites, onAccept, onDecline }) {
  return invites.map((invite) => {
    const name = invite.from?.displayName || invite.from?.name || invite.from?.username || "?";
    return (
      <div
        key={invite.code}
        role="alertdialog"
        aria-label={tr("{name} səni çağırır", { name })}
        className="fg-toast-in pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-[16px] border border-accent/45 bg-surface p-3.5 shadow-2xl sm:w-96"
      >
        <span className="relative shrink-0">
          {invite.from?.avatarUrl ? (
            <img src={invite.from.avatarUrl} alt="" className="h-11 w-11 rounded-full object-cover" />
          ) : (
            <span className={`grid h-11 w-11 place-items-center rounded-full bg-accent/15 ${FONT} text-lg font-bold text-accent`}>
              {name.charAt(0).toUpperCase()}
            </span>
          )}
          <span className="absolute -bottom-1 -right-1 grid h-5 w-5 place-items-center rounded-full bg-accent text-white ring-2 ring-surface">
            <Swords className="h-3 w-3" aria-hidden="true" />
          </span>
        </span>
        <div className="min-w-0 flex-1">
          <p className={`truncate ${FONT} text-[15px] font-bold text-ink`}>{tr("{name} səni çağırır", { name })}</p>
          <p className="truncate text-[13px] text-muted">{gameName(invite.game)}</p>
        </div>
        <button
          type="button"
          onClick={() => onAccept(invite)}
          aria-label={tr("Qəbul et")}
          title={tr("Qəbul et")}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px] bg-good/20 text-good-hi transition-colors hover:bg-good/30"
        >
          <Check className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={() => onDecline(invite.code)}
          aria-label={tr("Rədd et")}
          title={tr("Rədd et")}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px] bg-line/8 text-muted transition-colors hover:text-bad-hi"
        >
          <X className="h-5 w-5" />
        </button>
      </div>
    );
  });
}
