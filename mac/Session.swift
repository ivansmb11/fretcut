import AppKit

private func quoted(_ s: String) -> String {
  "'" + s.replacingOccurrences(of: "'", with: "'\\''") + "'"
}

final class AssistantSession {
  let id = UUID()
  var url: URL { folder(id) }
  deinit { try? files.removeItem(at: url) }

  func open(provider: String, prompt: String) throws {
    guard ["codex", "claude"].contains(provider), !prompt.isEmpty, prompt.count <= 3000,
      let binary = Bundle.main.executableURL?.path
    else { throw StudioError("Petición inválida.") }
    let home = files.homeDirectoryForCurrentUser.path
    let search = [
      home + "/.local/bin", "/opt/homebrew/bin", "/usr/local/bin", home + "/.npm-global/bin",
    ]
    guard
      let program = search.map({ $0 + "/" + provider }).first(where: {
        files.isExecutableFile(atPath: $0)
      })
    else {
      throw StudioError(
        "Instala " + provider
          + " en ~/.local/bin, /opt/homebrew/bin o /usr/local/bin e inicia sesión en Terminal.")
    }
    try files.createDirectory(
      at: url, withIntermediateDirectories: false, attributes: [.posixPermissions: 0o700])
    let command = url.appendingPathComponent("Fretcut.command")
    let args = ["--mcp", id.uuidString]
    let options: [String]
    if provider == "codex" {
      let encoder = JSONEncoder()
      encoder.outputFormatting = [.withoutEscapingSlashes]
      let path = String(decoding: try encoder.encode(binary), as: UTF8.self)
      let arguments = String(decoding: try encoder.encode(args), as: UTF8.self)
      options = [
        "-c", "mcp_servers.fretcut.command=" + path, "-c", "mcp_servers.fretcut.args=" + arguments,
      ]
    } else {
      let config = url.appendingPathComponent("servers.json")
      let server: Object = ["type": "stdio", "command": binary, "args": args]
      try JSONSerialization.data(withJSONObject: ["mcpServers": ["fretcut": server]]).write(
        to: config)
      options = ["--strict-mcp-config", "--mcp-config", config.path]
    }
    let text = """
      Compón un arreglo para Fretcut siguiendo esta descripción musical. No leas archivos ni ejecutes comandos.
      Devuelve el arreglo mediante la herramienta MCP fretcut create_riff para que lo revise en el editor.
      \(prompt)
      """
    try text.write(to: url.appendingPathComponent("prompt.txt"), atomically: true, encoding: .utf8)
    // Prompt is data loaded into a single argument. Never interpolate it as shell source.
    let script = """
      #!/bin/zsh
      cd -- \(quoted(url.path)) || exit 1
      export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
      exec \( ([program]+options).map(quoted).joined(separator:" ") ) -- "$(/bin/cat prompt.txt)"
      """
    try script.write(to: command, atomically: true, encoding: .utf8)
    try files.setAttributes([.posixPermissions: 0o700], ofItemAtPath: command.path)
    guard NSWorkspace.shared.open(command) else { throw StudioError("No se pudo abrir Terminal.") }
  }

  func takeDraft() throws -> Any? {
    let file = url.appendingPathComponent("draft.json")
    if !files.fileExists(atPath: file.path) { return nil }
    let data = try Data(contentsOf: file)
    try files.removeItem(at: file)
    return try JSONSerialization.jsonObject(with: data)
  }
}
