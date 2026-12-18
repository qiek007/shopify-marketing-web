const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const resources = path.resolve(__dirname, '../../main/resources/META-INF/resources');
const script = path.join(resources, 'shopify/js/automation-workflows.js');

function workflowApi() {
    assert.ok(fs.existsSync(script), 'the workflow canvas script must exist');
    return require(script);
}

test('abandoned checkout presets have one or three separately editable email nodes', () => {
    const {createDraft} = workflowApi();
    const single = createDraft('single', 'MAILGUN');
    const triple = createDraft('triple', 'MAILGUN');
    assert.deepEqual(single.steps.map(step => step.type), ['WAIT', 'EMAIL']);
    assert.deepEqual(triple.steps.map(step => step.type), ['WAIT', 'EMAIL', 'WAIT', 'EMAIL', 'WAIT', 'EMAIL']);
    assert.deepEqual(triple.steps.filter(step => step.type === 'WAIT').map(step => step.minutes), [60, 660, 720]);
    assert.equal(new Set(triple.steps.map(step => step.id)).size, 6);
    assert.ok(triple.steps.filter(step => step.type === 'EMAIL').every(step => step.templateId === ''));
    assert.ok(triple.steps.filter(step => step.type === 'EMAIL').every(step => step.provider === ''));
});

test('blank workflow starts without trigger, provider or steps', () => {
    const {createDraft, commandFields} = workflowApi();
    const draft = createDraft('blank', 'MAILGUN');
    assert.equal(draft.provider, undefined);
    assert.deepEqual(draft.steps, []);
    assert.deepEqual(draft.trigger, {event: '', match: 'ALL', conditions: []});
    assert.equal(commandFields('example.myshopify.com', 'save', draft).has('id'), false);
    assert.equal(JSON.parse(commandFields('example.myshopify.com', 'save', draft).get('trigger')).event, '');
});

test('copying a template leaves other drafts and nested paths untouched', () => {
    const {createDraft} = workflowApi();
    const a = createDraft('order-count', 'MAILGUN');
    const b = createDraft('order-count', 'MAILGUN');
    a.steps[3].branch.conditions[0].value = '8';
    a.steps[3].branch.no.splice(0, 1);
    assert.equal(b.steps[3].branch.conditions[0].value, '1');
    assert.equal(b.steps[3].branch.no.length, 1);
    assert.equal(a.id, undefined);
    assert.equal(b.id, undefined);
});

test('flexible canvas accepts available steps in any order and protects terminal paths', () => {
    const {canInsertStep, insertStep, pathContinues} = workflowApi();
    const empty = [];
    assert.equal(canInsertStep(empty, {steps: empty, index: 0}, 'BRANCH', true, true), true);
    assert.equal(canInsertStep(empty, {steps: empty, index: 0}, 'EMAIL', true, true), true);
    assert.equal(canInsertStep(empty, {steps: empty, index: 0}, 'EMAIL', true, false), false);
    assert.equal(canInsertStep(empty, {steps: empty, index: 0}, 'CONTINUE', true, true), false);
    const steps = insertStep(empty, 0, 'ADD_TAG', 'tag-1');
    assert.equal(canInsertStep(steps, {steps, index: 0}, 'EXIT', true, true), false);
    assert.equal(canInsertStep(steps, {steps, index: 1}, 'EXIT', true, true), true);
    const ended = insertStep(steps, 1, 'EXIT', 'exit-1');
    assert.equal(canInsertStep(ended, {steps: ended, index: 2}, 'WAIT', true, true), false);
    assert.equal(canInsertStep(ended, {steps: ended, index: 1}, 'WAIT', true, true), true);
    assert.equal(pathContinues(ended), false);
    const split = insertStep([], 0, 'BRANCH', 'split-1');
    split[0].branch.yes = [{id: 'yes-exit', type: 'EXIT'}];
    assert.equal(pathContinues(split), true);
    split[0].branch.no = [{id: 'no-exit', type: 'EXIT'}];
    assert.equal(pathContinues(split), false);
});

test('later rules can reference emails that every continuing path has reached', () => {
    const {insertStep, priorEmails} = workflowApi();
    const flow = insertStep(insertStep([], 0, 'EMAIL', 'common'), 1, 'BRANCH', 'split-1');
    const split = flow[1];
    split.branch.yes = [{id: 'yes-email', type: 'EMAIL'}];
    split.branch.no = [{id: 'no-email', type: 'EMAIL'}];
    const steps = insertStep(flow, 2, 'BRANCH', 'split-2');
    assert.deepEqual(priorEmails(steps, 'split-2').map(step => step.id), ['common']);
    split.branch.no = [{id: 'stop-no', type: 'EXIT'}, {id: 'unreachable', type: 'EMAIL'}];
    assert.deepEqual(priorEmails(steps, 'split-2').map(step => step.id), ['common', 'yes-email']);
    assert.equal(priorEmails(steps, 'unreachable'), null);
    split.branch.yes.push({id: 'stop-yes', type: 'EXIT'});
    assert.equal(priorEmails(steps, 'split-2'), null);
});

test('editing the chain retains the IDs of existing email and wait nodes', () => {
    const {createDraft, insertStep, removeStep} = workflowApi();
    const original = createDraft('single', '').steps;
    const inserted = insertStep(original, 2, 'WAIT', 'new-wait');
    assert.deepEqual(inserted.map(step => step.id), [...original.map(step => step.id), 'new-wait']);
    assert.deepEqual(removeStep(inserted, 'new-wait'), original);
    assert.equal(original.length, 2);
});

test('the order-count scenario has two editable paths and a single shared follow-up', () => {
    const {createDraft, insertStep, removeStep} = workflowApi();
    const flow = createDraft('order-count', 'MAILGUN');
    const index = flow.steps.findIndex(step => step.type === 'BRANCH');
    assert.ok(index > 0);
    const split = flow.steps[index];
    const next = flow.steps[index + 1];
    assert.deepEqual(split.branch.conditions, [{field: 'ORDER_COUNT', operator: 'GTE', value: '1'}]);
    assert.deepEqual(split.branch.yes, []);
    assert.deepEqual(split.branch.no.map(step => step.type), ['WAIT']);
    assert.equal(next.type, 'EMAIL');
    const no = insertStep(split.branch.no, 1, 'EMAIL', 'no-email');
    assert.equal(no[1].id, 'no-email');
    assert.equal(flow.steps[index + 1].id, next.id);
    const changed = flow.steps.map(step => step === split ? {...split, branch: {...split.branch, no}} : step);
    assert.deepEqual(removeStep(changed, 'no-email'), flow.steps);
});

test('branch simulations carry facts independently of the saved draft', () => {
    const {createDraft, commandFields} = workflowApi();
    const flow = createDraft('order-count', 'MAILGUN');
    const facts = {orderCount: 2, tags: ['复购'], openedEmailStepIds: [], clickedEmailStepIds: ['email-1']};
    const simulate = commandFields('example.myshopify.com', 'simulate', flow, '', facts);
    assert.deepEqual(JSON.parse(simulate.get('facts')), facts);
    assert.deepEqual(JSON.parse(simulate.get('steps')), flow.steps);
    assert.equal(commandFields('example.myshopify.com', 'save', flow, '', facts).has('facts'), false);
});

test('A/B uses explicit lanes and produces a single shared successor', () => {
    const {createDraft, insertStep, commandFields} = workflowApi();
    const flow = createDraft('single', 'MAILGUN');
    flow.steps = insertStep(flow.steps, 1, 'AB', 'ab-test');
    assert.deepEqual(flow.steps[1].branch, {percentA: 50, yes: [], no: []});
    assert.equal(flow.steps[2].id, 'email-1');
    flow.steps[1].branch.percentA = 80;
    const facts = {orderCount: 0, tags: [], openedEmailStepIds: [], clickedEmailStepIds: [], abVariant: 'B'};
    const params = commandFields('example.myshopify.com', 'simulate', flow, '', facts);
    assert.equal(JSON.parse(params.get('steps'))[1].branch.percentA, 80);
    assert.equal(JSON.parse(params.get('facts')).abVariant, 'B');
});

test('the A/B slider displays a legacy zero until edited and saves whole percentages', async () => {
    const {createDraft, insertStep} = workflowApi();
    const flow = {...createDraft('single'), id: 'flow1'};
    flow.steps = insertStep(flow.steps, 1, 'AB', 'split');
    flow.steps[1].branch.percentA = 0;
    const page = fixture({enabled: true, canManage: true, branching: true, flexibleFlows: true, workflows: [flow]},
        {workflow: flow});
    await new Promise(resolve => setImmediate(resolve));
    workflowAction(page, '编辑').click();
    const nodes = page.field('[data-workflow-nodes]');
    descendants(nodes).find(node => node.dataset.type === 'AB').click();
    const settings = page.field('[data-workflow-step-settings]');
    const slider = descendants(settings).find(node => node.type === 'range');
    assert.deepEqual([slider.min, slider.max, slider.step], ['1', '100', '1']);
    assert.match(textOf(settings), /A 路 0%，B 路 100%/);
    assert.doesNotMatch(textOf(settings), /全部走 A|各占一半|全部走 B/);
    assert.equal(page.field('[data-workflow-save]').disabled, true);

    slider.value = '37';
    slider.listeners.input();
    assert.equal(slider.attributes['aria-valuetext'], 'A 路 37%，B 路 63%');
    assert.match(textOf(nodes), /A 37% · B 63%/);
    assert.match(textOf(nodes), /A · 37%/);
    assert.match(textOf(nodes), /B · 63%/);
    page.field('[data-workflow-save]').click();
    await new Promise(resolve => setImmediate(resolve));
    const fields = page.fetchOptions.find(item => item.method === 'POST').body;
    assert.equal(JSON.parse(fields.get('steps'))[1].branch.percentA, 37);
});

test('moving cards changes only the saved layout and preserves the graph and runtime settings', () => {
    const {createDraft, commandFields, moveCard} = workflowApi();
    const flow = createDraft('order-count', 'MAILGUN');
    flow.trigger = {event: 'CHECKOUT_STARTED', match: 'ALL',
        conditions: [{field: 'TAG', operator: 'EQ', value: '复购'}]};
    flow.exit = {onPaid: true, timeoutMinutes: 90};
    const original = {__trigger: {x: -16, y: 8}};
    const graph = JSON.stringify(flow.steps);
    flow.layout = moveCard(original, 'order-count', 124.7, -30.2);
    const fields = commandFields('example.myshopify.com', 'save', flow);
    assert.equal(fields.get('steps'), graph);
    assert.deepEqual(JSON.parse(fields.get('layout')), {__trigger: {x: -16, y: 8}, 'order-count': {x: 125, y: -30}});
    assert.deepEqual(JSON.parse(fields.get('trigger')), flow.trigger);
    assert.deepEqual(JSON.parse(fields.get('exit')), flow.exit);
    assert.deepEqual(moveCard(flow.layout, 'order-count', 0, 0), original);
    const simulation = commandFields('example.myshopify.com', 'simulate', flow);
    assert.equal(simulation.has('layout'), false);
    assert.deepEqual(JSON.parse(simulation.get('trigger')), flow.trigger);
    assert.deepEqual(JSON.parse(simulation.get('exit')), flow.exit);
});

