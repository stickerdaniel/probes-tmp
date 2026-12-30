import pathlib, sys
root = pathlib.Path("src-tauri")
FAULTS = {
    "page-over-an-older-version": ("windows/installer.nsi", "Page custom PageReinstallUnlessOlder PageLeaveReinstall", "Page custom PageReinstall PageLeaveReinstall"),
    "no-page-over-the-same-version": ("windows/installer.nsi", "${IfThen} $VersionCompareResult = 1 ${|} Abort ${|}", "${IfThen} $VersionCompareResult >= 0 ${|} Abort ${|}"),
    "older-over-newer": ("tauri.release.json", '"allowDowngrades": false', '"allowDowngrades": true'),
}
name, old, new = FAULTS[sys.argv[1]]
file = root / name
text = file.read_text()
assert text.count(old) == 1
file.write_text(text.replace(old, new))
