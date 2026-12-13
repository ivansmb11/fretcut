import AppKit

let image = NSImage(contentsOf: URL(fileURLWithPath: "icon.svg"))!
let rep = NSBitmapImageRep(
  bitmapDataPlanes: nil, pixelsWide: 1024, pixelsHigh: 1024,
  bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true,
  isPlanar: false, colorSpaceName: .deviceRGB,
  bytesPerRow: 0, bitsPerPixel: 0)!
NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
let tile = NSBezierPath(
  roundedRect: NSRect(x: 96, y: 96, width: 832, height: 832),
  xRadius: 186, yRadius: 186)
NSGradient(starting: NSColor(white: 0.075, alpha: 1), ending: NSColor(white: 0.205, alpha: 1))!
  .draw(in: tile, angle: 85)
NSColor(white: 1, alpha: 0.14).setStroke()
tile.lineWidth = 4
tile.stroke()
image.draw(in: NSRect(x: 195, y: 180, width: 634, height: 634))
NSGraphicsContext.current = nil
try rep.representation(using: .png, properties: [:])!.write(
  to: URL(fileURLWithPath: CommandLine.arguments[1]))
