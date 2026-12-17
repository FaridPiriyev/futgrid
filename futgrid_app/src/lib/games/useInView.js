import { useEffect, useRef } from "react";

/** Height of the sticky navbar. */
const nav = () => (window.innerWidth < 768 ? 72 : 96);
const smooth = () => (window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");

/**
 * Keeps a game board on screen: whenever `key` changes and part of the board is cut off, the page
 * scrolls to it. Online games sit under a tall header, and a countdown must not run out of sight.
 * `need` is how much of the board has to be visible (its first pixels).
 */
export function useInView(key, need = Infinity) {
  const ref = useRef(null);
  useEffect(() => {
    if (key == null || key === false) return undefined;
    // Let the new round lay itself out first.
    const t = setTimeout(() => {
      const box = ref.current?.getBoundingClientRect();
      if (!box) return;
      const bottom = box.top + Math.min(box.height, need);
      if (box.top >= nav() && bottom <= window.innerHeight) return;
      window.scrollTo({ top: window.scrollY + box.top - nav() - 8, behavior: smooth() });
    }, 80);
    return () => clearTimeout(t);
  }, [key, need]);
  return ref;
}

/** The game is over and its result is at the top of the page: go there. */
export function useTopWhen(done) {
  useEffect(() => {
    if (done) window.scrollTo({ top: 0, behavior: smooth() });
  }, [done]);
}
