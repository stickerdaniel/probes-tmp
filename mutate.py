import sys
from pathlib import Path

windows = "crates/sosie-cli/src/update/windows.rs"
MUTATIONS = {
    "no-restore": [(windows, "        Err(_) => rename(&backup, &exe),", "        Err(_) => Ok::<(), io::Error>(()),")],
    "restore-ok": [(windows, '    Err(io::Error::other(format!(\n        "{e}. Could not restore it from {}: {restore}",\n        backup.display()\n    )))\n}', "    Ok(())\n}")],
    "no-repair": [(windows, "))) -NoPath\",", ")))\",")],
    "no-cleanup": [(windows, "    let _ = fs::remove_file(path.with_file_name(BACKUP));\n", "")],
    "no-installer-cleanup": [("site/static/install.ps1", "    try { [IO.File]::Delete((Join-Path $dir '.sosie.old.exe')) } catch {}\n", "")],
    "keep-pin": [(windows, "$env:SOSIE_VERSION = $null; ", "")],
    "keep-url": [(windows, "$env:SOSIE_RELEASES_URL = $null; ", "")],
    "no-quote": [(windows, "        dir.replace('\\'', \"''\")\n", "        dir\n")],
}
for name, old, new in MUTATIONS.get(sys.argv[1], []):
    path = Path(name)
    text = path.read_text()
    assert text.count(old) == 1, (name, old)
    path.write_text(text.replace(old, new))
    print("mutated", name)
