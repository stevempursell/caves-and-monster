// Checks a screen recording of the app starting: the launch art must appear, and nothing blank may come between
// it and the title screen. Prints a timeline and saves each frame that changed.
//   swift tools/ios/launch.swift recording.mp4 splash.png out-dir name
import AVFoundation
import AppKit

let args = CommandLine.arguments
let (W, H) = (60, 130)

func pixels(_ image: CGImage) -> [Int] { // aspect fill, like the launch screen
  var data = [UInt8](repeating: 0, count: W * H * 4)
  data.withUnsafeMutableBytes { buf in
    let ctx = CGContext(data: buf.baseAddress, width: W, height: H, bitsPerComponent: 8, bytesPerRow: W * 4,
                        space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
    ctx.interpolationQuality = .high
    let k = max(Double(W) / Double(image.width), Double(H) / Double(image.height))
    let (w, h) = (Double(image.width) * k, Double(image.height) * k)
    ctx.draw(image, in: CGRect(x: (Double(W) - w) / 2, y: (Double(H) - h) / 2, width: w, height: h))
  }
  return stride(from: 0, to: data.count, by: 4).flatMap { [Int(data[$0]), Int(data[$0 + 1]), Int(data[$0 + 2])] }
}
// the top rows hold the clock and battery, the bottom ones the home bar
let area = (12 * W * 3)..<((H - 6) * W * 3)
func difference(_ a: [Int], _ b: [Int]) -> Double { Double(area.reduce(0) { $0 + abs(a[$1] - b[$1]) }) / Double(area.count) }
func lit(_ a: [Int]) -> Double { Double(area.filter { a[$0] > 50 }.count) / Double(area.count) * 100 }

guard let art = NSImage(contentsOfFile: args[2])?.cgImage(forProposedRect: nil, context: nil, hints: nil) else { fatalError("no art") }
let reference = pixels(art)
let blank = [Int](repeating: 8, count: W * H * 3)
let limit = difference(reference, blank) * 0.4 // far closer to the art than an empty screen is

let asset = AVURLAsset(url: URL(fileURLWithPath: args[1]))
let maker = AVAssetImageGenerator(asset: asset)
maker.requestedTimeToleranceBefore = .zero
maker.requestedTimeToleranceAfter = .zero
let length = try await asset.load(.duration).seconds
var last: [Int]?, sawArt = false, shown = 0, holes = 0, t = 0.0
while t < length {
  if let frame = try? await maker.image(at: CMTime(seconds: t, preferredTimescale: 600)).image {
    let p = pixels(frame), d = difference(p, reference), l = lit(p)
    let isArt = d < limit, isBlank = l < 0.5
    if isArt { sawArt = true; shown += 1 }
    if isBlank && sawArt { holes += 1 }
    if last == nil || difference(p, last!) > 1.5 {
      print(String(format: "  %5.2f s  %@  (off the art by %.1f, lit %.1f%%)", t, isArt ? "launch art" : isBlank ? "BLANK" : "other", d, l))
      if let png = NSBitmapImageRep(cgImage: frame).representation(using: .png, properties: [:]) {
        try png.write(to: URL(fileURLWithPath: "\(args[3])/\(args[4])-\(String(format: "%05.2f", t)).png"))
      }
      last = p
    }
  }
  t += 0.05
}
print(String(format: "  launch art on screen about %.2f s, blank after it %.2f s", Double(shown) * 0.05, Double(holes) * 0.05))
if !sawArt { print("FAIL: the launch art never appeared"); exit(1) }
if holes > 1 { print("FAIL: an empty screen follows the launch art"); exit(1) }
