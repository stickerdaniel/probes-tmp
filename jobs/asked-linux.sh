sudo apt-get update -q >/dev/null
sudo apt-get install -y -q --no-install-recommends sway xvfb openbox x11-utils xauth xdotool dbus >/dev/null
bash .github/chrome-stable.sh
time xvfb-run -a -s "-screen 0 1280x1024x24 -noreset" bash .github/with-openbox.sh bun run e2e:fixture