test('commands send the saved revision and treat payment at minute zero as a real simulation input', () => {
    const {createDraft, commandFields} = workflowApi();
    const flow = {...createDraft('triple', 'MAILGUN'), id: 'flow1', revision: 4, status: 'ACTIVE'};
    const simulation = commandFields('example.myshopify.com', 'simulate', flow, '0');
    assert.equal(simulation.get('paidAfterMinutes'), '0');
    assert.deepEqual(JSON.parse(simulation.get('steps')), flow.steps);
    const publish = commandFields('example.myshopify.com', 'publish', flow);
    assert.deepEqual([...publish], [['shop', 'example.myshopify.com'], ['action', 'publish'], ['id', 'flow1'], ['revision', '4']]);
});

test('runtime timestamps are consistent for ISO values, epoch milliseconds, and epoch seconds', () => {
    const {formatTime} = workflowApi();
    const iso = '2026-12-10T02:30:00Z';
    const millis = Date.parse(iso);
    assert.match(formatTime(iso), /10:30/);
    assert.equal(formatTime(millis), formatTime(iso));
    assert.equal(formatTime(String(millis / 1000)), formatTime(iso));
});

test('the two desktop themes retain the legacy section and mount the shared gated canvas', () => {
    for (const theme of ['shopify', 'shopify-theme2']) {
        const page = fs.readFileSync(path.join(resources, `WEB-INF/${theme}/automations.jsp`), 'utf8');
        assert.ok(page.includes('include file="/WEB-INF/shared/automation-workflows.jspf"'));
        assert.ok(page.includes('data-workflow-legacy'));
        assert.ok(page.includes('shopify/js/automation-workflows.js'));
    }
    const fragment = fs.readFileSync(path.join(resources, 'WEB-INF/shared/automation-workflows.jspf'), 'utf8');
    assert.ok(fragment.includes('data-workflow-root hidden'));
    assert.ok(fragment.includes('/automation-workflows/api'));
});

function fixture(response, postResponse, historyResponse, host = {}) {
    const {mount} = workflowApi();
    function element() {
        return {
            dataset: {}, children: [], listeners: {}, attributes: {}, hidden: false,
            style: {},
            addEventListener(event, callback) { this.listeners[event] = callback; },
            setAttribute(name, value) { this.attributes[name] = value; },
            replaceChildren(...items) { this.children = items; },
            append(...items) { this.children.push(...items); },
            get options() { return this.children; },
            get childElementCount() { return this.children.length; },
            click() { this.listeners.click(); },
            focus() { this.focused = true; }
        };
    }
    const fields = new Map();
    function field(selector) {
        if (!fields.has(selector)) fields.set(selector, element());
        return fields.get(selector);
    }
    const root = field('[data-workflow-root]');
    const legacy = field('[data-workflow-legacy]');
    const styles = field('link[data-workflow-styles]');
    styles.sheet = host.stylesPending ? null : {};
    const preset = element();
    preset.dataset.workflowPreset = 'triple';
    const orderPreset = field('[data-workflow-preset="order-count"]');
    orderPreset.dataset.workflowPreset = 'order-count';
    const blankPreset = element();
    blankPreset.dataset.workflowPreset = 'blank';
    const tagTool = element();
    tagTool.dataset.workflowTool = 'ADD_TAG';
    root.hidden = true;
    root.dataset = {shop: 'test.myshopify.com', apiUrl: '/automation-workflows/api',
        tagOptionsUrl: '/customers/tags/options', tagCreateUrl: '/customers/tags/catalog/ensure',
        productOptionsUrl: '/templates/products',
        discountOptionsUrl: '/templates/discounts'};
    root.querySelector = selector => selector === '[data-workflow-interruptions]' ? null : field(selector);
    root.querySelectorAll = selector => ({
        '[data-workflow-preset]': [blankPreset, preset, orderPreset],
        '[data-workflow-tool]': [tagTool]
    })[selector] || [];
    const fetches = [];
    const fetchOptions = [];
    const document = Object.assign(element(), {querySelector: field, getElementById: field, createElement: element});
    mount(Object.assign(host, {
        document,
        fetch(url, options) {
            fetches.push(url);
            fetchOptions.push(options);
            const asset = /^\/templates\/(products|discounts)\?/.exec(url);
            const body = asset ? host.assetOptions(asset[1], new URLSearchParams(url.split('?')[1]))
                : url === '/customers/tags/catalog/ensure' ? host.createTag(options.body)
                : url.startsWith('/customers/tags/options?')
                ? host.tagOptions(new URLSearchParams(url.split('?')[1])) : url.includes('/history?') ? historyResponse
                    : options.method !== 'POST' ? (host.workflowRead?.(url) ?? response)
                        : typeof postResponse === 'function' ? postResponse(options.body) : postResponse;
            return Promise.resolve({ok: true, json: async () => body});
        }
    }));
    return {root, legacy, styles, fetches, fetchOptions, preset, orderPreset, blankPreset, tagTool, field, document};
}

test('the legacy list stays visible when the selected store is not enabled', async () => {
    const page = fixture({enabled: false});
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(page.fetches, ['/automation-workflows/api?shop=test.myshopify.com&paged=true']);
    assert.equal(page.root.hidden, true);
    assert.equal(page.legacy.hidden, false);
});

test('a fast workflow response waits for the stylesheet on first sidebar entry', async () => {
    const page = fixture({enabled: true, workflows: []}, null, null, {stylesPending: true});
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(page.root.hidden, true);
    assert.equal(page.legacy.hidden, false);
    page.styles.sheet = {};
    page.styles.listeners.load();
    assert.equal(page.root.hidden, false);
    assert.equal(page.legacy.hidden, true);
});

test('an enabled store opens the new workspace directly', async () => {
    const page = fixture({enabled: true, canManage: false, workflows: []});
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(page.root.hidden, false);
    assert.equal(page.field('[data-workflow-presets]').hidden, true);
    assert.equal(page.legacy.hidden, true);
    assert.equal(page.field('[data-workflow-panel]').hidden, false);
});

test('workflow list pages load details and keep email tracking scoped to the selected flow', async () => {
    const flow = {...workflowApi().createDraft('blank'), id: 'flow-11', name: '测试流程', status: 'PAUSED'};
    const result = (page, items, pageSize = 10, total = 11) => ({page, pageSize, total, items});
    const summary = {id: flow.id, name: flow.name, status: flow.status,
        createdAt: '2026-12-12T02:00:00Z', inJourney: 3, queuedEmails: 9};
    const page = fixture({enabled: true, canManage: true, canExportEmails: true, flowPage: result(1, []),
        providers: [{id: 'MAILGUN', name: '滴答-V3'}]}, undefined, {}, {
        workflowRead(url) {
            if (url.includes('/flows?')) {
                const query = new URLSearchParams(url.split('?')[1]);
                return result(Number(query.get('page')), [summary], Number(query.get('size')));
            }
            if (url.includes('/flow?')) return {workflow: flow};
            if (url.includes('/emails?')) {
                const query = new URLSearchParams(url.split('?')[1]);
                return result(Number(query.get('page')), [{
                    journeyId: 'journey-1', recipient: 'test@example.com', sendStatus: 'ACCEPTED', provider: 'MAILGUN',
                    deliveryStatus: 'DELIVERED', openedAt: '2026-12-12T03:00:00Z', quotaStatus: 'SETTLED'
                }], Number(query.get('size') ?? 20), 25);
            }
        }
    });
    const flush = () => new Promise(resolve => setImmediate(resolve));
    await flush();
    const sizeSelect = page.field('[data-workflow-list-size]');
    assert.equal(sizeSelect.value, '10');
    assert.equal(page.field('[data-workflow-list-prev]').hidden, true);
    page.field('[data-workflow-list-next]').click();
    await flush();
    assert.match(textOf(page.field('[data-workflow-list]')), /测试流程 已暂停 .* 3 9 编辑 状态跟踪/);
    const cells = page.field('[data-workflow-list]').children[0].children;
    assert.deepEqual(cells.slice(3, 5).map(cell => cell.className), ['autom-workflow-number', 'autom-workflow-number']);
    assert.equal(page.field('[data-workflow-list-next]').hidden, true);
    assert.equal(page.field('[data-workflow-list-prev]').hidden, false);
    sizeSelect.value = '20';
    sizeSelect.listeners.change({target: sizeSelect});
    assert.equal(sizeSelect.disabled, true);
    await flush();
    assert.equal(sizeSelect.value, '20');
    assert.equal(sizeSelect.disabled, false);
    assert.match(page.field('[data-workflow-list-page-label]').textContent, /第 1 \/ 1 页/);
    workflowAction(page, '状态跟踪').click();
    await flush();
    assert.equal(page.field('[data-workflow-editor]').dataset.tracking, 'true');
    assert.equal(page.field('[data-workflow-page-heading]').hidden, false);
    assert.equal(page.field('[data-workflow-history-panel]').focused, true);
    assert.equal(page.field('[data-workflow-version]').hidden, true);
    assert.equal(page.field('[data-workflow-name]').hidden, true);
    assert.equal(page.field('[data-workflow-tracking-name]').textContent, flow.name);
    page.field('[data-workflow-track-emails]').click();
    await flush();
    assert.equal(page.field('[data-workflow-emails-view]').hidden, false);
    assert.match(textOf(page.field('[data-workflow-email-list]')), /test@example.com.*已送达.*已打开.*已核销/);
    assert.match(textOf(page.field('[data-workflow-email-list]')), /通道已受理 滴答-V3/);
    const emailSize = page.field('[data-workflow-email-size]');
    const emailNext = page.field('[data-workflow-email-next]');
    assert.equal(emailSize.value, '20');
    assert.equal(page.field('[data-workflow-email-prev]').hidden, true);
    emailNext.click();
    await flush();
    assert.equal(emailNext.hidden, true);
    emailSize.value = '10';
    emailSize.listeners.change({target: emailSize});
    await flush();
    assert.equal(emailSize.value, '10');
    assert.match(page.field('[data-workflow-email-page-label]').textContent, /第 1 \/ 3 页/);
    assert.equal(emailNext.hidden, false);
    emailNext.click();
    await flush();
    assert.ok(page.fetches.includes('/automation-workflows/api/flows?shop=test.myshopify.com&page=2&size=10'));
    assert.ok(page.fetches.includes('/automation-workflows/api/flows?shop=test.myshopify.com&page=1&size=20'));
    assert.ok(page.fetches.includes('/automation-workflows/api/flow?shop=test.myshopify.com&id=flow-11'));
    assert.ok(page.fetches.includes('/automation-workflows/api/emails?shop=test.myshopify.com&id=flow-11&page=1'));
    assert.ok(page.fetches.includes('/automation-workflows/api/emails?shop=test.myshopify.com&id=flow-11&page=1&size=10'));
    assert.ok(page.fetches.includes('/automation-workflows/api/emails?shop=test.myshopify.com&id=flow-11&page=2&size=10'));
    page.field('[data-workflow-email-recipient]').value = ' test@ ';
    page.field('[data-workflow-email-from]').value = '2026-12-12';
    page.field('[data-workflow-email-to]').value = '2026-12-13';
    page.field('[data-workflow-email-form]').listeners.submit({preventDefault() {}});
    await flush();
    assert.match(page.fetches.at(-1), /page=1&size=10&recipient=test%40&from=2026-12-12&to=2026-12-13/);
    const link = page.field('[data-workflow-email-export]');
    assert.equal(link.hidden, false);
    assert.equal(link.href, '/automation-workflows/api/emails/export.csv?shop=test.myshopify.com&id=flow-11'
        + '&recipient=test%40&from=2026-12-12&to=2026-12-13');
});

