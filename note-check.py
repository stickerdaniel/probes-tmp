import pathlib, sys
mode = sys.argv[1]
nsi = pathlib.Path("apps/desktop/src-tauri/windows/installer.nsi"); t = nsi.read_text(encoding="utf-8")
call = '  !insertmacro CheckIfAppIsRunning "$INSTDIR\\${MAINBINARYNAME}.exe" "${PRODUCTNAME}"\n\n  ; Copy main executable\n'
assert t.count(call) == 1
nsi.write_text(t.replace(call, f'  !insertmacro NOTED_CHECK {mode}\n\n  ; Copy main executable\n'), encoding="utf-8", newline="\n")
hooks = pathlib.Path("apps/desktop/src-tauri/windows/hooks.nsh"); h = hooks.read_text(encoding="utf-8")
hooks.write_text(h + r'''
!macro NOTE text
  Push $9
  Push $8
  Push $7
  System::Call 'kernel32::GetSystemTimeAsFileTime(*l .r8)'
  System::Call 'kernel32::GetCurrentProcessId() i .r7'
  FileOpen $9 "$LOCALAPPDATA\ownmcp-setups.txt" a
  FileSeek $9 0 END
  FileWrite $9 `NOTE $7 $8 ${text}$\r$\n`
  FileClose $9
  Pop $7
  Pop $8
  Pop $9
!macroend

!macro NOTE_LIST when
  StrCpy $2 0
  System::Call 'RSTRTMGR::RmGetList(p $RestartManagerSession, *i .r1, *i r2r2, p 0, *i .r3) i .r0'
  !insertmacro NOTE "${when}: RmGetList returned $0, $1 processes, reasons $3"
  ${If} $1 > 0
    IntOp $4 $1 + 4
    IntOp $5 $4 * 668
    System::Alloc $5
    Pop $5
    StrCpy $2 $4
    System::Call 'RSTRTMGR::RmGetList(p $RestartManagerSession, *i .r1, *i r2r2, p r5, *i .r3) i .r0'
    StrCpy $6 $5
    StrCpy $4 0
    ${DoWhile} $4 < $2
      System::Call '*$6(i .r0, i, i, &w256, &w64, i .R1, i .R2, i, i)'
      !insertmacro NOTE "${when}: process $0 type $R1 status $R2"
      IntOp $6 $6 + 668
      IntOp $4 $4 + 1
    ${Loop}
    System::Free $5
  ${EndIf}
!macroend

!macro NOTED_CHECK mode
  !if "${mode}" == "pass"
    !insertmacro NOTE "pass: no check"
  !else
    StrCpy $R0 0
    !insertmacro NOTE "${mode}: check begins"
    !insertmacro RestartManager_StartSession $RestartManagerSession
    ${If} $RestartManagerSession == ""
      !insertmacro NOTE "no session"
    ${Else}
      !insertmacro RestartManager_RegisterFile $RestartManagerSession "$INSTDIR\${MAINBINARYNAME}.exe"
      !insertmacro NOTE "RmRegisterResources returned $0"
      !insertmacro NOTE_LIST "before"
      IntOp $R3 $3 & ${RmRebootReasonPermissionDenied}
      ${If} $R3 <> 0
        StrCpy $R0 "denied"
      ${ElseIf} $1 > 0
        !insertmacro NOTE "RmShutdown begins"
        System::Call 'RSTRTMGR::RmShutdown(p $RestartManagerSession, i ${RmForceShutdown}, p 0) i .R0'
        !insertmacro NOTE "RmShutdown returned $R0"
        !insertmacro NOTE_LIST "after"
      ${EndIf}
      !insertmacro RestartManager_EndSession $RestartManagerSession
    ${EndIf}
    !if "${mode}" == "today"
      ${If} $R0 != 0
        !insertmacro NOTE "the setup stops, $R0"
        Abort
      ${EndIf}
    !endif
  !endif
!macroend
''', encoding="utf-8", newline="\n")
print("noted", mode)
