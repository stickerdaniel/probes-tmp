f=apps/desktop/src-tauri/windows/hooks.nsh
test "$(grep -c 'END_PROGRAMS "ownmcp-desktop|ownmcp-engine|ownmcp-stdio|ownmcp"' $f)" = 1 || exit 1
sed -i "s/END_PROGRAMS \"ownmcp-desktop|ownmcp-engine|ownmcp-stdio|ownmcp\"/END_PROGRAMS \"$1\"/" $f
grep -n 'END_PROGRAMS "' $f
