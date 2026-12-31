import pathlib, sys
mode = sys.argv[1]
nsi = pathlib.Path("apps/desktop/src-tauri/windows/installer.nsi"); t = nsi.read_text(encoding="utf-8")
block = '''  ${If} ${Silent}
    !insertmacro CLOSE_THE_APP
  ${Else}
    !insertmacro CheckIfAppIsRunning "$INSTDIR\\${MAINBINARYNAME}.exe" "${PRODUCTNAME}"
  ${EndIf}
'''
assert t.count(block) == 1
if mode == "stops": new = '  !insertmacro CheckIfAppIsRunning "$INSTDIR\\${MAINBINARYNAME}.exe" "${PRODUCTNAME}"\n'
elif mode == "never": new = ""
elif mode == "noted":
    new = block.replace("CLOSE_THE_APP", "NOTED_CLOSE")
    source = (pathlib.Path(sys.argv[0]).parent / "note-check.py").read_text()
    macros = source.split("write_text(h + r'''")[1].split("!macro NOTED_CHECK")[0]
    hooks = pathlib.Path("apps/desktop/src-tauri/windows/hooks.nsh"); h = hooks.read_text(encoding="utf-8")
    hooks.write_text(h + macros + r'''
!macro NOTED_CLOSE
  !insertmacro NOTE "noted: check begins"
  !insertmacro RestartManager_StartSession $RestartManagerSession
  ${If} $RestartManagerSession != ""
    !insertmacro RestartManager_RegisterFile $RestartManagerSession "$INSTDIR\${MAINBINARYNAME}.exe"
    !insertmacro NOTE_LIST "before"
    System::Call 'RSTRTMGR::RmShutdown(i$RestartManagerSession, i${RmForceShutdown}, p0) i .R0'
    !insertmacro NOTE "RmShutdown returned $R0"
    !insertmacro NOTE_LIST "after"
    !insertmacro RestartManager_EndSession $RestartManagerSession
  ${EndIf}
!macroend
''', encoding="utf-8", newline="\n")
else: raise SystemExit(mode)
nsi.write_text(t.replace(block, new), encoding="utf-8", newline="\n")
print("made", mode)