test('dragging cards reroutes branch labels, merge and insertion points in the same frame', async () => {
    const frames = [];
    const flow = {...workflowApi().createDraft('order-count'), id: 'legacy-flow'};
    flow.steps.find(step => step.type === 'BRANCH').branch.yes.push({id: 'legacy-continue', type: 'CONTINUE'});
    const page = fixture({enabled: true, canManage: true, branching: true, flexibleFlows: true, workflows: [flow]},
        undefined, undefined, {requestAnimationFrame: draw => frames.push(draw)});
    await new Promise(resolve => setImmediate(resolve));
    page.document.createElementNS = page.document.createElement;
    workflowAction(page, '编辑').click();
    const graph = page.field('[data-workflow-nodes]');
    const splitIndex = graph.children.findIndex(item => item.children[0].children[0].dataset.type === 'BRANCH');
    const [split, next] = graph.children.slice(splitIndex, splitIndex + 2);
    const [, routes, merge] = split.children;
    const [yes, no] = routes.children;
    const [noLabel, noConnector, noSteps] = no.children;
    const noItem = noSteps.children[0];
    function position(element, x, y, width, height, translated = element) {
        element.getBoundingClientRect = () => {
            const [dx, dy] = (translated.style.translate || '0 0').split(' ').map(parseFloat);
            return {left: x + dx, top: y + dy, right: x + dx + width, bottom: y + dy + height, width, height};
        };
    }
    const surface = page.field('[data-workflow-surface]');
    position(surface, 0, 0, 1000, 900);
    surface.style.setProperty = (name, value) => { surface.style[name] = value; };
    for (const node of descendants(graph)) {
        position(node, 400, 250, 160, 40);
        node.style.setProperty = (name, value) => { node.style[name] = value; };
    }
    function positionCard(item, x, y) {
        const [card] = item.children;
        const [action, handle] = card.children;
        position(card, x, y, 160, 50);
        position(action, x, y, 160, 50, card);
        handle.setPointerCapture = () => {};
        handle.removeEventListener = name => { delete handle.listeners[name]; };
        return handle;
    }
    positionCard(split, 400, 180);
    positionCard(yes.children[2].children[0], 240, 330);
    const branchHandle = positionCard(noItem, 600, 330);
    const nextHandle = positionCard(next, 400, 540);
    position(noLabel, 660, 265, 40, 30);
    position(yes.children[0], 300, 265, 40, 30);
    position(noConnector, 600, 295, 160, 35);
    position(merge, 460, 455, 40, 30);
    const draw = () => { for (const frame of frames.splice(0)) frame(); };
    const startDrag = handle => handle.listeners.pointerdown({
        button: 0, pointerId: 1, clientX: 0, clientY: 0, stopPropagation() {}
    });
    draw();
    const insertionBefore = noConnector.style['--flow-edge-x'];
    assert.equal(noLabel.getBoundingClientRect().left, 660);
    assert.equal(merge.getBoundingClientRect().left, 460);

    startDrag(branchHandle);
    branchHandle.listeners.pointermove({clientX: 80, clientY: 50});
    draw();
    assert.equal(noLabel.getBoundingClientRect().left, 740);
    assert.equal(noLabel.getBoundingClientRect().top, 290);
    assert.equal(merge.getBoundingClientRect().top, 470);
    assert.notEqual(noConnector.style['--flow-edge-x'], insertionBefore);
    assert.ok(page.field('[data-workflow-edges]').children.some(path => path.attributes.d.endsWith('H 760 V 380')));
    branchHandle.listeners.pointerup({type: 'pointerup'});

    startDrag(nextHandle);
    nextHandle.listeners.pointermove({clientX: 120, clientY: 0});
    draw();
    assert.equal(merge.getBoundingClientRect().left, 580);
    nextHandle.listeners.pointerup({type: 'pointerup'});

    const viewport = page.field('[data-workflow-viewport]');
    viewport.getBoundingClientRect = () => ({bottom: 620});
    startDrag(nextHandle);
    nextHandle.listeners.pointermove({clientX: 0, clientY: 610});
    draw();
    assert.equal(viewport.scrollTop, 11);
    assert.equal(surface.style['--flow-extra-bottom'], '621px');
    nextHandle.listeners.pointercancel({type: 'pointercancel'});
    draw();
    assert.equal(surface.style['--flow-extra-bottom'], '50px');
});

test('the canvas labels empty routes as direct and shows no outgoing line after a branch exits', async () => {
    const {createDraft} = workflowApi();
    const flow = {...createDraft('order-count'), id: 'flow1'};
    flow.steps.find(step => step.type === 'BRANCH').branch.no = [{id: 'exit', type: 'EXIT'}];
    const page = fixture({enabled: true, canManage: true, branching: true, flexibleFlows: true, workflows: [flow]});
    await new Promise(resolve => setImmediate(resolve));
    workflowAction(page, '编辑').click();
    const graph = descendants(page.field('[data-workflow-nodes]'));
    const yes = graph.find(node => node.dataset.route === 'yes');
    const no = graph.find(node => node.dataset.route === 'no');
    assert.equal(yes.children[0].textContent, '是 · 直接汇入主线');
    assert.ok(descendants(yes).some(node => node.className === 'autom-workflow-plus'));
    assert.equal(graph.find(node => node.dataset.type === 'BRANCH').dataset.incomplete, 'false');
    assert.match(textOf(no), /结束本次流程/);
    assert.equal(no.children[2].children[0].children.length, 1);
    assert.ok(graph.some(node => node.textContent === '汇合'));
});

test('the page header follows the editor and the canvas fills the remaining window height', async () => {
    const events = new Map();
    let discardChanges = false;
    const host = {
        innerHeight: 1020, scrollY: 0,
        getComputedStyle: () => ({paddingBottom: '40px'}),
        addEventListener: (name, listener) => events.set(name, listener),
        confirm: () => discardChanges
    };
    const page = fixture({enabled: true, canManage: true, workflows: []}, undefined, undefined, host);
    page.root.closest = () => page.root;
    const viewport = page.field('[data-workflow-viewport]');
    viewport.getBoundingClientRect = () => ({top: 180 - host.scrollY});
    await new Promise(resolve => setImmediate(resolve));
    page.preset.click();
    const state = page.field('[data-workflow-state]');
    const heading = page.field('[data-workflow-page-heading]');
    assert.equal(state.textContent, '草稿');
    assert.equal(state.hidden, false);
    assert.equal(heading.hidden, false);
    assert.equal(page.field('[data-workflow-version]').hidden, false);
    assert.equal(page.field('[data-workflow-version]').textContent, '有未保存的更改');
    assert.equal(viewport.style.height, '798px');

    host.innerHeight = 820;
    host.scrollY = 40;
    events.get('resize')();
    assert.equal(viewport.style.height, '598px');
    page.field('[data-workflow-back]').click();
    assert.equal(heading.hidden, false);
    discardChanges = true;
    page.field('[data-workflow-back]').click();
    assert.equal(state.hidden, true);
    assert.equal(heading.hidden, true);
});

test('the new-flow button reveals phase-two scenarios only when supported', async () => {
    const current = fixture({enabled: true, canManage: true, branching: true, workflows: []});
    const old = fixture({enabled: true, canManage: true, workflows: []});
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(current.field('[data-workflow-presets]').hidden, true);
    current.field('[data-workflow-new]').click();
    assert.equal(current.field('[data-workflow-presets]').hidden, false);
    assert.equal(current.orderPreset.hidden, false);
    assert.equal(old.orderPreset.hidden, true);
});

test('blank creation opens with no steps and can save without inheriting template settings', async () => {
    const page = fixture({enabled: true, canManage: true, branching: true, flexibleFlows: true, providers: [
        {id: 'MAILGUN', name: 'Mailgun'}
    ]}, params => ({workflow: {...workflowApi().createDraft('blank'), id: 'saved-blank', revision: 1}}));
    const old = fixture({enabled: true, canManage: true, branching: true, workflows: []});
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(page.blankPreset.hidden, false);
    assert.equal(old.blankPreset.hidden, true);
    page.field('[data-workflow-new]').click();
    assert.equal(page.blankPreset.focused, true);
    page.blankPreset.click();
    assert.match(textOf(page.field('[data-workflow-nodes]')), /选择触发事件/);
    assert.equal(page.field('[data-workflow-inspector]').hidden, true);
    page.field('[data-workflow-save]').click();
    await new Promise(resolve => setImmediate(resolve));
    const request = page.fetchOptions.find(item => item.method === 'POST').body;
    assert.equal(request.get('action'), 'save');
    assert.equal(request.has('provider'), false);
    assert.equal(request.get('steps'), '[]');
    assert.equal(JSON.parse(request.get('trigger')).event, '');
});

