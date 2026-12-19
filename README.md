# Extension Groups

Keep one icon on your Chrome toolbar. Open it to find an extension by name, group, or what it does. On a Mac, you can also launch an unpinned extension directly from the list.

<img src="docs/images/pinned.png" width="672" alt="Four pinned extensions with short descriptions and their groups. The sidebar includes AI, Web Development, Japanese, Reading and Tabs.">

The screenshots use fictional extensions. Your list comes from the Chrome profile where you install Extension Groups.

## Install in Chrome

1. [Download the source](https://github.com/asenju/extension-groups/archive/refs/heads/main.zip) and unzip it somewhere permanent, or clone this repository.
2. Open `chrome://extensions` in Chrome 127 or later and turn on **Developer mode**.
3. Click **Load unpacked** and select the [`extension` folder](extension/) containing `manifest.json`.
4. Open Chrome’s puzzle-piece menu and pin **Extension Groups**.

Grouping, search and pins work immediately. To launch extensions from the popup, [build and connect the Mac helper](mac/README.md). It requires macOS 13 or later and Accessibility access. The repository includes its Swift source.

## Find an extension

- **Search by task.** In the example above, typing `spacing` finds CSS Lens even if you forgot its name.
- **Pin a favorite.** Click its pin to put it in **Pinned** and at the top of its groups. Chrome’s toolbar stays the same.
- **File it in multiple groups.** Use the folder button to put a tool in both AI and Reading, for example. [See the group editor](extension/README.md).
- **Launch on Mac.** With the helper connected, click a name or press **Enter** in the search box to run the first enabled result on the current tab.

## Privacy and permissions

Extension Groups reads the extensions installed in the current profile and saves your groups and pins locally. It has no analytics, remote server or page content scripts. Each extension you launch still has its own permissions and privacy policy.

| Chrome permission | How the organizer uses it |
| --- | --- |
| `management` | Lists installed extensions, their icons, descriptions and enabled state. |
| `storage` | Keeps groups and pins on this device and holds launch errors for the current session. |
| `nativeMessaging` | Sends the selected extension’s name to the local Mac helper when you launch it. |

## Development

The Chrome extension runs directly from source. Run the tests from the repository root with Node.js 22 or later.

```sh
node --test extension/tests/*.test.mjs
```

See the [Chrome guide](extension/README.md) for local changes and the [Mac guide](mac/README.md) for signing, installation and troubleshooting. The bundled fonts include their [SIL Open Font License](extension/fonts/OFL.txt).
