import Foundation
import JavaScriptCore
import UIKit
import os

/// Runs Forma's tested training engine (the same TypeScript logic the old app used) inside JavaScriptCore.
/// No web view, no browser: it's a pure logic engine. All calls run on one serial queue, off the main thread,
/// so the UI never waits on it while scrolling or animating.
final class Core: @unchecked Sendable {
    static let shared = Core()

    private let queue = DispatchQueue(label: "forma.core", qos: .userInitiated)
    private var ctx: JSContext!
    private var api: JSValue!
    private let log = Logger(subsystem: "com.hanyjr.forma", category: "core")
    private var timers: [Int: DispatchWorkItem] = [:]
    private var timerSeq = 0
    /// Called on the main thread after any state change.
    var onChange: (() -> Void)?
    /// Messages the engine sends to the phone (haptics, notifications, …), delivered on the main thread.
    var onMessage: (([String: Any]) -> Void)?

    static var stateURL: URL {
        let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir.appendingPathComponent("forma-state.json")
    }

    private init() {}

    /// Load the engine with the saved state. `stateOverride` is used for demo screenshots.
    func start(stateOverride: String? = nil) {
        queue.sync { self.boot(stateOverride: stateOverride) }
    }

    private func boot(stateOverride: String?) {
        let vm = JSVirtualMachine()
        ctx = JSContext(virtualMachine: vm)
        ctx.exceptionHandler = { [weak self] _, ex in self?.log.error("JS error: \(ex?.toString() ?? "?", privacy: .public)") }
        let g = ctx.globalObject!
        g.setObject(g, forKeyedSubscript: "window" as NSString)
        g.setObject(true, forKeyedSubscript: "__FORMA_NATIVE__" as NSString)
        g.setObject(2, forKeyedSubscript: "__FORMA_SHELL__" as NSString)
        let saved = stateOverride ?? (try? String(contentsOf: Self.stateURL, encoding: .utf8))
        if let saved { g.setObject(saved, forKeyedSubscript: "__FORMA_NATIVE_STATE__" as NSString) }

        // console
        let console = JSValue(newObjectIn: ctx)!
        let logFn: @convention(block) (JSValue) -> Void = { [weak self] v in self?.log.debug("\(v.toString() ?? "", privacy: .public)") }
        console.setObject(logFn, forKeyedSubscript: "log" as NSString)
        console.setObject(logFn, forKeyedSubscript: "warn" as NSString)
        console.setObject(logFn, forKeyedSubscript: "error" as NSString)
        g.setObject(console, forKeyedSubscript: "console" as NSString)

        // localStorage (the real copy of your data is the file on disk; this just satisfies the engine)
        var mem: [String: String] = [:]
        let ls = JSValue(newObjectIn: ctx)!
        let getItem: @convention(block) (String) -> Any = { k in mem[k] as Any? ?? NSNull() }
        let setItem: @convention(block) (String, String) -> Void = { k, v in mem[k] = v }
        ls.setObject(getItem, forKeyedSubscript: "getItem" as NSString)
        ls.setObject(setItem, forKeyedSubscript: "setItem" as NSString)
        g.setObject(ls, forKeyedSubscript: "localStorage" as NSString)

        // timers (the engine debounces saves)
        let setTimeout: @convention(block) (JSValue, Double) -> Int = { [weak self] fn, ms in
            guard let self else { return 0 }
            self.timerSeq += 1
            let id = self.timerSeq
            let item = DispatchWorkItem { [weak self] in
                self?.timers[id] = nil
                fn.call(withArguments: [])
                self?.notifyChange()
            }
            self.timers[id] = item
            self.queue.asyncAfter(deadline: .now() + max(0, ms) / 1000, execute: item)
            return id
        }
        let clearTimeout: @convention(block) (Int) -> Void = { [weak self] id in self?.timers[id]?.cancel(); self?.timers[id] = nil }
        g.setObject(setTimeout, forKeyedSubscript: "setTimeout" as NSString)
        g.setObject(clearTimeout, forKeyedSubscript: "clearTimeout" as NSString)

        // bridge: window.webkit.messageHandlers.forma.postMessage(m)
        let post: @convention(block) (JSValue) -> Void = { [weak self] m in
            guard let self, let dict = m.toDictionary() as? [String: Any], let type = dict["type"] as? String else { return }
            if type == "save", let json = dict["json"] as? String {
                // atomic write on the engine queue: a save always finishes before the next read
                try? json.data(using: .utf8)?.write(to: Self.stateURL, options: .atomic)
                return
            }
            DispatchQueue.main.async { self.onMessage?(dict) }
        }
        let handler = JSValue(newObjectIn: ctx)!
        handler.setObject(post, forKeyedSubscript: "postMessage" as NSString)
        let handlers = JSValue(newObjectIn: ctx)!
        handlers.setObject(handler, forKeyedSubscript: "forma" as NSString)
        let webkit = JSValue(newObjectIn: ctx)!
        webkit.setObject(handlers, forKeyedSubscript: "messageHandlers" as NSString)
        g.setObject(webkit, forKeyedSubscript: "webkit" as NSString)

        guard let url = Self.coreURL(), let src = try? String(contentsOf: url, encoding: .utf8) else {
            log.fault("core.js missing"); return
        }
        ctx.evaluateScript(src, withSourceURL: url)
        api = g.objectForKeyedSubscript("FormaCore")
        api.invokeMethod("boot", withArguments: [])
    }

