# Action link API

The Agent Link Bridge exposes the three copylink actions through Zotero's existing local HTTP server.
This reference defines requests, collection and saved-search links, annotation word ranges and prefixes, note sections, responses, and failures.
Read it before constructing a request or diagnosing a response.
The server must be enabled and the bridge and updated copylink actions must be enabled and loaded in the same profile.

## Request

Requests identify the copylink action, explicit library scope, and target keys for `POST /action-links`.

### Authentication and example

Send JSON with `Content-Type: application/json` and `X-Action-Link-Token`.
For example, in Bash, with the token already stored in the environment:

```sh
curl --fail-with-body --silent --show-error --max-time 15 \
  http://127.0.0.1:23119/action-links \
  -H 'Content-Type: application/json' \
  -H "X-Action-Link-Token: $ACTION_LINK_TOKEN" \
  --data '{"action":"copySelectionLink","library":{"type":"group","id":100},"itemKeys":["ABCD1234"]}'
```

Replace the example group ID and item keys with locally available values.
For My Library, use `"library":{"type":"user"}` without an ID.

### Request fields

The JSON body accepts these fields:

| Field | Contract |
| --- | --- |
| `action` | `copySelectionLink`, `copyAnnotationLink`, or `copyNoteLink` only |
| `library` | `{ "type": "group", "id": groupID }` or `{ "type": "user" }`; a group ID is not Zotero's internal library ID |
| `itemKeys` | Nonempty array of eight-character uppercase Zotero item keys, all in the specified library; duplicate keys are removed; omitted when `collectionKeys` or `searchKeys` is given |
| `collectionKey` | Optional, only for `copySelectionLink`; an existing collection in that library |
| `collectionKeys` | Optional, only for `copySelectionLink` and in place of `itemKeys` and `collectionKey`; a nonempty array of collection keys in that library, as defined in [Collection and saved-search links](#collection-and-saved-search-links) |
| `searchKeys` | Optional, like `collectionKeys`, for saved searches in that library |
| `wordRanges` | Optional, only for `copyAnnotationLink`; maps keys from `itemKeys` to `{ "start": integer, "end": optional integer }` as defined in [Annotation word ranges](#annotation-word-ranges) |
| `prefixes` | Optional, only for `copyAnnotationLink`; maps keys from `itemKeys` to plain-text strings to prepend with an automatic separator |
| `sections` | Optional, only for `copyNoteLink`; maps keys from `itemKeys` to heading text, as defined in [Note sections](#note-sections) |

### Target resolution

A selection request runs once for the supplied items, and a collection or saved-search request runs once per target.
Child attachment targets resolve to their parent and duplicate parent links are removed.
With no `collectionKey`, links use the library path even if a collection is currently selected in the UI.
With a collection key, only items belonging to that collection receive a collection path.

An annotation request requires PDF annotation keys and includes the attachment, page, and annotation key in the URI.
A note request requires note keys and a compatible Better Notes installation.
Both run sequentially per item.
Better BibTeX is optional; labels fall back to titles or keys.

## Collection and saved-search links

The `collectionKeys` and `searchKeys` fields link collections and saved searches themselves rather than items inside them.
This topic defines the request, the labels, and the metadata that confirms each target.

### Target fields and order

Name the targets by key in place of `itemKeys`:

```json
{
  "action": "copySelectionLink",
  "library": { "type": "group", "id": 100 },
  "collectionKeys": ["COLL0001", "COLL0002"],
  "searchKeys": ["SRCH0001"]
}
```

Each link selects its target in Zotero's library pane, as in `zotero://select/groups/100/collections/COLL0001` or `zotero://select/groups/100/searches/SRCH0001`.
Links list the collections and then the saved searches, each in request order, and duplicate keys produce one link.
A missing or deleted target fails the whole batch with `COLLECTION_NOT_FOUND` or `SEARCH_NOT_FOUND`.

### Labels

A collection's label gives its path from its top-level collection, separated by ` / `, such as `Projects / Kinetics`, so it shows where the collection sits.
A saved search's label is its name.
Zotero does not require unique names, and a name can contain ` / `, so a label describes its target without identifying it.
The key in the URI identifies the target.

### Applied target metadata

Each returned link includes `collectionKey` or `searchKey`; verify it against the request before using the link.
Old bridges reject a request without `itemKeys` as `INVALID_REQUEST`, and an old selection action returns no result, which the current bridge reports as `MISSING_RESULT`.
The current bridge also rejects a result without the matching key with `INVALID_RESULT`.
Import the updated bridge and selection action together and restart Zotero; update the separately installed skill as well.

## Annotation word ranges

The `wordRanges` field selects annotation passages and requires applied metadata that confirms each selection.
This topic defines word counting, range fields, and compatibility checks.

### Preview words

Annotation previews, including menu calls and requests without ranges, show at most the first eight words.
A word is a maximal non-whitespace sequence, as matched by JavaScript `/\S+/gu`; repeated spaces, tabs and line breaks separate words without adding empty words.
Punctuation stays attached: `don't` and `state-of-the-art` each count as one word.
The preview preserves the original whitespace between selected words, excludes whitespace before the first and after the last selected word, and displays as `<preview> (<citation key, title, or item key>, p. <page>)`.

Empty and whitespace-only annotations, including area/image annotations, show `p. <page> (citation key, title, or item key)`.
The page uses the trimmed annotation page label when nonempty, otherwise the one-based PDF page number.
Comments are not used as previews, and the URI always uses the physical PDF page number regardless of its displayed label.

### Selecting a passage

Use `wordRanges` to select different passages from annotations in one batch:

```json
{
  "action": "copyAnnotationLink",
  "library": { "type": "user" },
  "itemKeys": ["ANN00001", "ANN00002", "ANN00003"],
  "wordRanges": {
    "ANN00001": { "start": 2, "end": 5 },
    "ANN00002": { "start": 5 }
  }
}
```

`start` is a required zero-based word index, included in the selection.
`end` is an optional exclusive word index; omission selects through the last word.
Thus `{ "start": 2, "end": 5 }` selects the third, fourth and fifth words, and `{ "start": 0 }` selects the entire annotation without the default eight-word limit.
All indices must be nonnegative safe integers, and a supplied `end` must be greater than `start`.

Each range key must appear in `itemKeys`.
Keys absent from `wordRanges`, including all keys when the map is empty, use the default first eight words.
Duplicate item keys still produce one link, in first-occurrence request order; requesting several passages from the same annotation requires separate requests.

<!-- markdownlint-disable-next-line MD038 -->
Omitting words before the selected passage adds `... ` before the selected text; omitting words after it adds `...` after the text.
For `The quick brown fox jumps over the lazy dog.` on page 5, selecting `[2, 5)` produces `... brown fox jumps... (citationKey, p. 5)`.
Only the label changes; the URI still opens the original annotation, not a new PDF text selection.

### Applied range metadata

Every updated annotation action returns `itemKey` and the actual applied `wordRange` alongside `uri`, `label`, and `html`:

```json
{
  "itemKey": "ANN00001",
  "wordRange": { "start": 2, "end": 5, "totalWords": 9 }
}
```

The response resolves an omitted `end` to the actual word count.
Default previews report `start: 0` and `end: min(8, totalWords)`; empty default previews report all three numbers as zero.
Explicit ranges must select at least one word and fit entirely within the annotation.
They are never clamped or replaced with a default preview, and one invalid target fails the batch without partial links.

### Validation and compatibility

Compute indices programmatically from the same annotation text using the [preview word rule](#preview-words); do not estimate character offsets or count words from a normalized PDF transcription.
An edit to the annotation text can change which words occupy a range.
For explicit requests, verify each returned `itemKey`, `wordRange.start`, and `wordRange.end` against the request, resolving an omitted end using `totalWords`.

Old bridges can ignore `wordRanges`, so HTTP 200 alone does not confirm that the requested passage was selected.
Treat missing or mismatched metadata as unsupported or invalid, and do not use the result as the requested passage.
The current bridge rejects annotation results without matching `itemKey` and `wordRange` metadata with `INVALID_RESULT`.

## Annotation prefixes

The `prefixes` field adds plain text to annotation labels without changing their targets or selected word ranges.
This topic defines prefix formatting and the response metadata needed to confirm support.

### Prefix fields and formatting

Use `prefixes` to prepend custom text to individual annotation link labels:

```json
{
  "action": "copyAnnotationLink",
  "library": { "type": "user" },
  "itemKeys": ["ANN00001"],
  "prefixes": { "ANN00001": "Figure 3" }
}
```

For an area annotation on page 5, this produces `Figure 3 — p. 5 (citationKey)`.
The bridge trims leading and trailing whitespace from each prefix; internal text and whitespace are preserved.
The action adds a space, em dash, and space (` — `) automatically between a nonempty prefix and the ordinary label.
Do not include that separator in the supplied prefix.

An empty or whitespace-only prefix adds neither text nor a separator.
Missing keys, or an empty map, leave the corresponding labels unchanged.
Every map key must appear in `itemKeys`, and every value must be a string.

Prefixes also work with text annotations and `wordRanges`: `Context — ... selected words... (citationKey)`.
They do not count toward word ranges or the eight-word preview limit, and they do not make an explicit range on empty annotation text valid.
Prefixes are plain text, escaped in `html`; they do not alter the URI, saved annotation, or clipboard.
Duplicate item keys produce one link as usual.

### Applied prefix metadata

For each explicitly supplied prefix, the returned link includes `prefix` containing the trimmed string, including `""` for an empty prefix.
Verify that `itemKey` and `prefix` match the request before using the link.

Old bridges may ignore `prefixes`; HTTP 200 without matching metadata does not confirm support.
Import the updated bridge and annotation action together and restart Zotero; update the separately installed skill as well.

## Note sections

The `sections` field opens a note link at one of the note's headings, using Better Notes' section links.
This topic defines heading matching, labels, and the metadata that confirms each section.

### Section fields and matching

Use `sections` to link notes at a heading each:

```json
{
  "action": "copyNoteLink",
  "library": { "type": "user" },
  "itemKeys": ["NOTE0001", "NOTE0002"],
  "sections": { "NOTE0001": "Color meanings" }
}
```

Each value is the heading's plain text, as displayed, trimmed of surrounding whitespace before matching.
Better Notes reads heading names with entities decoded and markup removed, so send `A & B`, not `A &amp; B`.
It must equal exactly one heading of that note, also compared after trimming; case, punctuation and inner spacing count.

A missing heading fails with `SECTION_NOT_FOUND` and a repeated one with `AMBIGUOUS_SECTION`.
Better Notes would open the first matching heading, so a request cannot say which of the repeated headings it means.
Keys absent from `sections` produce ordinary note links.

The returned URI is Better Notes' own section link, such as `zotero://note/u/NOTE0001/?section=Color%20meanings`.
Better Notes opens it in a note tab at that heading.
Opened inside a Better Notes note tab or workspace window, it shows the heading in that workspace's side preview instead.
Renaming the heading breaks the link's section, while the note itself still opens.

The label puts the section before the note label with an automatic ` — ` separator, as in `Color meanings — _Annotations`.
Like prefixes, the section text is escaped in `html`.

### Applied section metadata

For each explicitly requested section, the returned link includes `itemKey` and `section` containing the trimmed heading text.
Verify both against the request before using the link.

Old bridges ignore `sections` and return a plain note link, so HTTP 200 without matching metadata does not confirm support.
The current bridge rejects a section result without matching metadata with `INVALID_RESULT`, which an old note action produces.
Import the updated bridge and note action together and restart Zotero; update the separately installed skill as well.

## Response and failures

The bridge returns structured success or error responses for a complete batch.
This topic defines output fields, HTTP statuses, annotation and section errors, and recovery conditions.

### Successful response

A successful request returns HTTP 200:

```json
{
  "ok": true,
  "links": [
    {
      "uri": "zotero://select/groups/100/items/ABCD1234",
      "label": "Smith2026",
      "html": "<a href=\"zotero://select/groups/100/items/ABCD1234\">Smith2026</a>"
    }
  ]
}
```

Choose the returned fields to match the requested output format:

| Output | Returned fields |
| --- | --- |
| Plain URL | `uri` |
| HTML | The action's escaped `html` representation |
| Other formatted link, such as Markdown | `uri` and the plain-text `label` |

Requests do not copy to the clipboard or show action messages.
Existing menu invocations continue to copy their usual plain URL and HTML content.

### HTTP errors

Errors have `{ "ok": false, "error": { "code": "…", "message": "…" } }`:

| HTTP status | Meaning |
| --- | --- |
| 400 | Unsupported action or invalid request, library, collection scope, word range, prefix, or section |
| 403 | Missing/incorrect token, or a browser Origin header |
| 404 | Item or collection missing/deleted in the specified library |
| 409 | Another request is running; retry after it finishes |
| 422 | Copylink action rejected its target, word range, or section, or its conversion failed |
| 500 | Unexpected failure, malformed result, or old copylink script that does not report a result |
| 503 | Bridge or requested action missing/disabled, or bridge replaced during a request |

A batch returns all links or an error; it never returns partial results.
There is no request queue.
Browser access is not enabled.
Unsupported methods or content types can be rejected by Zotero's server before the bridge runs, with Zotero's own response format.

### Annotation errors

Annotation options have these error codes:

| Code | HTTP status | Meaning |
| --- | --- | --- |
| `INVALID_WORD_RANGE` | 400 | Malformed maps, keys outside `itemKeys`, wrong-action use, invalid numbers, or reversed/empty ranges |
| `WORD_RANGE_OUT_OF_BOUNDS` | 422 | A structurally valid range exceeds the annotation word count, including an explicit range on empty text |
| `INVALID_PREFIX` | 400 | Malformed maps, keys outside `itemKeys`, wrong-action use, or non-string values |
| `INVALID_RESULT` | 500 | Includes missing or mismatched annotation keys, applied ranges, or prefixes |

### Collection and saved-search errors

Collections and saved searches have these error codes:

| Code | HTTP status | Meaning |
| --- | --- | --- |
| `INVALID_REQUEST` | 400 | Includes `collectionKeys` or `searchKeys` with another action, `itemKeys`, or `collectionKey` |
| `INVALID_COLLECTION` | 400 | A malformed `collectionKey` or `collectionKeys`, or `collectionKey` with another action |
| `INVALID_SEARCH` | 400 | A malformed `searchKeys` |
| `COLLECTION_NOT_FOUND` | 404 | A requested collection is missing or deleted in the specified library |
| `SEARCH_NOT_FOUND` | 404 | A requested saved search is missing or deleted in the specified library |
| `INVALID_RESULT` | 500 | Includes a missing or mismatched collection or saved-search key |

### Section errors

Note sections have these error codes:

| Code | HTTP status | Meaning |
| --- | --- | --- |
| `INVALID_SECTION` | 400 | Malformed maps, keys outside `itemKeys`, wrong-action use, non-string values, or empty heading text |
| `SECTION_NOT_FOUND` | 422 | No heading of the note has the requested text |
| `AMBIGUOUS_SECTION` | 422 | More than one heading of the note has the requested text |
| `BETTER_NOTES_UNAVAILABLE` | 422 | Better Notes, or its heading lookup for sections, is unavailable |
| `INVALID_RESULT` | 500 | Includes a missing or mismatched note key or section |

### Recovery conditions

If you receive `MISSING_RESULT`, import the updated three copylink actions together with the bridge.
If the connection is refused, check the server preference, port, startup action, and profile.
If note conversion fails, check that Better Notes is installed and compatible.
A client timeout does not cancel an action already running; wait before retrying.

After `SECTION_NOT_FOUND` or `AMBIGUOUS_SECTION`, read the note's headings as plain text and retry with one heading's exact text.
A repeated heading cannot be linked until it is renamed.
