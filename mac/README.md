# Extension Groups Helper for Mac

Click an extension’s name in a group to run it on the active tab, even when it’s unpinned from Chrome’s toolbar. The helper opens Chrome’s Extensions menu and presses the matching button using macOS Accessibility.

<img src="../docs/images/launch.png" width="672" alt="The Web Development group in dark mode, with CSS Lens pinned above four other example tools.">

## Install the Mac bundle

[Download the Mac ZIP](https://github.com/asenju/extension-groups/releases/latest/download/extension-groups-mac.zip) for macOS 13 or later on Apple silicon or Intel. It includes both the app and the extension. No Terminal commands or Xcode installation are needed.

The helper has an ad hoc signature and has not been notarized by Apple. macOS may block it. If the warning says Apple cannot verify the developer, review [Apple’s guidance](https://support.apple.com/en-us/102445). Only if you trust the download, go to **System Settings → Privacy & Security**, find the blocked app and choose **Open Anyway**. Stop if macOS reports malware or damage.

1. Unzip the download and move the entire **Extension Groups for Mac** folder into Applications. Keep the helper and the **extension-groups** folder together.
2. [Load the included extension in Chrome](../README.md#install-in-chrome). If you already installed Extension Groups, keep that copy and skip loading a second one.
3. Open **Extension Groups Helper** inside the folder you moved. Click **Connect** for the included copy. To use an existing installation, click **Choose Folder** and select the folder you originally loaded in Chrome.
4. Click **Open Accessibility**. Enable **Extension Groups Helper** in **System Settings → Privacy & Security → Accessibility**. If it’s missing, click **+** and select the app.
5. Return to a regular web page. Open Extension Groups and select a tool with a toolbar action. Keep Chrome in front while the helper opens it.

## What the helper can do

Accessibility is a broad macOS permission. Review the [menu interaction code](Sources/Chrome.swift) and [message handler](Sources/main.swift) before granting it. The helper looks for the selected action in Chrome’s own controls and skips web page content. It stops if it can’t identify a single matching button.

The helper registers `org.extensiongroups.launcher` for one unpacked extension ID. The organizer checks the active window and tab before it asks the helper to press the button. The launch request contains the extension name, with no page text or URL.

## Troubleshooting

- **Chrome can’t reach the helper.** Reopen the helper and use **Change Folder** to select the exact folder you loaded in Chrome. Keep both the app and extension in place.
- **Accessibility is off after a rebuild.** The default build uses an ad hoc signature. You may need to remove the old Accessibility entry and add the rebuilt app. To use a local signing identity, set `CODE_SIGN_IDENTITY` before building.
- **The action is unavailable.** Try the same extension in Chrome’s puzzle-piece menu on that tab. If two enabled extensions have identical names, use Chrome’s menu to choose between them. Changes to Chrome’s menu layout can also prevent the helper from finding the button.

## Remove the helper

Turn off its Accessibility access, remove **Extension Groups Helper.app** while keeping the extension folder in place and remove the following registration file. In Finder, use **Go → Go to Folder** to locate it.

```text
~/Library/Application Support/Google/Chrome/NativeMessagingHosts/org.extensiongroups.launcher.json
```

The organizer still supports search, groups and pins without the helper. The next name you select shows an error. After that, selecting a name opens the extension’s options or Chrome details.

## Build from source

For development, load the repository’s `extension/` folder in Chrome. Install the Xcode Command Line Tools with Swift and run these commands from the repository root.

```sh
./mac/script/build_and_run.sh --install
open "/Applications/Extension Groups Helper.app"
```

This installs the app in Applications and connects your checkout automatically. Use `--build` to compile without installing. Run `./mac/script/test.sh` to check how the helper calculates the extension ID and chooses a menu row. To make both downloadable ZIPs and their checksums, run `./mac/script/package.sh` from a clean checkout. The script builds both CPU architectures, signs the app ad hoc and writes the files to `mac/dist/release/`.
