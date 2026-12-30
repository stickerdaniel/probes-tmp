#!/bin/bash
# one job: job.sh <seconds per cell> <rounds of the body probe>
set -uo pipefail
cd "$REPO" || exit 1
on() { "$@"; }
if [ "$RUNNER_OS" = Linux ]; then
  sudo apt-get install -y -q --no-install-recommends xvfb xauth >/dev/null || exit 1
  on() { xvfb-run -a -s "-screen 0 1280x1024x24 -noreset" "$@"; }
fi
bash .github/chrome-stable.sh || exit 1
e=0
one() { echo "## $*"; on bun "$@" || { echo "## exit $?"; e=1; }; }
P=$PROBE/probe
LAST=1 one "$P/last-answer.ts" 0 control
one "$P/last-answer.ts" 0 control
for load in 0 2 4; do
  one "$P/last-answer.ts" $load worker1,iframe1,service1,shared1 "$1"
  for kinds in worker20 iframe10 service4,shared8; do one "$P/last-answer.ts" $load $kinds "$1"; done
done
for round in $(seq 1 "$2"); do MODE=heard one "$P/body.ts" 1; done
MODE=recorder one "$P/body.ts" 1
MODE=durable one "$P/body.ts" 1
exit $e
