f=apps/desktop/src-tauri/windows/hooks.nsh
test "$(grep -c "'ownmcp-(desktop|engine)" $f)" = 1 || exit 1
sed -i "s/'ownmcp-(desktop|engine)/'ownmcp-($1)/" $f
grep -n "'ownmcp-(" $f
