// swift-tools-version:5.9
import PackageDescription

// A tiny, dependency-free native macOS menu bar app for live football scores.
// No Node, no webview — just AppKit + URLSession. Build/run on macOS:
//   swift run          # launches the menu bar item (dev)
//   swift build -c release
// See README.md for packaging into a signed, notarized .app.
let package = Package(
    name: "FootyMenuBar",
    platforms: [.macOS(.v13)],
    targets: [
        .executableTarget(
            name: "FootyMenuBar",
            path: "Sources/FootyMenuBar"
        )
    ]
)
