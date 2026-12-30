import AppKit
import CoreGraphics

setvbuf(stdout, nil, _IOLBF, 0)
let words = CommandLine.arguments
let numbers = words.dropFirst(2).map { Double($0) ?? 0 }
let codes: [CGKeyCode] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]

func shown() -> [[String: Any]] {
  let list = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] ?? []
  return list.compactMap { window in
    guard window[kCGWindowLayer as String] as? Int == 0, let bounds = window[kCGWindowBounds as String] as? [String: Double], let width = bounds["Width"], let height = bounds["Height"], width >= 50, height >= 50 else { return nil }
    return ["number": window[kCGWindowNumber as String] as? Int ?? 0, "owner": window[kCGWindowOwnerPID as String] as? Int ?? 0, "title": window[kCGWindowOwnerName as String] as? String ?? "", "width": Int(width), "height": Int(height)]
  }
}

class Keys: NSView {
  override var acceptsFirstResponder: Bool { true }
  override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
  override func keyDown(with event: NSEvent) { print("k") }
}

switch words[1] {
case "default-mail": for scheme in ["mailto", "tel", "ownmcp-probe"] { print("default program set:", scheme, LSSetDefaultHandlerForURLScheme(scheme as CFString, "org.probe.mail" as CFString)) }
case "trusted": print(AXIsProcessTrusted(), CGPreflightPostEventAccess())
case "type":
  for index in 0..<Int(numbers[0]) {
    for down in [true, false] {
      let event = CGEvent(keyboardEventSource: nil, virtualKey: codes[index % codes.count], keyDown: down)
      event?.flags = []
      event?.post(tap: .cghidEventTap)
    }
    usleep(UInt32(numbers[1] * 1000))
  }
  usleep(30_000)
case "click":
  let at = CGPoint(x: numbers[0], y: numbers[1])
  for kind in [CGEventType.mouseMoved, .leftMouseDown, .leftMouseUp] {
    CGEvent(mouseEventSource: nil, mouseType: kind, mouseCursorPosition: at, mouseButton: .left)?.post(tap: .cghidEventTap)
    usleep(60_000)
  }
case "windows": print(String(data: try! JSONSerialization.data(withJSONObject: shown()), encoding: .utf8)!)
case "everything":
  let all = CGWindowListCopyWindowInfo([.optionAll], kCGNullWindowID) as? [[String: Any]] ?? []
  let listed: [[String: Any]] = all.compactMap { window in
    let layer = window[kCGWindowLayer as String] as? Int ?? 0
    let owner = window[kCGWindowOwnerPID as String] as? Int ?? 0
    let onScreen = window[kCGWindowIsOnscreen as String] as? Bool ?? false
    guard onScreen || owner == Int(numbers[0]), let bounds = window[kCGWindowBounds as String] as? [String: Double] else { return nil }
    return ["number": window[kCGWindowNumber as String] as? Int ?? 0, "owner": owner, "title": window[kCGWindowOwnerName as String] as? String ?? "", "width": Int(bounds["Width"] ?? 0), "height": Int(bounds["Height"] ?? 0), "where": "layer \(layer), \(onScreen ? "on screen" : "off screen")"]
  }
  print(String(data: try! JSONSerialization.data(withJSONObject: listed), encoding: .utf8)!)
case "watch":
  _ = NSApplication.shared
  var last = ""
  while true {
    RunLoop.current.run(until: Date(timeIntervalSinceNow: 0.008))
    let front = NSWorkspace.shared.frontmostApplication
    let top = shown().first
    let id = "\(front?.processIdentifier ?? 0):\(top?["number"] ?? 0)"
    if id != last {
      last = id
      print(Int(Date().timeIntervalSince1970 * 1000), id, "app=\(front?.localizedName ?? "none")", "top=\(top?["title"] ?? "none") pid=\(top?["owner"] ?? 0)")
    }
  }
case "app":
  let app = NSApplication.shared
  app.setActivationPolicy(.regular)
  let screen = NSScreen.main!.frame
  let window = NSWindow(contentRect: NSRect(x: numbers[0], y: Double(screen.height) - numbers[1] - numbers[3], width: numbers[2], height: numbers[3]), styleMask: [.titled], backing: .buffered, defer: false)
  window.title = "OTHER PROGRAM"
  let view = Keys()
  window.contentView = view
  window.makeKeyAndOrderFront(nil)
  window.makeFirstResponder(view)
  app.activate(ignoringOtherApps: true)
  app.run()
default: exit(2)
}
