const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const script = fs.readFileSync(path.join(__dirname,
    '../../main/resources/META-INF/resources/shopify/js/campaign-audience-count.js'), 'utf8') + '\n' +
    fs.readFileSync(path.join(__dirname,
    '../../main/resources/META-INF/resources/shopify/js/campaign-editor-audience.js'), 'utf8');

function fixture({continuous = false, includeTags = ['VIP'], excludeTags = [], excludeSegmentIds = ['seg-excluded']} = {}) {
    const element = () => ({
        children: [], dataset: {}, hidden: true, disabled: false, textContent: '',
        addEventListener(type, handler) { this[type] = handler; },
        appendChild(child) { this.children.push(child); },
        replaceChildren() { this.children = []; },
    });
    const preview = element();
    const dialog = {...element(), open: false, showModal() { this.open = true; }};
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
            if (continuous && selector.startsWith('[data-draft-')) return null;
            return ({'.checkbox-row': confirmation, '[name="allCustomersConfirmed"]': checkbox,
                '[data-draft-audience-preview]': preview, '[data-draft-preview-open]': start})[selector];
        },
        querySelectorAll: selector => selector === '[name="excludeSegmentIds"]:checked' ? excludeSegmentIds : [],
        closest: () => form,
    };
    form.querySelector = selector => continuous && selector.startsWith('[data-continuous-preview]') ? preview : null;
    preview.closest = selector => continuous ? {} : selector === '[data-draft-preview-dialog]' ? dialog : null;
    const document = {querySelector: selector => selector === '.campaign-audience-tags' ? root : null,
        addEventListener() {}, createElement: element};
    class FormData {
        *[Symbol.iterator]() {
            yield ['shop', 'test.example'];
            if (continuous) {
                yield ['repeatIntervalHours', '0'];
                yield ['audienceRuleVersion', '2'];
                yield ['variable.campaignMessage', 'copy'];
                yield ['csrf', 'ticket'];
            }
            for (const tag of includeTags) yield ['includeTags', tag];
            for (const tag of excludeTags) yield ['excludeTags', tag];
            for (const id of excludeSegmentIds) yield ['excludeSegmentIds', id];
            if (checkbox.checked && !checkbox.disabled) yield ['allCustomersConfirmed', 'true'];
        }
    }
    function fetch(_url, options) {
        return new Promise(resolve => requests.push({...options,
            respond: (data, ok = true, status = 200) => resolve({ok, status, json: async () => data}),
        }));
    }
    let time = 0;
    const timers = new Map();
    vm.runInNewContext(script, {document, FormData, URLSearchParams, AbortController, fetch, Date: {now: () => time},
        setTimeout(callback, delay) { timers.set(callback, time + delay); return callback; },
        clearTimeout(callback) { timers.delete(callback); }});
    return {start, dialog, status, result, rows, previous, next, page, count, retry, confirmation, checkbox, form, requests,
        advanceTime(milliseconds) {
            time += milliseconds;
            for (const [callback, due] of timers) {
                if (due <= time) { timers.delete(callback); callback(); }
            }
        }};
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

