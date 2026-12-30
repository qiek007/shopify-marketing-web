const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const test = require('node:test');
const mount = require('../../main/resources/META-INF/resources/shopify/js/customer-import-tag-adjustment.js');

const settle = () => new Promise(resolve => setImmediate(resolve));

for (const theme of ['shopify', 'shopify-theme2']) {
    test(theme + ' keeps import styles in the main fragment replaced by sidebar navigation', () => {
        const page = readFileSync(join(__dirname, '../../main/resources/META-INF/resources/WEB-INF',
            theme, 'customer-imports.jsp'), 'utf8');
        const main = page.match(/<main\b[^>]*\bconsole-main\b[^>]*>([\s\S]*?)<\/main>/)?.[1];
        assert.ok(main, 'missing console-main fragment');
        const links = main.match(/<link\b[^>]*rel="stylesheet"[^>]*>/g) || [];
        for (const file of ['customer-import-tag-adjustment.css', 'customer-import-errors.css',
            'customer-import-suppression.css']) {
            assert.ok(links.some(link => link.includes('/shopify/css/' + file)), file + ' missing on navigation');
        }
    });
}

const task = {
    taskId: 'task-4', action: 'REMOVE', tag: '较早标签', status: 'RUNNING',
    totalRows: 12, processedRows: 4, matched: 2, plannedChanges: 1, changed: 0
};

function element() {
    return {
        textContent: '', children: [], disabled: false, value: '',
        focus() { this.focused = true; },
        closest() { return null; },
        contains(target) { return this === target || this.children.some(child => child.contains(target)); },
        hasAttribute(name) { return Object.hasOwn(this, name); },
        append(...children) { this.children.push(...children); },
        replaceChildren(...children) { this.children = children; },
        setAttribute(name, value) { this[name] = value; }
    };
}

function fixture() {
    const routes = '/shopify-marketing-web/customers/imports/tag-adjustments';
    const summaryNodes = Object.fromEntries(['successful', 'matched', 'changed'].map(key =>
        ['[data-preview-' + key + ']', element()]));
    const summary = { hidden: true, querySelector: query => summaryNodes[query] };
    const confirm = element();
    const preview = element();
    const history = element();
    const tags = element();
    const picker = element();
    const search = element();
    const clear = element();
    const tagValue = element();
    const searchStatus = element();
    picker.append(tags, search, clear);
    picker.querySelector = () => tagValue;
    tags.parentElement = picker;
    const form = {
        elements: { action: { value: 'ADD' } },
        querySelector: () => preview,
        reset() { this.elements.action.value = 'ADD'; search.value = ''; }
    };
    const nodes = {
        '[data-import-tag-adjustment-form]': form,
        '[data-adjustment-picker]': picker,
        '#adjustment-tag-value': tagValue,
        '[data-adjustment-options]': tags,
        '[data-customer-tag-search]': search,
        '[data-customer-tag-search-clear]': clear,
        '[data-customer-tag-search-status]': searchStatus,
        '[data-adjustment-status]': element(),
        '[data-adjustment-preview-summary]': summary,
        '[data-adjustment-confirm]': confirm,
        '[data-adjustment-history]': history,
        '[data-adjustment-history-status]': element(),
        '[data-adjustment-close]': element(),
        '[data-adjustment-batch]': element()
    };
    const handlers = {};
    const dialog = {
        isConnected: true, open: false,
        dataset: { shop: 'store.test', previewUrl: routes + '/preview', tasksUrl: routes, tagsUrl: '/customers/tags/options' },
        querySelector: selector => nodes[selector],
        showModal() { this.open = true; },
        close() { this.open = false; handlers.close({ target: this }); }
    };
    const doc = {
        querySelector: () => dialog, createElement: element,
        addEventListener(name, handler) { handlers[name] = handler; }
    };
    const calls = [];
    const timers = new Map();
    let nextTimer = 0;
    let tasks = [];
    let loseNextPostResponse = false;
    const win = {
        location: { href: 'https://example.com/customers/imports?shop=store.test&page=4' },
        crypto: { getRandomValues: bytes => bytes.fill(7) },
        setTimeout(fn, delay) { timers.set(++nextTimer, { fn, delay }); return nextTimer; },
        clearTimeout(id) { timers.delete(id); },
        async fetch(url, options) {
            const parsed = new URL(url);
            calls.push({ url: parsed, options });
            let value;
            if (parsed.pathname.endsWith('/options')) {
                value = ['较早标签', '其他标签'].filter(tag => tag.includes(parsed.searchParams.get('q')));
            }
            else if (parsed.pathname.endsWith('/preview')) value = { matched: 2, changed: 1, successfulRows: 12 };
            else if (options.method === 'POST') {
                value = task;
                tasks = [task];
                if (loseNextPostResponse) {
                    loseNextPostResponse = false;
                    throw new Error('连接中断');
                }
            }
            else value = { tasks };
            return { ok: true, json: async () => value };
        }
    };
    const click = (selector, node) =>
        handlers.click({ target: { closest: candidate => candidate === selector ? node : null } });
    const submit = () => handlers.submit({ target: form, preventDefault() {} });
    const open = () => click('[data-import-tag-adjustment-open]', { dataset: { jobId: 'job-17' } });
    const choices = () => tags.children.map(label => label.children[0]);
    const choose = value => {
        picker.open = true;
        handlers.click({ target: choices().find(radio => radio.value === value) });
        handlers.toggle({ target: picker });
    };
    const query = value => {
        picker.open = true;
        search.value = value;
        handlers.input({ target: search });
        return Array.from(timers.values()).find(timer => timer.delay === 180)?.fn();
    };
    mount(doc, win);
    return { calls, dialog, form, confirm, summary, summaryNodes, timers, history, tags, handlers,
        choices, choose, query, picker, search, clear, tagValue, searchStatus,
        click, submit, open, setTasks(value) { tasks = value; },
        losePostResponse() { loseNextPostResponse = true; } };
}

