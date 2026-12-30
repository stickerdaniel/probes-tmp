#!/bin/bash
cd "$REPO/packages/browser/test" || exit 1
[ -n "${COPIED:-}" ] || cp "$PROBE_FILES/click-window.ts" "$PROBE_FILES/click-window-hand.ts" "$PROBE_FILES/click-window-win32.ts" . || exit 1
e=0
set -o pipefail
out=$(mktemp)
limit=; [ -n "${CELL_LIMIT:-}" ] && [ -x /usr/bin/timeout ] && limit="/usr/bin/timeout -k 5 $CELL_LIMIT"
for cell in ${CELLS:-4:app 4:chrome 1:chrome 1:app}; do
  IFS=: read -r place typist what clicks alone <<<"$cell"
  echo "### cell $cell"
  $limit bun click-window.ts "$place" "$typist" "${what:-click}" "${clicks:-20}" "${alone:-5}" | tee "$out" || { echo "cell $cell ended with an error"; e=1; }
  grep -q "^DONE" "$out" || { echo "cell $cell has no result, it ended with an error"; e=1; }
done
rm -f "$out"
exit $e
