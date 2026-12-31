import pathlib, sys
root = pathlib.Path("src-tauri")
HOOKS, SETUP = "windows/hooks.nsh", "windows/installer.nsi"
FROM_THE_START = "!macro ONE_SETUP_FROM_THE_START\n  !insertmacro ONE_SETUP\n"
WAIT = '  FileWrite $R9 `if not exist "%LOCALAPPDATA%\\OwnMCP-setup.lock" goto alone$\\r$\\n`\n'
TAKE = '''!macro TAKE_NEW file
  !insertmacro TRY_MOVE "$INSTDIR\\ownmcp-new\\${file}" "$INSTDIR\\${file}"
  ${If} $R9 != "moved"
    Abort "OwnMCP could not move a new file into its place: $INSTDIR\\${file}"
  ${EndIf}
'''
WHOLE = "  !insertmacro EACH_PROGRAM_FILE_APP_LAST WHOLE_NEW\n"
FAULTS = {
    "no-lock-from-the-start": [(HOOKS, FROM_THE_START, "!macro ONE_SETUP_FROM_THE_START\n  !insertmacro TAKE_SETUP_LOCK\n")],
    "held-on-the-first-page": [(HOOKS, FROM_THE_START + "  ${IfNot} ${Silent}\n    !insertmacro LET_ANOTHER_SETUP_START\n  ${EndIf}\n", FROM_THE_START)],
    "held-on-the-last-page": [(SETUP, "  ${IfNot} ${Silent}\n    !insertmacro LET_ANOTHER_SETUP_START\n  ${EndIf}\n\n  ; Auto close this page", "  ; Auto close this page")],
    "no-lock-for-the-installation-by-hand": [(SETUP, "Section Install\n  ${IfNot} ${Silent}\n    !insertmacro ONE_SETUP\n", "Section Install\n  ${IfNot} ${Silent}\n")],
    "version-read-once": [(SETUP, "    !insertmacro ONE_SETUP\n    Call RefuseOlderSetup\n", "    !insertmacro ONE_SETUP\n")],
    "version-not-read-for-the-page": [(SETUP, "Function PageReinstallUnlessOlder\n  Call RefuseOlderSetup\n", "Function PageReinstallUnlessOlder\n")],
    "app-after-a-refusal": [(HOOKS, "    SetErrorLevel ${ANOTHER_SETUP_RUNS}\n    Quit\n", "    SetErrorLevel ${ANOTHER_SETUP_RUNS}\n    Exec '\"$LOCALAPPDATA\\OwnMCP\\ownmcp-desktop.exe\"'\n    Quit\n")],
    "size-not-compared": [(HOOKS, WHOLE, "")],
    "missing-file-passed-over": [(HOOKS, WHOLE, ""), (HOOKS, TAKE, TAKE.replace("  !insertmacro TRY", '  ${If} ${FileExists} "$INSTDIR\\ownmcp-new\\${file}"\n  !insertmacro TRY') + "  ${EndIf}\n"), (HOOKS, '!macro SET_ASIDE file\n  ${If} ${FileExists} "$INSTDIR\\${file}"\n', '!macro SET_ASIDE file\n  ${If} ${FileExists} "$INSTDIR\\${file}"\n  ${AndIf} ${FileExists} "$INSTDIR\\ownmcp-new\\${file}"\n')],
    "way-back-beside-a-setup": [(HOOKS, WAIT, "  FileWrite $R9 `goto alone$\\r$\\n`\n")],
    "way-back-waits-for-a-left-file": [(HOOKS, '  FileWrite $R9 `2>nul (>>"%LOCALAPPDATA%\\OwnMCP-setup.lock" type nul) && goto alone$\\r$\\n`\n', "")],
    "lock-file-kept": [(HOOKS, "i 0x04000080", "i 0x80")],
}
for name, old, new in FAULTS[sys.argv[1]]:
    file = root / name
    text = file.read_text()
    assert text.count(old) == 1, (text.count(old), old)
    file.write_text(text.replace(old, new))
