import AppKit
import ApplicationServices
import CryptoKit

let host = "org.extensiongroups.launcher"
let appName = "Extension Groups Helper"
let fm = FileManager.default
let support = fm.homeDirectoryForCurrentUser.appendingPathComponent("Library/Application Support/Google")
let executable = Bundle.main.executableURL!.path

func register(folder: String) throws {
    let directory = URL(fileURLWithPath: folder).standardizedFileURL.resolvingSymlinksInPath()
    let json = try Data(contentsOf: directory.appendingPathComponent("manifest.json"))
    guard let manifest = try JSONSerialization.jsonObject(with: json) as? [String: Any],
          manifest["name"] as? String == "Extension Groups", manifest["key"] == nil else {
        throw LaunchError("Choose the unpacked Extension Groups folder.")
    }
    // Chrome derives an unpacked, keyless extension's ID from its absolute path.
    let alphabet = Array("abcdefghijklmnop")
    let id = String(SHA256.hash(data: Data(directory.path.utf8)).prefix(16)
        .flatMap { [alphabet[Int($0 >> 4)], alphabet[Int($0 & 15)]] })
    let dir = support.appendingPathComponent("Chrome/NativeMessagingHosts")
    let dest = dir.appendingPathComponent(host + ".json")
    let config: [String: Any] = ["name": host, "type": "stdio", "description": appName,
                                 "path": executable, "allowed_origins": ["chrome-extension://\(id)/"]]
    try fm.createDirectory(at: dir, withIntermediateDirectories: true)
    let data = try JSONSerialization.data(withJSONObject: config, options: [.prettyPrinted, .withoutEscapingSlashes])
    try data.write(to: dest, options: .atomic)
    print("Connected \(id) at \(dest.path)")
}

func requestAccess() {
    let key = kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String
    if !AXIsProcessTrustedWithOptions([key: true] as CFDictionary) {
        NSWorkspace.shared.open(URL(string: "x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility")!)
    }
}

func settings() {
    let app = NSApplication.shared
    app.setActivationPolicy(.accessory)
    app.activate(ignoringOtherApps: true)
    let alert = NSAlert()
    alert.messageText = appName
    if AXIsProcessTrusted() {
        alert.informativeText = "Accessibility is on. In Chrome, open Extension Groups and select an extension to run it on your current tab. You can close this window."
        alert.addButton(withTitle: "Done")
    } else {
        alert.informativeText = "Allow Extension Groups Helper in Privacy & Security → Accessibility. It uses Chrome’s Extensions menu to click the tool you choose. If the helper is missing, add it from Applications."
        alert.addButton(withTitle: "Open Accessibility")
        alert.addButton(withTitle: "Cancel")
    }
    if alert.runModal() == .alertFirstButtonReturn && !AXIsProcessTrusted() {
        requestAccess()
    }
}

struct Request: Decodable {
    let action: String
    let name: String?
}

func readExactly(_ count: Int) throws -> Data {
    var data = Data()
    while data.count < count {
        guard let piece = try FileHandle.standardInput.read(upToCount: count - data.count),
              !piece.isEmpty else { throw LaunchError("Chrome closed the connection.") }
        data.append(piece)
    }
    return data
}

func receive() throws -> Request {
    let bytes = try readExactly(4)
    let length = Int(bytes.withUnsafeBytes { $0.loadUnaligned(as: UInt32.self) })
    guard length > 0 && length <= 8192 else { throw LaunchError("Invalid request size.") }
    return try JSONDecoder().decode(Request.self, from: readExactly(length))
}

func send(_ payload: [String: String]) throws {
    let data = try JSONEncoder().encode(payload)
    var length = UInt32(data.count)
    var frame = Data(bytes: &length, count: 4)
    frame.append(data)
    try FileHandle.standardOutput.write(contentsOf: frame)
}

func serve(_ origin: String) throws {
    guard origin.range(of: #"^chrome-extension://[a-p]{32}/$"#, options: .regularExpression) != nil else {
        throw LaunchError("Unexpected origin.")
    }
    // Chrome enforces the single allowed origin in the registered native host manifest.
    guard try receive().action == "prepare" else { throw LaunchError("Unexpected request.") }
    let chrome = try Chrome()
    try send(["status":"ready"])
    let request = try receive()
    guard request.action == "launch", let name = request.name, !name.isEmpty else {
        throw LaunchError("No extension was selected.")
    }
    try chrome.launch(name: name)
    try send(["status":"pressed"])
}

let args = CommandLine.arguments
if args.count == 2 && args[1] == "--request-access" {
    requestAccess()
} else if args.count == 3 && args[1] == "--register" {
    do { try register(folder: args[2]) }
    catch { fputs("Could not connect the extension folder.\n", stderr); exit(1) }
} else if args.count > 1 && args[1].hasPrefix("chrome-extension:") {
    do { try serve(args[1]) }
    catch {
        try? send(["status":"error", "message":(error as? LaunchError)?.message ?? "Could not read Chrome’s request."])
        exit(1)
    }
} else {
    settings()
}