test('flexible template copies allow removing the initial wait and the only email', async () => {
    const page = fixture({enabled: true, canManage: true, branching: true, flexibleFlows: true});
    await new Promise(resolve => setImmediate(resolve));
    page.orderPreset.dataset.workflowPreset = 'single';
    page.orderPreset.click();
    for (const type of ['WAIT', 'EMAIL']) {
        descendants(page.field('[data-workflow-nodes]')).find(node => node.dataset.type === type).click();
        descendants(page.field('[data-workflow-step-settings]')).find(node => node.textContent === '删除节点').click();
    }
    assert.equal(page.field('[data-workflow-inspector]').hidden, true);
    assert.equal(descendants(page.field('[data-workflow-nodes]')).some(node => ['WAIT', 'EMAIL'].includes(node.dataset.type)), false);
});

test('the tag tool inserts a tag node immediately after the trigger', async () => {
    const page = fixture({enabled: true, canManage: true, branching: true, workflows: []}, {items: [], status: 'COMPLETED'});
    await new Promise(resolve => setImmediate(resolve));
    page.orderPreset.click();
    assert.equal(page.tagTool.disabled, false);
    page.tagTool.click();
    page.field('[data-workflow-simulation]').click();
    page.field('[data-workflow-test-form]').listeners.submit({preventDefault() {}});
    await new Promise(resolve => setImmediate(resolve));
    const params = page.fetchOptions.find(item => item.method === 'POST').body;
    assert.deepEqual(JSON.parse(params.get('steps')).slice(0, 2).map(item => item.type), ['ADD_TAG', 'WAIT']);
});

test('the tag node searches existing tags and creates new tags before using them', async () => {
    const settle = () => new Promise(resolve => setImmediate(resolve));
    const host = {
        setTimeout: callback => callback(),
        clearTimeout() {},
        tagOptions: params => (params.get('q') || '会员') === '会员' ? ['会员'] : [],
        createTag(params) {
            assert.deepEqual([...params], [['shop', 'test.myshopify.com'], ['tag', '弃购召回']]);
            return {tag: '弃购召回'};
        }
    };
    const page = fixture({enabled: true, canManage: true, branching: true},
        {workflow: {id: 'flow1', name: '标签流程', steps: [], status: 'DRAFT'}}, undefined, host);
    await settle();
    page.orderPreset.click();
    page.tagTool.click();
    const settings = page.field('[data-workflow-step-settings]');
    const picker = descendants(settings).find(node => node.className?.includes('autom-workflow-create-tag-picker'));
    const search = descendants(picker).find(node => node.type === 'search');
    picker.open = true;
    picker.listeners.toggle();
    await settle();
    descendants(picker).find(node => node.dataset.tagOption === '会员').click();
    assert.equal(textOf(picker.children[0]), '会员');
    assert.ok(!page.fetches.includes('/customers/tags/catalog/ensure'));

    picker.open = true;
    picker.listeners.toggle();
    search.value = ' 弃购召回 ';
    search.listeners.input();
    await settle();
    assert.ok(page.fetches.includes('/customers/tags/options?shop=test.myshopify.com&q=%E5%BC%83%E8%B4%AD%E5%8F%AC%E5%9B%9E'));
    descendants(picker).find(node => node.dataset.createTag).click();
    await settle();
    assert.equal(textOf(picker.children[0]), '弃购召回');
    page.field('[data-workflow-save]').click();
    await settle();
    const save = page.fetchOptions.find(request => request.body?.get('action') === 'save');
    assert.equal(JSON.parse(save.body.get('steps'))[0].tag, '弃购召回');
});

test('the edge insertion menu groups nodes and shows their icons', async () => {
    const page = fixture({enabled: true, canManage: true, branching: true, flexibleFlows: true});
    await new Promise(resolve => setImmediate(resolve));
    page.orderPreset.dataset.workflowPreset = 'single';
    page.orderPreset.click();
    const nodes = page.field('[data-workflow-nodes]');
    const opener = descendants(nodes).find(node => node.className === 'autom-workflow-plus');
    opener.click();

    const menu = descendants(nodes).find(node => node.className === 'autom-workflow-insert-options' && !node.hidden);
    assert.deepEqual(menu.children.map(group => group.children[0].textContent), ['消息与等待', '流程动作']);
    const options = descendants(menu).filter(node => node.className === 'autom-workflow-insert-option');
    assert.deepEqual(options.map(node => node.dataset.insertType), ['WAIT', 'EMAIL', 'BRANCH', 'AB', 'ADD_TAG', 'EXIT']);
    assert.deepEqual(options.map(node => node.children[0].className),
        ['fa fa-clock-o', 'fa fa-envelope-o', 'fa fa-code-fork', 'fa fa-random', 'fa fa-tag', 'fa fa-stop-circle-o']);
    assert.ok(options.every(node => node.children[0].attributes['aria-hidden'] === 'true'));

    options.find(node => node.dataset.insertType === 'WAIT').click();
    assert.equal(descendants(nodes).filter(node => node.dataset.type === 'WAIT' && node.className === 'autom-workflow-node-button').length, 2);
});

test('a store without live checkout support can simulate but cannot publish', async () => {
    const page = fixture({enabled: true, canManage: true, canPublish: false, workflows: []});
    await new Promise(resolve => setImmediate(resolve));
    page.preset.click();
    assert.equal(page.field('[data-workflow-live-note]').hidden, false);
    assert.equal(page.field('[data-workflow-simulation]').hidden, false);
    assert.equal(page.field('[data-workflow-publish]').hidden, true);
});

test('the simulated payment command carries the AJAX request header', async () => {
    const page = fixture({enabled: true, canManage: true, workflows: []}, {
        items: [{stepId: 'wait-1', type: 'WAIT', atMinute: 5, status: 'EXITED_PAID'}], status: 'EXITED_PAID'
    });
    await new Promise(resolve => setImmediate(resolve));
    page.preset.click();
    page.field('[data-workflow-simulation]').click();
    page.field('[data-workflow-paid-minute]').value = '5';
    page.field('[data-workflow-test-form]').listeners.submit({preventDefault() {}});
    await new Promise(resolve => setImmediate(resolve));
    const request = page.fetchOptions.find(item => item.method === 'POST');
    assert.equal(request.headers['X-Requested-With'], 'XMLHttpRequest');
    assert.equal(request.body.get('action'), 'simulate');
    assert.equal(request.body.get('paidAfterMinutes'), '5');
    assert.equal(page.field('[data-workflow-test-status]').textContent, '付款退出');
    const timeline = page.field('[data-workflow-test-result]').children[0];
    assert.equal(timeline.className, 'autom-workflow-timeline');
    assert.deepEqual(timeline.children.map(entry => entry.dataset.type), ['TRIGGER', 'END']);
    assert.match(textOf(timeline), /第 5 分钟.*退出流程 · 付款退出.*原待执行节点 等待/);
});

test('the simulation reuses journey timeline markers and shows planned email details', async () => {
    const flow = {...workflowApi().createDraft('single'), id: 'flow1'};
    flow.steps[0].minutes = 10;
    flow.steps[1].templateId = 'reminder';
    flow.steps[1].provider = 'MAILGUN';
    const page = fixture({enabled: true, canManage: true, workflows: [flow],
        templates: [{id: 'reminder', name: '弃单提醒'}], providers: [{id: 'MAILGUN', name: '滴答-V3'}]
    }, {status: 'COMPLETED', items: [
        {stepId: '__trigger', atMinute: 0, status: 'TRIGGER_MATCHED'},
        {stepId: 'wait-1', type: 'WAIT', atMinute: 10, status: 'WAIT_COMPLETED'},
        {stepId: 'email-1', type: 'EMAIL', atMinute: 10, status: 'WOULD_SEND'}
    ]});
    await new Promise(resolve => setImmediate(resolve));
    workflowAction(page, '编辑').click();
    page.field('[data-workflow-simulation]').click();
    page.field('[data-workflow-test-form]').listeners.submit({preventDefault() {}});
    await new Promise(resolve => setImmediate(resolve));
    const entries = page.field('[data-workflow-test-result]').children[0].children;
    assert.deepEqual(entries.map(entry => entry.dataset.type), ['TRIGGER', 'WAIT', 'EMAIL', 'END']);
    assert.match(textOf(entries[0]), /第 0 分钟.*客户开始结账 · 已入场/);
    assert.match(textOf(entries[1]), /第 10 分钟.*等待结束.*配置等待 10 分钟/);
    assert.match(textOf(entries[2]), /邮件 · 计划发送.*模板 弃单提醒.*发件通道 滴答-V3/);
    assert.match(textOf(entries[3]), /第 10 分钟.*流程执行完毕/);
    assert.equal(page.field('[data-workflow-test-status]').textContent, '已完成');
});

test('choosing the link click trigger saves its URL and excludes checkout payment from simulation', async () => {
    const triggerOptions = [
        {id: 'CHECKOUT_STARTED', name: 'Shopify 客户开始结账', paymentExit: true},
        {id: 'PRODUCT_ADDED_TO_CART', name: 'Shopify 加入购物车'},
        {id: 'SITE_LINK_CLICKED', name: 'Shopify 站点链接点击', description: '链接地址需完全匹配。', requiresLinkUrl: true},
        {id: 'ORDER_CREATED', name: 'Shopify 提交订单'},
        {id: 'CUSTOMER_CREATED', name: 'Shopify 创建客户档案'}
    ];
    const page = fixture({enabled: true, canManage: true, branching: true, flexibleFlows: true, triggerOptions},
        {items: [], status: 'COMPLETED'});
    await new Promise(resolve => setImmediate(resolve));
    page.preset.click();

    const settings = page.field('[data-workflow-step-settings]');
    descendants(page.field('[data-workflow-nodes]')).find(node => node.dataset.type === 'TRIGGER').click();
    const control = label => descendants(settings).find(item => item.textContent === label).children[0];
    const event = control('触发事件');
    assert.deepEqual(event.options.slice(1).map(item => item.value), triggerOptions.map(item => item.id));
    event.value = 'SITE_LINK_CLICKED';
    event.listeners.change();
    assert.match(textOf(page.field('[data-workflow-nodes]')), /Shopify 站点链接点击/);
    assert.doesNotMatch(textOf(settings), /链接地址需完全匹配/);

    const link = control('目标链接');
    link.value = 'https://example.myshopify.com/pages/rewards';
    link.listeners.input();

    descendants(page.field('[data-workflow-nodes]')).find(node => node.dataset.type === 'EMAIL').click();
    assert.doesNotMatch(textOf(settings), /恢复结账按钮/);
    descendants(page.field('[data-workflow-nodes]')).find(node => node.dataset.type === 'END').click();
    assert.doesNotMatch(textOf(settings), /同一次结账付款后退出/);

    page.field('[data-workflow-simulation]').click();
    assert.equal(page.field('[data-workflow-test-payment]').hidden, true);
    page.field('[data-workflow-paid-minute]').value = '75';
    page.field('[data-workflow-test-form]').listeners.submit({preventDefault() {}});
    await new Promise(resolve => setImmediate(resolve));

    const fields = page.fetchOptions.find(item => item.method === 'POST').body;
    assert.equal(fields.has('paidAfterMinutes'), false);
    assert.equal(JSON.parse(fields.get('exit')).onPaid, false);
    assert.deepEqual(JSON.parse(fields.get('trigger')), {
        event: 'SITE_LINK_CLICKED', match: 'ALL', conditions: [],
        linkUrl: 'https://example.myshopify.com/pages/rewards'
    });
});

