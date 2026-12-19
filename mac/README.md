# Extension Groups Helper for Mac

Click an extension’s name in a group to run it on the active tab, even when it’s unpinned from Chrome’s toolbar. The helper opens Chrome’s Extensions menu and presses the matching button using macOS Accessibility.

<img src="../docs/images/launch.png" width="672" alt="The Web Development group in dark mode, with CSS Lens pinned above four other example tools.">

## Build and connect

You need macOS 13 or later, Google Chrome, and the Xcode Command Line Tools with Swift. [Load the Chrome extension](../README.md#install-in-chrome) from the same checkout first.

From the repository root, run the following commands.

```sh
./mac/script/build_and_run.sh --install
open "/Applications/Extension Groups Helper.app"
```

The installer builds the app, copies it to Applications and registers the local `extension/` folder with Chrome. You need permission to write to Applications.

1. Open **System Settings → Privacy & Security → Accessibility**. Enable **Extension Groups Helper**. If it’s missing, click **+** and choose the app in Applications.
2. Return to a regular web page in Chrome. Open Extension Groups and select an enabled extension that has a toolbar action.
3. Keep Chrome in front until the action runs. A popup, a side panel or a change on the page depends on the extension you selected.

## What the helper can do

Accessibility is a broad macOS permission. Review the [menu interaction code](Sources/Chrome.swift) and [message handler](Sources/main.swift) before granting it. The helper looks for the selected action in Chrome’s own controls and skips web page content. It stops if it can’t identify a single matching button.

The installer registers `org.extensiongroups.launcher` for one unpacked extension ID. The organizer checks the active window and tab before it asks the helper to press the button. The launch request contains the extension name, with no page text or URL.

## Troubleshooting

- **Chrome can’t reach the helper.** Check that you loaded `extension/` from the checkout you used to install the app. Run the install command again after moving the folder.
- **Accessibility is off after a rebuild.** The default build uses an ad hoc signature. You may need to remove the old Accessibility entry and add the rebuilt app. To use a local signing identity, set `CODE_SIGN_IDENTITY` before building.
- **The action is unavailable.** Try the same extension in Chrome’s puzzle-piece menu on that tab. If two enabled extensions have identical names, use Chrome’s menu to choose between them. Changes to Chrome’s menu layout can also prevent the helper from finding the button.

To build without installing or registering the app, run `./mac/script/build_and_run.sh --build`. The output goes in `mac/dist/`.

## Remove the helper

Turn off its Accessibility access, move **Extension Groups Helper.app** out of Applications and remove the following registration file. In Finder, use **Go → Go to Folder** to locate it.

```text
~/Library/Application Support/Google/Chrome/NativeMessagingHosts/org.extensiongroups.launcher.json
```

The organizer still supports search, groups and pins without the helper.
