import Foundation

// Plain-data checks for the helper's two decisions. Run them with mac/script/test.sh.
var failures = 0
func check(_ name: String, _ passed: Bool) {
    print(passed ? "ok      \(name)" : "FAILED  \(name)")
    if !passed { failures += 1 }
}

// MARK: Extension ID

// A public key made for this test. Chromium loaded an extension with it and reported the ID below.
let key = "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAmaZJx75MV2deUMnsUNHnO1bs0isBZN+uil5f0G7p0zs8LYYfa5Ldf8L2vEFi57RRK0C2iV1J6JQ7Iypw3odpoAOy1fHLrMtuc6OI0Sb95Z4QMA+voeRYu5qc8/zsm6XBLt05+BR+h61K5GyRKrGaIcWIJKjkaG5O9LiMzQRZMrYmrntgXsaFtTpNT4OAnrb05ZhGofCm5MkvHSgZQUEaX99mFxcprXs/SkG9kbB73Z2K9uV57cd8d6eJRO3/28SPi/03ye53/q5P0F/EyMSwWW5A/PA4Z2VDvg2B19nHBn9SBAACPDMq3MfKxJPzbvOhXnaSRmKJwB4JIiWMAE/9oQIDAQAB"
let folder = "/Applications/Extension Groups for Mac/extension-groups"
check("a manifest key decides the ID", extensionID(manifest: ["key": key], path: folder) == "himancdgciciokbdoeiedfpfimpfmeng")
check("without a key the folder path decides the ID", extensionID(manifest: [:], path: folder) == "hlppdnlolaejmjdihchjkgmimoolihni")
let badKeys: [Any] = ["", "not base64!", 7, NSNull()]
check("an unusable key is refused", badKeys.allSatisfy { extensionID(manifest: ["key": $0], path: folder) == nil })

// MARK: Extensions menu

struct Control: Equatable {
    var role = "AXGroup"
    var id = ""
    var label = ""
    var children: [Control] = []
}
let reader = Reader<Control>(role: { $0.role }, id: { $0.id }, label: { $0.label }, children: { $0.children })

func button(_ label: String) -> Control { Control(role: "AXButton", label: label) }
func popUp(_ id: String = "") -> Control { Control(role: "AXPopUpButton", id: id, label: "More options") }
func row(_ name: String, more: String) -> Control { Control(children: [button(name), button("Pin"), popUp(more)]) }
func menu(_ rows: [Control]) -> Control {
    let header = Control(children: [Control(role: "AXStaticText", label: "Extensions"), button("Close")])
    return Control(role: "AXWindow", children: [header, Control(role: "AXScrollArea", children: rows), button("Manage extensions")])
}
func choose(_ name: String, _ sheet: Control, _ rule: RowRule) -> String {
    switch chooseRow(named: name, in: sheet, by: rule, reading: reader) {
    case .press(let control): return "press " + control.label
    case .noRows: return "no rows"
    case .noMatch: return "no match"
    case .severalMatches: return "several"
    }
}

let known = menu([row("CSS Lens", more: "view_13"), row("Close", more: "view_13")])
let renumbered = menu([row("CSS Lens", more: "view_99"), row("Close", more: "")])

check("known ids find the row", choose("CSS Lens", known, .identifier) == "press CSS Lens")
check("known ids ignore rows without the id", choose("CSS Lens", renumbered, .identifier) == "no rows")
check("structure finds the row when the ids are gone", choose("CSS Lens", renumbered, .structure) == "press CSS Lens")
check("structure never picks the menu's own Close button", choose("Close", renumbered, .structure) == "press Close"
      && choose("Close", menu([row("CSS Lens", more: "")]), .structure) == "no match")
for rule in [RowRule.identifier, .structure] {
    check("\(rule): a partial or differently cased name is not a match",
          choose("CSS", known, rule) == "no match" && choose("css lens", known, rule) == "no match")
    check("\(rule): two rows with the name are refused",
          choose("Twin", menu([row("Twin", more: "view_13"), row("Twin", more: "view_13")]), rule) == "several")
    check("\(rule): an empty menu has no rows", choose("CSS Lens", menu([]), rule) == "no rows")
    check("\(rule): web page content is never read",
          choose("CSS Lens", Control(role: "AXWindow", children: [Control(role: "AXWebArea", children: known.children)]), rule) == "no rows")
}
check("structure refuses a button without a pop-up button",
      choose("CSS Lens", menu([Control(children: [button("CSS Lens"), button("Pin")])]), .structure) == "no rows")
check("structure refuses a pop-up button before the button",
      choose("CSS Lens", menu([Control(children: [popUp(), button("CSS Lens")])]), .structure) == "no rows")
check("structure refuses two pop-up buttons",
      choose("CSS Lens", menu([Control(children: [button("CSS Lens"), popUp(), popUp()])]), .structure) == "no rows")

print(failures == 0 ? "All checks passed." : "\(failures) failed.")
exit(failures == 0 ? 0 : 1)
