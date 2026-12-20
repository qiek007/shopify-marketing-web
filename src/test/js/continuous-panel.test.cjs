const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const script = readFileSync(path.resolve(__dirname, '../../main/resources/META-INF/resources/shopify/js/continuous-panel.js'), 'utf8');

function mount(hash = '') {
    const links = [new EventTarget(), new EventTarget()];
    const filter = new EventTarget();
    const exportButton = { disabled: false };
    const actions = [];
    const disclosure = {
        open: false,
        querySelector(name) {
            assert.equal(name, 'summary');
            return { focus() { actions.push('focus'); } };
        }
    };
    const tasks = {
        querySelector(name) {
            assert.equal(name, 'details.rp-task-disclosure');
            return disclosure;
        },
        scrollIntoView(options) {
            assert.equal(disclosure.open, true);
            assert.equal(options.block, 'start');
            actions.push('scroll');
        }
    };
    const doc = {
        querySelectorAll(selector) { return selector === '[data-run-tasks-link]' ? links : []; },
        querySelector(selector) {
            return ({ '.run-panel #tasks': tasks, '[data-run-people-filter]': filter,
                      '[data-run-people-export]': exportButton })[selector] || null;
        }
    };
    const location = { hash };
    vm.runInNewContext(script, {
        document: doc, window: { location, requestAnimationFrame: callback => callback(),
            history: { replaceState(state, title, next) { location.hash = next; } } }
    });
    return { links, actions, disclosure, location, filter, exportButton };
}

test('both task links open, focus and scroll even when the hash is unchanged', () => {
    const ui = mount('#recipients');
    for (const link of ui.links) {
        ui.disclosure.open = false;
        const click = new Event('click', {cancelable: true});
        link.dispatchEvent(click);
        assert.ok(click.defaultPrevented);
        assert.equal(ui.location.hash, '#tasks');
        assert.ok(ui.disclosure.open);
    }
    assert.deepEqual(ui.actions, ['focus','scroll','focus','scroll']);
});

test('direct task link reveals details and modifier click keeps normal navigation', () => {
    const ui = mount('#tasks');
    assert.deepEqual(ui.actions, ['focus','scroll']);
    const click = Object.assign(new Event('click', {cancelable: true}), {ctrlKey: true});
    ui.links[0].dispatchEvent(click);
    assert.equal(click.defaultPrevented, false);
    assert.deepEqual(ui.actions, ['focus','scroll']);
});

test('edits invalidate the previous recipient export', () => {
    for (const event of ['input','change']) {
        const ui = mount();
        assert.equal(ui.disclosure.open, false);
        ui.filter.dispatchEvent(new Event(event));
        assert.equal(ui.exportButton.disabled, true);
    }
});
