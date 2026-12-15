const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '../../main/resources/META-INF/resources');
const source = fs.readFileSync(path.join(root, 'shopify/js/campaign-draft-dispatch.js'), 'utf8');
const policy = require(path.join(root, 'shopify/js/campaign-schedule-window.js'));

test('both themes expose draft dispatch controls and use the shared dialog', () => {
    for (const theme of ['shopify', 'shopify-theme2']) {
        const jsp = fs.readFileSync(path.join(root, 'WEB-INF', theme, 'campaign-editor.jsp'), 'utf8');
        assert.match(jsp, /canManageCampaigns and editorCampaign.existing and editorCampaign.status eq 'DRAFT' and not empty draftDispatchVersion/);
        assert.match(jsp, /data-draft-dispatch="SEND"/);
        assert.match(jsp, /data-draft-dispatch="SCHEDULE"/);
        assert.match(jsp, /include file="\/WEB-INF\/shared\/campaign-draft-dispatch.jspf"/);
        assert.ok(jsp.indexOf('data-draft-dispatch="SEND"') < jsp.indexOf('保存活动'));
    }
});

function fixture() {
    const controls = {};
    function element(key) {
        return controls[key] ||= {
            querySelector: element, listeners: {}, dataset: {}, disabled: false,
            addEventListener(type, handler) { this.listeners[type] = handler; },
            removeEventListener(type, handler) { if (this.listeners[type] === handler) delete this.listeners[type]; },
            fire(type, extra = {}) { this.listeners[type]?.({preventDefault() {}, ...extra}); },
            setCustomValidity(message) { this.error = message; },
            reportValidity() { return !this.error; }
        };
    }
    const editor = element('[data-campaign-editor-form]');
    const dialog = element('draft-dispatch-dialog');
    const confirmation = element('form');
    const time = element('[type="datetime-local"]');
    dialog.showModal = () => { dialog.open = true; };
    dialog.close = () => { dialog.open = false; };
    confirmation.reset = () => { confirmation.checked = false; time.value = ''; };
    const buttons = ['SEND','SCHEDULE'].map(mode => {
        const button = element(mode);
        button.dataset.draftDispatch = mode;
        return button;
    });
    editor.querySelectorAll = () => buttons;
    editor.elements = {name: {value: '新名称'}};
    const requests = [];
    editor.requestSubmit = function () {
        const formData = new Map([['name', this.elements.name.value], ['excludeSegmentIds', 'excluded']]);
        this.fire('formdata', {formData});
        requests.push(Object.fromEntries(formData));
    };
    const alerts = [];
    const window = {CampaignScheduleWindow: policy};
    const now = Date.parse('2026-12-15T03:04:30Z');
    vm.runInNewContext(source, {window, document: {querySelector: element, getElementById: element},
        Date: class extends Date { static now() { return now; } },
        FormData: class extends Map {
            constructor(form) {
                super([['draftVersion', '7']]);
                if (form.checked) this.set('confirmNotSubscribed', 'true');
            }
        },
        alert(message) { alerts.push(message); }
    });
    const ready = window.CampaignDraftDispatch.setReady;
    ready(true);
    return {ready, editor, dialog, confirmation, time, requests, element, now, alerts};
}

test('sending needs a valid editor, explicit confirmation and submits the current form once', () => {
    const f = fixture();
    f.ready(false);
    f.element('SEND').fire('click');
    assert.ok(!f.dialog.open);
    f.ready(true);
    f.editor.error = 'invalid draft';
    f.element('SEND').fire('click');
    assert.ok(!f.dialog.open);
    f.editor.error = '';
    f.element('SEND').fire('click');
    assert.ok(f.dialog.open && f.time.disabled);
    assert.equal(f.requests.length, 0);
    f.confirmation.fire('submit');
    f.confirmation.fire('submit');
    assert.deepEqual(f.requests, [{name:'新名称', excludeSegmentIds:'excluded', draftVersion:'7', draftDispatch:'SEND'}]);
    f.editor.requestSubmit();
    assert.deepEqual(f.requests[1], {name:'新名称', excludeSegmentIds:'excluded'});
});

test('cancel leaves regular save alone, resets confirmation and schedule posts a valid UTC instant', () => {
    const f = fixture();
    f.element('SCHEDULE').fire('click');
    f.confirmation.checked = true;
    f.element('[type="button"]').fire('click');
    f.editor.requestSubmit();
    assert.deepEqual(f.requests[0], {name:'新名称', excludeSegmentIds:'excluded'});
    f.element('SCHEDULE').fire('click');
    assert.equal(f.confirmation.checked, false);
    const initial = f.time.value;
    assert.equal(new Date(initial).getTime(), Math.ceil((f.now + 20 * 60000) / 60000) * 60000);
    f.time.value = '';
    f.confirmation.fire('submit');
    assert.ok(f.dialog.open && f.time.error);
    assert.equal(f.requests.length, 1);
    f.time.value = initial;
    f.time.fire('input');
    f.confirmation.checked = true;
    f.confirmation.fire('submit');
    assert.deepEqual(f.requests[1], {name:'新名称', excludeSegmentIds:'excluded', draftVersion:'7',
        confirmNotSubscribed:'true', draftDispatch:'SCHEDULE', scheduledAt:new Date(initial).toISOString()});
});
