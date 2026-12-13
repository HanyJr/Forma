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
struct ExerciseDemo: View {
    let anim: String
    let muscles: [String]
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

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Seg(options: [("real", t("Real")), ("animated", t("Animated"))], value: $mode).frame(maxWidth: 220)
                Spacer()
                if mode != store.media {
                    Button(t("Make default")) { store.act("setMedia", mode) }.font(.footnote.weight(.semibold)).foregroundStyle(Pulse.dim)
                }
            }
            if mode == "real" && !failed {
                ZStack(alignment: .bottomTrailing) {
                    YouTubePlayer(id: yt, start: start, end: end, muted: $muted, playing: $playing, onFail: { withAnimation { failed = true } })
                        .aspectRatio(compact ? 16 / 10 : 16 / 9, contentMode: .fit)
                        .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
                    HStack(spacing: 8) {
                        circleButton(playing ? "pause.fill" : "play.fill", playing ? t("Pause") : t("Play")) { playing.toggle() }
                        circleButton(muted ? "speaker.slash.fill" : "speaker.wave.2.fill", muted ? t("Sound on") : t("Sound off")) { muted.toggle() }
                    }
                    .padding(10)
                }
                if let credit { Text(credit).font(.caption).foregroundStyle(Pulse.dim) }
            } else {
                AnimatedDemo(anim: anim, muscles: muscles, compact: compact)
                if failed && mode == "real" { Text(t("Video unavailable — showing the animated demo instead.")).font(.caption).foregroundStyle(Pulse.warn) }
            }
        }
        .onAppear { mode = store.media }
        .onChange(of: yt) { failed = false; mode = store.media }
    }

    private func circleButton(_ icon: String, _ label: String, _ action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: icon).font(.subheadline.weight(.bold)).frame(width: 40, height: 40).background(.ultraThinMaterial, in: Circle()).foregroundStyle(.white)
        }
        .buttonStyle(PressStyle())
        .accessibilityLabel(label)
    }
}
