const assert = require('node:assert/strict');
const { test } = require('node:test');
const { run, start } = require('../support/link-bridge.cjs');

const request = { action: 'copyNoteLink', library: { type: 'user' }, itemKeys: ['NOTE0001'] };

// Better Notes' getNoteLink appends `section=` with encodeURIComponent; the double mirrors that shape.
// Headings are given per note key, and lookups are recorded to catch a wrong note or non-default options.
function betterNotes(headings, received = [], lookups = []) {
    const byKey = Array.isArray(headings) ? { NOTE0001: headings } : headings;
    return { api: {
        convert: { note2link: async (target, options) => {
            received.push([target.key, options]);
            const base = 'zotero://note/u/' + target.key + '/';
            return options?.sectionName ? base + '?section=' + encodeURIComponent(options.sectionName) : base;
        } },
        note: { getNoteTreeFlattened: async (target, ...options) => {
            lookups.push([target.key, options]);
            return (byKey[target.key] || []).map(name => ({ model: { name } }));
        } },
    } };
}

test('sections open note links at a heading and label them without changing menu links', async () => {
    const env = await start();
    const received = [];
    env.Zotero.BetterNotes = betterNotes(['Overview', ' Color <meanings> & "uses" ', 'Decisions'], received);
    const result = await env.request({ ...request, sections: { NOTE0001: '  Color <meanings> & "uses"\n' } });
    assert.equal(result.status, 200);
    assert.deepEqual(result.links, [{
        uri: 'zotero://note/u/NOTE0001/?section=Color%20%3Cmeanings%3E%20%26%20%22uses%22',
        label: 'Color <meanings> & "uses" — Title < & > (Smith26)',
        html: '<a href="zotero://note/u/NOTE0001/?section=Color%20%3Cmeanings%3E%20%26%20%22uses%22">'
            + 'Color &lt;meanings&gt; &amp; &quot;uses&quot; — Title &lt; &amp; &gt; (Smith26)</a>',
        itemKey: 'NOTE0001', section: 'Color <meanings> & "uses"',
    }]);
    assert.deepEqual(received, [['NOTE0001', { sectionName: 'Color <meanings> & "uses"' }]]);
    assert.deepEqual(env.copied, []);
    const plain = await env.request(request);
    assert.deepEqual(plain.links[0], { uri: 'zotero://note/u/NOTE0001/', label: 'Title < & > (Smith26)',
        html: '<a href="zotero://note/u/NOTE0001/">Title &lt; &amp; &gt; (Smith26)</a>' });
    await run('copyNoteLink', env, { item: env.targets[3] });
    assert.equal(env.copied[0][1], 'zotero://note/u/NOTE0001/');
    assert.deepEqual(received.slice(1), [['NOTE0001', undefined], ['NOTE0001', undefined]]);
});

test('invalid sections fail before dispatch', async () => {
    const env = await start();
    env.Zotero.BetterNotes = betterNotes(['Overview']);
    for (const sections of [null, [], 'Overview', 1, { OTHER001: 'Overview' }, { NOTE0001: '' },
        { NOTE0001: ' \t\n ' }, { NOTE0001: null }, { NOTE0001: 1 }, { NOTE0001: {} }]) {
        const result = await env.request({ ...request, sections });
        assert.equal(result.status, 400);
        assert.equal(result.error.code, 'INVALID_SECTION');
    }
    for (const [action, itemKeys] of [['copySelectionLink', ['ITEM0001']], ['copyAnnotationLink', ['ANN00001']]]) {
        const result = await env.request({ ...request, action, itemKeys, sections: {} });
        assert.equal(result.error.code, 'INVALID_SECTION');
    }
    assert.equal(env.calls.length, 0);
    assert.equal((await env.request({ ...request, sections: {} })).status, 200);
});

