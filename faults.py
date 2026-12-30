import pathlib, sys
hooks = pathlib.Path(sys.argv[2])
arm = "  ${If} ${FileExists} \"$INSTDIR\\ownmcp-desktop.exe\"\n    !insertmacro PUT_BACK_AT_LOGON\n  ${EndIf}\n"
aside = "  !insertmacro EACH_PROGRAM_FILE_APP_FIRST SET_ASIDE\n"
FAULTS = {
    "same-name": [("$$_.ExecutablePath -match $$ours", "$$_.Name -match ('^(' + $$programs + ')\\.exe')")],
    "no-put-back": [("    SetOutPath $INSTDIR\n    !insertmacro PUT_BACK\n", "    SetOutPath $INSTDIR\n    StrCpy $StillAside \"\"\n")],
    "no-start-after-failure": [('      nsis_tauri_utils::RunAsUser "$INSTDIR\\ownmcp-desktop.exe" "$R9"\n', "")],
    "failed-write-ignored": [('    Abort "OwnMCP could not write every new file to $INSTDIR\\ownmcp-new."', "    ClearErrors")],
    "not-flushed": [("  !insertmacro EACH_PROGRAM_FILE_APP_LAST FLUSH_NEW\n", "")],
    "old-file-kept": [("  !insertmacro EACH_PROGRAM_FILE_APP_LAST REMOVE_OLD_FILES_AT_LOGON_OF\n", "")],
    "engine-kept": [('END_PROGRAMS "ownmcp-desktop|ownmcp-engine"\n', 'END_PROGRAMS "ownmcp-desktop"\n')],
    "old-files-kept-on-removal": [("    !insertmacro REMOVE_OLD_FILES\n    RMDir", "    RMDir")],
    "command-left-after-success": [('  !insertmacro REMOVE_PUT_BACKS\n  StrCpy $AsideNumber ""\n', '  StrCpy $AsideNumber ""\n')],
    "command-after-first-move": [(arm, ""), (aside, '  !insertmacro SET_ASIDE "ownmcp-desktop.exe"\n  !insertmacro SET_ASIDE "ownmcp-engine.exe"\n  !insertmacro PUT_BACK_AT_LOGON\n' + aside)],
    "script-kept": [('      Delete "$INSTDIR\\$R9"\n      ${IfNot} ${FileExists}', '      ${IfNot} ${FileExists}')],
    "command-kept-by-the-setup": [('    DeleteRegValue HKCU "${AT_EACH_LOGON}" "OwnMCP $R9"\n', "")],
    "command-gone-before-the-put-back": [("  FileWrite $R9 `set tries=60$\\r$\\n`\n", '  FileWrite $R9 `reg delete "HKCU\\${AT_EACH_LOGON}" /v "OwnMCP ownmcp-put-back-$AsideNumber.cmd" /f >nul 2>&1$\\r$\\n`\n  FileWrite $R9 `set tries=60$\\r$\\n`\n')],
    "command-kept-by-the-script": [('  FileWrite $R9 `reg delete "HKCU\\${AT_EACH_LOGON}" /v "OwnMCP ownmcp-put-back-$AsideNumber.cmd" /f >nul 2>&1$\\r$\\n`\n', "")],
    "logon-puts-back-after-the-end": [("  FileWrite $R9 `if exist ownmcp-desktop.exe if not exist ownmcp-new\\ownmcp-desktop.exe goto done$\\r$\\n`\n", "")],
    "setup-puts-back-after-the-end": [('    ${IfNot} ${FileExists} "$INSTDIR\\ownmcp-desktop.exe"\n    ${OrIf} ${FileExists} "$INSTDIR\\ownmcp-new\\ownmcp-desktop.exe"\n', '    ${If} "" == ""\n')],
    "text-error-ignored": [('        Abort "OwnMCP could not copy the new $R9 to $INSTDIR."\n', "")],
    "no-command": [(arm, "")],
    "old-files-deleted-regardless": [('    !insertmacro PUT_BACK\n    ${If} $StillAside == ""\n', '    !insertmacro PUT_BACK\n    ${If} "" == ""\n')],
    "new-setup-goes-on": [('        Abort "OwnMCP could not put back $INSTDIR\\$StillAside because a program still uses it."\n', "")],
    "unfinished-number-from-one": [("      StrCpy $AsideNumber $R9 -4 16\n", "      StrCpy $AsideNumber 1\n")],
    "app-first-back": [("  !insertmacro EACH_PROGRAM_FILE_APP_LAST BRING_BACK\n", "  !insertmacro EACH_PROGRAM_FILE_APP_FIRST BRING_BACK\n")],
    "app-first-back-at-logon": [("  !insertmacro EACH_PROGRAM_FILE_APP_LAST WRITE_BRING_BACK\n", "  !insertmacro EACH_PROGRAM_FILE_APP_FIRST WRITE_BRING_BACK\n")],
    "other-old-files-removed": [('  StrCpy $StillAside ""\n  !insertmacro EACH_PROGRAM_FILE_APP_LAST REMOVE_OLD_FILES_OF\n', '  StrCpy $StillAside ""\n  Delete "$INSTDIR\\*.old"\n  !insertmacro EACH_PROGRAM_FILE_APP_LAST REMOVE_OLD_FILES_OF\n')],
    "other-new-folder-removed": [('  StrCpy $StillAside ""\n  !insertmacro EACH_PROGRAM_FILE_APP_LAST REMOVE_OLD_FILES_OF\n', '  StrCpy $StillAside ""\n  RMDir /r "$INSTDIR\\new"\n  !insertmacro EACH_PROGRAM_FILE_APP_LAST REMOVE_OLD_FILES_OF\n')],
    "app-first-into-place": [("  !insertmacro EACH_PROGRAM_FILE_APP_LAST TAKE_NEW\n", "  !insertmacro EACH_PROGRAM_FILE_APP_FIRST TAKE_NEW\n")],
    "app-last-aside": [(aside, "  !insertmacro EACH_PROGRAM_FILE_APP_LAST SET_ASIDE\n")],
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