test('email choices stay compatible with the selected trigger', async () => {
    const page = fixture({
        enabled: true, canManage: true, branching: true, flexibleFlows: true,
        triggerOptions: [
            {id: 'CHECKOUT_STARTED', name: '开始结账', paymentExit: true},
            {id: 'ORDER_CREATED', name: '提交订单'}
        ],
        templates: [
            {id: 'recovery', name: '恢复结账邮件', checkout: true},
            {id: 'general', name: '订单通知', checkout: false},
            {id: 'legacy', name: '旧目录模板'}
        ]
    });
    await new Promise(resolve => setImmediate(resolve));
    page.preset.click();

    const nodes = page.field('[data-workflow-nodes]');
    const settings = page.field('[data-workflow-step-settings]');
    const control = label => descendants(settings).find(item => item.textContent === label).children[0];
    const selectNode = type => descendants(nodes).find(node => node.dataset.type === type).click();
    const templateIds = picker => descendants(picker).filter(item => item.dataset.templateId)
        .map(item => item.dataset.templateId);

    selectNode('EMAIL');
    const recoveryPicker = openTemplatePicker(settings);
    assert.deepEqual(templateIds(recoveryPicker), ['recovery', 'legacy']);
    const search = descendants(recoveryPicker).find(item => item.type === 'search');
    search.value = '结账';
    search.listeners.input();
    assert.deepEqual(templateIds(recoveryPicker), ['recovery']);
    search.value = '订单';
    search.listeners.input();
    assert.deepEqual(templateIds(recoveryPicker), []);
    assert.match(textOf(recoveryPicker), /没有匹配的邮件模板/);
    assert.doesNotMatch(textOf(settings), /模板需已发布|打开邮件模板/);
    selectNode('TRIGGER');
    const trigger = control('触发事件');
    trigger.value = 'ORDER_CREATED';
    trigger.listeners.change();
    selectNode('EMAIL');
    assert.deepEqual(templateIds(openTemplatePicker(settings)), ['general', 'legacy']);
});

test('saved conditions start collapsed and new conditions open from the match toolbar', async () => {
    const flow = {
        ...workflowApi().createDraft('triple'),
        id: 'saved-checkout', revision: 1,
        trigger: {event: 'CHECKOUT_STARTED', match: 'ALL',
            conditions: [{field: 'ORDER_COUNT', operator: 'GTE', value: '2'}]}
    };
    const page = fixture({enabled: true, canManage: true, branching: true, flexibleFlows: true, workflows: [flow]});
    await new Promise(resolve => setImmediate(resolve));
    workflowAction(page, '编辑').click();
    descendants(page.field('[data-workflow-nodes]')).find(node => node.dataset.type === 'TRIGGER').click();
    const settings = page.field('[data-workflow-step-settings]');
    const panels = () => descendants(settings).filter(node => node.className === 'autom-workflow-rule-fields');
    const title = descendants(settings).find(node => node.className === 'autom-workflow-rule-toggle');
    assert.equal(panels()[0].hidden, true);
    assert.equal(title.attributes['aria-expanded'], 'false');
    title.click();
    assert.equal(panels()[0].hidden, false);
    assert.equal(title.attributes['aria-expanded'], 'true');
    title.click();
    assert.equal(panels()[0].hidden, true);

    const toolbar = settings.children.find(node => node.className === 'autom-workflow-condition-toolbar');
    assert.equal(descendants(toolbar).filter(node => node.type === 'radio').length, 2);
    toolbar.children.find(node => node.textContent === '添加条件').click();
    assert.deepEqual(panels().map(node => node.hidden), [true, false]);
});

test('extended rules are grouped for eligible stores and save an amount with its currency', async () => {
    const openTriggerRules = async extendedRuleConditions => {
        const page = fixture({enabled: true, canManage: true, branching: true, flexibleFlows: true, extendedRuleConditions},
            {workflow: {...workflowApi().createDraft('triple'), id: 'amount-draft', revision: 1}});
        await new Promise(resolve => setImmediate(resolve));
        page.preset.click();
        descendants(page.field('[data-workflow-nodes]')).find(node => node.dataset.type === 'TRIGGER').click();
        const settings = page.field('[data-workflow-step-settings]');
        descendants(settings).find(node => node.textContent === '添加条件').click();
        return {page, settings, field: descendants(settings).find(node => node.textContent === '条件字段').children[0]};
    };
    const legacy = await openTriggerRules(false);
    assert.ok(!descendants(legacy.field).some(option => option.value === 'LAST_ORDER_AMOUNT'));

    const {page, settings, field} = await openTriggerRules(true);
    assert.deepEqual(field.children.map(group => group.label), ['客户', '活跃', '订单', '邮件']);
    assert.ok(descendants(field).some(option => option.value === 'LAST_MARKETING_SENT_DAYS'));
    assert.ok(!descendants(field).some(option => option.value === 'EMAIL_OPENED'));
    field.value = 'LAST_ORDER_AMOUNT';
    field.listeners.change();
    const amount = descendants(settings).find(node => node.textContent === '金额').children[0];
    const currency = descendants(settings).find(node => node.textContent === '币种').children[0];
    amount.value = '299.95';
    amount.listeners.input();
    currency.value = 'usd';
    currency.listeners.input();
    page.field('[data-workflow-save]').click();
    await new Promise(resolve => setImmediate(resolve));
    const trigger = JSON.parse(page.fetchOptions.find(item => item.method === 'POST').body.get('trigger'));
    assert.deepEqual(trigger.conditions, [{field: 'LAST_ORDER_AMOUNT', operator: 'GTE', value: '299.95', currency: 'USD'}]);
    page.orderPreset.click();
    descendants(page.field('[data-workflow-nodes]')).find(node => node.dataset.type === 'BRANCH').click();
    const branchField = descendants(settings).find(node => node.textContent === '条件字段').children[0];
    assert.ok(descendants(branchField).some(option => option.value === 'LAST_ORDER_AMOUNT'));
    assert.ok(descendants(branchField).some(option => option.value === 'EMAIL_OPENED'));
});

test('the simulator submits missing facts separately from zero and displays the observed values', async () => {
    const flow = {...workflowApi().createDraft('order-count'), id: 'flow1'};
    flow.trigger = {event: 'CHECKOUT_STARTED', match: 'ALL', conditions: [
        {field: 'LAST_ACTIVITY_DAYS', operator: 'GTE', value: '7'},
        {field: 'LAST_ORDER_AMOUNT', operator: 'GTE', value: '300', currency: 'USD'},
        {field: 'LAST_VIEW_DAYS', operator: 'LTE', value: '7'},
        {field: 'EMAIL_CONSENT', operator: 'EQ', value: 'SUBSCRIBED'}
    ]};
    const decisions = [
        {field: 'LAST_ACTIVITY_DAYS', operator: 'GTE', value: '7', matched: false,
            observed: {status: 'NO_RECORD'}},
        {field: 'LAST_ORDER_AMOUNT', operator: 'GTE', value: '300', currency: 'USD', matched: true,
            observed: {status: 'OBSERVED', value: '410.50', currency: 'USD'}},
        {field: 'EMAIL_CONSENT', operator: 'EQ', value: 'SUBSCRIBED', matched: false,
            observed: {status: 'UNAVAILABLE'}}
    ];
    const page = fixture({enabled: true, canManage: true, branching: true, flexibleFlows: true,
        extendedRuleConditions: true, workflows: [flow]},
        {status: 'EXITED_TRIGGER_FILTERED', items: [{stepId: '__trigger', type: 'TRIGGER', atMinute: 0, decisions}]},
        {items: [{journeyId: 'j1', status: 'COMPLETED', steps: [{type: 'BRANCH', decisions}]}]});
    await new Promise(resolve => setImmediate(resolve));
    workflowAction(page, '编辑').click();
    page.field('[data-workflow-simulation]').click();
    const observations = page.field('[data-workflow-test-observations]');
    const amountGroup = descendants(observations).find(node => node.dataset.field === 'LAST_ORDER_AMOUNT');
    const amount = descendants(amountGroup).find(node => node.textContent === '金额').children[0];
    const currency = descendants(amountGroup).find(node => node.textContent === '币种').children[0];
    const viewDays = descendants(observations).find(node => node.textContent === '最近一次浏览').children[0];
    const consent = descendants(observations).find(node => node.dataset.field === 'EMAIL_CONSENT');
    const consentChoice = consent.children[0].children[0];
    const extra = page.field('[data-workflow-test-extra-observations]');
    const registration = descendants(extra).find(node => node.textContent === '客户注册时间').children[0];
    const lastDelivery = descendants(extra).find(node => node.dataset.field === 'LAST_EMAIL_DELIVERED_DAYS');
    const deliveryChoice = lastDelivery.children[0].children[0];
    const customDays = descendants(lastDelivery).find(node => node.type === 'number');
    assert.deepEqual(registration.options.map(option => option.textContent),
        ['没有记录', '今天', '昨天', '7 天前', '30 天前', '90 天前', '自定义天数', '暂时取不到数据']);
    assert.equal(consent.children.length, 1);
    assert.equal(currency.value, 'USD');
    assert.equal(customDays.disabled, true);
    amount.value = '410.50';
    viewDays.value = '0';
    consentChoice.value = 'UNAVAILABLE';
    deliveryChoice.value = 'CUSTOM';
    deliveryChoice.listeners.change();
    assert.equal(customDays.disabled, false);
    customDays.value = '3';
    page.field('[data-workflow-test-form]').listeners.submit({preventDefault() {}});
    await new Promise(resolve => setImmediate(resolve));
    const facts = JSON.parse(page.fetchOptions.find(item => item.method === 'POST').body.get('facts'));
    assert.deepEqual(facts.observations, {
        LAST_ACTIVITY_DAYS: {value: null, currency: null, status: 'NO_RECORD'},
        LAST_ORDER_AMOUNT: {value: '410.50', currency: 'USD', status: 'OBSERVED'},
        LAST_VIEW_DAYS: {value: '0', currency: null, status: 'OBSERVED'},
        EMAIL_CONSENT: {value: null, currency: null, status: 'UNAVAILABLE'},
        LAST_EMAIL_DELIVERED_DAYS: {value: '3', currency: null, status: 'OBSERVED'}
    });
    const output = textOf(page.field('[data-workflow-test-result]'));
    assert.match(output, /无记录/);
    assert.match(output, /410\.50 USD/);
    assert.match(output, /数据不足/);
    page.field('[data-workflow-simulation]').click();
    const reopenedDelivery = descendants(extra).find(node => node.dataset.field === 'LAST_EMAIL_DELIVERED_DAYS');
    assert.equal(reopenedDelivery.children[0].children[0].value, 'CUSTOM');
    assert.equal(descendants(reopenedDelivery).find(node => node.type === 'number').value, '3');
    page.field('[data-workflow-history]').click();
    await new Promise(resolve => setImmediate(resolve));
    assert.match(textOf(page.field('[data-workflow-history-result]')), /410\.50 USD/);
});

