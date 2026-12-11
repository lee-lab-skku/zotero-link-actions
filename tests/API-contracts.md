# API contracts and test oracles

This reference records the API contracts behind test expectations, how coverage is measured, and which boundaries need installed-environment verification.
Unit expectations come from the supported API contracts and the repository's stated behavior, rather than copying an action's implementation into its expected result.
The reviewed references describe Zotero 10.0.1, Actions & Tags 2.6.2, toolkit 5.2.0, and Better Notes 3.3.3, with note sections reviewed against Better Notes 3.3.5.
The collection menu was reviewed against Actions & Tags 2.6.2 and Zotero 10.0.8.
They are sources for the test doubles, not a claim that these installed versions have passed an end-to-end run.

Repository-specific expectations include citation-key/title/item-key fallback, parent-attachment deduplication, HTML escaping, and keeping bridge requests separate from menu clipboard behavior.

## Action execution

These contracts govern injected arguments, dispatch, saving, and persisted metadata:

| Boundary | Source-backed contract | Local assertion |
| --- | --- | --- |
| A&T execution | [`applyAction`](https://github.com/windingwind/zotero-actions-tags/blob/v2.6.2/src/utils/actions.ts) injects `item`, `items`, `collection` for ordinary actions, only `window` for events 9/10, and no item/window arguments for event 8; `require` and `triggerType` are always provided. | The shared runner uses the persisted event. Independent runner fixtures check absent startup globals, window ownership and item/selection defaults. |
| A&T dispatch | [`dispatchActionByKey`](https://github.com/windingwind/zotero-actions-tags/blob/v2.6.2/src/modules/dispatch.ts) awaits safe execution and drops the action body's return value. Script exceptions are logged by A&T. | The bridge mock drops returns and catches script failures. Direct body tests assert propagation to this boundary; the bridge must receive an explicit result or report failure. |
| A&T saving | [`updateAction`](https://github.com/windingwind/zotero-actions-tags/blob/v2.6.2/src/utils/actions.ts) opens a modal alert on the main window when a script contains `getSelectedItems`, and [backup import](https://github.com/windingwind/zotero-actions-tags/blob/v2.6.2/src/modules/backup.ts) saves each action through it. | A unit test checks that no action source contains that text. Copy Selection Link reads the pane's selected objects and keeps `Zotero.Item` instances, as the pane's item getter does. |
| Action metadata | A&T's [`ActionData` and enums](https://github.com/windingwind/zotero-actions-tags/blob/v2.6.2/src/utils/actions.ts) persist numeric event/operation values; operations are 0 through 5. | Build validation rejects non-integers, YAML booleans, negative values and unsupported operations before publishing/writing a backup. |

## Link targets

These contracts govern URI scope, item hierarchy, and collection selection:

| Boundary | Source-backed contract | Local assertion |
| --- | --- | --- |
| Selection and PDF URIs | Zotero's [`SelectExtension` and `OpenExtension`](https://github.com/zotero/zotero/blob/10.0.1/chrome/content/zotero/ZoteroProtocolHandler.mjs) use `library` for personal items, external group IDs for group URLs, and a one-based PDF `page` parameter. `SelectExtension` also selects a collection or saved search itself at `collections/<key>` or `searches/<key>`. | Exact personal/group/collection-scoped item URIs, collection and saved-search URIs, and page-zero to page-one conversion are asserted independently. |
| Item hierarchy | [`getTopLevel`](https://github.com/zotero/zotero/blob/10.0.1/chrome/content/zotero/xpcom/data/items.js) follows [`topLevelItem`](https://github.com/zotero/zotero/blob/10.0.1/chrome/content/zotero/xpcom/data/item.js) recursively and deduplicates. | The fake resolves the complete parent chain. PDF annotations and standalone PDFs use the correct top-level label. |
| Collection selection | [`ZoteroPane`](https://github.com/zotero/zotero/blob/10.0.1/chrome/content/zotero/zoteroPane.js) exposes plural collection getters. | Mixed collection/search selections keep library scope; exactly one selected collection may scope a link. |
| Collection menu | A&T's [`triggerMenuCommand`](https://github.com/windingwind/zotero-actions-tags/blob/v2.6.2/src/modules/menu.ts) passes only the first selected collection, with every item of the selected collections, then dispatches once per item. [Zotero](https://github.com/zotero/zotero/blob/10.0.8/chrome/content/zotero/zoteroPane.js) builds that menu for every collection-tree row; for rows other than collections, A&T passes every item of their library without a collection. [Collection-tree rows](https://github.com/zotero/zotero/blob/10.0.8/chrome/content/zotero/xpcom/collectionTreeRow.js) expose their type and object. No argument names the menu that made the call, and every menu passes the `menu` trigger. A [virtualized table](https://github.com/zotero/zotero/blob/10.0.8/chrome/content/zotero/components/virtualized-table.jsx), such as the collection or item tree, focuses itself when it opens its context menu. The [item tree's item getter](https://github.com/zotero/zotero/blob/10.0.8/chrome/content/zotero/itemTree.jsx) keeps selected `Zotero.Item` instances, which include feed items. A&T's [reader menu](https://github.com/windingwind/zotero-actions-tags/blob/v2.6.2/src/utils/items.ts) passes the reader's attachment, or its selected annotations, without a collection, and a reader in its own window leaves the main window's library and its selection in place. | Menu calls with a collection, with the collection tree focused, or with items other than the library's item selection link the selected collection-tree rows. These include empty collections, and saved searches in a library whose items are all selected or that has none. Selected feed items count as selected items. Calls made while another window is in front, as from a reader window, link their items. Selections with a row that has no link of its own, and per-item calls, copy nothing. Calls without the `menu` trigger link their items, scoped to the collection they name instead of the library's selection. The doubles set focus directly, so whether the menus leave it on their trees needs the real app. |

## Transport and display

These contracts govern HTTP responses, clipboard output, and Better Notes conversion:

| Boundary | Source-backed contract | Local assertion |
| --- | --- | --- |
| HTTP endpoint | [`Zotero.Server`](https://github.com/zotero/zotero/blob/10.0.1/chrome/content/zotero/xpcom/server/server.js) supplies lowercase/case-insensitive headers and accepts an async one-argument endpoint returning `[status, contentType, body]`. | Endpoint doubles supply decoded requests and lowercase headers. Authentication, validation, malformed results, concurrent calls and bridge replacement are tested without opening sockets. |
| Clipboard | [`ClipboardHelper`](https://github.com/windingwind/zotero-plugin-toolkit/blob/v5.2.0/src/helpers/clipboard.ts) accepts separate text and HTML flavors and exposes `copy()`; it maps requested `text/unicode` to `text/plain` internally. | Doubles record the requested text/HTML before copying. They check escaping and complete output, not the operating system's clipboard representation. |
| Better Notes | [`note2link`](https://github.com/windingwind/zotero-better-notes/blob/v3.3.3/src/utils/convert.ts) delegates to [`getNoteLink`](https://github.com/windingwind/zotero-better-notes/blob/v3.3.3/src/utils/link.ts). Note links use Better Notes' own library conventions. | The converter supplies an opaque URI which copyNoteLink preserves and escapes in HTML. Tests do not reconstruct note URIs using Zotero selection-link group rules. Missing/failing converters do not produce clipboard writes or partial bridge success. |
| Better Notes sections | [`getNoteLink`](https://github.com/windingwind/zotero-better-notes/blob/v3.3.5/src/utils/link.ts) adds `section=` for a `sectionName` option, and [`scrollToSection`](https://github.com/windingwind/zotero-better-notes/blob/v3.3.5/src/utils/editor.ts) opens the first heading from [`getNoteTreeFlattened`](https://github.com/windingwind/zotero-better-notes/blob/v3.3.5/src/utils/note.ts), exposed as `api.note`, whose trimmed plain-text name equals the trimmed section. | The double returns a section URI only for a `sectionName` option and supplies heading names. Requests reject missing and repeated headings, menu calls pass no options, and section results need matching metadata. |

## Coverage interpretation

`tests/tooling/run-coverage.py` measures action bodies with Node's built-in V8 coverage and measures `build.py` with coverage.py's subprocess patch.
The runner compiles action bodies into generated async functions with the A&T argument shape and injects a test clock where needed.
Inline maps preserve original line and column positions; all workers use the same compiled file so Node can merge coverage consistently.

Generated wrappers are test infrastructure and are not release assets.
A separate fixture checks that an unexecuted return stays uncovered at its original source line, and the coverage command refuses an empty or incomplete action report.

Line coverage includes V8's physical-line accounting, and function coverage includes the generated action function.
Multiple conditions on one line can still be untested when line coverage is complete; inspect branch coverage and assertions together.
Python's statement/branch counts and V8's line/block counts have different meanings and should not be combined into one percentage.
No coverage percentage threshold is enforced.

## Integration boundaries

The unit suite requires no installed Zotero or plugins and opens no network sockets.
The separate socket test validates an HTTP client against the bridge's endpoint contract using mocked Zotero/A&T objects.
The [real-app integration verification](integration/zotero/README.md#ci-verification) uses real Zotero objects and an installed A&T plugin.
It checks persisted action definitions, actual startup dispatch, database-backed link targets, and localhost responses, while recording and checking the installed version pair.

YAML import/editor persistence, other event wiring, OS clipboard flavors, opening returned URIs, reader behavior, shared-library access, and platform differences require additional installed-environment tests.
Local mocks and coverage cannot establish those behaviors.
