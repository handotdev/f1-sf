// macOS test for the portable edition, using the installed WebKit framework.
// Build from the project root. WKWebView uses a nonpersistent data store.
import Cocoa
import WebKit

let root = URL(fileURLWithPath: FileManager.default.currentDirectoryPath, isDirectory: true)
let page = root.appendingPathComponent("APEX.html")
let output = root.appendingPathComponent("review", isDirectory: true)
try FileManager.default.createDirectory(at: output, withIntermediateDirectories: true)
let app = NSApplication.shared
app.setActivationPolicy(.prohibited)
let frame = NSRect(x: 0, y: 0, width: 1330, height: 806)

@MainActor final class BrowserTest: NSObject, WKNavigationDelegate, WKScriptMessageHandler {
    let window = NSWindow(contentRect: frame, styleMask: [.borderless], backing: .buffered, defer: false)
    let settings = WKWebViewConfiguration()
    var view: WKWebView!
    func fail(_ reason: String) -> Never {
        fputs("WebKit failed \(reason)\n", stderr)
        exit(1)
    }
    func start() {
        settings.websiteDataStore = .nonPersistent()
        settings.mediaTypesRequiringUserActionForPlayback = []
        settings.userContentController.add(self, name: "audit")
        settings.userContentController.addUserScript(WKUserScript(source: """
        window.report=value=>window.webkit.messageHandlers.audit.postMessage(String(value));
        window.addEventListener('error',e=>report('Error '+e.message));
        window.addEventListener('unhandledrejection',e=>report('Error '+e.reason));
        console.error=(...a)=>report('Error '+a.join(' ').slice(0,600));
        let links=0;
        if(window.WebGL2RenderingContext){
          const p=WebGL2RenderingContext.prototype,old=p.linkProgram;
          p.linkProgram=function(program){
            old.call(this,program);
            if(!this.getProgramParameter(program,this.LINK_STATUS))report('Error '+this.getProgramInfoLog(program));
            else links++;
          }
        }
        window.shadersLinked=()=>links;
        """, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        view = WKWebView(frame: frame, configuration: settings)
        view.navigationDelegate = self
        window.isReleasedWhenClosed = false
        window.hasShadow = false
        window.ignoresMouseEvents = true
        window.contentView = view
        window.setFrameOrigin(NSPoint(x: -15000, y: -15000))
        window.orderBack(nil)
        var test = URLComponents(url: page, resolvingAgainstBaseURL: false)!
        test.queryItems = [URLQueryItem(name: "test", value: "1")]
        view.loadFileURL(test.url!, allowingReadAccessTo: page)
        DispatchQueue.main.asyncAfter(deadline: .now() + 75) { self.fail("Timed out") }
    }
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        let value = String(describing: message.body)
        if value.hasPrefix("CanvasPNG ") {
            let parts=value.split(separator: " ", maxSplits: 2)
            guard parts.count==3, let pixels=Data(base64Encoded:String(parts[2])), pixels.count>100000 else { fail("Empty WebGL frame") }
            let path=output.appendingPathComponent("webkit-\(parts[1]).png")
            do { try pixels.write(to:path) } catch { fail(error.localizedDescription) }
            print("WebGL",parts[1],pixels.count)
            return
        }
        print(value)
        fflush(stdout)
        if value.hasPrefix("Error") { fail(value) }
        if value == "PASS" { exit(0) }
    }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { fail(error.localizedDescription) }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { fail(error.localizedDescription) }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { fail("Content process stopped") }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {

        webView.evaluateJavaScript("""
        (async()=>{
          const sleep=t=>new Promise(resolve=>setTimeout(resolve,t));
          const $=id=>document.getElementById(id);
          // WKWebView snapshots can omit the GPU compositing surface. Read
          // the actual drawing buffer before WebKit discards its contents.
          const save=name=>report('CanvasPNG '+name+' '+$('track').toDataURL('image/png').split(',')[1]);
          const check=(value,test)=>{if(!value)throw Error(test)};
          const until=async(test,label)=>{
            for(let i=0;i<145;i++){if(test())return;await sleep(100)}
            throw Error('Timeout '+label)
          };
          report(navigator.userAgent+' '+document.visibilityState);
          await until(()=>!document.body.classList.contains('boot'),'loading');
          check(!!window.lab,'Deterministic renderer unavailable '+location.search);
          await document.fonts.ready;
          check($('fallback').hidden,'WebGL fallback');
          check(shadersLinked()>5,'Shader programs');
          report('WebGL programs linked '+shadersLinked());
          report('Canvas '+$('track').width+' × '+$('track').height);
          apex.hero(.3,0);save('home');report('Home');
          await sleep(850);
          apex.hero(.5,1);
          const video=$('movie');
          video.muted=true;
          $('trailer').click();
          await until(()=>video.currentTime>.075,'video play');
          check(video.duration===30&&video.videoWidth===1920,'Movie dimensions');
          video.pause();video.currentTime=24.5;
          await until(()=>!video.seeking&&video.readyState>=2,'video seek');
          report('Movie '+video.duration+'s  '+video.videoWidth+' × '+video.videoHeight);
          $('filmClose').click();
          // Hidden WebKit views do not get requestAnimationFrame. Advance a
          // deterministic lap and draw the same shaders on the native GPU.
          lab.setMode('race');
          const r=lab.state.race=new lab.Race();
          lab.state.intro=0;
          while(r.time<3.9)r.tick({boost:true});
          lab.raceFrame(0);
          check(document.body.classList.contains('boosting'),'Boost');
          save('race');report('Race');
          await sleep(1250);
          $('camera').click();
          while(r.time<18.9)r.tick();
          lab.raceFrame(0);
          check($('status').textContent==='Onboard','Camera change');
          await sleep(350);
          $('pause').click();
          check($('menu').open,'Race menu');
          $('takePhoto').click();
          await sleep(810);
          check(!$('photo').hidden,'Photo mode');
          lab.photo.draw();save('photo');report('Photo');
          await sleep(1210);
          $('closePhoto').click();
          check($('menu').open,'Return to pause');
          check($('track').getContext('webgl2').getError()===0,'GPU error');
          report('PASS');
        })().catch(e=>report('Error '+String(e)));void 0;
        """) { _,error in if let error=error { self.fail(error.localizedDescription) } }
    }
}
DispatchQueue.main.async {
    let browser = BrowserTest()
    browser.start()
}
app.run()
