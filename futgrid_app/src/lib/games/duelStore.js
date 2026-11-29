// Small, dependency-free helpers shared by the home page, banners and the duel hook.
// Kept separate from useDuelRoom so pages that only need these don't pull in socket.io.

export function socketBase() {
  const explicit = import.meta.env.VITE_SOCKET_URL;
  if (explicit) return explicit.replace(/\/$/, "");
  const apiUrl = import.meta.env.VITE_API_URL || "http://localhost:3000/v1";
  return apiUrl.replace(/\/v1\/?$/, "").replace(/\/$/, "");
}

let autoMatchAt = 0;
/** Consumes a pending "find random opponent" request made in the last 20 seconds. */
export function takeAutoMatch() {
  const fresh = autoMatchAt && Date.now() - autoMatchAt < 20_000;
  autoMatchAt = 0;
  return Boolean(fresh);
}
export const hasAutoMatch = () => Boolean(autoMatchAt);

export function requestAutoMatch() {
  autoMatchAt = Date.now();
}

// Kept in localStorage (not sessionStorage) so closing the tab and coming back
// still rejoins the running game. Rooms live 2h on the server, so expire too.
const storeKey = (game) => `fg-duel:${game}`;
const STORE_TTL_MS = 2 * 60 * 60 * 1000;
const readEntry = (game) => {
  try {
    const raw = localStorage.getItem(storeKey(game));
    if (!raw) return null;
    const entry = JSON.parse(raw);
    if (!entry?.code || Date.now() - Number(entry.at) > STORE_TTL_MS) {
      localStorage.removeItem(storeKey(game));
      return null;
    }
    return entry;
  } catch {
    return null;
  }
};
const WAITING_RESUME_MS = 15 * 60 * 1000;

/**
 * Only rooms worth going back to: a match still being played, or a room you created
 * in the last 15 minutes that is still waiting for a friend. Finished games are not
 * reopened, so visiting a game page shows the normal mode picker.
 */
export const readStored = (game) => {
  const entry = readEntry(game);
  if (!entry) return "";
  if (entry.status === "playing") return entry.code;
  if (entry.status === "waiting" && Date.now() - Number(entry.at) < WAITING_RESUME_MS) return entry.code;
  return "";
};
export const writeStored = (game, code, status) => {
  try {
    if (code) localStorage.setItem(storeKey(game), JSON.stringify({ code, status: status ?? null, at: Date.now() }));
    else localStorage.removeItem(storeKey(game));
  } catch {
  }
};

export const forgetDuel = (game) => writeStored(game, "");

/** Games with an unfinished online room, newest first — for the "resume" banner. */
export function activeDuels(games) {
  return games
    .map((game) => ({ game, ...readEntry(game) }))
    .filter((entry) => entry.code && entry.status === "playing")
    .sort((a, b) => b.at - a.at);
}

export function hasDuelEntry(game) {
  if (typeof window === "undefined") return false;
  try {
    const params = new URLSearchParams(window.location.search);
    // ?otaq=123456 joins a room, ?onlayn=1 opens the online mode directly (home page shortcuts).
    // ?dost=username comes from the friends dock: friend mode with that friend pre-selected.
    if (params.get("otaq") || params.get("onlayn") || params.get("dost")) return true;
  } catch {
  }
  return Boolean(readStored(game));
}