test('simulation separates referenced fields and keeps other conditions available', async () => {
    const flow = {...workflowApi().createDraft('order-count'), id: 'flow-preview'};
    flow.trigger = {event: 'CHECKOUT_STARTED', match: 'ALL', conditions: [{field: 'TAG', operator: 'EQ', value: 'VIP'}]};
    flow.steps.find(step => step.type === 'BRANCH').branch.conditions = [
        {field: 'EMAIL_OPENED', operator: 'EQ', value: 'true', emailStepId: 'email-1'}
    ];
    const page = fixture({enabled: true, canManage: true, branching: true, flexibleFlows: true,
        extendedRuleConditions: true, workflows: [flow]}, {status: 'COMPLETED', items: []});
    await new Promise(resolve => setImmediate(resolve));
    workflowAction(page, '编辑').click();
    page.field('[data-workflow-simulation]').click();
    const active = page.field('[data-workflow-test-condition-settings]');
    const extra = page.field('[data-workflow-test-extra-fields]');
    assert.ok(active.children.includes(page.field('[data-workflow-test-tags-label]')));
    assert.ok(extra.children.includes(page.field('[data-workflow-test-orders-label]')));
    assert.equal(page.field('[data-workflow-test-extra]').hidden, false);
    assert.equal(page.field('[data-workflow-test-extra]').open, false);
    const activeChecks = descendants(page.field('[data-workflow-test-interactions]'))
        .filter(node => node.dataset.simulationFact);
    assert.deepEqual(activeChecks.map(node => [node.value, node.dataset.simulationFact]),
        [['email-1', 'openedEmailStepIds']]);
    const extraChecks = descendants(page.field('[data-workflow-test-extra-interactions]'))
        .filter(node => node.dataset.simulationFact);
    const click = extraChecks.find(node => node.value === 'email-1' && node.dataset.simulationFact === 'clickedEmailStepIds');
    assert.ok(click);
    activeChecks[0].checked = true;
    click.checked = true;
    page.field('[data-workflow-test-facts]').querySelectorAll = () =>
        [...activeChecks, ...extraChecks].filter(node => node.checked);
    page.field('[data-workflow-test-form]').listeners.submit({preventDefault() {}});
    await new Promise(resolve => setImmediate(resolve));
    const facts = JSON.parse(page.fetchOptions.find(item => item.method === 'POST').body.get('facts'));
    assert.deepEqual(facts.openedEmailStepIds, ['email-1']);
    assert.deepEqual(facts.clickedEmailStepIds, ['email-1']);
});

test('store tag choices are searchable, keep their selections and save independent match rules', async () => {
    const host = {
        setTimeout: action => action(),
        clearTimeout() {},
        tagOptions: query => query.get('q') ? ['复购客户'] : ['会员', '复购客户']
    };
    const page = fixture({enabled: true, canManage: true, branching: true, flexibleFlows: true},
        {workflow: {...workflowApi().createDraft('triple'), id: 'tag-draft', revision: 1}}, undefined, host);
    await new Promise(resolve => setImmediate(resolve));
    page.preset.click();
    descendants(page.field('[data-workflow-nodes]')).find(node => node.dataset.type === 'TRIGGER').click();
    const settings = page.field('[data-workflow-step-settings]');
    assert.doesNotMatch(textOf(settings), /未添加条件时/);
    const addCondition = () => descendants(settings).find(node => node.textContent === '添加条件').click();
    addCondition();
    addCondition();
    const remove = descendants(settings).find(node => node.attributes['aria-label'] === '移除条件 2');
    assert.ok(remove.children.some(node => node.className === 'fa fa-trash-o'));
    remove.click();
    assert.equal(descendants(settings).filter(node => node.className === 'autom-workflow-rule').length, 1);

    const field = descendants(settings).find(node => node.textContent === '条件字段').children[0];
    field.value = 'TAG';
    field.listeners.change();
    const picker = descendants(settings).find(node => node.className === 'autom-workflow-tag-picker');
    const panel = picker.children.find(node => node.className === 'autom-workflow-tag-panel');
    const toolbar = panel.children.find(node => node.className === 'autom-workflow-tag-toolbar');
    assert.ok(toolbar.children.some(node => node.type === 'search'));
    assert.deepEqual(descendants(toolbar).filter(node => node.type === 'radio').map(node => node.value), ['ANY', 'ALL']);
    assert.ok(panel.children.some(node => node.className === 'autom-workflow-tag-options'));
    picker.open = true;
    picker.listeners.toggle();
    await new Promise(resolve => setImmediate(resolve));
    const pick = tag => {
        const checkbox = descendants(picker).find(node => node.type === 'checkbox' && node.value === tag);
        checkbox.checked = true;
        checkbox.listeners.change();
    };
    pick('会员');
    pick('复购客户');
    const search = descendants(picker).find(node => node.type === 'search');
    search.value = '复购';
    search.listeners.input();
    await new Promise(resolve => setImmediate(resolve));
    assert.ok(page.fetches.includes('/customers/tags/options?shop=test.myshopify.com&q=%E5%A4%8D%E8%B4%AD'));
    assert.equal(descendants(picker).filter(node => node.type === 'checkbox' && node.checked).length, 2);

    const groups = descendants(settings).filter(node => node.className === 'autom-workflow-match');
    const selectRadio = (group, value) => {
        const radio = descendants(group).find(node => node.type === 'radio' && node.value === value);
        radio.checked = true;
        radio.listeners.change();
    };
    selectRadio(groups[0], 'ANY');
    selectRadio(groups[1], 'ALL');
    page.field('[data-workflow-save]').click();
    await new Promise(resolve => setImmediate(resolve));
    const trigger = JSON.parse(page.fetchOptions.find(item => item.method === 'POST').body.get('trigger'));
    assert.equal(trigger.match, 'ANY');
    assert.deepEqual(trigger.conditions, [
        {field: 'TAG', operator: 'EQ', tags: ['会员', '复购客户'], tagMatch: 'ALL'}
    ]);
});

test('two email nodes keep their own sender and template parameters', async () => {
    const page = fixture({
        enabled: true, canManage: true, branching: true, flexibleFlows: true,
        providers: [{id: 'MAILGUN', name: '滴答-V1'}, {id: 'DIDA_V3', name: '滴答-V3'}],
        templates: [{id: 'first', name: '首封邮件', checkout: true,
            parameters: [{name: 'headline', defaultValue: '模板标题'}, {name: 'obsolete', defaultValue: null}]},
        {id: 'second', name: '第二封邮件', checkout: true,
            parameters: [{name: 'headline', defaultValue: '另一标题'}]}]
    }, {workflow: {id: 'flow1', name: '两封邮件', steps: [], status: 'DRAFT'}});
    await new Promise(resolve => setImmediate(resolve));
    page.preset.click();
    const nodes = page.field('[data-workflow-nodes]');
    const settings = page.field('[data-workflow-step-settings]');
    const selectEmail = index => descendants(nodes).filter(item => item.dataset.type === 'EMAIL')[index].click();
    const control = label => descendants(settings).find(item => item.textContent === label).children[0];
    const set = (label, value, event = 'change') => {
        const input = control(label);
        input.value = value;
        input.listeners[event]();
    };
    const chooseTemplate = id => {
        const picker = openTemplatePicker(settings);
        descendants(picker).find(item => item.dataset.templateId === id).click();
    };
    selectEmail(0);
    set('发件通道', 'MAILGUN');
    chooseTemplate('first');
    set('headline', '单独标题', 'input');
    descendants(settings).find(item => item.attributes['aria-label'] === '恢复 headline 的模板默认值').click();
    assert.equal(control('headline').placeholder, '模板标题');
    set('headline', '单独标题', 'input');
    set('obsolete', '旧参数', 'input');
    chooseTemplate('second');
    assert.equal(descendants(settings).some(item => item.textContent === 'obsolete'), false);
    selectEmail(1);
    set('发件通道', 'DIDA_V3');
    chooseTemplate('first');
    assert.equal(control('headline').placeholder, '模板标题');
    set('headline', '', 'input');
    page.field('[data-workflow-save]').click();
    await new Promise(resolve => setImmediate(resolve));
    const fields = page.fetchOptions.find(item => item.method === 'POST').body;
    const emails = JSON.parse(fields.get('steps')).filter(step => step.type === 'EMAIL');
    assert.equal(fields.has('provider'), false);
    assert.deepEqual(emails.slice(0, 2).map(({provider, templateId, parameters}) => ({provider, templateId, parameters})), [
        {provider: 'MAILGUN', templateId: 'second', parameters: {headline: '单独标题'}},
        {provider: 'DIDA_V3', templateId: 'first', parameters: {headline: ''}}
    ]);
});

