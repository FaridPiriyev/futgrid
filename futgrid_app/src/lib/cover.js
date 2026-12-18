// Game cover pictures come in three widths: /images/480/, /images/720/ and the 1000 px original.
// The browser picks the smallest one that is sharp for the box it fills.
const COVER = /^\/images\/([a-z0-9_-]+\.webp)(\?.*)?$/i;

/** `<img {...coverProps(url, sizes)} />` */
export function coverProps(url, sizes = "(max-width: 640px) 92vw, 420px") {
  const match = COVER.exec(url ?? "");
  if (!match) return { src: url };
  const [, file, query = ""] = match;
  return {
    src: url,
    srcSet: `/images/480/${file}${query} 480w, /images/720/${file}${query} 720w, ${url} 1000w`,
    sizes,
  };
}

/** The 480 px copy alone, for thumbnails. */
export const smallCover = (url) => {
  const match = COVER.exec(url ?? "");
  return match ? `/images/480/${match[1]}${match[2] ?? ""}` : url;
};
