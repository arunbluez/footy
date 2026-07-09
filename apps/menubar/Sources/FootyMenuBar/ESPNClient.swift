import Foundation

// A minimal ESPN scoreboard client — the Swift counterpart of
// packages/core/src/adapters/espn.ts, scoped to the live view. Every field is
// optional and decoded defensively; a shape we can't read yields no match
// rather than a crash.

enum ESPNClientError: Error {
    case rateLimited
    case http(Int)
    case badResponse
}

struct ESPNClient {
    private let session: URLSession
    private let userAgent = "footy-menubar (+https://github.com/arunbluez/footy)"

    init(session: URLSession = .shared) {
        self.session = session
    }

    /// Fetch in-play matches across the given league slugs (one call per league).
    func live(leagues: [String]) async -> [Match] {
        await withTaskGroup(of: [Match].self) { group in
            for slug in leagues {
                guard let espn = Leagues.espn(for: slug) else { continue }
                group.addTask { (try? await self.scoreboard(espn: espn, league: slug)) ?? [] }
            }
            var out: [Match] = []
            for await matches in group { out.append(contentsOf: matches.filter { $0.status.isLive }) }
            return out
        }
    }

    private func scoreboard(espn: String, league: String) async throws -> [Match] {
        let url = URL(string: "https://site.api.espn.com/apis/site/v2/sports/soccer/\(espn)/scoreboard")!
        var req = URLRequest(url: url)
        req.setValue(userAgent, forHTTPHeaderField: "User-Agent")
        req.setValue("application/json", forHTTPHeaderField: "Accept")
        req.timeoutInterval = 8

        let (data, response) = try await session.data(for: req)
        if let http = response as? HTTPURLResponse {
            if http.statusCode == 403 || http.statusCode == 429 { throw ESPNClientError.rateLimited }
            guard (200..<300).contains(http.statusCode) else { throw ESPNClientError.http(http.statusCode) }
        }
        let board = try JSONDecoder().decode(Scoreboard.self, from: data)
        return (board.events ?? []).compactMap { normalize($0, league: league) }
    }

    private func normalize(_ event: RawEvent, league: String) -> Match? {
        guard let comp = event.competitions?.first,
              let competitors = comp.competitors, competitors.count >= 2 else { return nil }

        let homeC = competitors.first { $0.homeAway == "home" } ?? competitors[0]
        let awayC = competitors.first { $0.homeAway == "away" } ?? competitors[1]

        let status = mapStatus(comp.status)
        let minute = clockToMinute(comp.status?.displayClock)

        let home = team(from: homeC)
        let away = team(from: awayC)
        guard let home, let away else { return nil }

        return Match(
            id: "espn:\(event.id ?? UUID().uuidString)",
            league: league,
            status: status,
            minute: status.isLive ? minute : nil,
            home: home,
            away: away,
            round: comp.notes?.first?.headline
        )
    }

    private func team(from c: RawCompetitor) -> TeamScore? {
        guard let name = c.team?.displayName ?? c.team?.name else { return nil }
        let short = c.team?.shortDisplayName ?? c.team?.abbreviation ?? name
        let score = c.score.flatMap { Int($0) }
        return TeamScore(name: name, shortName: short, score: score)
    }

    // Mirrors normalizeStatus() in the TS adapter.
    private func mapStatus(_ status: RawStatus?) -> MatchStatus {
        let name = status?.type?.name?.uppercased() ?? ""
        let detail = status?.type?.detail?.uppercased() ?? ""
        let state = status?.type?.state?.lowercased()
        if name.contains("HALFTIME") || detail.contains("HALFTIME") { return .ht }
        if name.contains("POSTPONED") { return .postponed }
        if name.contains("CANCEL") || name.contains("ABANDON") { return .cancelled }
        switch state {
        case "in": return .live
        case "post": return .ft
        case "pre": return .scheduled
        default: return status?.type?.completed == true ? .ft : .scheduled
        }
    }

    private func clockToMinute(_ clock: String?) -> Int? {
        // ESPN clocks look like "78'" or "45:00" — take the leading run of digits.
        guard let clock else { return nil }
        let digits = String(clock.prefix { $0.isNumber })
        return Int(digits)
    }
}

// MARK: - Raw ESPN JSON (decoded subset)

private struct Scoreboard: Decodable { let events: [RawEvent]? }
private struct RawEvent: Decodable {
    let id: String?
    let competitions: [RawCompetition]?
}
private struct RawCompetition: Decodable {
    let status: RawStatus?
    let competitors: [RawCompetitor]?
    let notes: [RawNote]?
}
private struct RawNote: Decodable { let headline: String? }
private struct RawStatus: Decodable {
    let displayClock: String?
    let type: RawStatusType?
}
private struct RawStatusType: Decodable {
    let state: String?
    let name: String?
    let detail: String?
    let completed: Bool?
}
private struct RawCompetitor: Decodable {
    let homeAway: String?
    let score: String?
    let team: RawTeam?
}
private struct RawTeam: Decodable {
    let displayName: String?
    let name: String?
    let shortDisplayName: String?
    let abbreviation: String?
}
