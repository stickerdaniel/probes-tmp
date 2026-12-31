import AppKit
import ApplicationServices

func value(_ element: AXUIElement, _ name: String) -> CFTypeRef? {
  var found: CFTypeRef?
  return AXUIElementCopyAttributeValue(element, name as CFString, &found) == .success ? found : nil
}
func text(_ element: AXUIElement) -> String {
  for name in ["AXTitle", "AXDescription", "AXValue"] {
    if let found = value(element, name) as? String, !found.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { return found }
  }
  return ""
}
func inner(_ element: AXUIElement, _ depth: Int) -> String {
  let own = text(element)
  if !own.isEmpty || depth == 0 { return own }
  return ((value(element, "AXChildren") as? [AXUIElement]) ?? []).map { inner($0, depth - 1) }.joined()
}
func box(_ element: AXUIElement) -> CGRect {
  var point = CGPoint.zero, size = CGSize.zero
  if let found = value(element, "AXPosition") { AXValueGetValue(found as! AXValue, .cgPoint, &point) }
  if let found = value(element, "AXSize") { AXValueGetValue(found as! AXValue, .cgSize, &size) }
  return CGRect(origin: point, size: size)
}
let words = CommandLine.arguments
guard AXIsProcessTrusted() else { print("no accessibility access"); exit(3) }
let apps = NSWorkspace.shared.runningApplications.filter { $0.bundleIdentifier == "dev.ownmcp.desktop" }
guard let app = apps.first else { print("no OwnMCP runs"); exit(4) }
let root = AXUIElementCreateApplication(app.processIdentifier)
let windows = (value(root, "AXWindows") as? [AXUIElement]) ?? []
if words[1] == "picture" {
  let list = CGWindowListCopyWindowInfo([.optionOnScreenOnly], kCGNullWindowID) as? [[String: Any]] ?? []
  let id = list.first { ($0["kCGWindowOwnerPID"] as? Int32) == app.processIdentifier && (($0["kCGWindowBounds"] as? [String: Double])?["Width"] ?? 0) > 200 }?["kCGWindowNumber"] as? Int
  let take = Process()
  take.executableURL = URL(fileURLWithPath: "/usr/sbin/screencapture")
  take.arguments = (id.map { ["-x", "-o", "-l\($0)"] } ?? ["-x"]) + [words[2]]
  try take.run(); take.waitUntilExit(); exit(take.terminationStatus)
}
var count = 0
func walk(_ element: AXUIElement, _ depth: Int) {
  count += 1
  if depth > 60 || count > 8000 { return }
  let role = value(element, "AXRole") as? String ?? ""
  let own = (role == "AXButton" || role == "AXLink") ? inner(element, 3) : text(element)
  let place = box(element)
  if !own.isEmpty {
    let row: [String: Any] = ["role": role, "text": own, "box": [place.minX, place.minY, place.width, place.height].map { Int($0) }]
    let line = String(data: try! JSONSerialization.data(withJSONObject: row, options: [.sortedKeys, .withoutEscapingSlashes]), encoding: .utf8)!
    if words[1] == "read" { print(line) }
    else if (role == "AXButton" || role == "AXLink") && own == words[2] {
      let done = AXUIElementPerformAction(element, kAXPressAction as CFString)
      print("pressed \(line) \(done.rawValue)"); exit(done == .success ? 0 : 5)
    }
  }
  for child in (value(element, "AXChildren") as? [AXUIElement]) ?? [] { walk(child, depth + 1) }
}
for window in windows { walk(window, 0) }
if words[1] == "press" { print("no button \(words[2])"); exit(6) }
