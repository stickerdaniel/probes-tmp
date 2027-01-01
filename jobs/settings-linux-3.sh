sudo apt-get install -y -q --no-install-recommends xvfb openbox x11-utils xauth xdotool >/dev/null
bash .github/chrome-stable.sh
e=0
echo "STEP bun run e2e:browser"
time xvfb-run -a -s "-screen 0 1280x1024x24 -noreset" bun run e2e:browser || e=1
echo "STEP bun run e2e:connect-client"
time xvfb-run -a -s "-screen 0 1280x1024x24 -noreset" bun run e2e:connect-client || e=1
exit $e
