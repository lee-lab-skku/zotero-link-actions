// SPDX-FileCopyrightText: 2023-2024 windingwind, garth74
// SPDX-FileCopyrightText: 2025-2026 Advanced Additive Manufacturing Systems Laboratory, Sungkyunkwan University
// SPDX-License-Identifier: AGPL-3.0-or-later
// @author windingwind, garth74, mirinae3145
// @link https://github.com/lee-lab-skku/zotero-link-actions
// @see https://github.com/windingwind/zotero-actions-tags/discussions/115

const Zotero = require('Zotero');
const Services = require('Services');

const trigger = typeof triggerType === 'undefined' ? null : triggerType;
const sink = Zotero.ActionLinkBridge?.capture('copySelectionLink', item, items, collection, trigger);

try {

    // Actions & Tags calls scripts once for the selection and then for each item.
    if (item)
        return;

    function escapeHTML(value) {
        return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;')
            .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function libraryURI(libraryID) {
        const library = Zotero.Libraries.get(libraryID);
        return library.libraryType === 'group' ? `groups/${library.groupID}` : 'library';
    }

    function copy(links, message) {
        const clipboard = new Zotero.ActionsTags.api.utils.ClipboardHelper();
        clipboard.addText(links.map(link => link.uri).join("\n"), "text/unicode");
        clipboard.addText(links.map(link => link.html).join("<br>"), "text/html");
        clipboard.copy();
        return message;
    }

    // Collections and saved searches have select URIs of their own; `kind` is their URI segment.
    // Zotero does not require unique names, so a label only describes its target and the key identifies it.
    // A collection's label gives its path from the top-level collection, which places it among the others.
    function treeLink(target, kind) {
        const names = [];
        for (let entry = target; entry; entry = kind === 'collections' && entry.parentID
            && Zotero.Collections.get(entry.parentID))
            names.unshift(entry.name);
        const uri = `zotero://select/${libraryURI(target.libraryID)}/${kind}/${target.key}`;
        const label = names.join(' / ');
        return { uri, label, html: `<a href="${escapeHTML(uri)}">${escapeHTML(label)}</a>`,
            ...(sink ? { [kind === 'collections' ? 'collectionKey' : 'searchKey']: target.key } : {}) };
    }

    if (sink?.tree) {
        sink.complete([treeLink(sink.tree.target, sink.tree.kind)]);
        return;
    }

    let selectedCollection = collection || null;
    if (!sink) {
        const pane = Zotero.getActiveZoteroPane();
        const mainWindow = Zotero.getMainWindow();
        // A reader in its own window passes its attachment or selected annotations while the main window
        // can still show the library, so the library's selection applies only when the main window is in front.
        const inLibrary = pane && mainWindow?.Zotero_Tabs?.selectedType === 'library'
            && Services.wm.getMostRecentWindow(null) === mainWindow;
        // The collection-tree menu passes its first selected collection, or for other rows every item
        // of their library, and the item menu exactly the selected items. No argument names the menu,
        // and a row whose library holds only the selected items, or no items, passes what an item-menu
        // call could. Opening either menu focuses its tree, so the focused tree decides those calls.
        function fromCollectionTree() {
            if (mainWindow.document?.activeElement?.closest?.('#zotero-collections-tree'))
                return true;
            if (!pane.getSelectedObjects)
                return false;
            // Items outside the item selection also mark the collection-tree menu. The selected rows are
            // read as objects, keeping items and feed items with the pane's own test: Actions & Tags opens
            // a modal warning when it saves or imports a script that names the pane's item getter.
            const selectedIDs = new Set(pane.getSelectedObjects()
                .filter(object => object instanceof Zotero.Item).map(object => object.id));
            return !!items?.some(entry => !selectedIDs.has(entry.id));
        }
        // Only menus pass the menu trigger. Other callers, such as scripts dispatching the action,
        // name the collection that scopes their item links, which the library's selection does not replace.
        if (trigger === 'menu' && (collection || (inLibrary && fromCollectionTree()))) {
            let targets = [[collection, 'collections']];
            if (inLibrary) {
                const rows = pane.getCollectionTreeRows();
                if (!rows.length || rows.some(row => !row.isCollection() && !row.isSearch()))
                    return "Select only collections or saved searches to copy their links.";
                targets = rows.map(row => [row.ref, row.isSearch() ? 'searches' : 'collections']);
            }
            return copy(targets.map(([target, kind]) => treeLink(target, kind)),
                "Copied Zotero collection or saved search link to clipboard.");
        }
        if (!collection && inLibrary) {
            const collections = pane.getSelectedCollections();
            const rows = pane.getCollectionTreeRows();
            if (rows.length === 1 && collections.length === 1)
                selectedCollection = collections[0];
        }
    }

    if (!items?.length)
        return;

    function parseURI(target) {
        const inCollection = selectedCollection
            && selectedCollection.libraryID === target.libraryID
            && target.getCollections().includes(selectedCollection.id);
        const collectionURI = inCollection ? `collections/${selectedCollection.key}/` : '';
        const uri = `zotero://select/${libraryURI(target.libraryID)}/${collectionURI}items/${target.key}`;
        const text = (target.isRegularItem() && target.getField('citationKey'))
            || target.getField('title') || target.key;
        return { uri, label: String(text), html: `<a href="${escapeHTML(uri)}">${escapeHTML(text)}</a>` };
    }

    const targets = items.map(target => target.isAttachment() && target.parentItem
        ? target.parentItem : target);
    const links = [...new Map(targets.map(target => [target.id, target])).values()].map(parseURI);
    if (sink) {
        sink.complete(links);
        return;
    }
    return copy(links, "Copied Zotero selection link to clipboard.");

} catch (error) {
    if (!sink)
        throw error;
    sink.fail('ACTION_FAILED', error.message || String(error));
}
