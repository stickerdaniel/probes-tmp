import pathlib, sys
root = pathlib.Path("src-tauri")
HOOKS, SETUP = "windows/hooks.nsh", "windows/installer.nsi"
FROM_THE_START = "!macro ONE_SETUP_FROM_THE_START\n  !insertmacro ONE_SETUP\n"
WAIT = '  FileWrite $R9 `if not exist "%LOCALAPPDATA%\\OwnMCP-setup.lock" goto alone$\\r$\\n`\n'
TAKE = '''    !insertmacro TRY_MOVE "$INSTDIR\\ownmcp-new\\${file}" "$INSTDIR\\${file}"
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
    "missing-file-passed-over": [(HOOKS, WHOLE, ""), (HOOKS, TAKE, '    ${If} ${FileExists} "$INSTDIR\\ownmcp-new\\${file}"\n' + TAKE + "    ${EndIf}\n"), (HOOKS, '    ${If} ${FileExists} "$INSTDIR\\${file}"\n      !insertmacro TRY_MOVE "$INSTDIR\\${file}" "$INSTDIR\\${file}.$AsideNumber.old"\n', '    ${If} ${FileExists} "$INSTDIR\\${file}"\n    ${AndIf} ${FileExists} "$INSTDIR\\ownmcp-new\\${file}"\n      !insertmacro TRY_MOVE "$INSTDIR\\${file}" "$INSTDIR\\${file}.$AsideNumber.old"\n')],
    "app-ended-before-the-lock": [(SETUP, "    !insertmacro ONE_SETUP\n    Call RefuseOlderSetup\n  ${EndIf}\n\n  SetOutPath $INSTDIR\n", "  ${EndIf}\n\n  SetOutPath $INSTDIR\n"), (SETUP, "    !insertmacro NSIS_HOOK_PREINSTALL\n  !endif\n\n  !insertmacro CheckIfAppIsRunning \"$INSTDIR\\${MAINBINARYNAME}.exe\" \"${PRODUCTNAME}\"\n", "    !insertmacro NSIS_HOOK_PREINSTALL\n  !endif\n\n  !insertmacro CheckIfAppIsRunning \"$INSTDIR\\${MAINBINARYNAME}.exe\" \"${PRODUCTNAME}\"\n  ${IfNot} ${Silent}\n    !insertmacro ONE_SETUP\n    Call RefuseOlderSetup\n  ${EndIf}\n")],
    "held-from-the-start-in-passive": [(HOOKS, FROM_THE_START + "  ${IfNot} ${Silent}\n", FROM_THE_START + "  ${IfNot} ${Silent}\n  ${AndIf} $PassiveMode <> 1\n")],
    "app-ended-after-the-refusal": [(HOOKS, "    SetErrorLevel ${ANOTHER_SETUP_RUNS}\n    Quit\n", "    Exec `powershell.exe -NoProfile -Command \"foreach ($$n in 1..60) { Start-Sleep -Milliseconds 200; $$app = Get-Process ownmcp-desktop -ErrorAction SilentlyContinue; if ($$app) { Start-Sleep 2; Stop-Process -Force -InputObject $$app; break } }\"`\n    SetErrorLevel ${ANOTHER_SETUP_RUNS}\n    Quit\n")],
    "old-uninstaller-skipped": [(SETUP, "  Call PageReinstall\nFunctionEnd\n", "  ${IfThen} $PassiveMode = 1 ${|} Abort ${|}\n  Call PageReinstall\nFunctionEnd\n")],
    "update-installs-nothing": [(HOOKS, '  ${AndIf} $ExistingVersion == "${VERSION}"\n', "")],
    "same-version-installed": [(SETUP, '  !insertmacro KEEP_THE_SAME_VERSION\n', "")],
    "update-flag-not-asked": [(HOOKS, '  ${AndIf} $UpdateMode = 1\n  ${AndIf} $ExistingVersion', "  ${AndIf} $ExistingVersion")],
    "silence-not-asked": [(HOOKS, '  ${If} ${Silent}\n  ${AndIf} $UpdateMode = 1\n  ${AndIf} $ExistingVersion', "  ${If} $UpdateMode = 1\n  ${AndIf} $ExistingVersion")],
    "missing-app-kept": [(HOOKS, '  ${AndIf} ${FileExists} "$INSTDIR\\ownmcp-desktop.exe"\n  ${AndIfNot}', "  ${AndIfNot}")],
    "open-way-back-kept": [(HOOKS, '  ${AndIfNot} ${FileExists} "$INSTDIR\\ownmcp-put-back-*.cmd"\n    Return\n', "    Return\n")],
    "way-back-beside-a-setup": [(HOOKS, WAIT, "  FileWrite $R9 `goto alone$\\r$\\n`\n")],
    "way-back-waits-for-a-left-file": [(HOOKS, '  FileWrite $R9 `2>nul (>>"%LOCALAPPDATA%\\OwnMCP-setup.lock" type nul) && goto alone$\\r$\\n`\n', "")],
    "lock-file-kept": [(HOOKS, "i 0x04000080", "i 0x80")],
}
if sys.argv[1] == "resource-misnamed":
    import os
    native = pathlib.Path(os.environ["RUNNER_TEMP"], "native.json")
    text = native.read_text()
    assert text.count(':"ownmcp.exe"') == 1
    native.write_text(text.replace(':"ownmcp.exe"', ':"ownmcp-cli.exe"'))
    sys.exit()
for name, old, new in FAULTS[sys.argv[1]]:
    file = root / name
    text = file.read_text()
    assert text.count(old) == 1, (text.count(old), old)
    file.write_text(text.replace(old, new))
