#!/bin/bash
out=$1; : > "$out"
script='ObjC.import("CoreGraphics"); const list = ObjC.castRefToObject($.CGWindowListCopyWindowInfo($.kCGWindowListOptionOnScreenOnly, $.kCGNullWindowID)); let c = 0; for (let i = 0; i < list.count; i++) if (["SecurityAgent", "coreautha"].includes(ObjC.unwrap(list.objectAtIndex(i).objectForKey("kCGWindowOwnerName")))) c++; c'
while sleep 1; do
  seen=$(osascript -l JavaScript -e "$script" 2>&1)
  echo "$(date -u +%H:%M:%S) $seen" >> "$out"
  [ "$seen" = 0 ] || screencapture -x "$out.$(date +%s).png"
done