test('missing, repeated or unsupported headings fail without links', async () => {
    for (const [headings, code] of [[['Overview'], 'SECTION_NOT_FOUND'],
        [['Methods', ' Methods '], 'AMBIGUOUS_SECTION']]) {
        const env = await start();
        env.Zotero.BetterNotes = betterNotes(headings);
        const result = await env.request({ ...request, sections: { NOTE0001: 'Methods' } });
        assert.equal(result.status, 422);
        assert.equal(result.error.code, code);
        assert.equal(result.links, undefined);
        assert.deepEqual(env.copied, []);
    }
    const env = await start();
    const result = await env.request({ ...request, sections: { NOTE0001: 'Methods' } });
    assert.equal(result.status, 422);
    assert.equal(result.error.code, 'BETTER_NOTES_UNAVAILABLE');
});

test('explicit sections cannot silently succeed with missing or inconsistent section metadata', async () => {
    const env = await start();
    env.Zotero.BetterNotes = betterNotes(['Methods']);
    const bridge = env.Zotero.ActionLinkBridge;
    const capture = bridge.capture.bind(bridge);
    for (const mutate of [link => { delete link.section; }, link => { link.section = 'Other'; },
        link => { link.itemKey = 'OTHER001'; }]) {
        bridge.capture = (...args) => {
            const sink = capture(...args);
            return sink && { ...sink, complete: links => { mutate(links[0]); sink.complete(links); } };
        };
        const result = await env.request({ ...request, sections: { NOTE0001: 'Methods' } });
        assert.equal(result.status, 500);
        assert.equal(result.error.code, 'INVALID_RESULT');
        assert.equal(result.links, undefined);
    }
    bridge.capture = capture;
    assert.equal((await env.request({ ...request, sections: { NOTE0001: 'Methods' } })).status, 200);
});

test('batches keep each note\'s section, look up only sectioned notes and use default heading options', async () => {
    const env = await start();
    env.targets.push({ ...env.targets[3], id: 6, key: 'NOTE0002' }, { ...env.targets[3], id: 7, key: 'NOTE0003' });
    const received = [];
    const lookups = [];
    env.Zotero.BetterNotes = betterNotes({ NOTE0001: ['Methods', 'Results'], NOTE0003: ['Results', 'Methods'] },
        received, lookups);
    const result = await env.request({ ...request, itemKeys: ['NOTE0003', 'NOTE0002', 'NOTE0001'],
        sections: { NOTE0001: 'Results', NOTE0003: 'Methods' } });
    assert.equal(result.status, 200);
    assert.deepEqual(result.links.map(link => [link.uri, link.itemKey, link.section]), [
        ['zotero://note/u/NOTE0003/?section=Methods', 'NOTE0003', 'Methods'],
        ['zotero://note/u/NOTE0002/', undefined, undefined],
        ['zotero://note/u/NOTE0001/?section=Results', 'NOTE0001', 'Results'],
    ]);
    assert.deepEqual(lookups, [['NOTE0003', []], ['NOTE0001', []]]);
    assert.deepEqual(received, [['NOTE0003', { sectionName: 'Methods' }], ['NOTE0002', undefined],
        ['NOTE0001', { sectionName: 'Results' }]]);
    const failed = await env.request({ ...request, itemKeys: ['NOTE0002', 'NOTE0001'],
        sections: { NOTE0001: 'Missing' } });
    assert.equal(failed.error.code, 'SECTION_NOT_FOUND');
    assert.equal(failed.links, undefined);
});

test('a failing heading lookup becomes an action error without links or clipboard writes', async () => {
    const env = await start();
    env.Zotero.BetterNotes = betterNotes(['Methods']);
    env.Zotero.BetterNotes.api.note.getNoteTreeFlattened = async () => { throw Error('lookup failed'); };
    const result = await env.request({ ...request, sections: { NOTE0001: 'Methods' } });
    assert.equal(result.status, 422);
    assert.equal(result.error.code, 'ACTION_FAILED');
    assert.equal(result.links, undefined);
    assert.deepEqual(env.copied, []);
});
