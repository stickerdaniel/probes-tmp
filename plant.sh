f=apps/desktop/src-tauri/windows/hooks.nsh
test "$(grep -cF "'ownmcp(-\w+)?\.exe(" $f)" = 1 || exit 1
if [ "$1" = short ]; then sed -i "s/'ownmcp(-.w+)?/'ownmcp-(desktop|engine)/" $f; fi
grep -nF "'ownmcp" $f
