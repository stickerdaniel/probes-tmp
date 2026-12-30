#!/bin/bash
cd "$REPO/packages/browser/test" || exit 1
[ -n "${COPIED:-}" ] || cp "$PROBE_FILES/click-window.ts" "$PROBE_FILES/click-window-hand.ts" "$PROBE_FILES/click-window-win32.ts" . || exit 1
e=0
for cell in ${CELLS:-4:app 4:chrome 1:chrome 1:app}; do
  IFS=: read -r place typist what clicks alone <<<"$cell"
  echo "### cell $cell"
  bun click-window.ts "$place" "$typist" "${what:-click}" "${clicks:-20}" "${alone:-5}" || { echo "cell $cell ended with an error"; e=1; }
done
exit $e
