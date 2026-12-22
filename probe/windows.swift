import CoreGraphics
import Foundation
for case let window as [String: Any] in CGWindowListCopyWindowInfo([.optionAll], kCGNullWindowID)! as NSArray {
  let bounds = window["kCGWindowBounds"] as? [String: Any] ?? [:]
  print("pid=\(window["kCGWindowOwnerPID"] ?? 0) owner=\(window["kCGWindowOwnerName"] ?? "") name=\(window["kCGWindowName"] ?? "") layer=\(window["kCGWindowLayer"] ?? "") onscreen=\(window["kCGWindowIsOnscreen"] ?? 0) alpha=\(window["kCGWindowAlpha"] ?? "") x=\(bounds["X"] ?? "") y=\(bounds["Y"] ?? "") w=\(bounds["Width"] ?? "") h=\(bounds["Height"] ?? "")")
}
