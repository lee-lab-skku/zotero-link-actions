# Zotero link actions

Zotero link actions copy links to library items, collections, saved searches, PDF annotations, and Better Notes notes from Zotero's menus.
They run as JavaScript actions in the [Actions & Tags](https://github.com/windingwind/zotero-actions-tags) plugin.
Agent Link Bridge serves the same links to local scripts and agents, and the bundled zot-jot skill guides agents through requesting and validating them.

## Requirements

The actions need Zotero and the following plugins:

- **Zotero 10** with a compatible version of **Actions & Tags**.
- **[Better Notes](https://github.com/windingwind/zotero-better-notes)** for Copy Note Link.
- **Better BibTeX** (optional) for citation keys in link labels; without it, labels fall back to item titles or keys.

Each release backup records the Zotero and Actions & Tags versions used for automated real-app verification, along with its UTC creation time.
Actions & Tags shows these values in its standard import details.
Those checks cover bridge and copylink behavior on that pair, not every action or optional plugin; see [verification scope](tests/integration/zotero/README.md#ci-verification) for details.

## Installation

Install and update the actions by importing the YAML backup:

1. Download `actions-zotero.yml` from [Releases](https://github.com/lee-lab-skku/zotero-link-actions/releases).
1. In Zotero, open **Settings &rightarrow; Actions & Tags**, click **Import**, and select the file.
1. Verify that Agent Link Bridge and the three copylink actions are enabled.
1. Restart Zotero to load Agent Link Bridge.

To update later, import the backup from the desired release and restart Zotero.
Menu copying works right after import; [agent access](#agent-access) needs further setup.

## Copying links

Each copylink action adds a menu command that copies a labeled link:

| Action | Menu | Copied link |
| --- | --- | --- |
| Copy Selection Link | Item menu, PDF reader, and collection menu | A `zotero://select` link labeled with the citation key, title, or item key, or a collection or saved-search link. |
| Copy Annotation Link | PDF reader annotation menu | A `zotero://open-pdf` link with the annotation key, page, and annotation preview. |
| Copy Note Link | Item menu for notes | A Better Notes `zotero://note` link labeled with the note title, or its key when untitled, and, when available, the parent item's citation key. |

Copy Selection Link supports standalone attachments and avoids duplicate links when both a parent and its attachments are selected.
In the library tab, it preserves a single selected collection when the item belongs to it; multiple or mixed collection and search selections use library-level links.

From the collection menu, it links each selected collection or saved search itself.
A collection's label gives its path from the top-level collection, such as `Projects / Kinetics`, and a saved search's label is its name.
When the selection includes another row, such as a library, Unfiled Items, or the trash, which has no link of its own, it copies nothing.

Annotation previews show the first eight whitespace-separated words, preserving the spaces and line breaks between them.
They include `...` only when words are omitted and display as `<preview> (<citation key, title, or item key>, p. <page>)`.
Empty or whitespace-only annotations, including area and image annotations, show `p. <page> (citation key, title, or item key)` instead.
The page uses Zotero's annotation page label when available, otherwise the one-based PDF page number.

## Agent access

Agent Link Bridge starts with Zotero and serves the copylink actions to authenticated local clients at `POST /action-links`.
It returns the same links as the menu commands without changing the clipboard or UI selection.
Bridge clients can also select [annotation word ranges](skills/zot-jot/references/api.md#annotation-word-ranges), add [annotation prefixes](skills/zot-jot/references/api.md#annotation-prefixes) with an automatic separator, or link a note at one of its [sections](skills/zot-jot/references/api.md#note-sections).
They can also [link collections and saved searches](skills/zot-jot/references/api.md#collection-and-saved-search-links) themselves.

The bridge only generates links and looks nothing up, so clients supply their targets' keys and library.
Word ranges and sections also need the annotation text and the note's headings.
A Zotero library-access tool provides them; for example, `zotero-cli` from [zotero-mcp](https://github.com/54yyyu/zotero-mcp) searches items, lists collections and libraries, and reads annotations and notes.

[Agent link setup](docs/agent-links.md) covers profile authentication, client configuration, skill installation, and troubleshooting.
The installable [zot-jot skill](skills/zot-jot/SKILL.md) guides agents through target selection, requests, result validation, and failures.

## Contributing

[CONTRIBUTING.md](CONTRIBUTING.md) covers development setup, contribution requirements, and the action and distribution contracts.
[CHANGELOG.md](CHANGELOG.md) records release history.
The following guides cover building, testing, and releasing the actions:

- [Documentation](docs/README.md) covers client setup, documentation changes, builds, and releases.
- [Test suites](tests/README.md) describes suite scope, local checks, coverage, and manual release checks.

## AI disclosure

AI coding tools have assisted with API compatibility updates, code review, documentation, and regression tests.

## License and credits

The actions, build scripts, tests, and their documentation are licensed under the GNU Affero General Public License v3.0 or later.
The zot-jot skill, which is installed and reused independently, is licensed under CC BY 4.0.
Repository configuration files are dedicated to the public domain under CC0 1.0.
[`REUSE.toml`](REUSE.toml) and per-file SPDX headers assign each file its license and copyright holders, following the [REUSE](https://reuse.software/) specification.
The license texts are in [`LICENSES/`](LICENSES/).

This project is based on community discussions and contributions in [zotero-actions-tags](https://github.com/windingwind/zotero-actions-tags).
The copylink actions began from the script by windingwind and garth74 in [discussion #115](https://github.com/windingwind/zotero-actions-tags/discussions/115), and their source files retain its authors' copyright notices.
