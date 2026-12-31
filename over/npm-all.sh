set -euo pipefail
base=$RUNNER_TEMP/npm-form; [ "$RUNNER_OS" = Windows ] && base=$(cygpath -m "$base")
mkdir -p "$base/out"; node --version
bun npm-build.ts . "$base/out" contracts format protocol bridge-sdk
bash npm-prove.sh "$base" | tee told.txt
[ "$(grep -c 'exit 0 0 errors' told.txt)" = 8 ] && [ "$(grep -cE '(node|bun): +[0-9 ]+$' told.txt)" = 8 ]
