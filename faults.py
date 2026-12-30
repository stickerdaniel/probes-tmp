import pathlib, sys
hooks = pathlib.Path("src-tauri/windows/hooks.nsh")
listed = '  !insertmacro ${action} "ownmcp-native-host.exe"\n'
own = '    ${If} $R9 == "$EarlierFolder\\${NATIVE_HOST_FILE}"\n    ${OrIfNot} ${FileExists} "$R9"\n'
FAULTS = {
    "host-not-listed": [(listed, "", 2)],
    "foreign-overwritten": [(own, "    ${If} 1 = 1\n", 1)],
    "own-folder-alone": [("$EarlierFolder\\${NATIVE_HOST_FILE}", "$INSTDIR\\${NATIVE_HOST_FILE}", 1)],
    "foreign-removed": [('    ${If} $R9 == "$INSTDIR\\${NATIVE_HOST_FILE}"\n      StrCpy', "    ${If} 1 = 1\n      StrCpy", 1)],
    "registration-left": [('      DeleteRegKey HKCU "${NATIVE_HOST}"\n', "", 1)],
    "not-registered-again": [("${If} $WasRegistered == 1", "${If} $WasRegistered == 2", 1)],
    "gone-file-kept": [('    ${OrIfNot} ${FileExists} "$R9"\n', '    ${OrIf} $R9 == ""\n', 1)],
    "foreign-written-back": [("${If} $WasRegistered == 1", "${If} 1 = 1", 1)],
    "written-without-manifest": [('  ${If} ${FileExists} "$INSTDIR\\${NATIVE_HOST_FILE}"\n    ReadRegStr', '  ${If} 1 = 1\n    ReadRegStr', 1)],
    "host-not-ended": [("|ownmcp-native-host|", "|", 1)],
}
text = hooks.read_text()
for old, new, times in FAULTS[sys.argv[1]] if sys.argv[1] != "check" else [e for edits in FAULTS.values() for e in edits]:
    assert text.count(old) == times, (text.count(old), old)
    if sys.argv[1] != "check":
        text = text.replace(old, new)
if sys.argv[1] != "check":
    hooks.write_text(text)
