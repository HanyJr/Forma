import UIKit
import WebKit
import UserNotifications
import CryptoKit

/// Hosts the Forma web app in a WKWebView and bridges native features:
/// file-backed storage, haptics, keep-awake, rest-timer notifications and sharing backups.
final class WebViewController: UIViewController, WKScriptMessageHandler, WKNavigationDelegate, WKUIDelegate {
    private var webView: WKWebView!
    // The page is loaded with an https base URL so embedded YouTube players receive a Referer header.
    private let baseURL = URL(string: "https://hanyjr.github.io/forma/")!

    // MARK: Auto-update (web layer)
    /// Version of the native bridge. A web bundle that needs a newer shell is never installed over the air.
    static let shellVersion = 2
    private let manifestURL = URL(string: "https://hanyjr.github.io/Forma/update/manifest.json")!
    private var otaDir: URL {
        let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("ota", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }
    private var bundledVersion: String { Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "0" }
    private var runningVersion = "0"
    private var runningFromOTA = false
    private var readyReceived = false
    private var checking = false
    private var loadGen = 0
    /// Serial queue so a save always finishes before the next read (e.g. when restarting into an update).
    private let ioQueue = DispatchQueue(label: "forma.io", qos: .utility)

    private var stateFileURL: URL {
        let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir.appendingPathComponent("forma-state.json")
    }

    /// Progress photos: Documents/Photos (visible in the Files app under "Forma").
    private var photosDir: URL {
        let dir = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("Photos", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }

    /// Only plain names like "abc123_f" — never a path.
    private func photoURL(_ name: String?) -> URL? {
        guard let name = name, name.range(of: "^[A-Za-z0-9_-]{4,48}$", options: .regularExpression) != nil else { return nil }
        return photosDir.appendingPathComponent(name + ".jpg")
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor.black

        let contentController = WKUserContentController()
        contentController.add(self, name: "forma")
        contentController.addUserScript(WKUserScript(source: bootstrapScript(), injectionTime: .atDocumentStart, forMainFrameOnly: true))

        let config = WKWebViewConfiguration()
        config.userContentController = contentController
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.websiteDataStore = WKWebsiteDataStore.default()

        webView = WKWebView(frame: view.bounds, configuration: config)
        webView.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        webView.isOpaque = false
        webView.backgroundColor = UIColor.black
        webView.scrollView.backgroundColor = UIColor.black
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.scrollView.bounces = false
        webView.allowsBackForwardNavigationGestures = false
        webView.navigationDelegate = self
        webView.uiDelegate = self
        view.addSubview(webView)

        loadBestBundle()
        NotificationCenter.default.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { [weak self] _ in
            self?.checkForUpdate(force: false)
        }
    }

    // MARK: - Choosing and installing app bundles
    /// Load the newest working web bundle: the one inside the app, or a newer one downloaded from the website.
    private func loadBestBundle(forceBundled: Bool = false) {
        readyReceived = false
        loadGen += 1
        let gen = loadGen
        // refresh the start-up script so the page gets the latest saved data
        let ucc = webView.configuration.userContentController
        ucc.removeAllUserScripts()
        ucc.addUserScript(WKUserScript(source: bootstrapScript(), injectionTime: .atDocumentStart, forMainFrameOnly: true))
        let otaHTML = otaDir.appendingPathComponent("index.html")
        if !forceBundled,
           let meta = otaMeta(),
           let v = meta["version"] as? String,
           (meta["minShell"] as? Int ?? 99) <= Self.shellVersion,
           Self.compare(v, bundledVersion) > 0,
           !badVersions().contains(v),
           let html = try? String(contentsOf: otaHTML, encoding: .utf8) {
            runningVersion = v
            runningFromOTA = true
            webView.loadHTMLString(html, baseURL: baseURL)
            // If the downloaded bundle doesn't start properly, go back to the built-in one.
            DispatchQueue.main.asyncAfter(deadline: .now() + 12) { [weak self] in
                guard let self = self, self.loadGen == gen, self.runningFromOTA, !self.readyReceived else { return }
                self.markBad(v)
                self.loadBestBundle(forceBundled: true)
            }
            return
        }
        runningFromOTA = false
        runningVersion = bundledVersion
        if let url = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "www"),
           let html = try? String(contentsOf: url, encoding: .utf8) {
            webView.loadHTMLString(html, baseURL: baseURL)
        }
    }

    private func otaMeta() -> [String: Any]? {
        guard let d = try? Data(contentsOf: otaDir.appendingPathComponent("meta.json")) else { return nil }
        return (try? JSONSerialization.jsonObject(with: d)) as? [String: Any]
    }
    private func badVersions() -> [String] { UserDefaults.standard.stringArray(forKey: "forma.ota.bad") ?? [] }
    private func markBad(_ v: String) { UserDefaults.standard.set(Array(Set(badVersions() + [v])), forKey: "forma.ota.bad") }

    static func compare(_ a: String, _ b: String) -> Int {
        let x = a.split(separator: ".").map { Int($0) ?? 0 }, y = b.split(separator: ".").map { Int($0) ?? 0 }
        for i in 0..<max(x.count, y.count) {
            let p = i < x.count ? x[i] : 0, q = i < y.count ? y[i] : 0
            if p != q { return p < q ? -1 : 1 }
        }
        return 0
    }

    private func js(_ code: String) { DispatchQueue.main.async { self.webView.evaluateJavaScript(code, completionHandler: nil) } }
    private func jsString(_ s: String) -> String {
        let data = (try? JSONSerialization.data(withJSONObject: [s])) ?? Data("[\"\"]".utf8)
        return (String(data: data, encoding: .utf8) ?? "[\"\"]") + "[0]"
    }

    /// Ask the website whether a newer version exists. Web-only updates install silently and apply on the next
    /// launch (or right away if you tap Restart); updates that need a new app build are announced instead.
    private func checkForUpdate(force: Bool) {
        let last = UserDefaults.standard.double(forKey: "forma.ota.lastCheck")
        if checking || (!force && Date().timeIntervalSince1970 - last < 3 * 3600) { return }
        checking = true
        var req = URLRequest(url: manifestURL, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 20)
        req.setValue("no-cache", forHTTPHeaderField: "Cache-Control")
        URLSession.shared.dataTask(with: req) { [weak self] data, _, _ in
            guard let self = self else { return }
            defer { self.checking = false }
            guard let data = data, let m = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
                  let v = m["version"] as? String, let file = m["url"] as? String, let sha = m["sha256"] as? String else {
                if force { self.js("window.__formaUpdateStatus && window.__formaUpdateStatus('error')") }
                return
            }
            UserDefaults.standard.set(Date().timeIntervalSince1970, forKey: "forma.ota.lastCheck")
            let minShell = m["minShell"] as? Int ?? 1
            let notes = m["notes"] as? String ?? ""
            let installed = (self.otaMeta()?["version"] as? String) ?? "0"
            let newest = Self.compare(installed, self.runningVersion) > 0 ? installed : self.runningVersion
            if Self.compare(v, newest) <= 0 || self.badVersions().contains(v) {
                if Self.compare(installed, self.runningVersion) > 0 {
                    self.js("window.__formaUpdateReady && window.__formaUpdateReady(\(self.jsString(installed)), \(self.jsString(notes)))")
                } else if force { self.js("window.__formaUpdateStatus && window.__formaUpdateStatus('latest')") }
                return
            }
            if minShell > Self.shellVersion {
                let ipa = m["ipa"] as? String ?? ""
                self.js("window.__formaAppUpdate && window.__formaAppUpdate(\(self.jsString(v)), \(self.jsString(ipa)))")
                return
            }
            guard let url = URL(string: file, relativeTo: self.manifestURL)?.absoluteURL else { return }
            URLSession.shared.dataTask(with: URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 60)) { body, resp, _ in
                guard let body = body, (resp as? HTTPURLResponse)?.statusCode == 200 else { return }
                let digest = SHA256.hash(data: body).map { String(format: "%02x", $0) }.joined()
                guard digest == sha.lowercased() else { return }
                do {
                    try body.write(to: self.otaDir.appendingPathComponent("index.html"), options: .atomic)
                    let meta = try JSONSerialization.data(withJSONObject: ["version": v, "minShell": minShell, "notes": notes])
                    try meta.write(to: self.otaDir.appendingPathComponent("meta.json"), options: .atomic)
                    self.js("window.__formaUpdateReady && window.__formaUpdateReady(\(self.jsString(v)), \(self.jsString(notes)))")
                } catch { }
            }.resume()
        }.resume()
    }

