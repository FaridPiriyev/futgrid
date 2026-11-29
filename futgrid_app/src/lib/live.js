import { useEffect, useState } from "react";
import { api } from "./api";
import { CATALOG_GAME_ID } from "./games/names";

let last = null;
let pending = null;

const listeners = new Set();

function fetchLive({ force = false } = {}) {
  if (!force && last && Date.now() - last.at < 8_000) return Promise.resolve(last.data);
  pending ??= api
    .get("/stats/live")
    .then((data) => {
      last = { at: Date.now(), data };
      for (const fn of listeners) fn(data);
      return data;
    })
    .finally(() => {
      pending = null;
    });
  return pending;
}

/** Live "N online / N playing" numbers, refreshed every 10 seconds while the page is visible. */
export function useLive() {
  const [live, setLive] = useState(last?.data ?? null);
  useEffect(() => {
    listeners.add(setLive);
    const tick = () => {
      if (document.visibilityState !== "visible") return;
      fetchLive().catch(() => {});
    };
    tick();
    const id = setInterval(tick, 10_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      listeners.delete(setLive);
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  return live;
}

export const playingNow = (live, catalogKey) => live?.games?.[CATALOG_GAME_ID[catalogKey]] ?? 0;

/** Tells the server this tab is open (every 30 s while visible) so the home page can show "N online". */
export function usePresencePing() {
  useEffect(() => {
    let sent = 0;
    let first = true;
    const ping = () => {
      if (document.visibilityState !== "visible" || Date.now() - sent < 25_000) return;
      sent = Date.now();
      api
        .post("/stats/ping")
        .then(() => {
          // Count this visitor straight away instead of waiting for the next refresh.
          if (first && listeners.size) setTimeout(() => void fetchLive({ force: true }).catch(() => {}), 5_500);
          first = false;
        })
        .catch(() => {});
    };
    ping();
    const id = setInterval(ping, 30_000);
    document.addEventListener("visibilitychange", ping);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", ping);
    };
  }, []);
}
