import CryptoKit
import Foundation
import Observation

/// Over-the-air updates for the training engine (plans, rules, translations). The screens themselves
/// update through AltStore / SideStore. A downloaded engine is checked (SHA-256) and only used if it's
/// newer than the one inside the app and made for this app version.
@MainActor
@Observable
final class Updater {
    static let shared = Updater()
    enum Status: Equatable { case idle, checking, latest, ready(String, String), appUpdate(String), error }
    var status: Status = .idle

    private let manifest = URL(string: "https://hanyjr.github.io/Forma/update/native.json")!
    nonisolated static var dir: URL {
        let d = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("ota", isDirectory: true)
        try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
        return d
    }
    nonisolated static var appVersion: String { Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "0" }

    nonisolated static func compare(_ a: String, _ b: String) -> Int {
        let x = a.split(separator: ".").map { Int($0) ?? 0 }, y = b.split(separator: ".").map { Int($0) ?? 0 }
        for i in 0..<max(x.count, y.count) {
            let p = i < x.count ? x[i] : 0, q = i < y.count ? y[i] : 0
            if p != q { return p < q ? -1 : 1 }
        }
        return 0
    }

    nonisolated static func downloadedMeta() -> [String: Any]? {
        guard let d = try? Data(contentsOf: dir.appendingPathComponent("meta.json")) else { return nil }
        return (try? JSONSerialization.jsonObject(with: d)) as? [String: Any]
    }

    /// Use the downloaded engine only if it is newer than the built-in one and fits this app version.
    nonisolated static func shouldUseDownloadedCore() -> Bool {
        guard let m = downloadedMeta(), let v = m["version"] as? String else { return false }
        let minApp = m["minApp"] as? String ?? "99"
        let bad = UserDefaults.standard.stringArray(forKey: "forma.ota.bad") ?? []
        return compare(v, appVersion) > 0 && compare(appVersion, minApp) >= 0 && !bad.contains(v)
    }

    func check(force: Bool) {
        let last = UserDefaults.standard.double(forKey: "forma.ota.lastCheck")
        if case .checking = status { return }
        if !force && Date().timeIntervalSince1970 - last < 3 * 3600 { return }
        status = .checking
        Task.detached { [manifest] in
            var req = URLRequest(url: manifest, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 20)
            req.setValue("no-cache", forHTTPHeaderField: "Cache-Control")
            guard let (data, _) = try? await URLSession.shared.data(for: req),
                  let m = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
                  let v = m["version"] as? String, let file = m["core"] as? String, let sha = m["sha256"] as? String else {
                await MainActor.run { Updater.shared.status = .error }
                return
            }
            UserDefaults.standard.set(Date().timeIntervalSince1970, forKey: "forma.ota.lastCheck")
            let minApp = m["minApp"] as? String ?? "99"
            let notes = m["notes"] as? String ?? ""
            let current = Updater.shouldUseDownloadedCore() ? ((Updater.downloadedMeta()?["version"] as? String) ?? Updater.appVersion) : Updater.appVersion
            if Updater.compare(v, current) <= 0 {
                await MainActor.run { Updater.shared.status = .latest }
                return
            }
            if Updater.compare(Updater.appVersion, minApp) < 0 {
                await MainActor.run { Updater.shared.status = .appUpdate(v) }
                return
            }
            guard let url = URL(string: file, relativeTo: manifest)?.absoluteURL,
                  let (body, resp) = try? await URLSession.shared.data(from: url), (resp as? HTTPURLResponse)?.statusCode == 200 else {
                await MainActor.run { Updater.shared.status = .error }
                return
            }
            let digest = SHA256.hash(data: body).map { String(format: "%02x", $0) }.joined()
            guard digest == sha.lowercased() else { await MainActor.run { Updater.shared.status = .error }; return }
            do {
                try body.write(to: Updater.dir.appendingPathComponent("core.js"), options: .atomic)
                let meta = try JSONSerialization.data(withJSONObject: ["version": v, "minApp": minApp, "notes": notes])
                try meta.write(to: Updater.dir.appendingPathComponent("meta.json"), options: .atomic)
                await MainActor.run { Updater.shared.status = .ready(v, notes) }
            } catch {
                await MainActor.run { Updater.shared.status = .error }
            }
        }
    }
}