    override var preferredStatusBarStyle: UIStatusBarStyle { .default }

    // MARK: - Bootstrap: hand the saved state to the page before it starts
    private func bootstrapScript() -> String {
        var js = "window.__FORMA_NATIVE__ = true; window.__FORMA_SHELL__ = \(Self.shellVersion);"
        if let data = try? Data(contentsOf: stateFileURL),
           let json = String(data: data, encoding: .utf8),
           let encoded = try? JSONSerialization.data(withJSONObject: [json]),
           let arrayLiteral = String(data: encoded, encoding: .utf8) {
            js += "window.__FORMA_NATIVE_STATE__ = \(arrayLiteral)[0];"
        }
        return js
    }

    // MARK: - Messages from JavaScript
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any], let type = body["type"] as? String else { return }
        switch type {
        case "save":
            if let json = body["json"] as? String {
                let url = stateFileURL
                ioQueue.async {
                    try? json.data(using: .utf8)?.write(to: url, options: .atomic)
                }
            }
        case "ready":
            readyReceived = true
            DispatchQueue.main.asyncAfter(deadline: .now() + 3) { [weak self] in self?.checkForUpdate(force: false) }
        case "checkUpdate":
            checkForUpdate(force: true)
        case "applyUpdate":
            ioQueue.async { DispatchQueue.main.async { self.loadBestBundle() } }
        case "haptic":
            let style = body["style"] as? String ?? "medium"
            switch style {
            case "success": UINotificationFeedbackGenerator().notificationOccurred(.success)
            case "warning": UINotificationFeedbackGenerator().notificationOccurred(.warning)
            case "light": UIImpactFeedbackGenerator(style: .light).impactOccurred()
            case "heavy": UIImpactFeedbackGenerator(style: .heavy).impactOccurred()
            default: UIImpactFeedbackGenerator(style: .medium).impactOccurred()
            }
        case "theme":
            let dark = (body["dark"] as? Bool) ?? true
            DispatchQueue.main.async {
                self.overrideUserInterfaceStyle = dark ? .dark : .light
                let bg: UIColor = dark ? .black : UIColor(red: 0.957, green: 0.953, blue: 0.945, alpha: 1)
                self.view.backgroundColor = bg
                self.webView.backgroundColor = bg
                self.webView.scrollView.backgroundColor = bg
                self.setNeedsStatusBarAppearanceUpdate()
            }
        case "keepAwake":
            UIApplication.shared.isIdleTimerDisabled = (body["on"] as? Bool) ?? false
        case "notify":
            let seconds = (body["seconds"] as? Double) ?? 90
            let title = body["title"] as? String ?? "Rest over"
            let text = body["body"] as? String ?? ""
            let id = body["id"] as? String ?? "forma.rest"
            scheduleNotification(id: id, seconds: seconds, title: title, body: text)
        case "cancelNotify":
            let id = body["id"] as? String ?? "forma.rest"
            UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: [id])
        case "photoSave":
            if let url = photoURL(body["name"] as? String), let b64 = body["data"] as? String {
                DispatchQueue.global(qos: .utility).async {
                    if let data = Data(base64Encoded: b64) { try? data.write(to: url, options: .atomic) }
                }
            }
        case "photoLoad":
            let req = (body["req"] as? Int) ?? 0
            let url = photoURL(body["name"] as? String)
            DispatchQueue.global(qos: .userInitiated).async {
                var arg = "null"
                if let url = url, let data = try? Data(contentsOf: url) { arg = "'" + data.base64EncodedString() + "'" }
                DispatchQueue.main.async {
                    self.webView.evaluateJavaScript("window.__formaPhotoLoaded && window.__formaPhotoLoaded(\(req), \(arg))", completionHandler: nil)
                }
            }
        case "photoDelete":
            if let url = photoURL(body["name"] as? String) { try? FileManager.default.removeItem(at: url) }
        case "photoDeleteAll":
            try? FileManager.default.removeItem(at: photosDir)
        case "shareImage":
            let raw = (body["filename"] as? String) ?? "Forma-progress.jpg"
            let name = raw.replacingOccurrences(of: "[^A-Za-z0-9 ._-]", with: "", options: .regularExpression)
            if let b64 = body["data"] as? String, let data = Data(base64Encoded: b64) {
                let url = FileManager.default.temporaryDirectory.appendingPathComponent(name.isEmpty ? "Forma-progress.jpg" : name)
                if (try? data.write(to: url, options: .atomic)) != nil {
                    DispatchQueue.main.async {
                        let items: [Any] = [UIImage(contentsOfFile: url.path) ?? url]
                        let vc = UIActivityViewController(activityItems: items, applicationActivities: nil)
                        vc.popoverPresentationController?.sourceView = self.view
                        self.present(vc, animated: true)
                    }
                }
            }
        case "share":
            let name = body["filename"] as? String ?? "Forma-backup.json"
            let text = body["text"] as? String ?? ""
            shareFile(name: name, text: text)
        default:
            break
        }
    }

    private func scheduleNotification(id: String, seconds: Double, title: String, body: String) {
        let center = UNUserNotificationCenter.current()
        center.removePendingNotificationRequests(withIdentifiers: [id])
        center.requestAuthorization(options: [.alert, .sound]) { granted, _ in
            guard granted, seconds >= 1 else { return }
            let content = UNMutableNotificationContent()
            content.title = title
            content.body = body
            content.sound = .default
            let trigger = UNTimeIntervalNotificationTrigger(timeInterval: seconds, repeats: false)
            center.add(UNNotificationRequest(identifier: id, content: content, trigger: trigger))
        }
    }

    private func shareFile(name: String, text: String) {
        let url = FileManager.default.temporaryDirectory.appendingPathComponent(name)
        do { try text.data(using: .utf8)?.write(to: url, options: .atomic) } catch { return }
        DispatchQueue.main.async {
            let vc = UIActivityViewController(activityItems: [url], applicationActivities: nil)
            vc.popoverPresentationController?.sourceView = self.view
            self.present(vc, animated: true)
        }
    }

    // MARK: - Keep everything inside the app (no jumping out to YouTube or Safari)
    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let isMain = navigationAction.targetFrame?.isMainFrame ?? true
        if isMain, navigationAction.navigationType == .linkActivated {
            decisionHandler(.cancel)
            return
        }
        if isMain, let host = navigationAction.request.url?.host, host != baseURL.host, navigationAction.navigationType != .other {
            decisionHandler(.cancel)
            return
        }
        decisionHandler(.allow)
    }

    // Block target=_blank popups (e.g. "Watch on YouTube")
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        return nil
    }

    // Native confirm() / alert() dialogs
    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(false) })
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
        present(alert, animated: true)
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
        present(alert, animated: true)
    }

    // Reload if the web content process is killed in the background
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        loadBestBundle()
    }
}
