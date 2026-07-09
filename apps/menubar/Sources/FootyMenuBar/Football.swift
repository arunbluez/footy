import Foundation

// Normalized domain model — the Swift mirror of @footy/core's `Match`. The menu
// bar only needs the live view, so this is a focused subset. Status semantics
// and the league slug map match packages/core exactly, so the two clients agree.

enum MatchStatus: String {
    case scheduled, live, ht, ft, postponed, cancelled
    var isLive: Bool { self == .live || self == .ht }
}

struct TeamScore {
    let name: String
    let shortName: String
    let score: Int?
}

struct Match: Identifiable {
    let id: String
    let league: String
    let status: MatchStatus
    let minute: Int?
    let home: TeamScore
    let away: TeamScore
    let round: String?

    /// e.g. "COL 0–0 SUI".
    var scoreLine: String {
        let h = home.score.map(String.init) ?? "–"
        let a = away.score.map(String.init) ?? "–"
        return "\(home.shortName) \(h)–\(a) \(away.shortName)"
    }

    /// e.g. "78'", "HT", "FT".
    var statusLabel: String {
        switch status {
        case .live: return minute.map { "\($0)'" } ?? "LIVE"
        case .ht: return "HT"
        case .ft: return "FT"
        case .postponed: return "PP"
        case .cancelled: return "CX"
        case .scheduled: return "—"
        }
    }
}

// The league registry, mirroring packages/core/src/leagues.ts. `slug` is the
// short code; `espn` is the verified ESPN scoreboard slug.
struct League {
    let slug: String
    let name: String
    let espn: String
}

enum Leagues {
    static let all: [League] = [
        League(slug: "wc", name: "FIFA World Cup", espn: "fifa.world"),
        League(slug: "epl", name: "Premier League", espn: "eng.1"),
        League(slug: "bl1", name: "Bundesliga", espn: "ger.1"),
        League(slug: "laliga", name: "La Liga", espn: "esp.1"),
        League(slug: "seriea", name: "Serie A", espn: "ita.1"),
        League(slug: "ligue1", name: "Ligue 1", espn: "fra.1"),
        League(slug: "ucl", name: "Champions League", espn: "uefa.champions"),
        League(slug: "mls", name: "MLS", espn: "usa.1"),
    ]

    static func espn(for slug: String) -> String? {
        all.first { $0.slug == slug }?.espn
    }
}
