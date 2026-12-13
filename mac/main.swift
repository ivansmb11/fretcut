import AppKit
import WebKit

final class ExportFile {
  let id = UUID().uuidString
  let target: URL
  let temp: URL
  let handle: FileHandle
  init(_ url: URL) throws {
    target = url
    temp = url.deletingLastPathComponent().appendingPathComponent(".fretcut-" + id)
    try Data().write(to: temp, options: .withoutOverwriting)
    handle = try FileHandle(forWritingTo: temp)
  }
  func finish() throws {
    try handle.close()
    if files.fileExists(atPath: target.path) {
      _ = try files.replaceItemAt(target, withItemAt: temp)
    } else {
      try files.moveItem(at: temp, to: target)
    }
  }
  deinit {
    try? handle.close()
    try? files.removeItem(at: temp)
  }
}

final class Editor: NSObject, NSApplicationDelegate, WKUIDelegate, WKNavigationDelegate,
  WKScriptMessageHandlerWithReply
{
  var window: NSWindow!
  let page = Bundle.main.url(forResource: "Fretcut", withExtension: "html")!
  var export: ExportFile?
  var session: AssistantSession?
  let chat = ChatGPT()
  weak var editorView: WKWebView?

  @objc func projectCommand(_ sender: NSMenuItem) {
    guard let command = sender.representedObject as? String, let view = editorView, view.url == page
    else { return }
    view.callAsyncJavaScript(
      "window.projectCommand(command)", arguments: ["command": command], in: nil, in: .page,
      completionHandler: nil)
  }

  func applicationDidFinishLaunching(_ notification: Notification) {
    let menu = NSMenu()
    let main = NSMenu()
    menu.addItem(withTitle: "", action: nil, keyEquivalent: "").submenu = main
    main.addItem(
      withTitle: "Acerca de Fretcut",
      action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
    main.addItem(
      withTitle: "Ocultar Fretcut", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
    main.addItem(
      withTitle: "Salir de Fretcut", action: #selector(NSApplication.terminate(_:)),
      keyEquivalent: "q")
    let fileMenu = NSMenu(title: "Archivo")
    menu.addItem(withTitle: "", action: nil, keyEquivalent: "").submenu = fileMenu
    for (title, key, cmd) in [
      ("Mis proyectos", "l", "home"), ("Nuevo proyecto…", "n", "new"),
      ("Abrir proyecto…", "o", "open"),
      ("Guardar una copia…", "s", "save"), ("Cerrar proyecto", "w", "home"),
      ("Crear con IA…", "i", "compose"),
    ] {
      let item = fileMenu.addItem(
        withTitle: title, action: #selector(projectCommand(_:)), keyEquivalent: key)
      item.target = self
      item.representedObject = cmd
    }
    let edit = NSMenu(title: "Edición")
    menu.addItem(withTitle: "", action: nil, keyEquivalent: "").submenu = edit
    for (name, cmd, key) in [
      ("Deshacer", "undo:", "z"), ("Rehacer", "redo:", "Z"), ("Cortar", "cut:", "x"),
      ("Copiar", "copy:", "c"), ("Pegar", "paste:", "v"), ("Seleccionar todo", "selectAll:", "a"),
    ] {
      edit.addItem(withTitle: name, action: NSSelectorFromString(cmd), keyEquivalent: key)
    }
    NSApp.mainMenu = menu
    let settings = WKWebViewConfiguration()
    settings.preferences.isElementFullscreenEnabled = true
    settings.mediaTypesRequiringUserActionForPlayback = []
    settings.userContentController.addScriptMessageHandler(
      self, contentWorld: .page, name: "fretcut")
    let view = WKWebView(frame: .zero, configuration: settings)
    editorView = view
    view.uiDelegate = self
    view.navigationDelegate = self
    let screen = NSScreen.main?.visibleFrame.size ?? NSSize(width: 1350, height: 900)
    let frame = NSRect(
      x: 0, y: 0, width: min(1510, screen.width - 32), height: min(970, screen.height - 62))
    window = NSWindow(
      contentRect: frame, styleMask: [.titled, .resizable, .closable, .miniaturizable],
      backing: .buffered, defer: false)
    window.title = "Fretcut"
    window.appearance = NSAppearance(named: .darkAqua)
    window.backgroundColor = NSColor(white: 0.09, alpha: 1)
    window.minSize = NSSize(width: 920, height: 620)
    window.contentView = view
    window.center()
    window.setFrameAutosaveName("Fretcut")
    window.makeKeyAndOrderFront(nil)
    view.loadFileURL(page, allowingReadAccessTo: page)
    NSApp.activate(ignoringOtherApps: true)
  }

  func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
  func applicationWillTerminate(_ notification: Notification) {
    chat.cancel()
    export = nil
    session = nil
  }

  func webView(
    _ view: WKWebView, decidePolicyFor action: WKNavigationAction,
    decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
  ) {
    decisionHandler(
      action.request.url == page && action.targetFrame?.isMainFrame == true ? .allow : .cancel)
  }

  func webView(
    _ view: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
    initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void
  ) {
    guard frame.isMainFrame && view.url == page else {
      completionHandler(nil)
      return
    }
    let picker = NSOpenPanel()
    picker.canChooseDirectories = false
    picker.allowsMultipleSelection = false
    picker.beginSheetModal(for: window) { result in
      completionHandler(result == .OK ? picker.urls : nil)
    }
  }

  func userContentController(
    _ controller: WKUserContentController, didReceive message: WKScriptMessage,
    replyHandler reply: @escaping (Any?, String?) -> Void
  ) {
    guard message.frameInfo.isMainFrame, message.webView?.url == page,
      let body = message.body as? Object
    else {
      reply(nil, "Origen desconocido.")
      return
    }
    let id = body["id"] as? String
    do {
      switch body["action"] as? String {
      case "account", "loginChat", "generate", "cancelChat":
        chat.handle(body, reply: reply)
      case "compose":
        let assistant = AssistantSession()
        try assistant.open(
          provider: body["provider"] as? String ?? "", prompt: body["prompt"] as? String ?? "")
        session = assistant
        reply(assistant.id.uuidString, nil)
      case "poll":
        guard let assistant = session, assistant.id.uuidString == id else {
          reply(nil, nil)
          return
        }
        reply(try assistant.takeDraft() ?? NSNull(), nil)
      case "save":
        guard export == nil, let name = body["name"] as? String,
          ["mp4", "webm", "wav", "json"].contains((name as NSString).pathExtension)
        else {
          throw StudioError("No se puede iniciar este guardado.")
        }
        let panel = NSSavePanel()
        panel.nameFieldStringValue = (name as NSString).lastPathComponent
        panel.canCreateDirectories = true
        panel.beginSheetModal(for: window) { result in
          guard result == .OK, let url = panel.url else {
            reply(NSNull(), nil)
            return
          }
          do {
            let item = try ExportFile(url)
            self.export = item
            reply(item.id, nil)
          } catch { reply(nil, error.localizedDescription) }
        }
      case "write", "discard", "finish":
        guard let item = export, item.id == id else { throw StudioError("Guardado no disponible.") }
        if body["action"] as? String == "write" {
          guard let encoded = body["chunk"] as? String, encoded.utf8.count <= 1_048_576,
            let data = Data(base64Encoded: encoded)
          else { throw StudioError("Datos incompletos.") }
          try item.handle.write(contentsOf: data)
        } else {
          export = nil
          if body["action"] as? String == "finish" { try item.finish() }
        }
        reply(true, nil)
      default: throw StudioError("Acción no disponible.")
      }
    } catch { reply(nil, error.localizedDescription) }
  }
}

if CommandLine.arguments.count == 3, CommandLine.arguments[1] == "--mcp",
  let uuid = UUID(uuidString: CommandLine.arguments[2])
{
  runServer(uuid)
} else {
  let app = NSApplication.shared
  let delegate = Editor()
  app.setActivationPolicy(.regular)
  app.delegate = delegate
  app.run()
}
