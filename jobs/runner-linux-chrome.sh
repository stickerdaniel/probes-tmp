sudo apt-get install -y -q xvfb >/dev/null
bash .github/chrome-stable.sh
xvfb-run -a -s "-screen 0 1280x1024x24 -noreset" bun run e2e:executor
