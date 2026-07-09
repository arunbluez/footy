import Foundation

// Reads the SAME config file the CLI writes (~/.footy/config.toml, honoring
// XDG_CONFIG_HOME), so the menu bar and `footy` share your default leagues and
// follows. This is a deliberately tiny, best-effort reader for just the two
// array keys we need — not a full TOML parser. Anything unreadable falls back
// to sensible defaults.

struct FootyConfig {
    var defaultLeagues: [String]
    var follows: [String]

    static let fallback = FootyConfig(defaultLeagues: ["wc", "epl", "ucl"], follows: [])

    static func load() -> FootyConfig {
        guard let text = try? String(contentsOf: configURL(), encoding: .utf8) else {
            return .fallback
        }
        let leagues = arrayValue(for: "default_leagues", in: text) ?? fallback.defaultLeagues
        let follows = arrayValue(for: "follows", in: text) ?? []
        return FootyConfig(
            defaultLeagues: leagues.isEmpty ? fallback.defaultLeagues : leagues,
            follows: follows
        )
    }

    private static func configURL() -> URL {
        let env = ProcessInfo.processInfo.environment
        let base: URL
        if let xdg = env["XDG_CONFIG_HOME"], !xdg.isEmpty {
            base = URL(fileURLWithPath: xdg).appendingPathComponent("footy")
        } else {
            base = FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent(".footy")
        }
        return base.appendingPathComponent("config.toml")
    }

    // Extract `key = ["a", "b"]` from a TOML line. Good enough for our two keys.
    private static func arrayValue(for key: String, in text: String) -> [String]? {
        for line in text.split(separator: "\n") {
            let trimmed = line.trimmingCharacters(in: .whitespaces)
            guard trimmed.hasPrefix("\(key) ") || trimmed.hasPrefix("\(key)=") else { continue }
            guard let open = trimmed.firstIndex(of: "["),
                  let close = trimmed.lastIndex(of: "]") else { return nil }
            let inner = trimmed[trimmed.index(after: open)..<close]
            let items = inner.split(separator: ",").map {
                $0.trimmingCharacters(in: CharacterSet(charactersIn: " \"'"))
            }
            return items.filter { !$0.isEmpty }
        }
        return nil
    }
}
