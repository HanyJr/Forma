import SwiftUI
import UniformTypeIdentifiers

struct SettingsScreen: View {
    @Environment(AppStore.self) private var store
    @State private var updater = Updater.shared
    @Environment(\.dismiss) private var dismiss
    @State private var vm: SettingsVM?
    @State private var edit: String?          // nil, "all", "health"
    @State private var importing = false
    @State private var confirmReset = false
    @State private var backupURL: URL?
    @State private var keyText = ""
    @State private var masked = AICoach.maskedKey
    @State private var testing = false

    var body: some View {
        NavigationStack {
            ScrollView {
                if let vm {
                    VStack(alignment: .leading, spacing: 12) {
                        Card {
                            HStack(spacing: 14) {
                                Text(String(vm.name.prefix(1)).uppercased()).font(Typo.number(26)).frame(width: 54, height: 54).background(Pulse.accent, in: Circle()).foregroundStyle(Pulse.accentInk)
                                VStack(alignment: .leading, spacing: 3) {
                                    Text(vm.name).font(.headline)
                                    Text("\(vm.body) · \(vm.level)").font(.footnote).foregroundStyle(Pulse.dim)
                                    Text("\(vm.days) · \(vm.session)").font(.footnote).foregroundStyle(Pulse.dim)
                                }
                                Spacer()
                            }
                            HStack(spacing: 10) {
                                Button(t("Edit profile & plan")) { edit = "all" }.buttonStyle(.smallSecondary)
                                Button(t("Health, medicine & posture")) { edit = "health" }.buttonStyle(.smallSecondary)
                            }.padding(.top, 12)
                        }

                        SectionTitle(t("Appearance"))
                        Card {
                            row(t("Theme")) { Seg(options: [("system", t("Auto")), ("light", t("Light")), ("dark", t("Dark"))], value: Binding(get: { vm.theme }, set: { store.act("setTheme", $0) })).frame(width: 210) }
                            row(t("Language")) { Seg(options: [("en", "English"), ("ar", "عربي")], value: Binding(get: { vm.lang }, set: { store.act("setLang", $0) })).frame(width: 210) }
                            row(t("Exercise demos")) { Seg(options: [("real", t("Photos")), ("animated", t("Animated")), ("video", t("Video"))], value: Binding(get: { vm.media }, set: { store.act("setMedia", $0) })).frame(width: 230) }
                            row(t("Week starts on")) {
                                Seg(options: [(6, t("Sat")), (0, t("Sun")), (1, t("Mon"))], value: Binding(get: { vm.weekStartsOn }, set: { store.act("updateProfile", ["weekStartsOn": $0]) })).frame(width: 210)
                            }
                        }

                        SectionTitle(t("Training"))
                        Card {
                            Toggle(t("Smart exercise changes"), isOn: Binding(get: { vm.smartSteps ?? true }, set: { store.act("updateProfile", ["smartSteps": $0]) })).tint(Pulse.accent)
                            Text(t("When an exercise is too hard two sessions in a row (or hurts twice), Forma switches to an easier one for the same muscles, then brings the original back once you’re stronger.")).font(.footnote).foregroundStyle(Pulse.dim).padding(.top, 6)
                        }
                        if let blocked = vm.blocked, !blocked.isEmpty {
                            Card {
                                Text(t("Removed exercises")).font(.headline)
                                Text(t("Forma never plans these. Bring one back any time.")).font(.footnote).foregroundStyle(Pulse.dim).padding(.top, 2)
                                ForEach(blocked) { b in
                                    HStack {
                                        Text(b.label).font(.subheadline)
                                        Spacer()
                                        Button(t("Bring back")) { store.act("unblockExercise", b.id) }.buttonStyle(.smallSecondary)
                                    }.padding(.top, 8)
                                }
                            }
                        }

                        NavigationLink { GlossaryScreen() } label: {
                            HStack(spacing: 12) {
                                Image(systemName: "character.book.closed.fill").font(.title3).foregroundStyle(Pulse.accentText).frame(width: 40, height: 40).background(Pulse.accentSoft, in: Circle())
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(t("Gym words explained")).font(.headline).foregroundStyle(Pulse.text)
                                    Text(t("RIR, sets, reps, deload, DB/BB and more")).font(.footnote).foregroundStyle(Pulse.dim)
                                }
                                Spacer()
                                Image(systemName: "chevron.right").foregroundStyle(Pulse.dim2)
                            }
                            .padding(16).background { GlassSurface() }
                        }
                        .buttonStyle(PressStyle())

                        SectionTitle(t("AI coach (optional)"))
                        Card {
                            Text(t("Questions the built-in rules can’t answer can go to free AI models on OpenRouter. Your plan, weights and safety rules never change from AI. The key is kept only in this iPhone’s Keychain.")).font(.footnote).foregroundStyle(Pulse.dim)
                            if let masked {
                                HStack {
                                    Label(masked, systemImage: "key.fill").font(.subheadline.monospaced())
                                    Spacer()
                                    Button(t("Remove")) { AICoach.setKey(nil); self.masked = nil }.buttonStyle(.smallSecondary)
                                }.padding(.top, 10)
                                Button(testing ? t("Testing…") : t("Test AI")) { test() }.buttonStyle(.smallSecondary).disabled(testing).padding(.top, 8)
                            } else {
                                SecureField("sk-or-v1-…", text: $keyText).textInputAutocapitalization(.never).autocorrectionDisabled()
                                    .padding(12).background(Pulse.fill, in: RoundedRectangle(cornerRadius: 12, style: .continuous)).padding(.top, 10)
                                Button(t("Save key")) { AICoach.setKey(keyText); keyText = ""; masked = AICoach.maskedKey; Toast.shared.show(t("AI coach on")) }
                                    .buttonStyle(.smallPrimary).disabled(keyText.count < 20).padding(.top, 8)
                            }
                        }

                        SectionTitle(t("Updates"))
                        Card {
                            HStack {
                                VStack(alignment: .leading, spacing: 3) {
                                    Text("Forma \(Updater.appVersion)").font(.headline)
                                    Text(t("Engine {v}", ["v": store.version])).font(.footnote).foregroundStyle(Pulse.dim)
                                }
                                Spacer()
                                Button(t("Check now")) { updater.check(force: true) }.buttonStyle(.smallSecondary).disabled(updater.status == .checking)
                            }
                            Text(statusText).font(.footnote).foregroundStyle(Pulse.dim).padding(.top, 8)
                        }

                        SectionTitle(t("Your data"))
                        Card {
                            Text(t("Everything is stored on this iPhone only. Back up now and then — deleting the app deletes your data. Progress photos are not included in the backup file.")).font(.footnote).foregroundStyle(Pulse.dim)
                            HStack(spacing: 10) {
                                if let backupURL {
                                    ShareLink(item: backupURL) { Label(t("Back up"), systemImage: "square.and.arrow.up") }.buttonStyle(.smallSecondary)
                                }
                                Button { importing = true } label: { Label(t("Restore"), systemImage: "square.and.arrow.down") }.buttonStyle(.smallSecondary)
                            }.padding(.top, 10)
                        }

                        SectionTitle(t("Sources"))
                        Card { Bullets(items: vm.sources) }

                        Button(t("Reset everything"), role: .destructive) { confirmReset = true }
                            .buttonStyle(PulseButtonStyle(kind: .danger)).fullWidth().padding(.top, 8)
                        Text(t("Forma is not a doctor. Keep taking your medicine as prescribed.")).font(.caption).foregroundStyle(Pulse.dim2).frame(maxWidth: .infinity).padding(.top, 4)
                    }
                    .padding(16)
                } else { ProgressView().frame(maxWidth: .infinity, minHeight: 300) }
            }
            .background { Aurora() }
            .navigationTitle(t("Settings")).navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button(t("Done")) { dismiss() }.fontWeight(.bold) } }
        }
        .task(id: store.rev) { vm = await Core.shared.vm("settings"); makeBackup() }
        .fullScreenCover(item: Binding(get: { edit.map { EditRoute(id: $0) } }, set: { edit = $0?.id })) { r in
            OnboardingScreen(editing: true, startAt: r.id == "health" ? "health" : nil, onDone: { edit = nil })
                .environment(store).preferredColorScheme(store.colorScheme).environment(\.layoutDirection, store.layoutDirection)
        }
        .fileImporter(isPresented: $importing, allowedContentTypes: [.json, .plainText, .data]) { r in restore(r) }
        .confirmationDialog(t("Delete all workouts, weights, photos and your profile?"), isPresented: $confirmReset, titleVisibility: .visible) {
            Button(t("Reset everything"), role: .destructive) { store.act("resetAll"); dismiss() }
        }
    }

    private struct EditRoute: Identifiable { let id: String }

    private var statusText: String {
        switch updater.status {
        case .idle: return t("Updates install automatically when Forma opens.")
        case .checking: return t("Checking…")
        case .latest: return t("You have the latest version.")
        case .ready(let v, _): return t("Version {v} is downloaded — it applies the next time you open Forma.", ["v": v])
        case .appUpdate(let v): return t("Version {v} needs a new app install — update from AltStore / SideStore or the website.", ["v": v])
        case .error: return t("Couldn’t check for updates (offline?).")
        }
    }

    private func row<C: View>(_ label: String, @ViewBuilder _ c: () -> C) -> some View {
        HStack { Text(label).font(.subheadline); Spacer(minLength: 10); c() }.padding(.vertical, 6)
    }

    private func makeBackup() {
        Core.shared.flush()
        guard var o = (try? JSONSerialization.jsonObject(with: Data(Core.shared.rawState().utf8))) as? [String: Any] else { return }
        o["__app"] = "Forma"
        let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd"; f.locale = Locale(identifier: "en_US_POSIX")
        let url = FileManager.default.temporaryDirectory.appendingPathComponent("Forma backup \(f.string(from: Date())).json")
        if let d = try? JSONSerialization.data(withJSONObject: o, options: [.prettyPrinted]) { try? d.write(to: url, options: .atomic); backupURL = url }
    }

    private func restore(_ r: Result<URL, Error>) {
        guard case .success(let url) = r else { return }
        let ok = url.startAccessingSecurityScopedResource()
        defer { if ok { url.stopAccessingSecurityScopedResource() } }
        guard let d = try? Data(contentsOf: url), let s = String(data: d, encoding: .utf8),
              let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any], o["workouts"] is [Any], o.keys.contains("profile") else {
            Toast.shared.show(t("That file isn’t a Forma backup")); return
        }
        Task {
            await Core.shared.act("importState", Args.json(s))
            Toast.shared.show(t("Backup restored"))
        }
    }

    private func test() {
        testing = true
        Task {
            defer { testing = false }
            do {
                let r = try await AICoach.answer(question: "Reply with one short sentence: are you working?", context: "Test from settings.", arabic: store.isArabic)
                Toast.shared.show(t("AI works: {r}", ["r": String(r.prefix(60))]))
            } catch AICoach.Failure.badKey { Toast.shared.show(t("The AI key didn’t work")) }
            catch { Toast.shared.show(t("AI models busy or offline — try again later")) }
        }
    }
}
