import pathlib, sys
root = pathlib.Path("src-tauri")
FAULTS = {
    "page-over-an-older-version": ("windows/installer.nsi", "Page custom PageReinstallUnlessOlder PageLeaveReinstall", "Page custom PageReinstall PageLeaveReinstall"),
    "no-page-over-the-same-version": ("windows/installer.nsi", "${IfThen} $VersionCompareResult = 1 ${|} Abort ${|}", "${IfThen} $VersionCompareResult >= 0 ${|} Abort ${|}"),
    "refused-in-silence-alone": ("windows/installer.nsi", "    ${If} $VersionCompareResult = -1\n      ${If} ${Silent}", "    ${If} $VersionCompareResult = -1\n    ${AndIf} ${Silent}\n      ${If} ${Silent}"),
    "refused-at-the-first-installation": ("windows/installer.nsi", "    ${If} $VersionCompareResult = -1\n      ${If} ${Silent}", "    ${If} $ExistingVersion == \"\"\n    ${AndIfNot} ${Silent}\n      Abort\n    ${EndIf}\n    ${If} $VersionCompareResult = -1\n      ${If} ${Silent}"),
    "engine-kept": ("windows/hooks.nsh", 'END_PROGRAMS "ownmcp-desktop|ownmcp-engine"\n  StrCpy', 'END_PROGRAMS "ownmcp-desktop"\n  StrCpy'),
    "command-one-longer": ("windows/hooks.nsh", '& if exist ownmcp-desktop.exe start .\\ownmcp-desktop.exe --background`', '&  if exist ownmcp-desktop.exe start .\\ownmcp-desktop.exe --background`'),
    "path-before-the-reason": ("windows/hooks.nsh", "This folder name is too long. Choose a shorter one: $INSTDIR", "$INSTDIR: This folder name is too long. Choose a shorter one."),
    "folder-one-longer": ("windows/hooks.nsh", "LONGEST_COMMAND_AT_LOGON 260", "LONGEST_COMMAND_AT_LOGON 261"),
    "older-over-newer": ("tauri.release.json", '"allowDowngrades": false', '"allowDowngrades": true'),
}
name, old, new = FAULTS[sys.argv[1]]
file = root / name
text = file.read_text()
assert text.count(old) == 1
file.write_text(text.replace(old, new))
