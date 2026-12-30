import pathlib, sys
hooks = pathlib.Path(sys.argv[2]); out = pathlib.Path(sys.argv[3])
FAULTS = {
    "same-name": ("$$_.ExecutablePath -match $$ours", "$$_.Name -match ('^(' + $$programs + ')\\.exe')"),
    "no-put-back": ("    !insertmacro EACH_REPLACED_FILE PUT_BACK\n", ""),
    "no-start-after-failure": ('      nsis_tauri_utils::RunAsUser "$INSTDIR\\ownmcp-desktop.exe" "$R9"\n', ""),
    "rename-failure-ignored": ('      Abort "OwnMCP could not replace', '      DetailPrint "OwnMCP could not replace'),
    "not-set-aside": ("  !insertmacro EACH_REPLACED_FILE SET_ASIDE\n", ""),
    "nothing-at-logon": ('    WriteRegStr HKCU "${ONCE_AT_LOGON}"', '    DetailPrint "${ONCE_AT_LOGON}" ; '),
    "engine-kept": ('END_PROGRAMS "ownmcp-desktop|ownmcp-engine"\n', 'END_PROGRAMS "ownmcp-desktop"\n'),
    "old-files-kept-on-removal": ("    !insertmacro REMOVE_OLD_FILES\n    Delete", "    Delete"),
}
if sys.argv[1] == "check":
    for name, (old, _) in FAULTS.items():
        n = hooks.read_text().count(old)
        print(name, n)
        assert n == 1
else:
    old, new = FAULTS[sys.argv[1]]
    text = hooks.read_text()
    assert text.count(old) == 1, sys.argv[1]
    out.write_text(text.replace(old, new))
