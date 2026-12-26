import SwiftUI
import WebKit

/// Real-person demo: the creator's YouTube video, embedded and looping inside the app (never opens YouTube).
/// Only the video itself is web content; everything around it is native.
struct YouTubePlayer: UIViewRepresentable {
    let id: String
    var start: Double = 0
    var end: Double? = nil
    @Binding var muted: Bool
    @Binding var playing: Bool
    var onFail: () -> Void = {}

    func makeCoordinator() -> Coordinator { Coordinator(onFail: onFail) }

    func makeUIView(context: Context) -> WKWebView {
        let cfg = WKWebViewConfiguration()
        cfg.allowsInlineMediaPlayback = true
        cfg.mediaTypesRequiringUserActionForPlayback = []
        cfg.userContentController.add(context.coordinator, name: "yt")
        let wv = WKWebView(frame: .zero, configuration: cfg)
        wv.isOpaque = false
        wv.backgroundColor = .black
        wv.scrollView.isScrollEnabled = false
        wv.navigationDelegate = context.coordinator
        context.coordinator.web = wv
        let endVar = end.map { ", end: \(Int($0))" } ?? ""
        let html = """
        <!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
        <style>html,body{margin:0;height:100%;background:#000;overflow:hidden}#p{position:absolute;inset:0;width:100%;height:100%}</style></head>
        <body><div id="p"></div><script>
        var player; var S=\(Int(start));
        function post(m){try{webkit.messageHandlers.yt.postMessage(m)}catch(e){}}
        var tag=document.createElement('script');tag.src='https://www.youtube.com/iframe_api';tag.onerror=function(){post('fail')};document.head.appendChild(tag);
        setTimeout(function(){ if(!window.YT||!YT.Player) post('fail') }, 12000);
        function onYouTubeIframeAPIReady(){
          player=new YT.Player('p',{videoId:'\(id)',host:'https://www.youtube-nocookie.com',
            playerVars:{playsinline:1,autoplay:1,mute:1,controls:0,rel:0,modestbranding:1,fs:0,iv_load_policy:3,disablekb:1,start:S\(endVar)},
            events:{onReady:function(e){e.target.mute();e.target.playVideo();post('ready')},
              onError:function(){post('fail')},
              onStateChange:function(e){ if(e.data===YT.PlayerState.ENDED){e.target.seekTo(S,true);e.target.playVideo()} }}});
        }
        </script></body></html>
        """
        wv.loadHTMLString(html, baseURL: URL(string: "https://hanyjr.github.io/forma/"))
        return wv
    }

    func updateUIView(_ wv: WKWebView, context: Context) {
        wv.evaluateJavaScript(muted ? "player&&player.mute()" : "player&&player.unMute()")
        wv.evaluateJavaScript(playing ? "player&&player.playVideo()" : "player&&player.pauseVideo()")
    }

    static func dismantleUIView(_ wv: WKWebView, coordinator: Coordinator) {
        wv.configuration.userContentController.removeScriptMessageHandler(forName: "yt")
        wv.stopLoading()
    }

    final class Coordinator: NSObject, WKScriptMessageHandler, WKNavigationDelegate {
        weak var web: WKWebView?
        let onFail: () -> Void
        init(onFail: @escaping () -> Void) { self.onFail = onFail }
        func userContentController(_ uc: WKUserContentController, didReceive m: WKScriptMessage) {
            if (m.body as? String) == "fail" { DispatchQueue.main.async { self.onFail() } }
        }
        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { onFail() }
        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { onFail() }
        func webView(_ webView: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            // keep the user inside the app: no navigation away to YouTube
            if a.navigationType == .linkActivated { decisionHandler(.cancel) } else { decisionHandler(.allow) }
        }
    }
}

/// Real / Animated demo with automatic fallback to the animation if the video can't load.
/// Real-person photo demo: the start and end positions of the move (public-domain photos from
/// free-exercise-db, bundled in the app — works offline), crossfading at a lifting tempo.
enum DemoPhotos {
    static func has(_ id: String) -> Bool { Bundle.main.url(forResource: id + "_0", withExtension: "jpg", subdirectory: nil) != nil }
    static func image(_ id: String, _ i: Int) -> UIImage? {
        guard let u = Bundle.main.url(forResource: "\(id)_\(i)", withExtension: "jpg") else { return nil }
        return UIImage(contentsOfFile: u.path)
    }
}

struct PhotoDemo: View {
    let id: String
    var compact = false
    @State private var playing = true
    @State private var start = Date()
    var body: some View {
        let a = DemoPhotos.image(id, 0), b = DemoPhotos.image(id, 1)
        TimelineView(.animation(paused: !playing)) { tl in
            // 0.6 s hold at start · 1.2 s to end · 0.6 s hold · 1.8 s back (controlled lowering)
            let cycle = 4.2
            let x = tl.date.timeIntervalSince(start).truncatingRemainder(dividingBy: cycle)
            let k: Double = x < 0.6 ? 0 : x < 1.8 ? ease((x - 0.6) / 1.2) : x < 2.4 ? 1 : 1 - ease((x - 2.4) / 1.8)
            ZStack(alignment: .bottomLeading) {
                Color.black
                if let a { Image(uiImage: a).resizable().scaledToFit() }
                if let b { Image(uiImage: b).resizable().scaledToFit().opacity(k) }
                Text(k < 0.5 ? t("Start") : t("End")).font(.caption.weight(.bold)).padding(.horizontal, 9).padding(.vertical, 5)
                    .background(.black.opacity(0.55), in: Capsule()).foregroundStyle(.white).padding(10)
            }
        }
        .aspectRatio(compact ? 16 / 10 : 3 / 2, contentMode: .fit)
        .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
        .overlay(alignment: .bottomTrailing) {
            Button { playing.toggle() } label: {
                Image(systemName: playing ? "pause.fill" : "play.fill").font(.subheadline.weight(.bold)).frame(width: 40, height: 40)
                    .background(.ultraThinMaterial, in: Circle()).foregroundStyle(.white)
            }
            .buttonStyle(PressStyle()).padding(10).accessibilityLabel(playing ? t("Pause") : t("Play"))
        }
        .accessibilityElement(children: .contain)
        .accessibilityLabel(t("Photo demonstration: start and end position"))
    }
    private func ease(_ v: Double) -> Double { v < 0.5 ? 2 * v * v : 1 - pow(-2 * v + 2, 2) / 2 }
}

