#!/bin/bash
# makes the harmless stand-in the mail program of this runner and opens it once without Chrome
app="$RUNNER_TEMP/Probe Mail.app"
mkdir -p "$app/Contents/MacOS" && swiftc -O -suppress-warnings "$PROBE_FILES/mail.swift" -o "$app/Contents/MacOS/probe-mail" || exit 1
cat > "$app/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict><key>CFBundleIdentifier</key><string>org.probe.mail</string><key>CFBundleName</key><string>Probe Mail</string><key>CFBundleExecutable</key><string>probe-mail</string><key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleURLTypes</key><array><dict><key>CFBundleURLName</key><string>mail</string><key>CFBundleURLSchemes</key><array><string>mailto</string><string>tel</string><string>ownmcp-probe</string></array></dict></array></dict></plist>
PLIST
codesign -s - --force "$app"
/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -f "$app"
"$PROBE_HAND" default-mail
open mailto:proof@example.invalid; sleep 9
echo "handler without Chrome: $(cat "$PROBE_MAIL_LOG" 2>&1)"
