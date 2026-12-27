sudo apt-get update -qq && sudo apt-get install -y -qq --no-install-recommends openbox xvfb x11-utils xauth
bash .github/chrome-stable.sh
xvfb-run -a -s "-screen 0 1280x1024x24 -noreset" bun run e2e:executor
