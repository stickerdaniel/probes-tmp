!define ONCE_AT_LOGON "Software\Microsoft\Windows\CurrentVersion\RunOnce"

Var AsideNumber

!macro EACH_PROGRAM_FILE action
  !insertmacro ${action} "ownmcp-sqlcipher.node"
  !insertmacro ${action} "ownmcp-icu.dll"
  !insertmacro ${action} "icudt79l.dat"
  !insertmacro ${action} "ownmcp.exe"
  !insertmacro ${action} "ownmcp-stdio.exe"
  !insertmacro ${action} "ownmcp-engine.exe"
  !insertmacro ${action} "ownmcp-desktop.exe"
!macroend

!macro MOVE_PROGRAM_FILE from to
  StrCpy $R9 0
  ${Do}
    ClearErrors
    Rename "${from}" "${to}"
    ${IfNot} ${Errors}
      ${Break}
    ${EndIf}
    IntOp $R9 $R9 + 1
    ${If} $R9 >= 50
      Abort "OwnMCP could not move ${from} because a program still uses it."
    ${EndIf}
    Sleep 100
  ${Loop}
!macroend

!macro TAKE_NEW file
  ${If} ${FileExists} "$INSTDIR\new\${file}"
    ${If} ${FileExists} "$INSTDIR\${file}"
      !insertmacro MOVE_PROGRAM_FILE "$INSTDIR\${file}" "$INSTDIR\${file}.$AsideNumber.old"
    ${EndIf}
    !insertmacro MOVE_PROGRAM_FILE "$INSTDIR\new\${file}" "$INSTDIR\${file}"
  ${EndIf}
!macroend

!macro PUT_BACK file
  ${If} ${FileExists} "$INSTDIR\${file}.$AsideNumber.old"
    Rename "$INSTDIR\${file}" "$INSTDIR\new\${file}"
    Rename "$INSTDIR\${file}.$AsideNumber.old" "$INSTDIR\${file}"
  ${EndIf}
!macroend

!macro PUT_BACK_AT_LOGON
  WriteRegStr HKCU "${ONCE_AT_LOGON}" "!OwnMCP update $AsideNumber" `cmd /d /c cd /d "$INSTDIR" && ((if exist new\ ((for %f in (*.$AsideNumber.old) do for %g in (%~nf) do move /y %~ng new\ & move /y %f %~ng) & rd /s /q new)) & start ownmcp-desktop --background)`
  System::Call "advapi32::RegFlushKey(p 0x80000001)"
!macroend

!macro FORGET_PUT_BACK
  DeleteRegValue HKCU "${ONCE_AT_LOGON}" "!OwnMCP update $AsideNumber"
!macroend

!macro REMOVE_OLD_FILES
  FindFirst $R8 $R9 "$INSTDIR\*.old"
  ${DoUntil} $R9 == ""
    Delete "$INSTDIR\$R9"
    ${IfNot} ${FileExists} "$INSTDIR\$R9"
      DeleteRegValue HKCU "${ONCE_AT_LOGON}" "OwnMCP $R9"
    ${EndIf}
    FindNext $R8 $R9
  ${Loop}
  FindClose $R8
!macroend

!macro REMOVE_OLD_FILES_AT_LOGON
  FindFirst $R8 $R9 "$INSTDIR\*.old"
  ${DoUntil} $R9 == ""
    WriteRegStr HKCU "${ONCE_AT_LOGON}" "OwnMCP $R9" `rundll32.exe advpack.dll,DelNodeRunDLL32 "$INSTDIR\$R9"`
    FindNext $R8 $R9
  ${Loop}
  FindClose $R8
!macroend

!macro END_PROGRAMS programs
  InitPluginsDir
  FileOpen $R9 "$PLUGINSDIR\end-programs.ps1" w
  FileWrite $R9 `param($$folder, $$programs)$\r$\n`
  FileWrite $R9 `$$user = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value$\r$\n`
  FileWrite $R9 `$$ours = '^' + [regex]::Escape($$folder + '\') + '(' + $$programs + ')\.exe(\.\d+\.old)?$$'$\r$\n`
  FileWrite $R9 `$$installed = Get-CimInstance Win32_Process -Filter "Name LIKE 'ownmcp%'" | Where-Object { $$_.ExecutablePath -match $$ours -and (Invoke-CimMethod -InputObject $$_ -MethodName GetOwnerSid).Sid -eq $$user }$\r$\n`
  FileWrite $R9 `foreach ($$found in @($$installed)) {$\r$\n`
  FileWrite $R9 `  try {$\r$\n`
  FileWrite $R9 `    $$process = [Diagnostics.Process]::GetProcessById($$found.ProcessId)$\r$\n`
  FileWrite $R9 `    $$null = $$process.Handle$\r$\n`
  FileWrite $R9 `    if ([Math]::Abs(($$process.StartTime - $$found.CreationDate).TotalMilliseconds) -lt 1) {$\r$\n`
  FileWrite $R9 `      $$process.Kill()$\r$\n`
  FileWrite $R9 `      $$null = $$process.WaitForExit(10000)$\r$\n`
  FileWrite $R9 `    }$\r$\n`
  FileWrite $R9 `  } catch {}$\r$\n`
  FileWrite $R9 `}$\r$\n`
  FileClose $R9
  StrCpy $R8 "$SYSDIR\WindowsPowerShell\v1.0\powershell.exe"
  ${If} ${RunningX64}
    StrCpy $R8 "$WINDIR\Sysnative\WindowsPowerShell\v1.0\powershell.exe"
  ${EndIf}
  nsExec::Exec `"$R8" -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "$PLUGINSDIR\end-programs.ps1" "$INSTDIR" "${programs}"`
  Pop $R9
