#!/bin/bash
# parts: supervisor measure lost tests faults[:name,...] fixture
bad=0; mkdir -p out
py=python3; command -v python3 >/dev/null || py=python
[ "$(uname)" = Linux ] && sudo apt-get install -y --no-install-recommends xdotool >/dev/null
for part in $PARTS; do
  echo "##### $part"
  case $part in
    measure) bash probe/on-user-display.sh bun apps/engine/probe/measure.ts 2>&1 | tee out/measure.log ;;
    rounds) WAYS=activate bash probe/on-user-display.sh bun apps/engine/probe/rounds.ts 2>&1 | tee -a out/rounds.log ;;
    events) bash probe/on-user-display.sh bun apps/engine/probe/events.ts 2>&1 | tee out/events.log ;;
    popup) bash probe/on-user-display.sh bun apps/engine/probe/popup.ts 2>&1 | tee out/popup.log ;;
    quit) bun apps/engine/probe/quit.ts 2>&1 | tee out/quit.log ;;
    flip) $py -I probe/flip.py out ;;
    hang:*) $py -I probe/hang.py out $(echo "${part#hang:}" | tr , " ") ;;
    plain:*) $py -I probe/plain.py out "${part#plain:}" || bad=1 ;;
    gap:*) IFS=: read -r _ way rounds gaps <<< "$part"; $py -I probe/gap.py out "$way" "$rounds" "$gaps" || bad=1 ;;
    dialog:*) [ "$part" = dialog:noerr ] && perl -pi -e 's/^  "--no-first-run",$/  "--no-first-run",\n  "--noerrdialogs",/' packages/browser/supervisor.ts; git diff --stat -- packages/browser/supervisor.ts; [ "$(uname)" = Darwin ] && swiftc probe/windows.swift -o /tmp/signin-windows; bash probe/on-user-display.sh bun apps/engine/probe/dialog.ts "${part#dialog:}" 2>&1 | tee "out/dialog-${part#dialog:}.log"; git checkout -q -- packages/browser/supervisor.ts ;;
    first:*) $py -I probe/first.py out "${part#first:}" || bad=1 ;;
    hung:*) swiftc probe/windows.swift -o /tmp/signin-windows; IFS=: read -r _ way rounds <<< "$part"; $py -I probe/hung.py out "$way" "$rounds" || bad=1 ;;
    leave:*) swiftc probe/windows.swift -o /tmp/signin-windows; IFS=: read -r _ way rounds <<< "$part"; $py -I probe/leave.py out "$way" "$rounds" || bad=1 ;;
    raw:*) IFS=: read -r _ way set <<< "$part"; [ "$way" = noerr ] && perl -pi -e 's/^  "--no-first-run",$/  "--no-first-run",\n  "--noerrdialogs",/' packages/browser/supervisor.ts; git diff --stat -- packages/browser/supervisor.ts; swiftc probe/windows.swift -o /tmp/signin-windows; bun apps/engine/probe/raw.ts "$way-$set" "$set" 2>&1 | tee "out/raw-$way-$set.log"; git checkout -q -- packages/browser/supervisor.ts ;;
    cut:*) bash probe/on-user-display.sh $py -I probe/cut.py out "${part#cut:}" || bad=1 ;;
    alert) for way in flag f-error-dialogs flag; do [ "$way" = f-error-dialogs ] && perl -ni -e 'print unless /noerrdialogs/' packages/browser/supervisor.ts; git diff --stat -- packages/browser/supervisor.ts; bun test --timeout 120000 ./apps/engine/test/browsers.ts -t "after its History database was damaged" 2>&1 | tee -a "out/alert-$way.log"; code=${PIPESTATUS[0]}; echo "RECORD alert $way exit $code"; git checkout -q -- packages/browser/supervisor.ts; done ;;
    fresh) [ "$RUNNER_OS" != Windows ] || $py -I probe/raise.py . out fresh || bad=1 ;;
    starts) [ "$(uname)" = Darwin ] && for pick in "after a second Chrome profile was used last" "the sign-in window of an account|a signed-in account whose tab goes away"; do rm -f /tmp/starts-stop; $py -I probe/starts.py "$pick" >> out/starts.log 2>&1 & bun test --timeout 120000 ./apps/engine/test/browsers.ts -t "$pick" 2>&1 | grep -aE "^ *[0-9]+ (pass|fail)$"; touch /tmp/starts-stop; wait; done; if [ "$(uname)" = Darwin ]; then cat out/starts.log; [ "$(grep -cE "^RECORD starts [1-9][0-9]* by count of the flag \{1: [0-9]+\}$" out/starts.log)" = 2 ] || bad=1; fi ;;
    raise) $py -I probe/raise.py . out || bad=1 ;;
    tip:*) $py -I probe/tip.py out "${part#tip:}" ;;
    lost) bash probe/on-user-display.sh bun apps/engine/probe/lost.ts 2>&1 | tee out/lost.log ;;
    tests) $py -I probe/record.py .; bash probe/on-user-display.sh bun test --timeout 120000 ./apps/engine/test/browsers.ts -t "the sign-in window of an account|a signed-in account whose tab goes away" > out/tests.log 2>&1 || bad=1; git checkout -q -- apps/engine/test/browsers.ts packages/browser/supervisor.ts; grep -av "^RECORD holders" out/tests.log | tail -150 ;;
    faults*) names=${part#faults}; names=${names#:}; bash probe/on-user-display.sh $py -I probe/faults.py . out ${names//,/ } || bad=1 ;;
    joint) for s in "test --timeout 60000 ./packages/browser ./apps/engine" "run e2e:browser" "run e2e:executor" "run e2e:fixture"; do n=$(echo "$s" | tr -c 'a-z0-9\n' - | cut -c1-24); bash probe/on-user-display.sh bun $s > "out/joint-$n.log" 2>&1; code=$?; [ $code = 0 ] || bad=1; echo "RECORD joint [$s] exit $code"; grep -aE '^ *[0-9]+ (pass|skip|fail|error)s?$|^\(fail\)|^Ran ' "out/joint-$n.log"; done ;;
    supervisor) bun test --timeout 120000 ./packages/browser/supervisor.test.ts > out/supervisor.log 2>&1 || bad=1; tail -80 out/supervisor.log ;;
    fixture) bash probe/on-user-display.sh bun run e2e:fixture > out/fixture.log 2>&1 || bad=1; grep -aE '^ *[0-9]+ (pass|skip|fail)$|^\(fail\)|^Ran ' out/fixture.log ;;
  esac
done
exit $bad
