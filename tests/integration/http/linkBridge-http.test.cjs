const assert = require('node:assert/strict');
const { test } = require('node:test');
const http = require('node:http');
const { start, selection } = require('../../support/link-bridge.cjs');

test('HTTP client receives the endpoint JSON contract through a real socket with a return-dropping dispatcher', async t => {
    const env = await start();
    const Endpoint = env.Zotero.Server.Endpoints['/action-links'];
    const server = http.createServer(async (req, res) => {
        let body = '';
        for await (const chunk of req) body += chunk;
        const [status, type, text] = await new Endpoint().init({ headers: req.headers, data: JSON.parse(body) });
        res.writeHead(status, { 'content-type': type }); res.end(text);
    });
    await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', resolve);
    });
    t.after(() => new Promise(resolve => server.close(resolve)));
    const request = data => fetch(`http://127.0.0.1:${server.address().port}/action-links`, {
        method: 'POST', headers: { 'content-type': 'application/json',
            'x-action-link-token': env.prefs.get('actionsTags.actions.linkBridgeToken') },
        body: JSON.stringify(data),
    });
    const reply = await request(selection);
    assert.equal(reply.status, 200);
    const result = await reply.json();
    assert.equal(result.links[0].uri, 'zotero://select/library/items/ITEM0001');
    const collected = await request({ action: 'copySelectionLink', library: { type: 'user' },
        collectionKeys: ['COLL0001'], searchKeys: ['SEARCH01'] });
    assert.equal(collected.status, 200);
    assert.deepEqual((await collected.json()).links, [{ uri: 'zotero://select/library/collections/COLL0001',
        label: 'Top & <A> / Child', collectionKey: 'COLL0001',
        html: '<a href="zotero://select/library/collections/COLL0001">Top &amp; &lt;A&gt; / Child</a>' },
    { uri: 'zotero://select/library/searches/SEARCH01', label: 'Recent & <B>', searchKey: 'SEARCH01',
        html: '<a href="zotero://select/library/searches/SEARCH01">Recent &amp; &lt;B&gt;</a>' }]);
    env.targets[2].annotationText = 'one two\n<three> four &five six seven eight nine';
    const annotation = { ...selection, action: 'copyAnnotationLink', itemKeys: ['ANN00001'],
        wordRanges: { ANN00001: { start: 2, end: 5 } } };
    const ranged = await request(annotation);
    assert.equal(ranged.status, 200);
    const link = (await ranged.json()).links[0];
    assert.equal(link.itemKey, 'ANN00001');
    assert.deepEqual(link.wordRange, { start: 2, end: 5, totalWords: 9 });
    assert.equal(link.label, '... <three> four &five... (Smith26, p. 3)');
    assert.equal(link.html, `<a href="${link.uri}">... &lt;three&gt; four &amp;five... (Smith26, p. 3)</a>`);
    const invalid = await request({ ...annotation, wordRanges: { ANN00001: { start: 2, end: 10 } } });
    assert.equal(invalid.status, 422);
    assert.equal((await invalid.json()).error.code, 'WORD_RANGE_OUT_OF_BOUNDS');
    env.targets[2].annotationText = '';
    env.targets[2].annotationPageLabel = 'iv';
    const prefixed = await request({ ...annotation, wordRanges: undefined,
        prefixes: { ANN00001: ' Figure <3> ' } });
    assert.equal(prefixed.status, 200);
    const areaLink = (await prefixed.json()).links[0];
    assert.equal(areaLink.prefix, 'Figure <3>');
    assert.equal(areaLink.label, 'Figure <3> — p. iv (Smith26)');
    assert.equal(areaLink.html, `<a href="${areaLink.uri}">Figure &lt;3&gt; — p. iv (Smith26)</a>`);
    assert.equal(areaLink.uri, link.uri);
    assert.deepEqual(areaLink.wordRange, { start: 0, end: 0, totalWords: 0 });
    env.Zotero.BetterNotes.api.note = { getNoteTreeFlattened: async () => [{ model: { name: 'A <b> & c' } }] };
    env.Zotero.BetterNotes.api.convert.note2link = async (target, options) => 'zotero://note/u/' + target.key
        + '/' + (options ? '?section=' + encodeURIComponent(options.sectionName) : '');
    const sectioned = await request({ ...selection, action: 'copyNoteLink', itemKeys: ['NOTE0001'],
        sections: { NOTE0001: ' A <b> & c ' } });
    assert.equal(sectioned.status, 200);
    const noteLink = (await sectioned.json()).links[0];
    assert.equal(noteLink.uri, 'zotero://note/u/NOTE0001/?section=A%20%3Cb%3E%20%26%20c');
    assert.equal(noteLink.section, 'A <b> & c');
    assert.equal(noteLink.html, `<a href="${noteLink.uri.replace(/&/g, '&amp;')}">A &lt;b&gt; &amp; c — Title &lt; &amp; &gt; (Smith26)</a>`);
    const missing = await request({ ...selection, action: 'copyNoteLink', itemKeys: ['NOTE0001'],
        sections: { NOTE0001: 'Other' } });
    assert.equal(missing.status, 422);
    assert.equal((await missing.json()).error.code, 'SECTION_NOT_FOUND');
    assert.equal((await request(selection)).status, 200);
    assert.deepEqual(env.copied, []);
});
