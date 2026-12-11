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
    assert.deepEqual(split.branch.yes.map(step => step.type), ['CONTINUE']);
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
    assert.deepEqual(flow.steps[1].branch, {percentA: 50,
        yes: [{id: 'ab-test-yes', type: 'CONTINUE'}], no: [{id: 'ab-test-no', type: 'CONTINUE'}]});
    assert.equal(flow.steps[2].id, 'email-1');
    flow.steps[1].branch.percentA = 80;
    const facts = {orderCount: 0, tags: [], openedEmailStepIds: [], clickedEmailStepIds: [], abVariant: 'B'};
    const params = commandFields('example.myshopify.com', 'simulate', flow, '', facts);
    assert.equal(JSON.parse(params.get('steps'))[1].branch.percentA, 80);
    assert.equal(JSON.parse(params.get('facts')).abVariant, 'B');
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
        tagOptionsUrl: '/customers/tags/options'};
    root.querySelector = field;
    root.querySelectorAll = selector => ({
        '[data-workflow-preset]': [blankPreset, preset, orderPreset],
        '[data-workflow-tool]': [tagTool]
    })[selector] || [];
    const fetches = [];
    const fetchOptions = [];
    mount(Object.assign(host, {
        document: {querySelector: field, getElementById: field, createElement: element},
        fetch(url, options) {
            fetches.push(url);
            fetchOptions.push(options);
            const body = url.startsWith('/customers/tags/options?')
                ? host.tagOptions(new URLSearchParams(url.split('?')[1])) : url.includes('/history?') ? historyResponse
                    : options.method !== 'POST' ? response
                        : typeof postResponse === 'function' ? postResponse(options.body) : postResponse;
            return Promise.resolve({ok: true, json: async () => body});
        }
    }));
    return {root, legacy, fetches, fetchOptions, preset, orderPreset, blankPreset, tagTool, field};
}

test('the legacy list stays visible when the selected store is not enabled', async () => {
    const page = fixture({enabled: false});
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(page.fetches, ['/automation-workflows/api?shop=test.myshopify.com']);
    assert.equal(page.root.hidden, true);
    assert.equal(page.legacy.hidden, false);
});

test('an enabled store opens the new workspace directly', async () => {
    const page = fixture({enabled: true, canManage: false, workflows: []});
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(page.root.hidden, false);
    assert.equal(page.field('[data-workflow-presets]').hidden, true);
    assert.equal(page.legacy.hidden, true);
    assert.equal(page.field('[data-workflow-panel]').hidden, false);
});

