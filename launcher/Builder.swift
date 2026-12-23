import Combine
import SwiftUI
import AppKit

@main struct Builder: App {
    var body: some Scene {
        Window("Mexpol Builder", id: "builder") {
            Panel()
        }.windowResizability(.contentSize)
    }
}

struct Panel: View {
    @State private var busy = false
    @State private var report = "Checking GitHub…"
    @State private var latest = "GitHub Actions"
    @State private var pending = ""
    @State private var preview = ""
    let repo = "https://github.com/AMT-Entertainment/mexpol-ai"
    let ticker = Timer.publish(every: 25, on: .main, in: .common).autoconnect()
    var body: some View {
        VStack(alignment: .leading, spacing: 17) {
            HStack {
                Image(nsImage: NSApp.applicationIconImage).resizable().frame(width: 50,height: 50)
                VStack(alignment:.leading,spacing:4){
                    Text("Mexpol AI").font(.title2.bold())
                    Link("AMT-Entertainment / mexpol-ai",destination:URL(string:repo)!)
                }
                Spacer()
                if busy { ProgressView().controlSize(.small) }
            }
            Divider()
            Text("Sync pushes your changes. Build creates the Mac installer here. GitHub builds Windows and Linux and publishes all three together.").foregroundStyle(.secondary).fixedSize(horizontal:false,vertical:true)
            HStack {
                Button("Sync with GitHub"){ check("sync") }
                Button("Build all platforms"){ check("build") }.buttonStyle(.borderedProminent)
            }.controlSize(.large).disabled(busy)
            Divider()
            HStack {
                Link("Releases",destination:URL(string:repo+"/releases")!)
                Link(latest,destination:URL(string:repo+"/actions/workflows/desktop.yml")!)
                Spacer()
                Button("Download latest release"){run("download")}.disabled(busy)
            }
            ScrollView {
                Text(report).textSelection(.enabled).font(.callout).frame(maxWidth:.infinity,alignment:.leading)
            }.frame(height:65)
        }.padding(24).frame(width:500)
        .onAppear { NSApp.activate(ignoringOtherApps:true); run("status") }
        .onReceive(ticker){ _ in if !busy && pending.isEmpty {run("status",quiet:true)} }
        .sheet(isPresented:Binding(get:{!preview.isEmpty},set:{if !$0 {preview=""}})) {
            VStack(alignment:.leading,spacing:14){
                Text("Review changes").font(.headline)
                Text("These changes will be committed and pushed to the private repository.")
                ScrollView { Text(preview).font(.system(.caption,design:.monospaced)).frame(maxWidth:.infinity,alignment:.leading) }.frame(height:225)
                HStack { Spacer();Button("Cancel"){preview="";pending=""}.keyboardShortcut(.cancelAction)
                    Button(pending=="sync" ? "Sync" : "Sync and build") {preview="";run(pending);pending=""}.buttonStyle(.borderedProminent) }
            }.padding(20).frame(width:465)
        }
    }
    func check(_ action:String) {pending=action;run("preview")}
    func run(_ action:String,quiet:Bool=false) {
        busy=true
        if !quiet {report = action=="download" ? "Downloading installers…" : action=="build" ? "Building macOS on this Mac and uploading to GitHub…" : "Working…"}
        let script=Bundle.main.bundleURL.deletingLastPathComponent().appendingPathComponent("launcher/control.sh")
        DispatchQueue.global().async {
            let proc=Process(),pipe=Pipe()
            proc.executableURL=URL(fileURLWithPath:"/bin/bash")
            proc.arguments=[script.path,action]
            proc.standardOutput=pipe;proc.standardError=pipe
            let result:String,success:Bool
            do {
                try proc.run()
                let data=pipe.fileHandleForReading.readDataToEndOfFile()
                proc.waitUntilExit()
                success=proc.terminationStatus==0
                result=String(decoding:data,as:UTF8.self).trimmingCharacters(in:.whitespacesAndNewlines)
            } catch { success=false;result=error.localizedDescription }
            DispatchQueue.main.async {
                busy=false
                if !success {pending="";report=result;return}
                if action=="preview" {
                    if result.isEmpty {run(pending);pending=""}
                    else {preview=result;report="Review the changes before continuing."}
                } else if action=="status" {
                    latest=result.components(separatedBy:"\n").first ?? "Open Actions"
                    if !quiet {report="Ready. Click the build status to view GitHub Actions."}
                } else {
                    report=result
                    if action=="build" {run("status",quiet:true)}
                }
            }
        }
    }
}