test('template assets search the current shop and save ordered selections for each email node', async () => {
    const products = [{sourceId: 'p1', title: '围巾'}, {sourceId: 'p2', title: '手套'},
        {sourceId: 'p3', title: '帽子'}];
    const discounts = [{sourceId: 'd1', title: '首单礼遇', code: 'WELCOME'},
        {sourceId: 'd2', title: '冬季礼遇', code: 'WINTER'}];
    const host = {
        setTimeout: action => action(),
        clearTimeout() {},
        assetOptions(kind, query) {
            const keyword = query.get('q') || '';
            return (kind === 'products' ? products : discounts).filter(item =>
                item.title.includes(keyword) || item.code?.includes(keyword));
        }
    };
    const page = fixture({
        enabled: true, canManage: true, branching: true, flexibleFlows: true,
        templates: [
            {id: 'offers', name: '商品与优惠券', checkout: true, productSlotCount: 2, supportsCoupon: true},
            {id: 'plain', name: '普通邮件', checkout: true}
        ]
    }, {workflow: {id: 'flow1', name: '三封邮件', steps: [], status: 'DRAFT'}}, undefined, host);
    const settle = () => new Promise(resolve => setImmediate(resolve));
    await settle();
    page.preset.click();
    const nodes = page.field('[data-workflow-nodes]');
    const settings = page.field('[data-workflow-step-settings]');
    const selectEmail = index => descendants(nodes).filter(node => node.dataset.type === 'EMAIL')[index].click();
    const chooseTemplate = id => descendants(openTemplatePicker(settings))
        .find(node => node.dataset.templateId === id).click();
    const openAsset = async kind => {
        const picker = descendants(settings).find(node => node.dataset.assetPicker === kind);
        assert.ok(picker, 'the compatible template shows its asset selector');
        picker.open = true;
        picker.listeners.toggle();
        await settle();
        return picker;
    };
    const search = async (picker, value) => {
        const input = descendants(picker).find(node => node.type === 'search');
        input.value = value;
        input.listeners.input();
        await settle();
    };
    const chooseAsset = (picker, id) => descendants(picker).find(node => node.dataset.assetId === id).click();
    selectEmail(0);
    chooseTemplate('offers');
    const catalog = await openAsset('products');
    chooseAsset(catalog, 'p2');
    await search(catalog, '围巾');
    chooseAsset(catalog, 'p1');
    assert.equal(textOf(catalog.children[0]).trim(), '（2）手套、围巾');
    chooseAsset(catalog, 'p1');
    assert.equal(textOf(catalog.children[0]).trim(), '（1）手套');
    chooseAsset(catalog, 'p1');
    await search(catalog, '');
    assert.equal(descendants(catalog).find(node => node.dataset.assetId === 'p3').disabled, true);
    settings.querySelectorAll = selector => selector === '.autom-workflow-asset-picker[open]' && catalog.open
        ? [catalog] : [];
    catalog.contains = target => descendants(catalog).includes(target);
    page.document.listeners.pointerdown({target: descendants(catalog).find(node => node.type === 'search')});
    assert.equal(catalog.open, true);
    page.document.listeners.pointerdown({target: page.field('[data-workflow-viewport]')});
    assert.equal(catalog.open, false);
    const coupons = await openAsset('discounts');
    await search(coupons, 'WELCOME');
    assert.deepEqual(descendants(coupons).filter(node => node.dataset.assetId).map(node => node.dataset.assetId), ['d1']);
    chooseAsset(coupons, 'd1');

    selectEmail(1);
    chooseTemplate('offers');
    chooseAsset(await openAsset('products'), 'p3');
    chooseAsset(await openAsset('discounts'), 'd2');

    selectEmail(2);
    chooseTemplate('offers');
    chooseAsset(await openAsset('products'), 'p1');
    chooseAsset(await openAsset('discounts'), 'd2');
    chooseTemplate('plain');
    assert.equal(descendants(settings).some(node => node.dataset.assetPicker), false);
    assert.ok(page.fetches.includes('/templates/products?shop=test.myshopify.com&q=%E5%9B%B4%E5%B7%BE'));
    assert.ok(page.fetches.includes('/templates/discounts?shop=test.myshopify.com&q=WELCOME'));
    page.field('[data-workflow-save]').click();
    await settle();
    const fields = page.fetchOptions.find(item => item.method === 'POST').body;
    const emails = JSON.parse(fields.get('steps')).filter(step => step.type === 'EMAIL');
    assert.deepEqual(emails.map(({templateId, productSourceIds, discountSourceId}) =>
        ({templateId, productSourceIds, discountSourceId})), [
        {templateId: 'offers', productSourceIds: ['p2', 'p1'], discountSourceId: 'd1'},
        {templateId: 'offers', productSourceIds: ['p3'], discountSourceId: 'd2'},
        {templateId: 'plain', productSourceIds: undefined, discountSourceId: undefined}
    ]);
});

test('legacy sender follows nested emails while explicit empty sender stays empty', () => {
    const {copyFlow} = workflowApi();
    const steps = [{id: 'path', type: 'BRANCH', branch: {
        yes: [{id: 'old', type: 'EMAIL'}], no: [{id: 'cleared', type: 'EMAIL', provider: ''}]
    }}];
    const draft = copyFlow({provider: 'MAILGUN', steps}, true);
    assert.equal(draft.steps[0].branch.yes[0].provider, 'MAILGUN');
    assert.equal(draft.steps[0].branch.no[0].provider, '');
    assert.equal(draft.provider, undefined);
    assert.equal(steps[0].branch.yes[0].provider, undefined);
});

test('inspector opens on a node, stays in the canvas and reopens after closing', async () => {
    const page = fixture({enabled: true, canManage: true, branching: true, flexibleFlows: true});
    await new Promise(resolve => setImmediate(resolve));
    page.preset.click();
    const inspector = page.field('[data-workflow-inspector]');
    const canvas = page.field('[data-workflow-canvas-body]');
    const move = page.field('[data-workflow-inspector-move]');
    Object.assign(canvas, {clientWidth: 550, clientHeight: 500});
    Object.assign(inspector, {offsetLeft: 220, offsetTop: 12, offsetWidth: 300, offsetHeight: 250});
    assert.equal(inspector.hidden, true);
    const selectWait = () => descendants(page.field('[data-workflow-nodes]')).find(item => item.dataset.type === 'WAIT').click();
    selectWait();
    assert.equal(inspector.hidden, false);
    assert.match(textOf(page.field('[data-workflow-step-settings]')), /等待时长/);
    move.listeners.pointerdown({button: 0, pointerId: 1, clientX: 230, clientY: 26, preventDefault() {}});
    move.listeners.pointermove({pointerId: 1, clientX: 1500, clientY: -30});
    assert.equal(inspector.style.left, '250px');
    assert.equal(inspector.style.top, '0px');
    move.listeners.pointerup({pointerId: 1});
    Object.assign(inspector, {offsetLeft: 250, offsetTop: 0});
    move.listeners.keydown({key: 'ArrowLeft', target: move, preventDefault() {}});
    assert.equal(inspector.style.left, '238px');
    page.root.listeners.keydown({key: 'Escape', preventDefault() {}});
    assert.equal(inspector.hidden, true);
    selectWait();
    assert.equal(inspector.hidden, false);
    page.field('[data-workflow-inspector-close]').click();
    assert.equal(inspector.hidden, true);
});

test('the end node configures multiple early exit rules and simulates a timeline', async () => {
    const page = fixture({
        enabled: true, canManage: true, branching: true, flexibleFlows: true,
        interruptionsAvailable: true, earlyExitAvailable: true,
        triggerOptions: [
            {id: 'CHECKOUT_STARTED', name: '开始结账', paymentExit: true},
            {id: 'PRODUCT_ADDED_TO_CART', name: '加入购物车'},
            {id: 'ORDER_CREATED', name: '下单'}
        ]
    }, {items: [{stepId: 'wait-1', type: 'WAIT', atMinute: 6, status: 'WAIT_COMPLETED'}], status: 'EXITED_INTERRUPTED', exitHits: [
        {event: 'CART_ITEM_REMOVED', atMinute: 5}, {event: 'CHECKOUT_STARTED', atMinute: 7},
        {event: 'ELAPSED', atMinute: 10}
    ]});
    await new Promise(resolve => setImmediate(resolve));
    page.preset.click();
    const settings = page.field('[data-workflow-step-settings]');
    descendants(page.field('[data-workflow-nodes]')).find(node => node.dataset.type === 'TRIGGER').click();
    const event = descendants(settings).find(item => item.textContent === '触发事件').children[0];
    event.value = 'PRODUCT_ADDED_TO_CART';
    event.listeners.change();
    descendants(page.field('[data-workflow-nodes]')).find(item => item.dataset.type === 'END').click();
    for (const id of ['CHECKOUT_STARTED', 'CART_ITEM_REMOVED', 'ELAPSED']) {
        const chooser = descendants(settings).find(item => item.attributes['aria-label'] === '选择提前退出条件');
        chooser.value = id;
        chooser.listeners.change();
        descendants(settings).find(item => item.textContent === '添加条件').click();
    }
    const all = descendants(settings).find(item => item.type === 'radio' && item.value === 'ALL');
    all.checked = true;
    all.listeners.change();

    page.field('[data-workflow-simulation]').click();
    const times = descendants(page.field('[data-workflow-test-interruption-events]')).filter(item => item.dataset.event);
    times.find(input => input.dataset.event === 'CART_ITEM_REMOVED').value = '5';
    times.find(input => input.dataset.event === 'CHECKOUT_STARTED').value = '7';
    page.field('[data-workflow-test-form]').listeners.submit({preventDefault() {}});
    await new Promise(resolve => setImmediate(resolve));

    const params = page.fetchOptions.find(item => item.method === 'POST').body;
    assert.deepEqual(JSON.parse(params.get('exit')).interruptions, ['CHECKOUT_STARTED', 'CART_ITEM_REMOVED']);
    assert.equal(JSON.parse(params.get('exit')).earlyExitMatch, 'ALL');
    assert.equal(JSON.parse(params.get('exit')).earlyExitAfterMinutes, 10);
    assert.deepEqual(JSON.parse(params.get('interruptionEvents')), [
        {event: 'CHECKOUT_STARTED', atMinute: 7}, {event: 'CART_ITEM_REMOVED', atMinute: 5}
    ]);
    assert.match(textOf(page.field('[data-workflow-test-result]')), /第 5 分钟.*移出触发商品/);
    assert.match(textOf(page.field('[data-workflow-test-result]')), /第 10 分钟.*进入流程已满指定时长/);
    assert.deepEqual(page.field('[data-workflow-test-result]').children[0].children.map(entry => entry.children[0].textContent),
        ['第 0 分钟', '第 5 分钟', '第 6 分钟', '第 7 分钟', '第 10 分钟']);
});

