# Organize extensions in Chrome

[Load this folder in Chrome](../README.md#install-in-chrome), then open Extension Groups from the toolbar. On first use, it suggests **AI**, **Web Development** and **Japanese** groups, but only those that match the name of an installed extension. Look in **Ungrouped** for unmatched tools and later installs.

## Add a tool to more than one group

Click the folder beside an extension, select every group where you want it to appear and click **Save**. In this example, Page Notes AI appears in both AI and Reading.

<img src="../docs/images/groups.png" width="672" alt="The Edit groups screen for Page Notes AI with AI and Reading checked.">

To organize several extensions at once, click **New group**, name it and check the extensions you want. Select a group and click **Edit group** to rename it, change its members or delete it. Deleting a group leaves the extensions installed.

## Find a tool quickly

| Control | What it does |
| --- | --- |
| Search | Matches names, group names and short descriptions within the selected list. Choose **All extensions** to search everywhere. |
| Pin | Adds the tool to **Pinned**. Click again to remove it. |
| Arrow beside a row | Opens the extension’s details in Chrome, including its enabled state. |
| Up and Down | Moves between the search box and enabled results. |
| Enter | With the [Mac helper](../mac/README.md) connected, launches the first enabled search result or the focused extension. Without it, opens that extension’s options, or its Chrome details if it has none. |

The organizer shortens each extension’s own description locally. If the extension supplies no description, you can still find it by name or group.

## Save or load your groups

Click **Save or load groups** at the bottom of the organizer. **Save groups to a file** downloads your groups and pins as JSON, with the names and IDs of the extensions in them. **Load groups from a file** lists what will change and asks before it replaces your current groups and pins. Extensions are matched by ID. Those you have not installed stay in the loaded groups.

## Update a local copy

Keep the folder in place. After updating the files, open `chrome://extensions` and click the reload button on **Extension Groups**. Moving an unpacked extension can change its ID, separate it from its saved groups and break its connection to the Mac helper. If you need to move it, save your groups to a file first and load that file afterward.
