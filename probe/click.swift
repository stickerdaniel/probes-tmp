import CoreGraphics
import Foundation

let words = CommandLine.arguments
let at = CGPoint(x: Double(words[1])!, y: Double(words[2])!)
for kind in [CGEventType.mouseMoved, .leftMouseDown, .leftMouseUp] {
  CGEvent(mouseEventSource: nil, mouseType: kind, mouseCursorPosition: at, mouseButton: .left)?.post(tap: .cghidEventTap)
  usleep(150_000)
}
