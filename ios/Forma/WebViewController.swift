import UIKit
import WebKit
import UserNotifications

/// Hosts the Forma web app in a WKWebView and bridges native features:
/// file-backed storage, haptics, keep-awake, rest-timer notifications and sharing backups.
final class WebViewController: UIViewController, WKScriptMessageHandler, WKNavigationDelegate, WKUIDelegate {
    private var webView: WKWebView!
    // The page is loaded with an https base URL so embedded YouTube players receive a Referer header.
    private let baseURL = URL(string: "https://hanyjr.github.io/forma/")!

    private var stateFileURL: URL {
        let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir.appendingPathComponent("forma-state.json")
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

        if let url = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "www"),
           let html = try? String(contentsOf: url, encoding: .utf8) {
            webView.loadHTMLString(html, baseURL: baseURL)
        }
    }

    override var preferredStatusBarStyle: UIStatusBarStyle { .default }

    // MARK: - Bootstrap: hand the saved state to the page before it starts
    private func bootstrapScript() -> String {
        var js = "window.__FORMA_NATIVE__ = true;"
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
                DispatchQueue.global(qos: .utility).async {
                    try? json.data(using: .utf8)?.write(to: url, options: .atomic)
                }
            }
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
            scheduleRestNotification(seconds: seconds, title: title, body: text)
        case "cancelNotify":
            UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: ["forma.rest"])
        case "share":
            let name = body["filename"] as? String ?? "Forma-backup.json"
            let text = body["text"] as? String ?? ""
            shareFile(name: name, text: text)
        default:
            break
        }
    }

    private func scheduleRestNotification(seconds: Double, title: String, body: String) {
        let center = UNUserNotificationCenter.current()
        center.removePendingNotificationRequests(withIdentifiers: ["forma.rest"])
        center.requestAuthorization(options: [.alert, .sound]) { granted, _ in
            guard granted, seconds >= 1 else { return }
            let content = UNMutableNotificationContent()
            content.title = title
            content.body = body
            content.sound = .default
            let trigger = UNTimeIntervalNotificationTrigger(timeInterval: seconds, repeats: false)
            center.add(UNNotificationRequest(identifier: "forma.rest", content: content, trigger: trigger))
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
        if let url = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "www"),
           let html = try? String(contentsOf: url, encoding: .utf8) {
            webView.loadHTMLString(html, baseURL: baseURL)
        }
    }
}