test('unsaved preview opens a dialog and only counts on demand while paging independently', async () => {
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
    assert.equal(f.dialog.open, true);
    assert.equal(f.requests.length, 1);
    assert.match(f.count.textContent, /尚未计算/);
    assert.equal(f.retry.textContent, '计算总人数');
    f.retry.click();
    f.retry.click();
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

test('a slow count explains paging and never replaces a completed count', async () => {
    const f = fixture();
    f.start.click();
    f.requests[0].respond({customers: [customer('已加载')], nextCursor: 'more'});
    await flush();
    f.retry.click();
    f.advanceTime(5000);
    assert.match(f.count.textContent, /可继续翻页/);
    assert.equal(f.next.disabled, false);
    assert.equal(f.requests.length, 2);
    f.requests[1].respond({total: 90209});
    await flush();
    assert.match(f.count.textContent, /90,?209 人/);
    f.start.click();
    f.requests[2].respond({customers: [customer('列表')], nextCursor: 'next'});
    await flush();
    f.retry.click();
    f.requests[3].respond({total: 31});
    await flush();
    f.advanceTime(5000);
    assert.match(f.count.textContent, /31 人/);
});

test('visited-page reuse expires shortly after loading', async () => {
    const f = fixture();
    f.start.click();
    f.requests[0].respond({customers: [customer('第一页')], nextCursor: 'cursor-2'});
    await flush();
    f.next.click();
    f.requests[1].respond({customers: [customer('第二页')], nextCursor: null});
    await flush();
    f.advanceTime(30_001);
    f.previous.click();
    assert.equal(f.requests.length, 3);
    assert.equal(f.requests[2].body.has('cursor'), false);
});

test('single page gives an exact count and closing the dialog discards late responses', async () => {
    const f = fixture();
    f.start.click();
    f.requests[0].respond({customers: [customer('only')], nextCursor: null});
    await flush();
    assert.match(f.count.textContent, /1 人/);
    assert.equal(f.retry.hidden, true);
    assert.equal(f.requests.length, 1);
    f.start.click();
    f.dialog.close();
    assert.equal(f.requests[1].signal.aborted, true);
    f.requests[1].respond({customers: [customer('late')]});
    await flush();
    assert.equal(f.rows.children.length, 0);
});

test('async total uses a pinned key and displays only the completed result', async () => {
    const f = fixture();
    f.start.click();
    f.requests[0].respond({customers:[customer('首行')], nextCursor:'more'});
    await flush();
    f.retry.click();
    assert.equal(f.requests[1].body.get('asyncCount'),'true');
    f.requests[1].respond({countStatus:'RUNNING',countKey:'key1'});
    await flush();
    assert.match(f.count.textContent,/正在统计/);
    f.advanceTime(1300);
    await flush();
    assert.equal(f.requests[2].body.get('countKey'),'key1');
    f.requests[2].respond({countStatus:'READY',countKey:'key1',total:4133});
    await flush();
    assert.match(f.count.textContent,/4,?133/);
    assert.equal(f.retry.hidden,true);
});

test('a transient gateway error retries the same task without resubmitting a different selection', async () => {
    const f=fixture();
    f.start.click();
    f.requests[0].respond({customers:[customer('首行')],nextCursor:'more'});
    await flush();
    f.retry.click();
    f.requests[1].respond({countStatus:'RUNNING',countKey:'job1'});
    await flush();
    f.advanceTime(1300);
    await flush();
    f.requests[2].respond({},false,503);
    await flush();
    f.advanceTime(1600);
    await flush();
    assert.equal(f.requests[3].body.get('countKey'),'job1');
    f.requests[3].respond({countStatus:'READY',countKey:'job1',total:42});
    await flush();
    assert.match(f.count.textContent,/42 人/);
});

test('closing dialog aborts polling, failed and stale responses cannot be interpreted as totals', async () => {
    for (const [status, message] of [['BUSY',/繁忙/],['TIMEOUT',/超时/],['FAILED',/失败/],['CHANGED',/已变化/],['RUNNING',null]]) {
        const f=fixture();
        f.start.click();
        f.requests[0].respond({customers:[customer('首行')],nextCursor:'more'});
        await flush();
        f.retry.click();
        f.requests[1].respond({countStatus:status,countKey:'test',total:0});
        await flush();
        if (message) {
            assert.match(f.count.textContent,message);
            assert.equal(f.retry.hidden,false);
        } else {
            f.dialog.close();
            f.advanceTime(10000);
            await flush();
            assert.equal(f.requests.length,2);
        }
    }
});

test('count failure keeps rows, permits a retry, and filter changes abort stale responses', async () => {
    const f = fixture();
    f.start.click();
    f.requests[0].respond({customers: [customer('已加载')], nextCursor: 'more'});
    await flush();
    f.retry.click();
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

test('continuous preview pages use the batch rules, skip a second count and discard stale rows', async () => {
    const f = fixture({continuous: true});
    f.form['continuous-preview']();
    const request = f.requests[0];
    assert.equal(request.body.get('repeatIntervalHours'), '0');
    assert.equal(request.body.get('audienceRuleVersion'), '2');
    assert.equal(request.body.get('includeTags'), 'VIP');
    assert.equal(request.body.get('excludeSegmentIds'), 'seg-excluded');
    assert.equal(request.body.has('variable.campaignMessage'), false);
    assert.equal(request.body.has('csrf'), false);
    request.respond({customers: [customer('first')], nextCursor: 'cursor2'});
    await flush();
    assert.equal(f.requests.length, 1);
    assert.equal(f.rows.children.length, 1);
    f.next.click();
    assert.equal(f.requests[1].body.get('cursor'), 'cursor2');
    f.form['continuous-reset']();
    assert.equal(f.requests[1].signal.aborted, true);
    f.requests[1].respond({customers: [customer('late')], nextCursor: ''});
    await flush();
    assert.equal(f.rows.children.length, 0);
    assert.equal(f.result.hidden, true);
});

function batchEditor(respond, utm = {}) {
    const jsp = fs.readFileSync(path.resolve(__dirname, '../../..',
        'src/main/resources/META-INF/resources/WEB-INF/shared/continuous-editor.jsp'), 'utf8');
    const source = jsp.split('<script>').pop().split('</script>')[0];
    const events = [], requests = [], redirects = [];
    const controls = Object.fromEntries(['editor', 'review', 'count', 'message', 'preview', 'send']
        .map(id => [id, {
            id, hidden: id === 'review', disabled: false,
            addEventListener(type, callback) { this[type] = callback; },
            dispatchEvent(event) { events.push(event.type); }, scrollIntoView() {},
        }]));
    const {editor} = controls;
    editor.action = 'https://store.example/campaigns/continuous-editor';
    editor.reportValidity = () => true;
    const fetch = async (url, options) => {
        requests.push({url, body: options.body});
        if (respond) return respond(url);
        const result = url.endsWith('/submit') ? {campaignId: 'new-campaign'}
            : {count: 7, previewProof: 'proof-' + requests.length};
        return {ok: true, json: async () => result};
    };
    class FormData extends URLSearchParams {
        constructor() { super({shop:'store.example', segmentTagRelation:'OR', includeTagMode:'ALL', includeTags:'VIP', ...utm}); }
    }
    const location = {assign(url) { redirects.push(url); }};
    vm.runInNewContext(source, {document:{getElementById: id => controls[id]}, FormData, URLSearchParams, URL, location, Event, fetch});
    return {...controls, events, requests, redirects};
}

test('continuous editor: custom UTM is never silently dropped when the center is older', async () => {
    const defaults = {utmEnabled:'true',utmSource:'auw',utmMedium:'email',utmCampaign:'',utmContent:''};
    for (const changes of [{utmEnabled:'false'}, {utmSource:'custom'}, {utmMedium:'custom'},
            {utmCampaign:'launch'}, {utmContent:'hero'}]) {
        const editor=batchEditor(undefined, {...defaults, ...changes});
        await editor.send.onclick();
        assert.equal(editor.requests.length, 1);
        assert.match(editor.message.textContent, /UTM.*未提交/);
    }
    const legacy=batchEditor(undefined, defaults);
    await legacy.send.onclick();
    assert.equal(legacy.requests.length, 2);
    const accepted=batchEditor(url => ({ok:true,json:async()=>url.endsWith('/preview')
        ? {utmApplied:true,previewProof:'p'} : {campaignId:'cmp'}}), {...defaults,utmCampaign:'summer'});
    await accepted.send.onclick();
    assert.equal(accepted.requests[1].body.get('utmCampaign'),'summer');
});

test('continuous editor: one click verifies and submits once without opening a preview', async () => {
    const {send, requests, events, redirects} = batchEditor();
    assert.equal(send.disabled, false);
    const pending = send.onclick();
    assert.equal(send.disabled, true);
    await send.onclick();
    await pending;
    assert.equal(requests.length, 2);
    assert.ok(requests[0].url.endsWith('/preview'));
    assert.equal(requests[0].body.has('confirmed'), false);
    assert.equal(requests[0].body.get('relation'), 'OR');
    assert.equal(requests[0].body.get('tagMode'), 'ALL');
    assert.ok(requests[1].url.endsWith('/submit'));
    assert.equal(requests[1].body.get('previewProof'), 'proof-1');
    assert.equal(requests[1].body.get('confirmed'), 'yes');
    assert.equal(events.includes('continuous-preview'), false);
    assert.deepEqual(redirects, ['https://store.example/campaigns/detail?shop=store.example&campaignId=new-campaign']);
});

test('continuous editor: manual preview does not send and its proof is reused until edits', async () => {
    for (const edit of [false, true]) {
        const {editor, send, review, events, requests} = batchEditor();
        editor.onsubmit({preventDefault() {}});
        await flush();
        assert.equal(requests.length, 1);
        assert.equal(events.includes('continuous-preview'), true);
        assert.equal(review.hidden, false);
        if (edit) editor.input({target:{name:'includeTags'}});
        assert.equal(review.hidden, edit);
        assert.equal(send.disabled, false);
        await send.onclick();
        assert.equal(requests.length, edit ? 3 : 2);
        assert.equal(requests.at(-1).body.get('previewProof'), edit ? 'proof-2' : 'proof-1');
    }
});

test('continuous editor: invalid input, rejected validation or changes in flight never submit', async () => {
    const invalid = batchEditor();
    invalid.editor.reportValidity = () => false;
    await invalid.send.onclick();
    assert.equal(invalid.requests.length, 0);
    const rejected = batchEditor(() => ({ok:false,json:async()=>({message:'校验失败'})}));
    await rejected.send.onclick();
    assert.equal(rejected.requests.length, 1);
    assert.equal(rejected.message.textContent, '校验失败');
    assert.equal(rejected.send.disabled, false);
    let finish;
    const changed = batchEditor(() => new Promise(resolve => {finish=resolve;}));
    const pending = changed.send.onclick();
    await flush();
    changed.editor.input({target:{name:'includeTags'}});
    finish({ok:true,json:async()=>({previewProof:'stale'})});
    await pending;
    assert.equal(changed.requests.length, 1);
    assert.equal(changed.send.disabled, false);
    assert.match(changed.message.textContent, /本次未提交/);
});