!macroend

Function .onInstFailed
  ${If} $AsideNumber != ""
    SetOutPath $INSTDIR
    !insertmacro EACH_PROGRAM_FILE PUT_BACK
    RMDir /r "$INSTDIR\new"
    !insertmacro FORGET_PUT_BACK
    !insertmacro REMOVE_OLD_FILES
  ${EndIf}
  ${GetOptions} $CMDLINE "/UPDATE" $R9
  ${IfNot} ${Errors}
    ${GetOptions} $CMDLINE "/R" $R9
    ${IfNot} ${Errors}
      ${GetOptions} $CMDLINE "/ARGS" $R9
      nsis_tauri_utils::RunAsUser "$INSTDIR\ownmcp-desktop.exe" "$R9"
    ${EndIf}
  ${EndIf}
FunctionEnd

!macro NSIS_HOOK_PREINSTALL
  StrCpy $AsideNumber 1
  ${While} ${FileExists} "$INSTDIR\*.$AsideNumber.old"
    ReadRegStr $R9 HKCU "${ONCE_AT_LOGON}" "!OwnMCP update $AsideNumber"
    ${If} $R9 != ""
    ${AndIf} ${FileExists} "$INSTDIR\new\*.*"
      !insertmacro EACH_PROGRAM_FILE PUT_BACK
    ${EndIf}
    !insertmacro FORGET_PUT_BACK
    IntOp $AsideNumber $AsideNumber + 1
  ${EndWhile}
  RMDir /r "$INSTDIR\new"
  !insertmacro REMOVE_OLD_FILES
  StrCpy $AsideNumber 1
  ${While} ${FileExists} "$INSTDIR\*.$AsideNumber.old"
    IntOp $AsideNumber $AsideNumber + 1
  ${EndWhile}
  SetOutPath "$INSTDIR\new"
!macroend

!macro NSIS_HOOK_FILESWRITTEN
  ${If} ${Errors}
    Abort "OwnMCP could not write every new file to $INSTDIR\new."
  ${EndIf}
  SetOutPath $INSTDIR
  ${If} ${FileExists} "$INSTDIR\ownmcp-desktop.exe"
    !insertmacro PUT_BACK_AT_LOGON
  ${EndIf}
  !insertmacro EACH_PROGRAM_FILE TAKE_NEW
  CopyFiles /SILENT "$INSTDIR\new\*.*" "$INSTDIR"
  RMDir /r "$INSTDIR\new"
  !insertmacro FORGET_PUT_BACK
  StrCpy $AsideNumber ""
  !insertmacro END_PROGRAMS "ownmcp-desktop|ownmcp-engine"
  StrCpy $R7 0
  ${Do}
    !insertmacro REMOVE_OLD_FILES
    IntOp $R7 $R7 + 1
    ${IfNot} ${FileExists} "$INSTDIR\*.old"
    ${OrIf} $R7 >= 30
      ${Break}
    ${EndIf}
    Sleep 100
  ${Loop}
  !insertmacro REMOVE_OLD_FILES_AT_LOGON
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  ${If} $UpdateMode <> 1
    !insertmacro CheckIfAppIsRunning "$INSTDIR\${MAINBINARYNAME}.exe" "${PRODUCTNAME}"
    !insertmacro END_PROGRAMS "ownmcp-desktop|ownmcp-engine|ownmcp-stdio|ownmcp"
    !insertmacro REMOVE_OLD_FILES
    RMDir /r "$INSTDIR\new"
    Delete "$INSTDIR\ownmcp-engine.exe"
    ${If} ${FileExists} "$INSTDIR\ownmcp-engine.exe"
      Abort "OwnMCP could not remove $INSTDIR\ownmcp-engine.exe because a process still uses it."
    ${EndIf}
    StrCpy $R7 0
    ${Do}
      Delete "$INSTDIR\${MAINBINARYNAME}.exe"
      IntOp $R7 $R7 + 1
      ${IfNot} ${FileExists} "$INSTDIR\${MAINBINARYNAME}.exe"
      ${OrIf} $R7 >= 100
        ${Break}
      ${EndIf}
      Sleep 100
    ${Loop}
  ${EndIf}
!macroend