test('changing a tag invalidates preview and an explicit confirmation uses only the latest checked counts', async () => {
    const f = fixture();
    f.open();
    await settle();
    assert.equal(f.dialog.open, true);
    assert.deepEqual(f.choices().map(option => option.value), ['较早标签', '其他标签']);
    assert.ok(f.choices().every(option => option.type === 'radio' && option.name === 'tag'));
    f.choose('其他标签');
    await f.submit();
    await settle();
    assert.equal(f.summary.hidden, false);
    assert.equal(f.summaryNodes['[data-preview-successful]'].textContent, '12');
    assert.equal(f.confirm.disabled, false);

    f.choose('较早标签');
    assert.equal(f.summary.hidden, true);
    assert.equal(f.confirm.disabled, true);
    f.click('[data-adjustment-confirm]', f.confirm);
    assert.equal(f.calls.filter(call => call.options.method === 'POST').length, 0);

    f.form.elements.action.value = 'REMOVE';
    f.handlers.change({ target: f.form.elements.action });
    f.submit();
    await settle();
    const previews = f.calls.filter(call => call.url.pathname.endsWith('/preview'));
    assert.deepEqual(Object.fromEntries(previews[1].url.searchParams), {
        shop: 'store.test', jobId: 'job-17', action: 'REMOVE', tag: '较早标签'
    });
    f.click('[data-adjustment-confirm]', f.confirm);
    await settle();
    const posts = f.calls.filter(call => call.options.method === 'POST');
    assert.equal(posts.length, 1);
    assert.deepEqual(Object.fromEntries(posts[0].options.body), {
        shop: 'store.test', jobId: 'job-17', action: 'REMOVE', tag: '较早标签',
        expectedMatched: '2', expectedChanged: '1', requestToken: '07'.repeat(16)
    });
});

test('clearing a pending search keeps one selected tag and reopening the dialog resets it', async () => {
    const f = fixture();
    f.open();
    await settle();
    f.choose('其他标签');
    assert.equal(f.picker.open, false);
    const pending = f.query('较早');
    f.handlers.click({ target: f.clear });
    await pending;
    assert.equal(f.search.value, '');
    assert.equal(f.clear.disabled, true);
    assert.deepEqual(f.choices().filter(input => input.checked).map(input => input.value), ['其他标签']);
    f.dialog.close();
    f.open();
    await settle();
    assert.equal(f.tagValue.textContent, '请选择标签');
    assert.ok(f.choices().every(input => !input.checked));
});

test('search alone cannot preview a tag, and only adding permits a new tag', async () => {
    const f = fixture();
    f.open();
    await settle();
    await f.query('新标签');
    assert.equal(f.calls.at(-1).url.searchParams.get('q'), '新标签');
    let prevented = false;
    f.handlers.keydown({ target: f.search, key: 'Enter', preventDefault() { prevented = true; } });
    assert.equal(prevented, true);
    f.submit();
    assert.ok(!f.calls.some(call => call.url.pathname.endsWith('/preview')));
    f.choose('新标签');
    assert.equal(f.tagValue.textContent, '新标签');
    f.submit();
    await settle();
    assert.equal(f.confirm.disabled, false);
    f.form.elements.action.value = 'REMOVE';
    f.handlers.change({ target: f.form.elements.action });
    assert.equal(f.confirm.disabled, true);
    assert.equal(f.tagValue.textContent, '请选择标签');
    await f.query('新标签');
    assert.deepEqual(f.choices(), []);
    assert.equal(f.searchStatus.textContent, '没有匹配的标签');
});

test('recent task records poll while work is running and show completion separately', async () => {
    const f = fixture();
    f.setTasks([task]);
    f.open();
    await settle();
    const record = f.history.children[0];
    assert.equal(record.children[0].children[1].textContent, '处理中');
    const progress = record.children.find(child => child.max !== undefined);
    assert.equal(progress.max, 12);
    assert.equal(progress.value, 4);

    f.setTasks([{ ...task, status: 'COMPLETED', processedRows: 12, changed: 1 }]);
    const poll = Array.from(f.timers.values()).find(timer => timer.delay === 2500);
    assert.ok(poll);
    await poll.fn();
    assert.equal(f.history.children[0].children[0].children[1].textContent, '已完成');
    assert.equal(f.timers.size, 0);
    f.dialog.close();
    assert.equal(f.dialog.open, false);
});

test('retrying an interrupted submission keeps its original request token', async () => {
    const f = fixture();
    f.open();
    await settle();
    f.choose('较早标签');
    f.submit();
    await settle();
    f.losePostResponse();
    f.click('[data-adjustment-confirm]', f.confirm);
    await settle();
    assert.equal(f.confirm.disabled, false);
    f.click('[data-adjustment-confirm]', f.confirm);
    await settle();
    const submissions = f.calls.filter(call => call.options.method === 'POST');
    assert.equal(submissions.length, 2);
    assert.equal(submissions[0].options.body.toString(), submissions[1].options.body.toString());
});
