import SwiftUI

struct CoachScreen: View {
    @Environment(AppStore.self) private var store
    @State private var vm: CoachVM?
    @State private var text = ""
    @State private var thinking = false
    @State private var aiOn = AICoach.hasKey
    @FocusState private var focused: Bool

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                ScrollViewReader { proxy in
                    ScrollView {
                        LazyVStack(alignment: .leading, spacing: 10) {
                            Text(t("Coach")).font(Typo.display(38)).displayCase().padding(.top, 8)
                            Text(aiOn ? t("Rules answer first from your own data; anything they can’t cover goes to a free AI model.") : t("Answers come from your own logged data and the training rules — no internet needed."))
                                .font(.footnote).foregroundStyle(Pulse.dim)
                            if let vm {
                                if vm.chat.isEmpty {
                                    Card { Text(t("Ask me anything about your plan, weights, food or recovery.")).font(.subheadline) }
                                }
                                ForEach(Array(vm.chat.enumerated()), id: \.offset) { i, m in
                                    Bubble(msg: m).id(i).transition(.asymmetric(insertion: .move(edge: .bottom).combined(with: .opacity), removal: .opacity))
                                }
                                if thinking {
                                    HStack(spacing: 8) { ProgressView(); Text(t("Thinking…")).font(.footnote).foregroundStyle(Pulse.dim) }
                                        .padding(12).background(Pulse.card, in: RoundedRectangle(cornerRadius: 18, style: .continuous)).id("thinking")
                                }
                                ScrollView(.horizontal, showsIndicators: false) {
                                    HStack(spacing: 8) { ForEach(vm.quick, id: \.self) { q in Chip(label: q, on: false) { send(q) } } }
                                }.padding(.top, 6).id("quick")
                                if !vm.chat.isEmpty {
                                    Button(t("Clear chat")) { store.act("clearChat") }.font(.footnote.weight(.semibold)).foregroundStyle(Pulse.dim)
                                }
                            }
                        }
                        .padding(.horizontal, 16).padding(.bottom, 12)
                    }
                    .scrollDismissesKeyboard(.interactively)
                    .onChange(of: vm?.chat.count) { _, _ in withAnimation(Pulse.spring) { proxy.scrollTo("quick", anchor: .bottom) } }
                    .onChange(of: thinking) { _, v in if v { withAnimation(Pulse.spring) { proxy.scrollTo("thinking", anchor: .bottom) } } }
                }
                composer
            }
            .background { Aurora() }
            .toolbar(.hidden, for: .navigationBar)
        }
        .task(id: store.rev) { let n: CoachVM? = await Core.shared.vm("coach"); withAnimation(Pulse.spring) { vm = n } }
        .onAppear { aiOn = AICoach.hasKey }
    }

    private var composer: some View {
        HStack(spacing: 10) {
            TextField(t("Ask your coach…"), text: $text, axis: .vertical)
                .lineLimit(1...4).focused($focused).submitLabel(.send).onSubmit { send(text) }
                .padding(.horizontal, 16).padding(.vertical, 12)
                .background(Pulse.card, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
            Button { send(text) } label: {
                Image(systemName: "arrow.up").font(.body.weight(.bold)).frame(width: 46, height: 46)
                    .background(Pulse.accent, in: Circle()).foregroundStyle(Pulse.accentInk)
            }
            .buttonStyle(PressStyle())
            .disabled(text.trimmingCharacters(in: .whitespaces).isEmpty || thinking)
            .accessibilityLabel(t("Send"))
        }
        .padding(.horizontal, 12).padding(.vertical, 8)
        .background(.bar)
    }

    private func send(_ q: String) {
        let s = q.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !s.isEmpty, !thinking else { return }
        text = ""
        Native.haptic("light")
        Task {
            thinking = true
            defer { thinking = false }
            guard let r = await Core.shared.coachAsk(s, ai: aiOn), let d = r.data(using: .utf8),
                  let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any] else { return }
            if o["handled"] as? Bool == false {
                let context = o["context"] as? String ?? ""
                let fallback = o["fallback"] as? String ?? ""
                do {
                    let reply = try await AICoach.answer(question: s, context: context, arabic: store.isArabic)
                    await Core.shared.act("chat", Args.json("coach", reply + "\n\n— " + t("AI answer · check anything important with a professional")))
                } catch AICoach.Failure.badKey {
                    await Core.shared.act("chat", Args.json("coach", t("The AI key didn’t work — check it in Settings → AI coach.") + "\n\n" + fallback))
                } catch {
                    await Core.shared.act("chat", Args.json("coach", t("The free AI models are busy or you’re offline right now.") + "\n\n" + fallback))
                }
            }
        }
    }
}

private struct Bubble: View {
    let msg: CoachVM.Msg
    var body: some View {
        let mine = msg.role == "user"
        VStack(alignment: mine ? .trailing : .leading, spacing: 8) {
            Text(msg.text).font(.subheadline).textSelection(.enabled)
                .padding(.horizontal, 14).padding(.vertical, 11)
                .background(mine ? Pulse.accent : Pulse.card, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
                .foregroundStyle(mine ? Pulse.accentInk : Pulse.text)
            ForEach(msg.proposals) { ProposalCard(p: $0) }
        }
        .frame(maxWidth: .infinity, alignment: mine ? .trailing : .leading)
        .padding(mine ? .leading : .trailing, 40)
    }
}
