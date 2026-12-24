const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../../main/resources/META-INF/resources');
const create = require(path.join(root, 'shopify/js/segment-preview-pager.js'));
const tick = () => new Promise(resolve => setImmediate(resolve));
function fixture() {
    const calls = [], pages = [], summaries = [];
    const request = (body, signal) => new Promise((resolve, reject) => calls.push({body, signal, resolve, reject}));
    const pager = create(request, {
        page(data) { pages.push(data); return data; },
        summary(html, retry) { summaries.push({html, retry}); }
    });
    const form = new FormData();
    form.append('values', 'A');
    form.append('values', 'B');
    const load = (n, fresh = false) => pager.load(form, n, fresh, new AbortController().signal);
    return {calls, pages, summaries, form, load, pager};
}
test('page arrives before count, crossing sources and going back keeps one count', async () => {
    const {calls, load, summaries, form} = fixture();
    const first = load(1, true);
    calls[0].resolve({nextType:'IMPORTED', nextId:'001'});
    await first;
    assert.equal(calls[0].body.get('previewPart'), 'page');
    assert.equal(calls[1].body.get('previewPart'), 'summary');
    assert.deepEqual(calls[1].body.getAll('values'), ['A','B']);
    assert.equal(form.has('previewPart'), false);
    const second = load(2);
    assert.equal(calls[2].body.get('previewAfterId'), '001');
    assert.equal(calls[2].body.get('previewAfterType'), 'IMPORTED');
    calls[2].resolve({nextType:'SHOPIFY', nextId:'2'});
    await second;
    calls[1].resolve('totals');
    await tick();
    const third = load(3);
    assert.equal(calls[3].body.get('previewAfterType'), 'SHOPIFY');
    calls[3].resolve({});
    await third;
    const back = load(2);
    assert.equal(calls[4].body.get('previewAfterId'), '001');
    calls[4].resolve({});
    await back;
    assert.equal(calls.length,5);
    assert.equal(summaries.at(-1).html,'totals');
});
test('rule edits reset cursor, ignore obsolete results and allow independent summary retry', async () => {
    const {calls, load, summaries, pages, form, pager} = fixture();
    const first = load(1, true);
    calls[0].resolve({nextType:'SHOPIFY',nextId:'a'});
    await first;
    form.set('values','changed');
    const next = load(2);
    assert.ok(calls[1].signal.aborted);
    assert.equal(calls[2].body.has('previewAfterId'), false);
    assert.equal(calls[2].body.get('previewPage'), '1');
    calls[2].resolve({});
    await next;
    calls[1].resolve('old count');
    calls[3].reject(new Error('timeout'));
    await tick();
    assert.equal(summaries.some(s=>s.html==='old count'),false);
    summaries.at(-1).retry();
    assert.equal(calls[4].body.get('previewPart'),'summary');
    calls[4].resolve('new count');
    await tick();
    assert.equal(summaries.at(-1).html,'new count');
    const stale = load(1,true);
    pager.reset();
    calls[5].resolve({});
    await stale;
    assert.equal(pages.length,2);
    assert.equal(calls.length,6);
});
test('both desktop themes and mobile use the shared preview pager', () => {
    const read = file => fs.readFileSync(path.join(root, file), 'utf8');
    assert.ok(read('shopify/mobile/segments.js').includes('SegmentPreviewPager.forElement'));
    for (const theme of ['shopify','shopify-theme2','mobile']) {
        const editor = read('WEB-INF/'+theme+'/segment-editor.jsp');
        const fragment = read('WEB-INF/'+theme+'/fragments/segment-preview-results.jsp');
        assert.ok(editor.includes('segment-preview-pager.js'));
        assert.ok(fragment.includes('data-segment-slice'));
        assert.ok(fragment.includes('data-segment-summary'));
        assert.ok(fragment.includes('segmentPreview.totalPages'));
    }
});