test('the page badge follows the editor and the canvas fills the remaining window height', async () => {
    const events = new Map();
    const host = {
        innerHeight: 1020, scrollY: 0,
        getComputedStyle: () => ({paddingBottom: '40px'}),
        addEventListener: (name, listener) => events.set(name, listener),
        confirm: () => true
    };
    const page = fixture({enabled: true, canManage: true, workflows: []}, undefined, undefined, host);
    page.root.closest = () => page.root;
    const viewport = page.field('[data-workflow-viewport]');
    viewport.getBoundingClientRect = () => ({top: 180 - host.scrollY});
    await new Promise(resolve => setImmediate(resolve));
    page.preset.click();
    const state = page.field('[data-workflow-state]');
    assert.equal(state.textContent, '草稿');
    assert.equal(state.hidden, false);
    assert.equal(viewport.style.height, '798px');

    host.innerHeight = 820;
    host.scrollY = 40;
    events.get('resize')();
    assert.equal(viewport.style.height, '598px');
    page.field('[data-workflow-back]').click();
    assert.equal(state.hidden, true);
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
    const page = fixture({enabled: true, canManage: true, workflows: []}, {items: [], status: 'EXITED_PAID'});
    await new Promise(resolve => setImmediate(resolve));
    page.preset.click();
    page.field('[data-workflow-simulation]').click();
    page.field('[data-workflow-paid-minute]').value = '75';
    page.field('[data-workflow-test-form]').listeners.submit({preventDefault() {}});
    await new Promise(resolve => setImmediate(resolve));
    const request = page.fetchOptions.find(item => item.method === 'POST');
    assert.equal(request.headers['X-Requested-With'], 'XMLHttpRequest');
    assert.equal(request.body.get('action'), 'simulate');
    assert.equal(request.body.get('paidAfterMinutes'), '75');
    assert.equal(page.field('[data-workflow-test-result]').children[0].textContent, '付款退出');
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
    const templateIds = () => control('邮件模板').options.slice(1).map(item => item.value);

    selectNode('EMAIL');
    assert.deepEqual(templateIds(), ['recovery', 'legacy']);
    selectNode('TRIGGER');
    const trigger = control('触发事件');
    trigger.value = 'ORDER_CREATED';
    trigger.listeners.change();
    selectNode('EMAIL');
    assert.deepEqual(templateIds(), ['general', 'legacy']);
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
    page.field('[data-workflow-list]').children[0].children[0].click();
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
    selectEmail(0);
    set('发件通道', 'MAILGUN');
    set('邮件模板', 'first');
    set('headline', '单独标题', 'input');
    descendants(settings).find(item => item.attributes['aria-label'] === '恢复 headline 的模板默认值').click();
    assert.equal(control('headline').placeholder, '模板标题');
    set('headline', '单独标题', 'input');
    set('obsolete', '旧参数', 'input');
    set('邮件模板', 'second');
    assert.equal(descendants(settings).some(item => item.textContent === 'obsolete'), false);
    selectEmail(1);
    set('发件通道', 'DIDA_V3');
    set('邮件模板', 'first');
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

test('cart interruption rules and a five-minute event are sent with simulation', async () => {
    const page = fixture({
        enabled: true, canManage: true, branching: true, flexibleFlows: true, interruptionsAvailable: true,
        triggerOptions: [
            {id: 'CHECKOUT_STARTED', name: '开始结账', paymentExit: true},
            {id: 'PRODUCT_ADDED_TO_CART', name: '加入购物车'},
            {id: 'ORDER_CREATED', name: '下单'}
        ]
    }, {items: [], status: 'EXITED_INTERRUPTED', interruptionEvent: 'CART_ITEM_REMOVED', interruptionAtMinute: 5});
    await new Promise(resolve => setImmediate(resolve));
    page.preset.click();
    const settings = page.field('[data-workflow-step-settings]');
    descendants(page.field('[data-workflow-nodes]')).find(node => node.dataset.type === 'TRIGGER').click();
    const event = descendants(settings).find(item => item.textContent === '触发事件').children[0];
    event.value = 'PRODUCT_ADDED_TO_CART';
    event.listeners.change();
    const opener = page.field('[data-workflow-interruptions]');
    assert.equal(opener.hidden, false);
    opener.click();
    const rules = descendants(page.field('[data-workflow-interruptions-result]')).filter(item => item.dataset.interruption);
    assert.deepEqual(rules.map(item => item.dataset.interruption), ['CHECKOUT_STARTED', 'CART_ITEM_REMOVED']);
    for (const rule of rules) {
        rule.checked = true;
        rule.listeners.change();
    }
    assert.match(opener.textContent, /2/);

    page.field('[data-workflow-simulation]').click();
    const interrupt = page.field('[data-workflow-interruption-event]');
    interrupt.value = 'CART_ITEM_REMOVED';
    interrupt.listeners.change();
    assert.equal(page.field('[data-workflow-interruption-minute]').value, '5');
    page.field('[data-workflow-test-form]').listeners.submit({preventDefault() {}});
    await new Promise(resolve => setImmediate(resolve));

    const params = page.fetchOptions.find(item => item.method === 'POST').body;
    assert.deepEqual(JSON.parse(params.get('exit')).interruptions, ['CHECKOUT_STARTED', 'CART_ITEM_REMOVED']);
    assert.equal(params.get('interruptionEvent'), 'CART_ITEM_REMOVED');
    assert.equal(params.get('interruptionAtMinute'), '5');
    assert.match(textOf(page.field('[data-workflow-test-result]')), /第 5 分钟.*移出触发商品/);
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
        page.field('[data-workflow-interruptions]').click();
        const available = descendants(page.field('[data-workflow-interruptions-result]'))
            .filter(item => item.dataset.interruption);
        assert.deepEqual(available.map(item => item.dataset.interruption), expected);
    }
});

test('run history shows the recorded interruption event and pending step', async () => {
    const flow = {...workflowApi().createDraft('single', 'MAILGUN'), id: 'flow1'};
    const history = {items: [{journeyId: 'journey1', status: 'EXITED', exitReason: 'INTERRUPTED',
        interruption: {event: 'ORDER_CANCELLED', occurredAt: '2026-12-10T05:00:00Z',
            matchedAt: '2026-12-10T05:00:04Z', stepId: 'wait-on-order'}}]};
    const page = fixture({enabled: true, canManage: true, workflows: [flow]}, undefined, history);
    await new Promise(resolve => setImmediate(resolve));
    page.field('[data-workflow-list]').children[0].children[0].click();
    page.field('[data-workflow-history]').click();
    await new Promise(resolve => setImmediate(resolve));
    const text = textOf(page.field('[data-workflow-history-result]'));
    assert.match(text, /关联订单取消/);
    assert.match(text, /中断时间/);
    assert.match(text, /wait-on-order/);
});

test('run history shows the translated exit and order count for the email node', async () => {
    const flow = {...workflowApi().createDraft('single', 'MAILGUN'), id: 'flow1', revision: 2};
    const history = {items: [{journeyId: 'journey1', status: 'EXITED', exitReason: 'WORKFLOW_PAUSED',
        startedAt: '2026-12-10T06:00:00Z', attempts: 2, retryAt: '2026-12-10T06:10:00Z',
        steps: [{stepId: 'email-1', type: 'EMAIL', status: 'QUEUED', orderCount: 2}]}]};
    const page = fixture({enabled: true, canManage: true, workflows: [flow]}, undefined, history);
    await new Promise(resolve => setImmediate(resolve));
    page.field('[data-workflow-list]').children[0].children[0].click();
    page.field('[data-workflow-history]').click();
    await new Promise(resolve => setImmediate(resolve));
    function textOf(node) {
        return [node.textContent, ...node.children.map(textOf)].filter(Boolean).join(' ');
    }
    const display = textOf(page.field('[data-workflow-history-result]'));
    assert.match(display, /流程已暂停/);
    assert.match(display, /邮件 · 已排队/);
    assert.match(display, /转化订单 2/);
    assert.match(display, /入场时间/);
    assert.match(display, /已失败尝试 2 次/);
    assert.match(display, /下次重试/);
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

test('run history filters requests and reports recent checkout callback reasons', async () => {
    const flow = {...workflowApi().createDraft('single', 'MAILGUN'), id: 'flow1'};
    const history = {items: [], entryDiagnostics: {available: true, recent: [
        {reason: 'TRIGGER_FILTERED', count: 3, lastSeenAt: '2026-12-10T07:00:00Z'}
    ]}};
    const page = fixture({enabled: true, canManage: true, preflightAvailable: true, entryDiagnosticsAvailable: true,
        workflows: [flow]}, undefined, history);
    await new Promise(resolve => setImmediate(resolve));
    page.field('[data-workflow-list]').children[0].children[0].click();
    page.field('[data-workflow-history]').click();
    await new Promise(resolve => setImmediate(resolve));
    const diagnostics = page.field('[data-workflow-entry-diagnostics]');
    assert.match(textOf(diagnostics), /不满足进入条件/);
    assert.match(textOf(diagnostics), /3/);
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
    page.field('[data-workflow-list]').children[0].children[0].click();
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

function descendants(node) {
    return [node, ...node.children.flatMap(descendants)];
}

function textOf(node) {
    return descendants(node).map(item => item.textContent).filter(Boolean).join(' ');
}
