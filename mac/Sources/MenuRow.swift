/// How to read one control. Chrome.swift reads live ones and the tests read plain data.
struct Reader<Element> {
    let role: (Element) -> String
    let id: (Element) -> String
    let label: (Element) -> String
    let children: (Element) -> [Element]
}

enum RowRule {
    /// The row holds Chrome's own More options button.
    case identifier
    /// Chrome's internal ids have changed: a button followed by a single pop-up button.
    case structure
}

enum RowChoice<Element> {
    case press(Element)
    case noRows, noMatch, severalMatches
}

// The first control in each row is its action. Pin and More options are siblings.
// Only accept an action with the matching menu structure, even for names like "Close".
private func actionButtons<Element>(_ element: Element, by rule: RowRule, _ read: Reader<Element>,
                                    depth: Int = 0) -> [Element] {
    guard depth < 20 else { return [] }
    let kind = read.role(element)
    guard ["AXWindow", "AXGroup", "AXScrollArea", "AXList", "AXRow"].contains(kind) else { return [] }
    let controls = read.children(element)
    if let first = controls.first, controls.count >= 2, read.role(first) == "AXButton" {
        let isRow: Bool
        switch rule {
        case .identifier:
            isRow = controls.dropFirst().contains(where: {
                read.role($0) == "AXPopUpButton" && read.id($0) == "view_13"
            })
        case .structure:
            isRow = controls.dropFirst().filter { read.role($0) == "AXPopUpButton" }.count == 1
        }
        if isRow { return [first] }
    }
    return controls.flatMap { actionButtons($0, by: rule, read, depth: depth + 1) }
}

/// The one button in Chrome's Extensions menu that runs the named extension.
func chooseRow<Element>(named name: String, in sheet: Element, by rule: RowRule,
                        reading read: Reader<Element>) -> RowChoice<Element> {
    let buttons = actionButtons(sheet, by: rule, read)
    guard !buttons.isEmpty else { return .noRows }
    let matches = buttons.filter { read.label($0) == name }
    guard let match = matches.first else { return .noMatch }
    return matches.count == 1 ? .press(match) : .severalMatches
}
