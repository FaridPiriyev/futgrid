#!/bin/sh
# Makes a smaller .webp next to every player and coach photo and club logo (cwebp, from
# Alpine's libwebp-tools). Runs inside the web image build (deploy/web.Dockerfile); the
# originals stay. The build (futgrid_app/scripts/data-plugin.mjs) points the game data at a
# .webp only where one was made, so a skipped or failed file simply keeps its original.
#
#   sh deploy/webp.sh <folder that holds images/ and logos/>
set -u
cd "${1:-.}" || exit 0
command -v cwebp >/dev/null 2>&1 || { echo "webp: cwebp yoxdur, şəkillər olduğu kimi qalır"; exit 0; }

JOBS=$(nproc 2>/dev/null || echo 2)
for dir in images/players images/coaches logos; do
  [ -d "$dir" ] || continue
  find "$dir" -type f \( -name '*.png' -o -name '*.jpg' -o -name '*.jpeg' \) -print0 |
    xargs -0 -r -n 1 -P "$JOBS" sh -c '
      f="$1"; out="${f%.*}.webp"
      [ -s "$out" ] && exit 0
      cwebp -quiet -q 82 -m 4 -alpha_q 90 "$f" -o "$out" >/dev/null 2>&1 || { rm -f "$out"; exit 0; }
      # Keep the .webp only when it is really smaller.
      [ "$(wc -c < "$out")" -lt "$(wc -c < "$f")" ] || rm -f "$out"
    ' _
done
echo "webp: $(find images/players images/coaches logos -name '*.webp' 2>/dev/null | wc -l) fayl hazırdır"
exit 0