test('connector stores only offer their real triggers and interruption rules', async () => {
    for (const [platform, triggerOptions, rules, expected] of [
        ['SHOPLINE', [{id: 'ORDER_CREATED', name: '提交订单'}], {ORDER_CREATED: ['ORDER_CANCELLED']}, ['ORDER_CANCELLED']],
        ['AUW', [{id: 'PRODUCT_ADDED_TO_CART', name: '加入购物车'}], {PRODUCT_ADDED_TO_CART: []}, []]
    ]) {
        const page = fixture({enabled: true, canManage: true, canPublish: true, branching: true,
            flexibleFlows: true, platform, platformLabel: platform, triggerOptions,
            interruptionsAvailable: true, interruptionRules: rules});
        await new Promise(resolve => setImmediate(resolve));
        assert.equal(page.preset.hidden, true);
        assert.equal(page.orderPreset.hidden, true);
        assert.equal(page.blankPreset.hidden, false);
        page.blankPreset.click();
        const settings = page.field('[data-workflow-step-settings]');
        descendants(page.field('[data-workflow-nodes]')).find(node => node.dataset.type === 'TRIGGER').click();
        const event = descendants(settings).find(item => item.textContent === '触发事件').children[0];
        event.value = triggerOptions[0].id;
        event.listeners.change();
        descendants(page.field('[data-workflow-nodes]')).find(item => item.dataset.type === 'END').click();
        const chooser = descendants(settings).find(item => item.attributes['aria-label'] === '选择提前退出条件');
        assert.deepEqual(chooser.options.slice(1).map(item => item.value), expected);
    }
});

test('run history shows the recorded interruption event and pending step', async () => {
    const flow = {...workflowApi().createDraft('single', 'MAILGUN'), id: 'flow1'};
    const history = {items: [{journeyId: 'journey1', status: 'EXITED', exitReason: 'INTERRUPTED',
        interruption: {event: 'ORDER_CANCELLED', occurredAt: '2026-12-10T05:00:00Z',
            matchedAt: '2026-12-10T05:00:04Z', stepId: 'wait-on-order'}},
    {journeyId: 'journey2', status: 'EXITED', exitReason: 'INTERRUPTED',
        interruption: {event: 'ELAPSED', matchedAt: '2026-12-10T05:10:01Z', hits: [
            {event: 'CHECKOUT_STARTED', occurredAtMillis: Date.parse('2026-12-10T05:05:00Z')},
            {event: 'ELAPSED', occurredAtMillis: Date.parse('2026-12-10T05:10:00Z')}
        ]}}]};
    const page = fixture({enabled: true, canManage: true, workflows: [flow]}, undefined, history);
    await new Promise(resolve => setImmediate(resolve));
    workflowAction(page, '编辑').click();
    page.field('[data-workflow-history]').click();
    await new Promise(resolve => setImmediate(resolve));
    const result = page.field('[data-workflow-history-result]');
    const interrupted = result.children[1];
    interrupted.open = true;
    interrupted.listeners.toggle();
    const text = textOf(result);
    assert.match(text, /关联订单取消/);
    assert.match(text, /提前退出时间/);
    assert.match(text, /wait-on-order/);
    assert.match(text, /命中 开始结账/);
    assert.match(text, /命中 进入流程已满指定时长/);
});

test('run history shows customer details and the completed and upcoming steps on the timeline', async () => {
    const flow = {...workflowApi().createDraft('single', 'MAILGUN'), id: 'flow1', revision: 2};
    const history = {entryDiagnostics: {available: true, recent: []}, items: [
        {journeyId: 'journey1', status: 'EXITED', exitReason: 'WORKFLOW_PAUSED',
            customerName: '测试客户', customerEmail: 'test@example.com', startedAt: '2026-12-10T06:00:00Z',
            finishedAt: '2026-12-10T06:15:00Z', steps: [
                {stepId: 'wait-1', type: 'WAIT', status: 'WAIT_COMPLETED', waitMinutes: 5, at: '2026-12-10T06:05:01Z'},
                {stepId: 'email-1', type: 'EMAIL', status: 'QUEUED', orderCount: 2, templateId: 'old-template',
                    provider: 'MAILGUN', at: '2026-12-10T06:05:02Z'}
            ]},
        {journeyId: 'journey2', status: 'WAITING', attempts: 2, retryAt: '2026-12-10T06:10:00Z'}
    ]};
    const page = fixture({enabled: true, canManage: true, workflows: [flow],
        templates: [{id: 'old-template', name: '发布时的模板'}],
        providers: [{id: 'MAILGUN', name: '滴答-V3'}]}, undefined, history);
    await new Promise(resolve => setImmediate(resolve));
    workflowAction(page, '编辑').click();
    page.field('[data-workflow-history]').click();
    await new Promise(resolve => setImmediate(resolve));
    const result = page.field('[data-workflow-history-result]');
    const display = textOf(result.children[0]);
    assert.match(display, /测试客户 test@example.com/);
    assert.match(display, /14:05:01.*配置等待 5 分钟.*14:05:02.*模板 发布时的模板/);
    assert.match(display, /发件通道 滴答-V3/);
    assert.match(display, /流程已暂停/);
    assert.match(display, /邮件 · 已排队/);
    assert.match(display, /转化订单 2/);
    assert.match(display, /入场时间/);
    const waiting = result.children[1];
    assert.match(textOf(waiting), /进行中/);
    assert.equal(waiting.childElementCount, 1);
    waiting.open = true;
    waiting.listeners.toggle();
    assert.match(textOf(waiting), /下次重试.*已失败尝试 2 次/);
});

test('publication preflight checks an unsaved flow and points to its failing step', async () => {
    const page = fixture({enabled: true, canManage: true, canPublish: true, preflightAvailable: true}, {
        ready: false,
        checks: [
            {code: 'TEMPLATE_REQUIRED', status: 'FAIL', title: '邮件模板', message: '尚未选择模板', stepId: 'email-1'},
            {code: 'PAID_UNSEEN', status: 'WARN', title: '付款回调', message: '近期尚未观察到付款回调'}
        ]
    });
    await new Promise(resolve => setImmediate(resolve));
    page.preset.click();
    page.field('[data-workflow-preflight]').click();
    await new Promise(resolve => setImmediate(resolve));
    const params = page.fetchOptions.filter(item => item.method === 'POST').map(item => item.body);
    assert.deepEqual(params.map(item => item.get('action')), ['preflight']);
    assert.equal(params[0].has('provider'), false);
    assert.ok(JSON.parse(params[0].get('steps')).some(step => step.id === 'email-1'));
    const result = page.field('[data-workflow-preflight-result]');
    assert.match(textOf(result), /尚未选择模板/);
    assert.match(textOf(result), /近期尚未观察到付款回调/);
    const locate = descendants(result).find(node => node.textContent === '定位节点');
    locate.click();
    assert.equal(page.field('[data-workflow-inspector]').hidden, false);
    assert.match(textOf(page.field('[data-workflow-step-settings]')), /邮件模板/);
});

test('run history filters requests while keeping checkout callback diagnostics out of the view', async () => {
    const flow = {...workflowApi().createDraft('single', 'MAILGUN'), id: 'flow1'};
    const history = {items: [], entryDiagnostics: {available: true, recent: [
        {reason: 'TRIGGER_FILTERED', count: 3, lastSeenAt: '2026-12-10T07:00:00Z'}
    ]}};
    const page = fixture({enabled: true, canManage: true, preflightAvailable: true, entryDiagnosticsAvailable: true,
        workflows: [flow]}, undefined, history);
    await new Promise(resolve => setImmediate(resolve));
    workflowAction(page, '编辑').click();
    page.field('[data-workflow-history]').click();
    await new Promise(resolve => setImmediate(resolve));
    const diagnostics = page.field('[data-workflow-entry-diagnostics]');
    assert.equal(diagnostics.childElementCount, 0);
    page.field('[data-workflow-history-status]').value = 'EXITED';
    page.field('[data-workflow-history-journey]').value = ' journey1 ';
    page.field('[data-workflow-history-from]').value = '2026-12-09';
    page.field('[data-workflow-history-to]').value = '2026-12-10';
    page.field('[data-workflow-history-form]').listeners.submit({preventDefault() {}});
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(Object.fromEntries(new URL(page.fetches.at(-1), 'https://test.invalid').searchParams), {
        shop: 'test.myshopify.com', id: 'flow1', status: 'EXITED', journeyId: 'journey1', from: '2026-12-09', to: '2026-12-10'
    });
    assert.match(textOf(page.field('[data-workflow-history-result]')), /没有符合筛选条件的运行记录/);
});

test('a saved flow with a changed published template can explicitly save a fresh revision', async () => {
    const flow = {...workflowApi().createDraft('single', 'MAILGUN'), id: 'flow1', revision: 3, publishedRevision: 3};
    const page = fixture({enabled: true, canManage: true, canPublish: true, preflightAvailable: true, workflows: [flow]},
        request => request.get('action') === 'preflight' ? {ready: false, checks: [
            {code: 'PUBLISHED_TEMPLATE_CHANGED', status: 'FAIL', title: '邮件模板', message: '邮件模板已更新'}
        ]} : {workflow: {...flow, revision: 4}});
    await new Promise(resolve => setImmediate(resolve));
    workflowAction(page, '编辑').click();
    assert.equal(page.field('[data-workflow-save]').disabled, true);
    page.field('[data-workflow-preflight]').click();
    await new Promise(resolve => setImmediate(resolve));
    const result = page.field('[data-workflow-preflight-result]');
    const saveVersion = descendants(result).find(node => node.textContent === '保存新草稿版本');
    saveVersion.click();
    await new Promise(resolve => setImmediate(resolve));
    const posts = page.fetchOptions.filter(item => item.method === 'POST').map(item => item.body);
    assert.deepEqual(posts.map(item => item.get('action')), ['preflight', 'save']);
    assert.equal(posts[1].get('id'), 'flow1');
    assert.equal(posts[1].get('revision'), '3');
    assert.deepEqual(JSON.parse(posts[1].get('steps')), flow.steps);
    assert.match(textOf(result), /重新运行发布检查/);
    assert.doesNotMatch(textOf(result), /保存新草稿版本/);
});

function openTemplatePicker(settings) {
    const picker = descendants(settings).find(item => item.className === 'autom-workflow-template-picker');
    picker.open = true;
    picker.listeners.toggle();
    return picker;
}

function descendants(node) {
    return [node, ...node.children.flatMap(descendants)];
}

function workflowAction(page, label) {
    return descendants(page.field('[data-workflow-list]').children[0]).find(item => item.textContent === label);
}

function textOf(node) {
    return descendants(node).map(item => item.textContent).filter(Boolean).join(' ');
}
