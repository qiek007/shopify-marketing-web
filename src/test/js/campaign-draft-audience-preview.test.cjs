const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const script = fs.readFileSync(path.join(__dirname,
    '../../main/resources/META-INF/resources/shopify/js/campaign-editor-audience.js'), 'utf8');

function fixture({includeTags = ['VIP'], excludeTags = [], excludeSegmentIds = ['seg-excluded']} = {}) {
    const element = () => ({
        children: [], dataset: {}, hidden: true, disabled: false, textContent: '',
        addEventListener(type, handler) { this[type] = handler; },
        appendChild(child) { this.children.push(child); },
        replaceChildren() { this.children = []; },
    });
    const preview = element();
    const start = element();
    const status = element();
    const result = element();
    const rows = element();
    const previous = element();
    const next = element();
    const page = element();
    const count = element();
    const retry = element();
    const confirmation = element();
    const checkbox = {...element(), checked: false};
    const form = element();
    const requests = [];
    preview.dataset.draftAudiencePreview = '/audience-preview';
    preview.querySelector = selector => ({
        '[data-draft-preview-status]': status, '[data-draft-preview-result]': result,
        '[data-draft-preview-rows]': rows, '[data-draft-preview-prev]': previous,
        '[data-draft-preview-next]': next, '[data-draft-preview-page]': page,
        '[data-draft-preview-count]': count, '[data-draft-preview-count-retry]': retry,
    })[selector];
    const root = {
        querySelector: selector => {
            if (selector.startsWith('input[name="segmentIds"]')) {
                return includeTags.length || (selector.includes('excludeTags') && excludeTags.length) ? {} : null;
            }
            return ({'.checkbox-row': confirmation, '[name="allCustomersConfirmed"]': checkbox,
                '[data-draft-audience-preview]': preview, '[data-draft-preview-open]': start})[selector];
        },
        querySelectorAll: selector => selector === '[name="excludeSegmentIds"]:checked' ? excludeSegmentIds : [],
        closest: () => form,
    };
    form.querySelector = () => null;
    const document = {querySelector: selector => selector === '.campaign-audience-tags' ? root : null,
        addEventListener() {}, createElement: element};
    class FormData {
        *[Symbol.iterator]() {
            yield ['shop', 'test.example'];
            for (const tag of includeTags) yield ['includeTags', tag];
            for (const tag of excludeTags) yield ['excludeTags', tag];
            for (const id of excludeSegmentIds) yield ['excludeSegmentIds', id];
            if (checkbox.checked && !checkbox.disabled) yield ['allCustomersConfirmed', 'true'];
        }
    }
    function fetch(_url, options) {
        return new Promise(resolve => requests.push({...options,
            respond: (data, ok = true) => resolve({ok, json: async () => data}),
        }));
    }
    let time = 0;
    vm.runInNewContext(script, {document, FormData, URLSearchParams, AbortController, fetch, Date: {now: () => time}});
    return {start, status, result, rows, previous, next, page, count, retry, confirmation, checkbox, form, requests,
        advanceTime: milliseconds => { time += milliseconds; }};
}

const flush = () => new Promise(resolve => setImmediate(resolve));
const customer = customerName => ({customerName, email: 'customer@example.test', sourceTypeDisplayName: '导入'});

test('exclusion-only preview requires explicit whole-store confirmation', () => {
    const f = fixture({includeTags: [], excludeTags: ['Blocked']});
    assert.equal(f.confirmation.hidden, false);
    assert.equal(f.checkbox.required, true);
    f.start.click();
    assert.equal(f.requests.length, 0);
    f.checkbox.checked = true;
    f.start.click();
    assert.equal(f.requests[0].body.get('allCustomersConfirmed'), 'true');
    assert.deepEqual(f.requests[0].body.getAll('excludeSegmentIds'), ['seg-excluded']);
});

test('first page renders before counting and pages use the cursor independently', async () => {
    const f = fixture({excludeSegmentIds: ['first', 'second']});
    f.start.click();
    f.start.click();
    assert.equal(f.requests.length, 1);
    assert.equal(f.requests[0].body.get('cursorPaging'), 'true');
    assert.deepEqual(f.requests[0].body.getAll('excludeSegmentIds'), ['first', 'second']);
    f.requests[0].respond({customers: [customer('第一页')], nextCursor: 'cursor-2'});
    await flush();
    assert.equal(f.rows.children[0].children[0].textContent, '第一页');
    assert.equal(f.result.hidden, false);
    assert.match(f.count.textContent, /正在统计/);
    assert.equal(f.requests[1].body.get('countOnly'), 'true');
    f.next.click();
    f.next.click();
    assert.equal(f.requests.length, 3);
    assert.equal(f.requests[2].body.get('cursor'), 'cursor-2');
    f.requests[2].respond({customers: [customer('第二页')], nextCursor: null});
    await flush();
    assert.equal(f.page.textContent, '第 2 页');
    assert.equal(f.next.disabled, true);
    f.requests[1].respond({total: 24});
    await flush();
    assert.match(f.count.textContent, /24 人/);
    assert.equal(f.rows.children[0].children[0].textContent, '第二页');
    f.previous.click();
    assert.equal(f.requests.length, 3);
    assert.equal(f.rows.children[0].children[0].textContent, '第一页');
    f.start.click();
    assert.equal(f.requests.length, 4);
    assert.equal(f.requests[3].body.has('cursor'), false);
});

test('visited-page reuse expires shortly after loading', async () => {
    const f = fixture();
    f.start.click();
    f.requests[0].respond({customers: [customer('第一页')], nextCursor: 'cursor-2'});
    await flush();
    f.next.click();
    f.requests[2].respond({customers: [customer('第二页')], nextCursor: null});
    await flush();
    f.advanceTime(30_001);
    f.previous.click();
    assert.equal(f.requests.length, 4);
    assert.equal(f.requests[3].body.has('cursor'), false);
});

test('count failure keeps rows, permits a retry, and filter changes abort stale responses', async () => {
    const f = fixture();
    f.start.click();
    f.requests[0].respond({customers: [customer('已加载')], nextCursor: null});
    await flush();
    f.requests[1].respond({message: '繁忙'}, false);
    await flush();
    assert.equal(f.result.hidden, false);
    assert.equal(f.retry.hidden, false);
    assert.match(f.count.textContent, /暂无法统计/);
    f.retry.click();
    f.retry.click();
    assert.equal(f.requests.length, 3);
    f.form.change({target: {name: 'excludeSegmentIds'}});
    assert.equal(f.requests[2].signal.aborted, true);
    f.requests[2].respond({total: 0});
    await flush();
    assert.equal(f.result.hidden, true);
    assert.equal(f.count.hidden, true);
    assert.match(f.status.textContent, /条件已修改/);
});
