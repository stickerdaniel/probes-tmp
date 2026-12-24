import Cocoa
import WebKit

final class Driver: NSObject, NSApplicationDelegate {
  var window: NSWindow!
  var view: WKWebView!
  var watch: NSKeyValueObservation?

  func end(_ text: String) {
    print("WKWebView \(ProcessInfo.processInfo.operatingSystemVersionString) \(text)")
    exit(0)
  }

  func applicationDidFinishLaunching(_ notification: Notification) {
    let configuration = WKWebViewConfiguration()
    for path in CommandLine.arguments.dropFirst(2) {
      let source = try! String(contentsOfFile: path, encoding: .utf8)
      configuration.userContentController.addUserScript(WKUserScript(source: source, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    }
    let frame = NSRect(x: 0, y: 0, width: 1120, height: 720)
    view = WKWebView(frame: frame, configuration: configuration)
    window = NSWindow(contentRect: frame, styleMask: [.titled], backing: .buffered, defer: false)
    window.contentView = view
    window.level = .floating
    window.makeKeyAndOrderFront(nil)
    NSApp.activate(ignoringOtherApps: true)
    watch = view.observe(\.title) { [weak self] view, _ in
      if let title = view.title, title.hasPrefix("STEPS ") { self?.end(title) }
    }
    view.load(URLRequest(url: URL(string: CommandLine.arguments[1])!))
    DispatchQueue.main.asyncAfter(deadline: .now() + 300) { [weak self] in
      self?.end("no answer after 300 s, title \(self?.view.title ?? "none")")
    }
  }
}

let driver = Driver()
NSApplication.shared.setActivationPolicy(.regular)
NSApplication.shared.delegate = driver
NSApplication.shared.run()
