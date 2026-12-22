import AppKit
import ApplicationServices

struct LaunchError: Error {
    let message: String
    init(_ message: String) { self.message = message }
}

private func attribute(_ element: AXUIElement, _ key: String) -> CFTypeRef? {
    var result: CFTypeRef?
    AXUIElementCopyAttributeValue(element, key as CFString, &result)
    return result
}

private func string(_ element: AXUIElement, _ key: String) -> String {
    attribute(element, key) as? String ?? ""
}

private func children(_ element: AXUIElement) -> [AXUIElement] {
    attribute(element, kAXChildrenAttribute) as? [AXUIElement] ?? []
}

private func role(_ element: AXUIElement) -> String { string(element, kAXRoleAttribute) }

// Only walk Chrome's own controls. A page must never be able to supply a target.
private func firstControl(_ root: AXUIElement, depth: Int = 0,
                          matching: (AXUIElement, String) -> Bool) -> AXUIElement? {
    guard depth < 20 else { return nil }
    let kind = role(root)
    if ["AXWebArea", "AXMenuBar", "AXTabGroup", "AXTextField"].contains(kind) { return nil }
    if matching(root, kind) { return root }
    for child in children(root) {
        if let match = firstControl(child, depth: depth + 1, matching: matching) { return match }
    }
    return nil
}

private func label(_ element: AXUIElement) -> String {
    let title = string(element, kAXTitleAttribute)
    return title.isEmpty ? string(element, kAXDescriptionAttribute) : title
}

private let controls = Reader<AXUIElement>(role: role, id: { string($0, "AXDOMIdentifier") },
                                           label: label, children: children)

final class Chrome {
    private let browser: NSRunningApplication
    private let app: AXUIElement

    init() throws {
        guard let parent = NSRunningApplication(processIdentifier: getppid()),
              let bundle = parent.bundleIdentifier,
              ["com.google.Chrome", "com.google.chrome.for.testing"].contains(bundle) else {
            throw LaunchError("Open Extension Groups in Google Chrome to launch a tool.")
        }
        guard AXIsProcessTrusted() else {
            throw LaunchError("Allow Extension Groups Helper in System Settings → Privacy & Security → Accessibility, then try again.")
        }
        browser = parent
        app = AXUIElementCreateApplication(parent.processIdentifier)
        AXUIElementSetMessagingTimeout(app, 0.35)
        try checkFocus()
    }

    private func checkFocus() throws {
        guard browser.isActive && !browser.isTerminated else {
            throw LaunchError("Chrome lost focus. Return to the original tab and try again.")
        }
    }

    private var windows: [AXUIElement] {
        attribute(app, kAXWindowsAttribute) as? [AXUIElement] ?? []
    }

    private func press(_ element: AXUIElement) throws {
        try checkFocus()
        guard (attribute(element, kAXEnabledAttribute) as? Bool) == true else {
            throw LaunchError("Chrome has disabled this action on the current tab.")
        }
        guard AXUIElementPerformAction(element, kAXPressAction as CFString) == .success else {
            throw LaunchError("Chrome did not accept the click. Try its Extensions menu.")
        }
    }

    func launch(name: String) throws {
        try checkFocus()
        guard let window = windows.first(where: {string($0, kAXSubroleAttribute) == "AXStandardWindow"}),
              let menu = firstControl(window, matching: { el, kind in
                  kind == "AXPopUpButton" && (string(el, "AXDOMIdentifier") == "view_1006" || label(el) == "Extensions")
              }) else {
            throw LaunchError("Could not find Chrome’s Extensions button. Show the toolbar and try again.")
        }
        let earlier = windows
        try press(menu)
        let deadline = ProcessInfo.processInfo.systemUptime + 1.5
        repeat {
            usleep(30000)
            try checkFocus()
            guard let sheet = windows.first(where: {string($0, kAXSubroleAttribute) == "AXUnknown"}) else { continue }
            if try pressRow(named: name, in: sheet, by: .identifier) { return }
        } while ProcessInfo.processInfo.systemUptime < deadline

        // Chrome's internal ids never appeared, so a Chrome update may have changed them. Try the
        // shape of the row instead, and only in a window that opened after the click above.
        try checkFocus()
        guard let sheet = windows.first(where: { window in
            string(window, kAXSubroleAttribute) == "AXUnknown" && !earlier.contains { CFEqual($0, window) }
        }) else {
            throw LaunchError("Chrome’s Extensions menu didn’t appear. Try opening it from the toolbar.")
        }
        if try !pressRow(named: name, in: sheet, by: .structure) {
            throw LaunchError("Chrome’s Extensions menu opened, but the helper could not read its list. Choose the extension there.")
        }
    }

    /// Returns false when the sheet has no rows yet.
    private func pressRow(named name: String, in sheet: AXUIElement, by rule: RowRule) throws -> Bool {
        switch chooseRow(named: name, in: sheet, by: rule, reading: controls) {
        case .noRows:
            return false
        case .noMatch:
            throw LaunchError("No row named “\(name)” in Chrome’s Extensions menu. Check that menu for the extension.")
        case .severalMatches:
            throw LaunchError("Chrome’s Extensions menu has more than one row named “\(name)”. Choose one there.")
        case .press(let button):
            guard windows.contains(where: { CFEqual($0, sheet) }) else {
                throw LaunchError("The Extensions menu closed. Try again.")
            }
            try press(button)
            return true
        }
    }
}
