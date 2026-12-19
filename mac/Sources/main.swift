import AppKit
import ApplicationServices
import CryptoKit

let host = "org.extensiongroups.launcher"
let appName = "Extension Groups Helper"
let fm = FileManager.default
let support = fm.homeDirectoryForCurrentUser.appendingPathComponent("Library/Application Support/Google")
let executable = Bundle.main.executableURL!.path
let registration = support.appendingPathComponent("Chrome/NativeMessagingHosts/").appendingPathComponent(host + ".json")

func register(folder: String) throws {
    // Chrome hashes the physical path. Foundation can shorten /private/tmp to /tmp.
    guard let resolved = realpath(folder, nil) else {
        throw LaunchError("Choose an existing extension folder.")
    }
    defer { free(resolved) }
    let physicalPath = String(cString: resolved)
    let directory = URL(fileURLWithPath: physicalPath)
    let json = try Data(contentsOf: directory.appendingPathComponent("manifest.json"))
    guard let manifest = try JSONSerialization.jsonObject(with: json) as? [String: Any],
          manifest["name"] as? String == "Extension Groups", manifest["key"] == nil else {
        throw LaunchError("Choose the unpacked Extension Groups folder.")
    }
    // Chrome derives an unpacked, keyless extension's ID from its absolute path.
    let alphabet = Array("abcdefghijklmnop")
    let id = String(SHA256.hash(data: Data(physicalPath.utf8)).prefix(16)
        .flatMap { [alphabet[Int($0 >> 4)], alphabet[Int($0 & 15)]] })
    let dir = registration.deletingLastPathComponent()
    let config: [String: Any] = ["name": host, "type": "stdio", "description": appName,
                                 "path": executable, "allowed_origins": ["chrome-extension://\(id)/"]]
    try fm.createDirectory(at: dir, withIntermediateDirectories: true)
    let data = try JSONSerialization.data(withJSONObject: config, options: [.prettyPrinted, .withoutEscapingSlashes])
    try data.write(to: registration, options: .atomic)
    print("Connected \(id) at \(registration.path)")
}

func requestAccess() {
    let key = kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String
    if !AXIsProcessTrustedWithOptions([key: true] as CFDictionary) {
        NSWorkspace.shared.open(URL(string: "x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility")!)
    }
}

// Only a user opening the app can change the connection. Chrome uses serve() below.
func connectFolder() -> Bool {
    let app = Bundle.main.bundleURL
    if app.pathComponents.contains("AppTranslocation") {
        let warning = NSAlert()
        warning.messageText = "Move the folder to Applications"
        warning.informativeText = "Chrome needs a permanent path. In Finder, move the entire Extension Groups for Mac folder into Applications, then reopen the helper there."
        warning.runModal()
        return false
    }
    let included = app.deletingLastPathComponent().appendingPathComponent("extension-groups")
    let hasFolder = fm.fileExists(atPath: included.appendingPathComponent("manifest.json").path)
    let alert = NSAlert()
    alert.messageText = "Connect Extension Groups to Chrome"
    alert.informativeText = hasFolder
        ? "Load the extension-groups folder beside this app in Chrome. Connect it to launch your extensions from the organizer. Connecting replaces any previous folder connection."
        : "Choose the folder you loaded in Chrome. Connecting replaces any previous folder connection."
    if hasFolder { alert.addButton(withTitle: "Connect") }
    alert.addButton(withTitle: "Choose Folder…")
    alert.addButton(withTitle: "Cancel").keyEquivalent = "\u{1b}"
    let choice = alert.runModal()
    let folder: URL
    if hasFolder && choice == .alertFirstButtonReturn {
        folder = included
    } else if choice == (hasFolder ? .alertSecondButtonReturn : .alertFirstButtonReturn) {
        let picker = NSOpenPanel()
        picker.canChooseDirectories = true
        picker.canChooseFiles = false
        picker.allowsMultipleSelection = false
        picker.prompt = "Connect"
        picker.message = "Choose the Extension Groups folder containing manifest.json."
        guard picker.runModal() == .OK, let selected = picker.url else { return false }
        folder = selected
    } else {
        return false
    }
    do {
        try register(folder: folder.path)
        return true
    } catch {
        let warning = NSAlert()
        warning.messageText = "Could not connect to Chrome"
        warning.informativeText = "Check that the folder contains the Extension Groups manifest.json file and that Chrome’s NativeMessagingHosts folder is writable. Reopen the helper to try again."
        warning.runModal()
        return false
    }
}

func settings() {
    let app = NSApplication.shared
    app.setActivationPolicy(.accessory)
    app.activate(ignoringOtherApps: true)
    // Source installs can already be registered by build_and_run.sh.
    let current = (try? Data(contentsOf: registration)).flatMap {
        try? JSONSerialization.jsonObject(with: $0) as? [String: Any]
    }
    if current?["path"] as? String != executable && !connectFolder() { return }

    let alert = NSAlert()
    alert.messageText = "Extension Groups is connected"
    let trusted = AXIsProcessTrusted()
    if trusted {
        alert.informativeText = "Accessibility is on. In Chrome, open Extension Groups and select an extension to run it on your current tab."
        alert.addButton(withTitle: "Done")
    } else {
        alert.informativeText = "To launch a tool, the helper clicks its button in Chrome’s Extensions menu. Allow Extension Groups Helper in Privacy & Security → Accessibility. If it’s missing, add this app with the + button."
        alert.addButton(withTitle: "Open Accessibility")
    }
    alert.addButton(withTitle: "Change Folder…")
    if !trusted { alert.addButton(withTitle: "Cancel") }
    let choice = alert.runModal()
    if choice == .alertFirstButtonReturn && !trusted {
        requestAccess()
    } else if choice == .alertSecondButtonReturn {
        _ = connectFolder()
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
