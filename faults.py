import pathlib, sys
hooks = pathlib.Path(sys.argv[2])
put_back = "  ${If} ${FileExists} \"$INSTDIR\\ownmcp-desktop.exe\"\n    !insertmacro PUT_BACK_AT_LOGON\n  ${EndIf}\n"
FAULTS = {
    "same-name": [("$$_.ExecutablePath -match $$ours", "$$_.Name -match ('^(' + $$programs + ')\\.exe')")],
    "no-put-back": [("    SetOutPath $INSTDIR\n    !insertmacro EACH_PROGRAM_FILE PUT_BACK\n", "    SetOutPath $INSTDIR\n")],
    "no-start-after-failure": [('      nsis_tauri_utils::RunAsUser "$INSTDIR\\ownmcp-desktop.exe" "$R9"\n', "")],
    "failed-move-ignored": [('      Abort "OwnMCP could not move ${from} because a program still uses it."', "      ${Break}")],
    "failed-write-ignored": [('    Abort "OwnMCP could not write every new file to $INSTDIR\\new."', "    ClearErrors")],
    "old-file-kept": [("  !insertmacro REMOVE_OLD_FILES_AT_LOGON\n", "")],
    "engine-kept": [('END_PROGRAMS "ownmcp-desktop|ownmcp-engine"\n', 'END_PROGRAMS "ownmcp-desktop"\n')],
    "old-files-kept-on-removal": [("    !insertmacro REMOVE_OLD_FILES\n    RMDir", "    RMDir")],
    "command-left-after-success": [('  !insertmacro FORGET_PUT_BACK\n  StrCpy $AsideNumber ""\n', '  StrCpy $AsideNumber ""\n')],
    "command-after-first-move": [(put_back, ""), ('  !insertmacro ${action} "ownmcp-icu.dll"\n', '  !insertmacro ${action} "ownmcp-icu.dll"\n'), ("  !insertmacro EACH_PROGRAM_FILE TAKE_NEW\n", '  !insertmacro TAKE_NEW "ownmcp-sqlcipher.node"\n' + put_back + "  !insertmacro EACH_PROGRAM_FILE TAKE_NEW\n")],
    "command-compares-nothing": [("(if exist new\\ ((for", "(if exist . ((for")],
    "no-command": [(put_back, "")],
}
if sys.argv[1] == "list":
    print(" ".join(FAULTS))
elif sys.argv[1] == "check":
    for name, edits in FAULTS.items():
        for old, _ in edits:
            n = hooks.read_text().count(old)
            assert n == 1, (name, n, old)
    print(len(FAULTS), "faults fit")
else:
    text = hooks.read_text()
    for old, new in FAULTS[sys.argv[1]]:
        assert text.count(old) == 1, (sys.argv[1], old)
        text = text.replace(old, new)
    pathlib.Path(sys.argv[3]).write_text(text)
