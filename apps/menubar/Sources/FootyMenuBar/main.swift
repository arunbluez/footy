import AppKit
import UserNotifications

// Entry point. A menu bar "accessory" app: no dock icon, just an NSStatusItem.
// Polls ESPN for live scores on a timer, renders them into the menu, updates the
// menu bar title with the top match, and posts a notification when a followed
// team scores.

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.accessory) // menu bar agent, no Dock icon
app.run()

final class AppDelegate: NSObject, NSApplicationDelegate {
    private var statusItem: NSStatusItem!
    private let client = ESPNClient()
    private var timer: Timer?

    /// Poll interval. 60s default; never below the 30s etiquette floor.
    private let refreshInterval: TimeInterval = 60

    private var config = FootyConfig.load()
    private var matches: [Match] = []
    /// Last seen "home-away" score per match id, for goal detection.
    private var lastScores: [String: String] = [:]

    func applicationDidFinishLaunching(_ notification: Notification) {
        statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        statusItem.button?.title = "⚽ …"

        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { _, _ in }

        rebuildMenu()
        refresh()
        timer = Timer.scheduledTimer(withTimeInterval: refreshInterval, repeats: true) { [weak self] _ in
            self?.refresh()
        }
    }

    // MARK: - Data

    private func refresh() {
        config = FootyConfig.load() // pick up CLI changes to follows/leagues
        Task { [weak self] in
            guard let self else { return }
            let fresh = await client.live(leagues: config.defaultLeagues)
            await MainActor.run { self.apply(fresh) }
        }
    }

    @MainActor
    private func apply(_ fresh: [Match]) {
        detectGoals(previous: matches, current: fresh)
        matches = fresh.sorted { ($0.minute ?? 0) > ($1.minute ?? 0) }
        updateTitle()
        rebuildMenu()
    }

    // MARK: - Menu bar title

    private func updateTitle() {
        guard let top = matches.first else {
            statusItem.button?.title = "⚽ —"
            return
        }
        statusItem.button?.title = "\(top.scoreLine) \(top.statusLabel)"
    }

    // MARK: - Menu

    private func rebuildMenu() {
        let menu = NSMenu()

        if matches.isEmpty {
            let item = NSMenuItem(title: "No matches in play", action: nil, keyEquivalent: "")
            item.isEnabled = false
            menu.addItem(item)
        } else {
            for m in matches {
                let title = "\(m.statusLabel.padding(toLength: 5, withPad: " ", startingAt: 0))  \(m.scoreLine)"
                let item = NSMenuItem(title: title, action: #selector(openESPN), keyEquivalent: "")
                item.target = self
                if let round = m.round {
                    item.toolTip = round
                }
                menu.addItem(item)
            }
        }

        menu.addItem(.separator())
        let refreshItem = NSMenuItem(title: "Refresh now", action: #selector(refreshNow), keyEquivalent: "r")
        refreshItem.target = self
        menu.addItem(refreshItem)

        let openItem = NSMenuItem(title: "Open ESPN scores", action: #selector(openESPN), keyEquivalent: "o")
        openItem.target = self
        menu.addItem(openItem)

        menu.addItem(.separator())
        let quitItem = NSMenuItem(title: "Quit footy", action: #selector(quit), keyEquivalent: "q")
        quitItem.target = self
        menu.addItem(quitItem)

        statusItem.menu = menu
    }

    @objc private func refreshNow() { refresh() }

    @objc private func openESPN() {
        if let url = URL(string: "https://www.espn.com/soccer/scoreboard") {
            NSWorkspace.shared.open(url)
        }
    }

    @objc private func quit() { NSApplication.shared.terminate(nil) }

    // MARK: - Goal notifications

    private func detectGoals(previous: [Match], current: [Match]) {
        let followed = Set(config.follows.map { $0.lowercased() })
        for m in current {
            let key = "\(m.home.score ?? 0)-\(m.away.score ?? 0)"
            defer { lastScores[m.id] = key }
            guard let prev = lastScores[m.id], prev != key else { continue }

            // Only notify for followed teams/leagues (or always, if none followed).
            let names = [m.home.name, m.away.name, m.home.shortName, m.away.shortName, m.league]
                .map { $0.lowercased() }
            let isFollowed = followed.isEmpty || followed.contains { f in names.contains { $0.contains(f) } }
            guard isFollowed else { continue }

            notifyGoal(m)
        }
    }

    private func notifyGoal(_ m: Match) {
        let content = UNMutableNotificationContent()
        content.title = "⚽ Goal!"
        content.body = "\(m.scoreLine)  \(m.statusLabel)"
        content.sound = .default
        let request = UNNotificationRequest(identifier: "\(m.id)-\(UUID().uuidString)", content: content, trigger: nil)
        UNUserNotificationCenter.current().add(request)
    }
}
