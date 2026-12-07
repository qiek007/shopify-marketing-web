const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const repo = path.resolve(__dirname, '../..');
const resource = 'main/resources/META-INF/resources/';
const script = 'shopify/js/customer-detail-tags.js';

function fixture(module, initialSuppressed, response) {
    const handlers = {};
    const requests = [];
    const events = [];
    const node = () => ({
        textContent: '', hidden: false, children: [],
        setAttribute() {}, removeAttribute() {},
        replaceChildren(...children) { this.children = children; }
    });
    const status = node();
    const button = { ...node(), disabled: false };
    const value = node();
    const list = node();
    const unavailable = node();
    const section = {
        ...node(),
        querySelector(selector) {
            return selector === '[data-customer-suppression-reason-list]' ? list : unavailable;
        }
    };
    const title = node(), description = node(), action = node();
    const dialog = {
        open: false, returnValue: 'confirm',
        querySelector(selector) {
            return { '[data-suppression-confirm-title]': title,
                '[data-suppression-confirm-description]': description,
                '[data-suppression-confirm-action]': action }[selector];
        },
        showModal() { this.open = true; },
        addEventListener(name, listener) { this.closeListener = listener; },
        close(result) { this.returnValue = result; this.open = false; this.closeListener(); }
    };
    const form = {
        dataset: { suppressed: String(initialSuppressed), customerId: 'customer-7', url: '/customer/suppression' },
        isConnected: true,
        closest: selector => selector === '[data-customer-suppression-form]' ? form : null,
        querySelector: selector => selector === '[data-suppression-status]' ? status : button,
        parentElement: {
            querySelector(selector) {
                return { '[data-customer-suppression-value]': value,
                    '[data-customer-suppression-reasons]': section,
                    '[data-suppression-confirm-dialog]': dialog }[selector];
            }
        },
        dispatchEvent(event) { events.push(event.type); }
    };
    vm.runInNewContext(fs.readFileSync(path.join(repo, resource, script), 'utf8'), {
        document: {
            createElement: node,
            addEventListener(name, handler) { (handlers[name] ||= []).push(handler); }
        },
        window: {},
        async fetch(url, options) {
            requests.push(JSON.parse(options.body));
            return { ok: true, json: async () => response };
        },
        CustomEvent: class { constructor(type) { this.type = type; } }
    });
    return { requests, events, status, button, value, section, list, unavailable, title, description, action, dialog,
        submit() {
            return Promise.all(handlers.submit.map(handler => handler({ target: form, preventDefault() {} })));
        } };
}

for (const module of ['public']) {
    test(module + ' requires confirmation before releasing all email suppression', async () => {
        const f = fixture(module, true, { suppressed: false, suppressionReasons: [] });
        const canceled = f.submit();
        assert.equal(f.dialog.open, true);
        assert.equal(f.title.textContent, '解除全部邮件抑制');
        assert.match(f.description.textContent, /全部有效邮件抑制/);
        assert.equal(f.requests.length, 0);
        f.dialog.close('cancel');
        await canceled;
        assert.equal(f.requests.length, 0);

        const confirmed = f.submit();
        f.dialog.close('confirm');
        await confirmed;
        assert.deepEqual(f.requests, [{ customerId: 'customer-7', suppressed: false, releaseAll: true }]);
        assert.equal(f.section.hidden, true);
        assert.equal(f.value.textContent, '否');
        assert.equal(f.button.textContent, '加入抑制名单');
        assert.deepEqual(f.events, ['customer-suppression-changed']);
    });

    test(module + ' displays every active reason returned by the server', async () => {
        const reasons = ['手动抑制', '永久退信', '客户退订'];
        const f = fixture(module, false, { suppressed: true, suppressionReasons: reasons });
        const confirmed = f.submit();
        f.dialog.close('confirm');
        await confirmed;
        assert.deepEqual(f.requests, [{ customerId: 'customer-7', suppressed: true, releaseAll: false }]);
        assert.equal(f.section.hidden, false);
        assert.equal(f.unavailable.hidden, true);
        assert.deepEqual(f.list.children.map(item => item.textContent), reasons);
        assert.equal(f.button.textContent, '解除全部邮件抑制');
    });

    test(module + ' keeps a fallback when an active suppression has no available reason', async () => {
        const f = fixture(module, true, { suppressed: true, suppressionReasons: [] });
        const confirmed = f.submit();
        f.dialog.close('confirm');
        await confirmed;
        assert.equal(f.section.hidden, false);
        assert.equal(f.unavailable.hidden, false);
        assert.deepEqual(f.list.children, []);
        assert.equal(f.value.textContent, '是');
    });
}
