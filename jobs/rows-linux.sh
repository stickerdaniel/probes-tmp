sudo apt-get install -y -q --no-install-recommends xvfb openbox x11-utils xauth xdotool >/dev/null
bash .github/chrome-stable.sh
xvfb-run -a -s "-screen 0 1280x1024x24 -noreset" bun test --timeout 120000 ./packages/browser/test/recorder.ts -t "masks what an answer issues when Chrome shows" --rerun-each 100