struct ExerciseDemo: View {
    var exId: String = ""
    let anim: String
    let muscles: [String]
    var photos: [String] = []
    let yt: String
    var start: Double = 0
    var end: Double? = nil
    var credit: String? = nil
    var compact = false
    @Environment(AppStore.self) private var store
    @State private var mode = "real"
    @State private var failed = false
    @State private var muted = true
    @State private var playing = true

    private var hasPhotos: Bool { !exId.isEmpty && DemoPhotos.has(exId) }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Seg(options: yt.isEmpty ? [("real", t("Photos")), ("animated", t("Animated"))] : [("real", t("Photos")), ("animated", t("Animated")), ("video", t("Video"))], value: $mode).frame(maxWidth: 290)
                Spacer()
                if mode != store.media {
                    Button(t("Make default")) { store.act("setMedia", mode) }.font(.footnote.weight(.semibold)).foregroundStyle(Pulse.dim)
                }
            }
            switch mode {
            case "video" where !failed:
                ZStack(alignment: .bottomTrailing) {
                    YouTubePlayer(id: yt, start: start, end: end, muted: $muted, playing: $playing, onFail: { withAnimation { failed = true } })
                        .aspectRatio(compact ? 16 / 10 : 16 / 9, contentMode: .fit)
                        .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
                    HStack(spacing: 8) {
                        circleButton(playing ? "pause.fill" : "play.fill", playing ? t("Pause") : t("Play")) { playing.toggle() }
                        circleButton(muted ? "speaker.slash.fill" : "speaker.wave.2.fill", muted ? t("Sound on") : t("Sound off")) { muted.toggle() }
                    }
                    .padding(10)
                }
                if let credit { Text(credit + " · YouTube").font(.caption).foregroundStyle(Pulse.dim) }
            case "real" where hasPhotos:
                PhotoDemo(id: exId, compact: compact)
                Text(t("Photos: free-exercise-db (public domain)")).font(.caption).foregroundStyle(Pulse.dim2)
            case "real" where !photos.isEmpty:
                RemotePhotoDemo(urls: photos, compact: compact)
                Text(t("Photos: free-exercise-db (public domain) · loaded from the internet")).font(.caption).foregroundStyle(Pulse.dim2)
            default:
                AnimatedDemo(anim: anim, muscles: muscles, compact: compact)
                if failed && mode == "video" { Text(t("Video unavailable — showing the animated demo instead.")).font(.caption).foregroundStyle(Pulse.warn) }
                else if mode == "real" && !hasPhotos && photos.isEmpty { Text(t("No photos for this move yet — showing the animation.")).font(.caption).foregroundStyle(Pulse.dim) }
            }
        }
        .onAppear { mode = store.media == "video" && yt.isEmpty ? "real" : store.media }
        .onChange(of: yt) { failed = false; mode = store.media == "video" && yt.isEmpty ? "real" : store.media }
    }

    private func circleButton(_ icon: String, _ label: String, _ action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: icon).font(.subheadline.weight(.bold)).frame(width: 40, height: 40).background(.ultraThinMaterial, in: Circle()).foregroundStyle(.white)
        }
        .buttonStyle(PressStyle())
        .accessibilityLabel(label)
    }
}


/// Start and end photos from the internet (library moves), cross-fading like PhotoDemo. Falls back to a message offline.
struct RemotePhotoDemo: View {
    let urls: [String]
    var compact = false
    @State private var images: [UIImage] = []
    @State private var failed = false
    @State private var start = Date()
    var body: some View {
        ZStack {
            Color.black
            if images.count >= 2 {
                TimelineView(.animation) { tl in
                    let x = tl.date.timeIntervalSince(start).truncatingRemainder(dividingBy: 4.2)
                    let k: Double = x < 0.6 ? 0 : x < 1.8 ? (x - 0.6) / 1.2 : x < 2.4 ? 1 : 1 - (x - 2.4) / 1.8
                    ZStack {
                        Image(uiImage: images[0]).resizable().scaledToFit()
                        Image(uiImage: images[1]).resizable().scaledToFit().opacity(k)
                    }
                }
            } else if let first = images.first {
                Image(uiImage: first).resizable().scaledToFit()
            } else if failed {
                Label(t("Photos need an internet connection"), systemImage: "wifi.slash").font(.footnote).foregroundStyle(.white.opacity(0.7))
            } else { ProgressView().tint(.white) }
        }
        .aspectRatio(compact ? 16 / 10 : 3 / 2, contentMode: .fit)
        .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
        .task(id: urls) {
            var out: [UIImage] = []
            for u in urls.prefix(2) {
                guard let url = URL(string: u) else { continue }
                var req = URLRequest(url: url); req.cachePolicy = .returnCacheDataElseLoad
                if let (d, _) = try? await URLSession.shared.data(for: req), let img = UIImage(data: d) { out.append(img) }
            }
            images = out
            failed = out.isEmpty
        }
        .accessibilityLabel(t("Photo demonstration: start and end position"))
    }
}
