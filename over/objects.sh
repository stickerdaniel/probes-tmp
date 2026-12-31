set -euo pipefail
bun packages/icu/build.ts fetch > /dev/null
bun objects.ts "$(cygpath -w "$PWD/packages/icu")" 'D:\w' "$(cygpath -w "$PWD")" 'D:\a\ownmcp\ownmcp' 'D:\x'
