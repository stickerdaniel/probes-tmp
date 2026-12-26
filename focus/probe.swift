import ApplicationServices
import Cocoa
import WebKit

setbuf(stdout, nil)
let args = CommandLine.arguments

final class Host: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKScriptMessageHandler {
  var window: NSWindow!
  var web: WKWebView!
  func applicationDidFinishLaunching(_ notification: Notification) {
    let settings = WKWebViewConfiguration()
    settings.userContentController.add(self, name: "say")
    for file in [args[3], args[4]] {
      settings.userContentController.addUserScript(WKUserScript(source: try! String(contentsOfFile: file, encoding: .utf8), injectionTime: .atDocumentStart, forMainFrameOnly: true))
    }
    web = WKWebView(frame: NSRect(x: 0, y: 0, width: 1120, height: 720), configuration: settings)
    web.navigationDelegate = self
    window = NSWindow(contentRect: NSRect(x: 60, y: 60, width: 1120, height: 720), styleMask: [.titled], backing: .buffered, defer: false)
    window.contentView = web
    window.makeKeyAndOrderFront(nil)
    NSApp.activate(ignoringOtherApps: true)
    window.makeFirstResponder(web)
    web.load(URLRequest(url: URL(string: args[2])!))
  }
  func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
    webView.callAsyncJavaScript("return await window.probeSetup()", arguments: [:], in: nil, in: .page) { result in
      switch result {
      case .success(let value): print("READY \(value ?? "")")
      case .failure(let error): print("SETUP FAILED \(error)"); exit(1)
      }
    }
  }
  func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
    print("PAGE \(message.body)")
  }
}

func value(_ element: AXUIElement, _ name: String) -> AnyObject? {
  var held: AnyObject?
  return AXUIElementCopyAttributeValue(element, name as CFString, &held) == .success ? held : nil
}

func find(_ element: AXUIElement, _ name: String, _ depth: Int = 0) -> AXUIElement? {
  if depth > 60 { return nil }
  if (value(element, kAXRoleAttribute) as? String) == "AXButton" {
    let names = [kAXTitleAttribute, kAXDescriptionAttribute].compactMap { value(element, $0) as? String }
    if names.contains(name) { return element }
  }
  for child in (value(element, kAXChildrenAttribute) as? [AXUIElement]) ?? [] {
    if let found = find(child, name, depth + 1) { return found }
  }
  return nil
}

func drive(_ pid: pid_t, _ how: String) {
  print("trusted \(AXIsProcessTrusted())")
  let app = AXUIElementCreateApplication(pid)
  AXUIElementSetAttributeValue(app, "AXEnhancedUserInterface" as CFString, kCFBooleanTrue)
  var found: AXUIElement?
  for _ in 0..<40 {
    found = find(app, "Remove this row")
    if found != nil { break }
    usleep(250_000)
  }
  guard let button = found else { print("NO BUTTON"); exit(1) }
  if how == "focus-press" || how == "focus-return" {
    print("focus \(AXUIElementSetAttributeValue(button, kAXFocusedAttribute as CFString, kCFBooleanTrue).rawValue)")
    usleep(400_000)
  }
  switch how {
  case "press", "focus-press":
    print("press \(AXUIElementPerformAction(button, kAXPressAction as CFString).rawValue)")
  case "focus-return":
    for down in [true, false] { CGEvent(keyboardEventSource: nil, virtualKey: 36, keyDown: down)?.post(tap: .cghidEventTap); usleep(50_000) }
  default:
    var (place, size) = (CGPoint.zero, CGSize.zero)
    AXValueGetValue(value(button, kAXPositionAttribute) as! AXValue, .cgPoint, &place)
    AXValueGetValue(value(button, kAXSizeAttribute) as! AXValue, .cgSize, &size)
    let middle = CGPoint(x: place.x + size.width / 2, y: place.y + size.height / 2)
    print("mouse at \(middle)")
    for kind in [CGEventType.mouseMoved, .leftMouseDown, .leftMouseUp] { CGEvent(mouseEventSource: nil, mouseType: kind, mouseCursorPosition: middle, mouseButton: .left)?.post(tap: .cghidEventTap); usleep(80_000) }
  }
}

if args[1] == "drive" {
  drive(pid_t(args[2])!, args[3])
} else {
  let host = Host()
  NSApplication.shared.setActivationPolicy(.regular)
  NSApplication.shared.delegate = host
  DispatchQueue.main.asyncAfter(deadline: .now() + 45) { print("END"); exit(0) }
  NSApplication.shared.run()
}
