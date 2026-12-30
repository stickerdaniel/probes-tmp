!macro EACH_REPLACED_FILE action
  !insertmacro ${action} "ownmcp-desktop.exe"
  !insertmacro ${action} "ownmcp-engine.exe"
  !insertmacro ${action} "ownmcp.exe"
  !insertmacro ${action} "ownmcp-stdio.exe"
  !insertmacro ${action} "ownmcp-sqlcipher.node"
  !insertmacro ${action} "ownmcp-icu.dll"
  !insertmacro ${action} "icudt79l.dat"
!macroend

!macro SET_ASIDE file
  ${If} ${FileExists} "$INSTDIR\${file}"
    ClearErrors
    Rename "$INSTDIR\${file}" "$INSTDIR\${file}.$AsideNumber.old"
    ${If} ${Errors}
      Abort "OwnMCP could not replace $INSTDIR\${file} because a program still uses it."
    ${EndIf}
  ${EndIf}
!macroend

!macro PUT_BACK file
  ${If} ${FileExists} "$INSTDIR\${file}.$AsideNumber.old"
    Rename "$INSTDIR\${file}" "$INSTDIR\${file}.new.$AsideNumber.old"
    Rename "$INSTDIR\${file}.$AsideNumber.old" "$INSTDIR\${file}"
  ${EndIf}
!macroend

!macro END_PROGRAMS programs
  InitPluginsDir
  FileOpen $R9 "$PLUGINSDIR\end-programs.ps1" w
  FileWrite $R9 `$$programs = $$args$\r$\n`
  FileWrite $R9 `$$user = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value$\r$\n`
  FileWrite $R9 `$$installed = Get-CimInstance Win32_Process -Filter "Name LIKE 'ownmcp%'" | Where-Object { $$programs -contains $$_.ExecutablePath -and (Invoke-CimMethod -InputObject $$_ -MethodName GetOwnerSid).Sid -eq $$user }$\r$\n`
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
  nsExec::Exec `"$R8" -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "$PLUGINSDIR\end-programs.ps1" ${programs}`
  Pop $R9
!macroend

!macro REMOVE_OLD_FILES
  FindFirst $R8 $R9 "$INSTDIR\*.old"
  ${DoUntil} $R9 == ""
    Delete "$INSTDIR\$R9"
    FindNext $R8 $R9
  ${Loop}
  FindClose $R8
!macroend

Var AsideNumber

Function .onInstFailed
  ${If} $AsideNumber != ""
    !insertmacro EACH_REPLACED_FILE PUT_BACK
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
  !insertmacro CheckIfAppIsRunning "$INSTDIR\${MAINBINARYNAME}.exe" "${PRODUCTNAME}"
  !insertmacro REMOVE_OLD_FILES
  StrCpy $AsideNumber 1
  ${While} ${FileExists} "$INSTDIR\*.$AsideNumber.old"
    IntOp $AsideNumber $AsideNumber + 1
  ${EndWhile}
  !insertmacro EACH_REPLACED_FILE SET_ASIDE
  !insertmacro END_PROGRAMS `"$INSTDIR\ownmcp-desktop.exe" "$INSTDIR\ownmcp-engine.exe" "$INSTDIR\ownmcp-desktop.exe.$AsideNumber.old" "$INSTDIR\ownmcp-engine.exe.$AsideNumber.old"`
!macroend

!macro NSIS_HOOK_POSTINSTALL
  StrCpy $AsideNumber ""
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
  FindFirst $R8 $R9 "$INSTDIR\*.old"
  ${DoUntil} $R9 == ""
    WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\RunOnce" "${PRODUCTNAME} $R9" `rundll32.exe advpack.dll,DelNodeRunDLL32 "$INSTDIR\$R9"`
    FindNext $R8 $R9
  ${Loop}
  FindClose $R8
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  ${If} $UpdateMode <> 1
    !insertmacro CheckIfAppIsRunning "$INSTDIR\${MAINBINARYNAME}.exe" "${PRODUCTNAME}"
    !insertmacro END_PROGRAMS `"$INSTDIR\ownmcp-engine.exe"`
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