    /// The bundled engine, or a newer one downloaded by the updater.
    static func coreURL() -> URL? {
        let ota = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("ota/core.js")
        if Updater.shouldUseDownloadedCore(), FileManager.default.fileExists(atPath: ota.path) { return ota }
        return Bundle.main.url(forResource: "core", withExtension: "js")
    }

    private func notifyChange() { DispatchQueue.main.async { self.onChange?() } }

    // MARK: - Calls

    /// Screen data. Runs on the engine queue; decode on the caller's side.
    func vm<T: Decodable>(_ name: String, _ args: String = "[]", as: T.Type = T.self) async -> T? {
        await withCheckedContinuation { cont in
            queue.async {
                guard let s = self.api?.invokeMethod("vm", withArguments: [name, args])?.toString(), let d = s.data(using: .utf8) else { cont.resume(returning: nil); return }
                do { cont.resume(returning: try JSONDecoder().decode(T.self, from: d)) } catch {
                    self.log.error("decode \(name, privacy: .public): \(String(describing: error), privacy: .public)")
                    cont.resume(returning: nil)
                }
            }
        }
    }

    /// Synchronous variant for tiny lookups (never call for big screens from the main thread).
    func vmSync<T: Decodable>(_ name: String, _ args: String = "[]", as: T.Type = T.self) -> T? {
        queue.sync {
            guard let s = api?.invokeMethod("vm", withArguments: [name, args])?.toString(), let d = s.data(using: .utf8) else { return nil }
            return try? JSONDecoder().decode(T.self, from: d)
        }
    }

    /// Perform an action (start workout, log a set…). Returns the action's JSON result.
    @discardableResult
    func act(_ name: String, _ args: String = "[]") async -> String? {
        await withCheckedContinuation { cont in
            queue.async {
                let r = self.api?.invokeMethod("act", withArguments: [name, args])?.toString()
                cont.resume(returning: r)
                self.notifyChange()
            }
        }
    }

    func ask(_ q: String) async -> String? {
        await withCheckedContinuation { cont in
            queue.async {
                let r = self.api?.invokeMethod("ask", withArguments: [q])?.toString()
                cont.resume(returning: r)
                self.notifyChange()
            }
        }
    }

    /// Coach with optional AI hand-off (see web/src/core/coachBridge.ts).
    func coachAsk(_ q: String, ai: Bool) async -> String? {
        await withCheckedContinuation { cont in
            queue.async {
                let r = self.api?.invokeMethod("coachAsk", withArguments: [q, ai])?.toString()
                cont.resume(returning: r)
                self.notifyChange()
            }
        }
    }

    func string(_ method: String) -> String? { queue.sync { api?.invokeMethod(method, withArguments: [])?.toString() } }
    func flush() { queue.sync { _ = api?.invokeMethod("flush", withArguments: []) } }
    func hasProfile() -> Bool { queue.sync { api?.invokeMethod("hasProfile", withArguments: [])?.toBool() ?? false } }
    func rawState() -> String { string("state") ?? "{}" }
}

/// JSON helpers for passing arguments into the engine.
enum Args {
    static func json(_ items: Any...) -> String { list(items) }
    static func list(_ items: [Any]) -> String {
        guard let d = try? JSONSerialization.data(withJSONObject: items, options: [.fragmentsAllowed]) else { return "[]" }
        return String(data: d, encoding: .utf8) ?? "[]"
    }
    static func encode<E: Encodable>(_ e: E) -> Any {
        guard let d = try? JSONEncoder().encode(e), let o = try? JSONSerialization.jsonObject(with: d, options: [.fragmentsAllowed]) else { return NSNull() }
        return o
    }
}
