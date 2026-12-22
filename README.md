# Extension Groups

Keep one icon on your Chrome toolbar. Open it to find an extension by name, group, or what it does. On a Mac, you can also launch an unpinned extension directly from the list.

<img src="docs/images/pinned.png" width="672" alt="Four pinned extensions with short descriptions and their groups. The sidebar includes AI, Web Development, Japanese, Reading and Tabs.">

The screenshots use fictional extensions. Your list comes from the Chrome profile where you install Extension Groups.

## Download

| Download | What you get |
| --- | --- |
| [Mac bundle](https://github.com/asenju/extension-groups/releases/latest/download/extension-groups-mac.zip) | Chrome extension and prebuilt helper for Apple silicon and Intel Macs running macOS 13 or later. |
| [Chrome only](https://github.com/asenju/extension-groups/releases/latest/download/extension-groups-chrome.zip) | Group, search and pin extensions in Chrome 127 or later. Direct launching requires the Mac helper. |

Choose one ZIP. No build tools are required. The Mac app is ad hoc signed and **has not been notarized by Apple**. macOS may block it on first open. Read the [Mac setup guide](mac/README.md) before you proceed. [Release notes and SHA-256 checksums](https://github.com/asenju/extension-groups/releases/latest) are available on GitHub.

## Install in Chrome

1. Unzip the download. On Mac, move the whole **Extension Groups for Mac** folder to Applications. For Chrome only, keep the **extension-groups** folder somewhere permanent.
2. Open `chrome://extensions` in Chrome 127 or later and turn on **Developer mode**.
3. Click **Load unpacked** and select the **extension-groups** folder containing `manifest.json`. If you cloned the source, select [`extension/`](extension/) instead.
4. Open Chrome’s puzzle-piece menu and pin **Extension Groups**.
5. To launch unpinned tools on a Mac, open **Extension Groups Helper** beside the extension folder, click **Connect** and [enable Accessibility](mac/README.md#install-the-mac-bundle).

## Find an extension

- **Search by task.** In the example above, typing `spacing` finds CSS Lens even if you forgot its name.
- **Pin a favorite.** Click its pin to put it in **Pinned** and at the top of its groups. Chrome’s toolbar stays the same.
- **File it in multiple groups.** Use the folder button to put a tool in both AI and Reading, for example. [See the group editor](extension/README.md).
- **Launch on Mac.** With the helper connected, click a name or press **Enter** in the search box to run the first enabled result on the current tab. Without the helper, this opens the extension’s options, or its Chrome details if it has none.

## Privacy and permissions

Extension Groups reads the extensions installed in the current profile and saves your groups and pins locally. It has no analytics, remote server or page content scripts. Each extension you launch still has its own permissions and privacy policy.

| Chrome permission | How the organizer uses it |
| --- | --- |
| `management` | Lists installed extensions, their icons, descriptions and enabled state. |
| `storage` | Keeps groups and pins on this device, remembers whether the Mac helper is available and holds launch errors for the current session. |
| `nativeMessaging` | Checks whether the local Mac helper is available and sends it the selected extension’s name when you launch it. |

## Development

The Chrome extension runs directly from source. Run the tests from the repository root with Node.js 22 or later.

```sh
node --test extension/tests/*.test.mjs
```

See the [Chrome guide](extension/README.md) for local changes and the [Mac guide](mac/README.md) for signing, installation and troubleshooting. The bundled fonts include their [SIL Open Font License](extension/fonts/OFL.txt).
