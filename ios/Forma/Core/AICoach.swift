import Foundation
import Security

/// Optional AI for coach questions the rules can't answer. Uses free OpenRouter models and switches
/// to the next one automatically on limits or errors. The key lives only in this iPhone's Keychain.
/// AI never changes the plan, weights or safety rules — those stay rule-based in the engine.
enum AICoach {
    static var hasKey: Bool { Keychain.get("openrouter") != nil }
    static func setKey(_ k: String?) {
        if let k, !k.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { Keychain.set("openrouter", k.trimmingCharacters(in: .whitespacesAndNewlines)) }
        else { Keychain.delete("openrouter") }
    }
    static var maskedKey: String? {
        guard let k = Keychain.get("openrouter"), k.count > 12 else { return nil }
        return String(k.prefix(8)) + "…" + String(k.suffix(4))
    }

    /// Tried in order; the live free list from OpenRouter is appended so the app keeps working when models change.
    private static let preferred = [
        "deepseek/deepseek-chat-v3-0324:free",
        "meta-llama/llama-3.3-70b-instruct:free",
        "google/gemini-2.0-flash-exp:free",
        "qwen/qwen-2.5-72b-instruct:free",
        "mistralai/mistral-small-3.1-24b-instruct:free",
    ]
    private static var cachedFree: (Date, [String])?

    static func freeModels() async -> [String] {
        if let c = cachedFree, Date().timeIntervalSince(c.0) < 86_400 { return merge(c.1) }
        guard let url = URL(string: "https://openrouter.ai/api/v1/models"),
              let (d, _) = try? await URLSession.shared.data(from: url),
              let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any],
              let arr = o["data"] as? [[String: Any]] else { return preferred }
        let free = arr.compactMap { m -> (String, Int)? in
            guard let id = m["id"] as? String, id.hasSuffix(":free") else { return nil }
            return (id, m["context_length"] as? Int ?? 0)
        }.sorted { $0.1 > $1.1 }.map(\.0)
        cachedFree = (Date(), free)
        return merge(free)
    }
    private static func merge(_ live: [String]) -> [String] {
        let liveSet = Set(live)
        let pref = live.isEmpty ? preferred : preferred.filter { liveSet.contains($0) }
        return Array((pref + live.filter { !pref.contains($0) }).prefix(8))
    }

    enum Failure: Error { case noKey, badKey, allBusy }

    static func answer(question: String, context: String, arabic: Bool) async throws -> String {
        guard let key = Keychain.get("openrouter") else { throw Failure.noKey }
        let system = """
        You are the coach inside Forma, a personal strength-training app. Answer the user's question using the data below and mainstream, evidence-based training and nutrition knowledge (e.g. ACSM, ISSN, Schoenfeld, Helms, Israetel).
        Rules: be short and practical (max ~120 words, plain text, no markdown headers). Never prescribe or change medicine doses. If something sounds medical (pain, chest symptoms, dizziness, injury), tell them to stop and see a doctor. You cannot change their plan — say what to ask the app or a professional instead. If unsure, say so.
        \(arabic ? "Reply in Egyptian Arabic (colloquial), but keep exercise names in English." : "Reply in the language the user wrote in; if it is Arabic, use Egyptian Arabic and keep exercise names in English.")

        User data:
        \(context)
        """
        let models = await freeModels()
        var sawAuthError = false
        for model in models {
            var req = URLRequest(url: URL(string: "https://openrouter.ai/api/v1/chat/completions")!)
            req.httpMethod = "POST"
            req.timeoutInterval = 30
            req.setValue("Bearer \(key)", forHTTPHeaderField: "Authorization")
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
            req.setValue("https://hanyjr.github.io/Forma/", forHTTPHeaderField: "HTTP-Referer")
            req.setValue("Forma", forHTTPHeaderField: "X-Title")
            let body: [String: Any] = ["model": model, "temperature": 0.4, "max_tokens": 500,
                                       "messages": [["role": "system", "content": system], ["role": "user", "content": question]]]
            req.httpBody = try? JSONSerialization.data(withJSONObject: body)
            guard let (d, r) = try? await URLSession.shared.data(for: req), let http = r as? HTTPURLResponse else { continue }
            if http.statusCode == 401 || http.statusCode == 403 { sawAuthError = true; break }
            guard http.statusCode == 200,
                  let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any],
                  let choice = (o["choices"] as? [[String: Any]])?.first,
                  let text = (choice["message"] as? [String: Any])?["content"] as? String,
                  !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { continue } // 429 / 5xx / empty → next model
            return clean(text)
        }
        throw sawAuthError ? Failure.badKey : Failure.allBusy
    }

    /// Strip reasoning blocks and markdown some free models add.
    private static func clean(_ s: String) -> String {
        var t = s.replacingOccurrences(of: #"(?s)<think>.*?</think>"#, with: "", options: .regularExpression)
        t = t.replacingOccurrences(of: #"\*\*(.+?)\*\*"#, with: "$1", options: .regularExpression)
        t = t.replacingOccurrences(of: #"(?m)^#{1,6}\s*"#, with: "", options: .regularExpression)
        return t.trimmingCharacters(in: .whitespacesAndNewlines)
    }
}

enum Keychain {
    private static let service = "com.hanyjr.forma"
    static func set(_ account: String, _ value: String) {
        delete(account)
        let q: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service, kSecAttrAccount as String: account,
                                kSecValueData as String: Data(value.utf8), kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly]
        SecItemAdd(q as CFDictionary, nil)
    }
    static func get(_ account: String) -> String? {
        let q: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service, kSecAttrAccount as String: account,
                                kSecReturnData as String: true, kSecMatchLimit as String: kSecMatchLimitOne]
        var out: AnyObject?
        guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let d = out as? Data else { return nil }
        return String(data: d, encoding: .utf8)
    }
    static func delete(_ account: String) {
        SecItemDelete([kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service, kSecAttrAccount as String: account] as CFDictionary)
    }
}
