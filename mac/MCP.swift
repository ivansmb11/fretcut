import Foundation

typealias Object = [String: Any]
let files = FileManager.default

struct StudioError: LocalizedError {
  let errorDescription: String?
  init(_ message: String) { errorDescription = message }
}

// The app creates a private directory for each request. Neither the model nor the
// renderer can choose the path that receives the draft.
func folder(_ session: UUID) -> URL {
  files.temporaryDirectory.appendingPathComponent(
    "Fretcut-" + session.uuidString, isDirectory: true)
}

private func integer(_ min: Int, _ max: Int) -> Object {
  ["type": "integer", "minimum": min, "maximum": max]
}
private func choice(_ values: [String]) -> Object { ["type": "string", "enum": values] }

private let event: Object = [
  "type": "object", "additionalProperties": false, "required": ["step", "string", "fret"],
  "properties": [
    "step": integer(0, 2047), "string": integer(1, 6), "fret": integer(0, 20),
    "hold": integer(1, 2048), "slideFrom": integer(0, 20), "vibrato": ["type": "boolean"],
    "bend": ["type": "number", "minimum": 0, "maximum": 4], "release": ["type": "boolean"],
    "chord": choice(["Dm", "C", "Bb", "A", "A7", "F"]),
    "stroke": choice(["down", "up", "muteUp", "muteDown", "roll"]),
  ] as Object,
]
private let schema: Object = [
  "type": "object", "additionalProperties": false,
  "required": ["title", "instrument", "bpm", "bars", "events"],
  "properties": [
    "title": ["type": "string", "maxLength": 70] as Object,
    "instrument": choice(["cherry", "guitar", "jazz", "precision", "rick"]),
    "bpm": integer(40, 240), "bars": integer(1, 128),
    "events": ["type": "array", "minItems": 1, "maxItems": 2048, "items": event] as Object,
    "pedals": [
      "type": "object", "additionalProperties": false,
      "properties": Dictionary(
        uniqueKeysWithValues: ["drive", "chorus", "delay", "reverb"].map { ($0, integer(0, 100)) }),
    ] as Object,
  ] as Object,
]
let arrangementDescription =
  "Send a draft to Fretcut for review. 4/4, 16 steps per bar. Use unique zero-based steps below bars*16. Hold in steps, bend in semitones. String 1 is high E on guitars (cherry Strat or guitar), high G on four-string bass. Optional guitar chord and stroke override string and fret. Pedals 0-100."

// Structured Outputs requires every property to be named in required.
// Keep Claude's existing MCP schema and make unused expressions nullable here.
func arrangementSchema() -> Object {
  var result = schema
  var props = result["properties"] as! Object
  var events = props["events"] as! Object
  var note = event
  var fields = note["properties"] as! Object
  for key in fields.keys where !["step", "string", "fret", "hold"].contains(key) {
    fields[key] = ["anyOf": [fields[key]!, ["type": "null"]]]
  }
  note["properties"] = fields
  note["required"] = fields.keys.sorted()
  events["items"] = note
  props["events"] = events
  var pedals = props["pedals"] as! Object
  pedals["required"] = (pedals["properties"] as! Object).keys.sorted()
  props["pedals"] = pedals
  result["properties"] = props
  result["required"] = props.keys.sorted()
  return result
}

private let tool: Object = [
  "name": "create_riff",
  "description": arrangementDescription,
  "inputSchema": schema,
]

func runServer(_ id: UUID) {
  let target = folder(id).appendingPathComponent("draft.json")
  while let line = readLine() {
    guard let request = try? JSONSerialization.jsonObject(with: Data(line.utf8)) as? Object,
      let call = request["id"], let method = request["method"] as? String
    else { continue }
    let params = request["params"] as? Object ?? [:]
    var reply: Object = ["jsonrpc": "2.0", "id": call]
    switch method {
    case "initialize":
      let versions = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"]
      let version = params["protocolVersion"] as? String ?? ""
      reply["result"] =
        [
          "protocolVersion": versions.contains(version) ? version : versions[0],
          "capabilities": ["tools": Object()],
          "serverInfo": ["name": "fretcut", "version": "1.1.0"],
        ] as Object
    case "ping": reply["result"] = Object()
    case "tools/list": reply["result"] = ["tools": [tool]]
    case "tools/call":
      do {
        guard params["name"] as? String == "create_riff",
          let draft = params["arguments"] as? Object,
          let events = draft["events"] as? [Object], let bars = draft["bars"] as? Int,
          (1...128).contains(bars), !events.isEmpty, events.count <= bars * 16,
          let bpm = draft["bpm"] as? Int, (40...240).contains(bpm),
          let title = draft["title"] as? String, !title.isEmpty, title.count <= 70,
          let kind = draft["instrument"] as? String,
          ["cherry", "guitar", "jazz", "precision", "rick"].contains(kind)
        else { throw StudioError("Check title, instrument, bars, bpm and events.") }
        var used = Set<Int>()
        let strings = ["cherry", "guitar"].contains(kind) ? 6 : 4
        for note in events {
          guard let i = note["step"] as? Int, (0..<bars * 16).contains(i), used.insert(i).inserted,
            let string = note["string"] as? Int, (1...strings).contains(string),
            let fret = note["fret"] as? Int, (0...20).contains(fret)
          else { throw StudioError("Invalid string, fret or step. Steps must be unique.") }
        }
        let data = try JSONSerialization.data(withJSONObject: draft)
        guard data.count <= 1_000_000 else { throw StudioError("Draft too large.") }
        try data.write(to: target, options: .atomic)
        reply["result"] = [
          "content": [["type": "text", "text": "Draft sent to Fretcut for review."]]
        ]
      } catch {
        reply["result"] =
          ["isError": true, "content": [["type": "text", "text": error.localizedDescription]]]
          as Object
      }
    default: reply["error"] = ["code": -32601, "message": "Method not found"] as Object
    }
    if var bytes = try? JSONSerialization.data(withJSONObject: reply) {
      bytes.append(10)
      FileHandle.standardOutput.write(bytes)
    }
  }
}
