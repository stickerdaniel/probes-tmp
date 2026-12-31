sudo apt-get update -q >/dev/null
sudo apt-get install -y -q --no-install-recommends sway xvfb openbox x11-utils xauth xdotool dbus >/dev/null
bash .github/chrome-stable.sh
cat > "$RUNNER_TEMP/look.py" <<'LOOKEND'
import re
p='packages/browser/authoring/listener.ts'; s=open(p,encoding='utf8',newline='').read()
a='if (at - begun >= longest) return seen(false);'; assert s.count(a)==1
s=s.replace(a,'if (at - begun >= longest) { console.log("LOOK unsettled after " + (at - begun) + " ms " + JSON.stringify({ asked: [...asked].map(([id, r]) => ({ id: id.slice(0, 40), ...r, service: joined.get(r.session)?.isService })), isUncounted, isLoading, loadsUntil: loadsUntil - at, hasMissed: view.hasMissed, change: view.change })); return seen(false); }')
b='if (yield* answersInQuiet(Math.max(looks.quiet, longest - (at - begun)))) return seen(true);'; assert s.count(b)==1
s=s.replace(b,'if (yield* answersInQuiet(Math.max(looks.quiet, longest - (at - begun)))) { console.log("LOOK settled after " + ((yield* Clock.currentTimeMillis) - begun) + " ms"); return seen(true); }')
open(p,'w',encoding='utf8',newline='').write(s)
LOOKEND
P=$(command -v python3 || command -v python)
"$P" -I "$RUNNER_TEMP/look.py" || exit 1
xvfb-run -a -s "-screen 0 1280x1024x24 -noreset" bash .github/with-openbox.sh bun run e2e:executor
