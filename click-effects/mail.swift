import AppKit

let log = "/tmp/ownmcp-probe-mail.log"
func note(_ text: String, _ file: String) {
  if !FileManager.default.fileExists(atPath: file) { FileManager.default.createFile(atPath: file, contents: nil) }
  let handle = FileHandle(forWritingAtPath: file)!
  handle.seekToEndOfFile()
  handle.write((text + "\n").data(using: .utf8)!)
  handle.closeFile()
}
class Keys: NSView {
  override var acceptsFirstResponder: Bool { true }
  override func keyDown(with event: NSEvent) { note("k", log + ".keys") }
}
class Mail: NSObject, NSApplicationDelegate {
  var window: NSWindow?
  func application(_ application: NSApplication, open urls: [URL]) {
    note("opened \(urls.map { $0.absoluteString })", log)
    let shown = NSWindow(contentRect: NSRect(x: 560, y: 300, width: 400, height: 300), styleMask: [.titled], backing: .buffered, defer: false)
    shown.title = "MAIL HANDLER"
    shown.contentView = Keys()
    shown.makeKeyAndOrderFront(nil)
    shown.makeFirstResponder(shown.contentView)
    window = shown
    DispatchQueue.main.asyncAfter(deadline: .now() + 6) { exit(0) }
  }
}
let delegate = Mail()
NSApplication.shared.delegate = delegate
NSApplication.shared.run()
