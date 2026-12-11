(function () {
    'use strict';

    const labels = {
        DRAFT: '草稿', ACTIVE: '运行中', PAUSED: '已暂停', WAITING: '等待中',
        COMPLETED: '已完成', EXITED: '已退出', EXITED_PAID: '付款退出', PAID: '付款退出',
        FAILED: '执行失败', QUEUED: '已排队', ENQUEUED: '已排队', ACCEPTED: '渠道已接收',
        SENT: '已发送', DELIVERED: '已送达', SUPPRESSED: '已抑制', SKIPPED: '已跳过',
        CANCELLED: '已取消', OPENED: '已打开', CLICKED: '已点击', WAIT: '等待', EMAIL: '邮件',
        WAIT_COMPLETED: '等待结束', WOULD_SEND: '计划发送', TRIGGER: '开始结账', EXIT: '结束当前路径', END: '退出流程',
        BRANCH: '条件分支', CONTINUE: '继续主线', BRANCH_YES: '走「是」路', BRANCH_NO: '走「否」路', CONTINUED: '继续执行',
        EXITED_TIMEOUT: '达到流程时限', EXITED_TRIGGER_FILTERED: '不满足进入条件', EXITED_INTERRUPTED: '已中断',
        EXITED_NODE: '已在退出节点结束', NODE_EXITED: '已在退出节点结束',
        ADD_TAG: '添加标签', TAG_ADDED: '标签已添加', AB: 'A/B 流量分配', AB_A: '走 A 路', AB_B: '走 B 路'
    };
    const exitLabels = {PAID: '当前结账已付款', MANUAL_CANCEL: '流程已暂停', PAUSED: '流程已暂停',
        QUOTA_EXHAUSTED: '邮件额度不足', SUPPRESSED: '收件人不符合发送条件',
        IDENTITY_UNRESOLVED: '无法确认客户身份', CHECKOUT_PAID: '当前结账已付款',
        CHECKOUT_UNAVAILABLE: '结账已不可用', CHECKOUT_URL_INVALID: '恢复结账链接不可用',
        WORKFLOW_PAUSED: '流程已暂停', WORKFLOW_DISABLED: '店铺已停用新版自动营销',
        WORKFLOW_SOURCE_UNAVAILABLE: '店铺事件来源已不可用',
        DELIVERY_UNAVAILABLE: '邮件投递暂不可用', EXPIRED: '流程已超出执行期限',
        TEMPLATE_CHANGED: '邮件模板已变更', TEMPLATE_UNAVAILABLE: '邮件模板不可用',
        PARAMETER_REQUIRED: '邮件节点缺少模板参数', PARAMETER_INVALID: '邮件节点的模板参数无效',
        TEMPLATE_INVALID: '邮件模板缺少必需链接', NOT_ELIGIBLE: '收件人不符合发送条件',
        CUSTOMER_NOT_FOUND: '找不到收件人', RECIPIENT_CHANGED: '收件人信息已变更',
        BRANCH_FACTS_UNAVAILABLE: '无法获取分支条件的数据', CUSTOMER_UNAVAILABLE: '客户已不可用',
        TIMEOUT: '达到流程时限', NODE_EXIT: '到达退出节点', INTERRUPTED: '命中中断规则'};
    const interruptionOptions = [
        {id: 'CHECKOUT_STARTED', name: '开始结账', description: '客户开始为关联购物车结账。',
            triggers: ['PRODUCT_ADDED_TO_CART']},
        {id: 'CART_ITEM_REMOVED', name: '移出触发商品', description: '客户从关联购物车移出触发流程的商品。',
            triggers: ['PRODUCT_ADDED_TO_CART']},
        {id: 'ORDER_CANCELLED', name: '关联订单取消', description: '与本次旅程关联的订单已取消。',
            triggers: ['CHECKOUT_STARTED', 'ORDER_CREATED']}
    ];
    const ruleFields = {
        ORDER_COUNT: '历史下单次数', TAG: '客户标签', EMAIL_OPENED: '已打开前序邮件', EMAIL_CLICKED: '已点击前序邮件'
    };
    const maxRuleTags = 20;
    const entryReasonLabels = {
        PROFILE_UNAVAILABLE: '客户资料不可用',
        CHECKOUT_UNAVAILABLE: '结账数据不可用',
        ALREADY_PAID: '结账已付款',
        TIMEOUT_BEFORE_ENTRY: '进入前已超时',
        TRIGGER_FILTERED: '不满足进入条件',
        ENTRY_FACTS_UNAVAILABLE: '无法获取进入条件所需的数据'
    };
    const checkLabels = {PASS: '通过', WARN: '提醒', FAIL: '未通过'};
    const ruleOperators = {EQ: '等于', NE: '不等于', GT: '大于', GTE: '大于或等于', LT: '小于', LTE: '小于或等于'};
    const nodeIcons = {TRIGGER: 'fa-bolt', WAIT: 'fa-clock-o', EMAIL: 'fa-envelope-o', BRANCH: 'fa-code-fork',
        CONTINUE: 'fa-arrow-down', ADD_TAG: 'fa-tag', AB: 'fa-random', END: 'fa-stop-circle-o', EXIT: 'fa-stop-circle-o'};
    const insertionGroups = [
        {label: '消息与等待', types: ['WAIT', 'EMAIL']},
        {label: '流程动作', types: ['BRANCH', 'AB', 'ADD_TAG', 'CONTINUE', 'EXIT']}
    ];
    const checkoutTrigger = {
        id: 'CHECKOUT_STARTED', name: '客户开始结账', description: '客户开始结账时触发。', paymentExit: true
    };
    const dateFormat = new Intl.DateTimeFormat('zh-CN', {
        dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Shanghai'
    });

    function createDraft(preset) {
        if (preset === 'blank') return {
            name: '未命名流程', status: 'DRAFT', steps: [],
            trigger: {event: '', match: 'ALL', conditions: []}
        };
        const triple = preset === 'triple' || preset === 'order-count';
        const steps = (triple ? [60, 660, 720] : [60]).flatMap((minutes, index) => [
            {id: 'wait-' + (index + 1), type: 'WAIT', minutes},
            newStep('EMAIL', 'email-' + (index + 1))
        ]);
        if (preset === 'order-count') {
            const split = newStep('BRANCH', 'order-count');
            split.branch.conditions.push({field: 'ORDER_COUNT', operator: 'GTE', value: '1'});
            split.branch.no = [{id: 'order-count-no', type: 'WAIT', minutes: 60}];
            steps.splice(3, 0, split);
        }
        const name = preset === 'order-count' ? '按下单次数分流的弃单召回' : triple ? '三封弃单召回' : '单封弃单提醒';
        return {name, status: 'DRAFT', steps};
    }

    function newStep(type, id) {
        if (type === 'WAIT') return {id, type, minutes: 60};
        if (type === 'EMAIL') return {id, type, channel: 'EMAIL', provider: '', templateId: '', parameters: {}};
        if (type === 'ADD_TAG') return {id, type, tag: ''};
        if (type === 'BRANCH' || type === 'AB') {
            const branch = type === 'AB' ? {percentA: 50} : {match: 'ALL', conditions: []};
            return {id, type, branch: {...branch, yes: [{id: id + '-yes', type: 'CONTINUE'}],
                no: [{id: id + '-no', type: 'CONTINUE'}]}};
        }
        return {id, type};
    }

    function isSplit(step) {
        return step.type === 'BRANCH' || step.type === 'AB';
    }

    function pathContinues(steps) {
        return steps.every(step => step.type !== 'EXIT'
            && (!isSplit(step) || pathContinues(step.branch.yes) || pathContinues(step.branch.no)));
    }

    function insertionTypes(isRoot, branching, flexible) {
        return ['WAIT', 'EMAIL', ...(branching ? ['BRANCH', 'AB', 'ADD_TAG'] : []),
            ...(branching && !isRoot ? ['CONTINUE'] : []), ...(flexible ? ['EXIT'] : [])];
    }

    function canInsertStep(root, target, type, branching, flexible) {
        if (!target || !insertionTypes(target.steps === root, branching, flexible).includes(type)) return false;
        if (flexible) {
            if (!pathContinues(target.steps.slice(0, target.index))) return false;
            if (type === 'EXIT' && target.index !== target.steps.length) return false;
        } else if (target.steps === root) {
            const firstWait = root.findIndex(step => step.type !== 'ADD_TAG');
            if (firstWait < 0) {
                if (!['WAIT', 'ADD_TAG'].includes(type) || (type === 'WAIT' && target.index !== root.length)) return false;
            } else if (target.index <= firstWait && type !== 'ADD_TAG') return false;
        }
        const graph = flatSteps(root);
        const addedSplit = type === 'BRANCH' || type === 'AB';
        const branchingPlan = addedSplit || graph.some(isSplit);
        if (graph.length + (addedSplit ? 3 : 1) > (flexible || branchingPlan ? 36 : 12)) return false;
        return flexible || type !== 'EMAIL' || branchingPlan || graph.filter(step => step.type === 'EMAIL').length < 3;
    }

    function insertStep(steps, index, type, id) {
        return [...steps.slice(0, index), newStep(type, id), ...steps.slice(index)];
    }

    function removeStep(steps, id) {
        return steps.filter(step => step.id !== id).map(step => isSplit(step) ? {...step, branch: {
            ...step.branch, yes: removeStep(step.branch.yes, id), no: removeStep(step.branch.no, id)
        }} : step);
    }

    function flatSteps(steps) {
        return steps.flatMap(step => isSplit(step)
            ? [step, ...flatSteps(step.branch.yes), ...flatSteps(step.branch.no)] : [step]);
    }

    function locateStep(steps, id) {
        for (let index = 0; index < steps.length; index++) {
            const step = steps[index];
            if (step.id === id) return {steps, index};
            if (isSplit(step)) {
                const location = locateStep(step.branch.yes, id) || locateStep(step.branch.no, id);
                if (location) return location;
            }
        }
        return null;
    }

    function priorEmails(steps, splitId) {
        function walk(path, inherited) {
            let emails = [...inherited];
            for (const step of path) {
                if (step.id === splitId) return {found: emails};
                if (step.type === 'EXIT') return {continues: false};
                if (step.type === 'EMAIL') emails.push(step);
                if (!isSplit(step)) continue;

                const yes = walk(step.branch.yes, emails);
                if (yes.found) return yes;
                const no = walk(step.branch.no, emails);
                if (no.found) return no;
                if (!yes.continues && !no.continues) return {continues: false};
                if (yes.continues && no.continues) {
                    const noIds = new Set(no.emails.map(email => email.id));
                    emails = yes.emails.filter(email => noIds.has(email.id));
                } else {
                    emails = yes.continues ? yes.emails : no.emails;
                }
            }
            return {emails, continues: true};
        }
        return walk(steps, []).found ?? null;
    }

    function copyFlow(flow, branching) {
        const copy = JSON.parse(JSON.stringify(flow));
        for (const step of flatSteps(copy.steps)) {
            if (step.type !== 'EMAIL') continue;
            step.channel ||= 'EMAIL';
            step.provider ??= copy.provider || '';
            step.parameters ??= {};
        }
        delete copy.provider;
        if (branching) {
            copy.layout ||= {};
            copy.trigger ||= {event: checkoutTrigger.id, match: 'ALL', conditions: []};
            copy.exit ||= {onPaid: copy.trigger.event === checkoutTrigger.id, timeoutMinutes: null};
        }
        return copy;
    }

    function moveCard(layout, id, x, y) {
        const coordinate = value => Math.max(-1000, Math.min(1000, Math.round(value)));
        const offset = {x: coordinate(x), y: coordinate(y)};
        const moved = {...layout};
        if (offset.x || offset.y) moved[id] = offset;
        else delete moved[id];
        return moved;
    }

    function commandFields(shop, action, flow, paidAfterMinutes, facts, interruption) {
        const fields = new URLSearchParams({shop, action});
        if (flow.id) fields.set('id', flow.id);
        if (flow.revision != null) fields.set('revision', flow.revision);
        if (action === 'save' || action === 'simulate' || action === 'preflight') {
            fields.set('name', flow.name.trim());
            fields.set('steps', JSON.stringify(flow.steps));
            if (flow.trigger) fields.set('trigger', JSON.stringify(flow.trigger));
            if (flow.exit) fields.set('exit', JSON.stringify(flow.exit));
        }
        if (action === 'save' && flow.layout) fields.set('layout', JSON.stringify(flow.layout));
        if (action === 'simulate' && paidAfterMinutes != null && paidAfterMinutes !== '') {
            fields.set('paidAfterMinutes', paidAfterMinutes);
        }
        if (action === 'simulate' && facts) fields.set('facts', JSON.stringify(facts));
        if (action === 'simulate' && interruption) {
            fields.set('interruptionEvent', interruption.event);
            fields.set('interruptionAtMinute', interruption.minute);
        }
        return fields;
    }

    function waitLabel(minutes) {
        return minutes % 60 === 0 ? minutes / 60 + ' 小时' : minutes + ' 分钟';
    }

    function statusLabel(status) { return labels[status] || status || '—'; }

    function interruptionLabel(event) {
        return interruptionOptions.find(option => option.id === event)?.name || event;
    }

    function formatTime(value) {
        if (value == null || value === '') return '—';
        let normalized = value;
        if (typeof value === 'number' || /^\d+(\.\d+)?$/.test(value)) {
            normalized = Number(value);
            if (Math.abs(normalized) < 1000000000000) normalized *= 1000;
        }
        const date = new Date(normalized);
        return Number.isNaN(date.getTime()) ? String(value) : dateFormat.format(date);
    }

    function mount(host) {
        const document = host.document;
        const root = document.querySelector('[data-workflow-root]');
        if (!root) return;
        const find = name => root.querySelector('[data-workflow-' + name + ']');
        const legacy = document.querySelector('[data-workflow-legacy]');
        const panel = find('panel');
        const library = find('library');
        const editor = find('editor');
        const nameInput = find('name');
        const pageState = document.querySelector('[data-workflow-state]');
        const nodeList = find('nodes');
        const settings = find('step-settings');
        const canvasBody = find('canvas-body');
        const inspector = find('inspector');
        const inspectorMove = find('inspector-move');
        const inspectorTitle = find('inspector-title');
        const viewport = find('viewport');
        const surface = find('surface');
        const edgeLayer = find('edges');
        const shop = root.dataset.shop;
        const api = root.dataset.apiUrl;
        const triggerNode = {id: '__trigger', type: 'TRIGGER'};
        const endNode = {id: '__exit', type: 'END'};
        const controls = ['save', 'publish', 'pause', 'history', 'simulation', 'back', 'run-test', 'layout-reset',
            'preflight', 'run-history', 'interruptions'];
        const presets = root.querySelectorAll('[data-workflow-preset]');
        const tools = root.querySelectorAll('[data-workflow-tool]');
        let workflows = [];
        let templates = [];
        let providers = [];
        let triggerOptions = [checkoutTrigger];
        let canManage = false;
        let canPublish = false;
        let branching = false;
        let flexible = false;
        let preflightAvailable = false;
        let entryDiagnosticsAvailable = false;
        let interruptionsAvailable = false;
        let interruptionRules = null;
        let working = null;
        let selected = triggerNode.id;
        let dirty = false;
        let busy = false;
        let sequence = 0;
        let activeInsertion = null;
        let connectors = [];
        let dragType = '';
        let simulated = new Map();
        let edges = [];
        let anchors = new Map();
        let zoom = 1;
        let pan = null;
        let drawing = false;
        let inspectorPosition = null;
        let inspectorDrag = null;
        let matchGroupId = 0;
        let conditionPanelId = 0;
        let expandedConditions = new WeakSet();

        function element(tag, className, text) {
            const node = document.createElement(tag);
            if (className) node.className = className;
            if (text != null) node.textContent = text;
            return node;
        }

        function button(className, text, action) {
            const node = element('button', className, text);
            node.type = 'button';
            node.addEventListener('click', action);
            return node;
        }

        function message(text, error) {
            const output = find('message');
            output.textContent = text || '';
            output.dataset.error = String(Boolean(error));
            output.setAttribute('role', error ? 'alert' : 'status');
            output.hidden = !text;
        }

        function selectOptions(select, items, current, placeholder) {
            select.replaceChildren(element('option', '', placeholder));
            select.options[0].value = '';
            for (const item of items) {
                const option = element('option', '', item.name);
                option.value = item.id;
                select.append(option);
            }
            if (current && !items.some(item => item.id === current)) {
                const unavailable = element('option', '', '当前选项不可用');
                unavailable.value = current;
                unavailable.disabled = true;
                select.append(unavailable);
            }
            select.value = current || '';
        }

        async function request(suffix, fields, method) {
            const isPost = method === 'POST';
            const response = await host.fetch(api + suffix + (isPost ? '' : '?' + fields), {
                method, credentials: 'same-origin',
                headers: {Accept: 'application/json', ...(isPost ? {'X-Requested-With': 'XMLHttpRequest'} : {})},
                ...(isPost ? {body: fields} : {})
            });
            const body = await response.json().catch(() => ({}));
            if (!response.ok || response.redirected) {
                throw new Error(body.message || (response.status === 401 ? '登录已过期，请重新登录。' :
                    response.status === 409 ? '此流程已更新，请刷新页面后重试。' : '操作失败，请稍后重试。'));
            }
            return body;
        }

        function updateList() {
            const list = find('list');
            list.replaceChildren();
            if (workflows.length === 0) {
                list.append(element('li', 'autom-workflow-empty', '暂无流程。'));
                return;
            }
            for (const workflow of workflows) {
                const row = element('li');
                const opener = button('autom-workflow-row', '', () => openEditor(workflow));
                opener.append(element('strong', '', workflow.name),
                    element('span', 'autom-workflow-status', statusLabel(workflow.status)),
                    element('i', 'fa fa-angle-right'));
                row.append(opener);
                list.append(row);
            }
        }

        function openEditor(flow) {
            working = copyFlow(flow, branching || flexible || triggerOptions.length > 1);
            expandedConditions = new WeakSet(flow.id ? [] : [
                ...(working.trigger?.conditions || []),
                ...flatSteps(working.steps).flatMap(step => step.branch?.conditions || [])
            ]);
            selected = triggerNode.id;
            inspector.hidden = true;
            inspectorPosition = null;
            inspector.style.left = '';
            inspector.style.top = '';
            inspector.style.right = '';
            activeInsertion = null;
            simulated = new Map();
            dirty = !flow.id;
            message('');
            find('test-panel').hidden = true;
            find('history-panel').hidden = true;
            find('preflight-panel').hidden = true;
            find('interruptions-panel').hidden = true;
            find('interruptions').setAttribute('aria-expanded', 'false');
            find('preflight-result').replaceChildren();
            find('history-form').hidden = !preflightAvailable;
            find('history-journey').value = '';
            find('history-status').value = '';
            find('history-from').value = '';
            find('history-to').value = '';
            find('paid-minute').value = '';
            find('interruption-event').value = '';
            find('interruption-minute').value = '';
            find('test-orders').value = '0';
            find('test-tags').value = '';
            find('test-ab-variant').value = '';
            find('test-interactions').replaceChildren();
            library.hidden = true;
            editor.hidden = false;
            updateEditor();
            fitCanvasHeight();
            resetViewport();
            (nameInput.disabled ? find('back') : nameInput).focus();
        }

        function updateEditor() {
            nameInput.value = working.name;
            renderActions();
            renderNodes();
        }

        function renderActions() {
            const published = working.publishedRevision != null && working.publishedRevision > 0;
            const upToDate = working.status === 'ACTIVE' && working.revision === working.publishedRevision;
            if (pageState) {
                pageState.textContent = statusLabel(working.status);
                pageState.hidden = false;
            }
            find('version').textContent = published
                ? '草稿版本 ' + working.revision + ' · 已发布版本 ' + working.publishedRevision + (dirty ? ' · 有未保存的更改' : '')
                : (dirty ? '有未保存的更改' : '尚未发布');
            nameInput.disabled = !canManage || busy;
            for (const control of controls) find(control).disabled = busy;
            const editable = canEditGraph();
            find('save').hidden = find('simulation').hidden = !editable;
            find('publish').hidden = !canPublish;
            find('preflight').hidden = !preflightAvailable || !canManage;
            find('interruptions').hidden = !interruptionsAvailable && !configuredInterruptions().length;
            find('interruptions').textContent = '中断规则（' + configuredInterruptions().length + '）';
            for (const row of find('interruptions-result').children) {
                const input = row.children[0];
                if (input?.dataset.interruption) input.disabled = !interruptionsAvailable || !editable || busy;
            }
            find('pause').hidden = !canManage || working.status !== 'ACTIVE';
            find('history').hidden = !working.id;
            find('test-payment').hidden = !selectedTrigger()?.paymentExit;
            find('history').textContent = preflightAvailable ? '运行排查' : '运行记录';
            document.getElementById('workflow-history-title').textContent = find('history').textContent;
            find('layout-reset').hidden = !branching || !editable || !Object.keys(working.layout || {}).length;
            find('save').disabled ||= !dirty;
            find('publish').disabled ||= !editable || dirty || !working.id || upToDate;
            find('publish').title = !editable ? '当前中心版本不支持编辑此流程' : dirty ? '请先保存草稿' : '';
        }

        function selectedTrigger() {
            return triggerOptions.find(option => option.id === (working.trigger?.event ?? checkoutTrigger.id));
        }

        function selectableTemplates() {
            const event = working.trigger?.event ?? checkoutTrigger.id;
            if (!event) return templates;
            return templates.filter(template => event === checkoutTrigger.id ? template.checkout !== false : !template.checkout);
        }

        function markChanged(layoutOnly = false) {
            dirty = true;
            if (!layoutOnly) {
                simulated.clear();
                find('test-result').replaceChildren();
                invalidatePreflight('流程配置已更改，请重新运行发布检查。');
            }
            renderActions();
        }

        function invalidatePreflight(text) {
            const result = find('preflight-result');
            result.replaceChildren(...(find('preflight-panel').hidden ? [] : [element('p', 'autom-workflow-hint', text)]));
        }

        function canEditGraph() {
            return canManage && (flexible || (working.trigger?.event !== ''
                && !flatSteps(working.steps).some(step => step.type === 'EXIT')))
                && (branching || !flatSteps(working.steps).some(step => isSplit(step) || step.type === 'ADD_TAG'));
        }

        function renderNodes(updateSettings = true) {
            nodeList.replaceChildren();
            connectors = [];
            edges = [];
            anchors = new Map();
            if (!activeInsertion) {
                const location = locateStep(working.steps, selected);
                const entry = (flexible || branching) && selected === triggerNode.id ? 0 : Math.min(1, working.steps.length);
                activeInsertion = location ? {steps: location.steps, index: location.index + 1}
                    : {steps: working.steps, index: selected === endNode.id ? working.steps.length : entry};
            }
            const trigger = renderNode(triggerNode);
            trigger.append(renderConnector(working.steps, 0, flexible || branching || working.steps.length === 0,
                triggerNode.id, working.steps[0]?.id || endNode.id));
            nodeList.append(trigger);
            renderSequence(nodeList, working.steps, endNode.id);
            nodeList.append(renderNode(endNode));
            updateInsertion();
            if (updateSettings) renderSettings();
            scheduleEdges();
        }

        function renderSequence(list, steps, after) {
            steps.forEach((step, index) => {
                const item = renderNode(step);
                const tail = isSplit(step) ? renderBranch(item, step) : step.type === 'EXIT' ? null : step.id;
                if (tail != null) item.append(renderConnector(steps, index + 1, true, tail, steps[index + 1]?.id || after));
                list.append(item);
            });
        }

        function renderNode(step) {
            const item = element('li', 'autom-workflow-node');
            const action = button('autom-workflow-node-button', '', () => {
                openInspector(step.id);
            });
            action.dataset.type = step.type;
            action.dataset.simulated = String(simulated.has(step.id));
            action.setAttribute('aria-pressed', String(selected === step.id));
            action.setAttribute('aria-controls', 'workflow-node-inspector');
            action.setAttribute('aria-expanded', String(selected === step.id && !inspector.hidden));
            const trigger = selectedTrigger();
            const template = selectableTemplates().find(option => option.id === step.templateId);
            const provider = providers.find(option => option.id === step.provider);
            const missingTrigger = step.type === 'TRIGGER' && working.trigger?.event === '';
            const details = {TRIGGER: missingTrigger ? '点击设置开始条件'
                : working.trigger?.conditions?.length ? '进入条件 · ' + working.trigger.conditions.length + ' 条'
                    : trigger?.paymentExit ? '付款后自动退出' : '事件发生后进入流程',
                WAIT: waitLabel(step.minutes),
                EMAIL: provider ? provider.name + ' · ' + (template?.name || '请选择邮件模板')
                    : step.provider ? '当前发件通道不可用' : '请选择发件通道',
                END: pathContinues(working.steps) ? '执行完后结束' : '全局退出条件',
                EXIT: '停止本次流程', CONTINUE: '沿本路走向汇合点', ADD_TAG: step.tag || '请填写标签'};
            if (step.type === 'BRANCH') {
                const count = step.branch.conditions.length;
                const incomplete = !count || !step.branch.yes.length || !step.branch.no.length
                    || step.branch.conditions.some(rule => !String(rule.value ?? '').trim()
                        || (rule.field.startsWith('EMAIL_') && !rule.emailStepId));
                details.BRANCH = count ? (step.branch.match === 'ANY' ? '满足任一条件' : '满足全部条件') + ' · ' + count + ' 条'
                    : '请配置条件';
                action.dataset.incomplete = String(incomplete);
            }
            if (step.type === 'AB') {
                const percentA = step.branch.percentA ?? 50;
                details.AB = 'A ' + percentA + '% · B ' + (100 - percentA) + '%';
                action.dataset.incomplete = String(!step.branch.yes.length || !step.branch.no.length);
            }
            const text = element('span', 'autom-workflow-node-copy');
            const title = step.type === 'TRIGGER' ? (missingTrigger ? '选择触发事件' : trigger?.name || '触发事件不可用')
                : statusLabel(step.type);
            text.append(element('strong', '', title),
                element('small', '', details[step.type]));
            const icon = element('i', 'fa ' + nodeIcons[step.type]);
            icon.setAttribute('aria-hidden', 'true');
            action.append(icon, text);
            const card = element('div', 'autom-workflow-card');
            card.append(action);
            anchors.set(step.id, action);
            if (branching && canEditGraph() && !busy) attachHandle(card, step);
            applyOffset(card, working.layout?.[step.id]);
            item.append(card);
            return item;
        }

        function renderBranch(item, step) {
            const routes = element('div', 'autom-workflow-branch-routes');
            const join = pathContinues([step]) ? Symbol('join') : null;
            const isTest = step.type === 'AB';
            const percentA = isTest ? step.branch.percentA ?? 50 : 0;
            const lanes = isTest ? [['yes', 'A · ' + percentA + '%', 'AB_A'], ['no', 'B · ' + (100 - percentA) + '%', 'AB_B']]
                : [['yes', '是', 'BRANCH_YES'], ['no', '否', 'BRANCH_NO']];
            routes.setAttribute('aria-label', isTest ? 'A/B 分配路径' : '分支路径');
            for (const [name, caption, result] of lanes) {
                const lane = element('section', 'autom-workflow-lane');
                lane.setAttribute('aria-label', caption + '路');
                lane.dataset.route = name;
                lane.dataset.taken = String(simulated.get(step.id) === result);
                const laneKey = Symbol('lane');
                const badge = element('span', 'autom-workflow-route-label', caption);
                anchors.set(laneKey, badge);
                edges.push({from: step.id, to: laneKey});
                lane.append(badge, renderConnector(step.branch[name], 0, true, laneKey, step.branch[name][0]?.id || join));
                const steps = element('ol', 'autom-workflow-lane-nodes');
                renderSequence(steps, step.branch[name], join);
                lane.append(steps);
                routes.append(lane);
            }
            item.append(routes);
            if (join != null) {
                const joinBadge = element('div', 'autom-workflow-merge', '汇合');
                anchors.set(join, joinBadge);
                item.append(joinBadge);
            }
            return join;
        }

        function canInsert(target, type) {
            return !busy && canEditGraph() && canInsertStep(working.steps, target, type, branching, flexible);
        }

        function updateInsertion() {
            for (const entry of connectors) {
                entry.el.dataset.active = String(entry.target.steps === activeInsertion?.steps
                    && entry.target.index === activeInsertion?.index);
            }
            for (const tool of tools) {
                const type = tool.dataset.workflowTool;
                tool.hidden = type === 'EXIT' ? !flexible : !branching && !['WAIT', 'EMAIL'].includes(type);
                tool.disabled = !canInsert(activeInsertion, type);
                tool.draggable = !busy && canEditGraph() && !tool.hidden;
            }
        }

        function renderConnector(steps, index, allow = true, from, to) {
            const connector = element('div', 'autom-workflow-connector');
            const target = {steps, index};
            edges.push({from, to, connector});
            if (allow && insertionTypes(steps).some(type => canInsert(target, type))) addInsertion(connector, target);
            return connector;
        }

        function applyOffset(card, offset) {
            if (!card.style) return;
            card.style.translate = offset ? offset.x + 'px ' + offset.y + 'px' : '';
        }

        function offsetBounds(card, start) {
            const box = card.getBoundingClientRect();
            const bounds = surface.getBoundingClientRect();
            const left = start.x + (bounds.left - box.left) / zoom + 8;
            const right = start.x + (bounds.right - box.right) / zoom - 8;
            const top = start.y + (bounds.top - box.top) / zoom + 8;
            const bottom = start.y + (bounds.bottom - box.bottom) / zoom - 8;
            return (x, y) => [Math.min(right, Math.max(left, x)), Math.min(bottom, Math.max(top, y))];
        }

        function attachHandle(card, step) {
            const handle = button('autom-workflow-drag-handle', '⠿', () => {});
            handle.setAttribute('aria-label', '移动' + statusLabel(step.type) + '节点');
            handle.title = '拖动位置，方向键可微调';
            handle.addEventListener('pointerdown', event => {
                if (event.button !== 0 || busy) return;
                event.stopPropagation();
                handle.setPointerCapture(event.pointerId);
                handle.dataset.dragging = 'true';
                const start = working.layout[step.id] || {x: 0, y: 0};
                const constrain = offsetBounds(card, start);
                const startX = event.clientX;
                const startY = event.clientY;
                let next = working.layout;
                const move = pointer => {
                    const [x, y] = constrain(start.x + (pointer.clientX - startX) / zoom,
                        start.y + (pointer.clientY - startY) / zoom);
                    next = moveCard(working.layout, step.id, x, y);
                    applyOffset(card, next[step.id]);
                    scheduleEdges();
                };
                const end = pointer => {
                    handle.removeEventListener('pointermove', move);
                    handle.removeEventListener('pointerup', end);
                    handle.removeEventListener('pointercancel', end);
                    handle.dataset.dragging = 'false';
                    if (pointer.type === 'pointercancel') {
                        applyOffset(card, working.layout[step.id]);
                        scheduleEdges();
                        return;
                    }
                    const moved = next[step.id] || {x: 0, y: 0};
                    if (moved.x !== start.x || moved.y !== start.y) {
                        working.layout = next;
                        markChanged(true);
                    }
                };
                handle.addEventListener('pointermove', move);
                handle.addEventListener('pointerup', end);
                handle.addEventListener('pointercancel', end);
            });
            handle.addEventListener('keydown', event => {
                const direction = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]}[event.key];
                if (!direction) return;
                event.preventDefault();
                const start = working.layout[step.id] || {x: 0, y: 0};
                const increment = event.shiftKey ? 20 : 8;
                const [x, y] = offsetBounds(card, start)(start.x + direction[0] * increment, start.y + direction[1] * increment);
                working.layout = moveCard(working.layout, step.id, x, y);
                applyOffset(card, working.layout[step.id]);
                markChanged(true);
                scheduleEdges();
            });
            card.append(handle);
        }

        function scheduleEdges() {
            if (drawing || !host.requestAnimationFrame || !document.createElementNS) return;
            drawing = true;
            host.requestAnimationFrame(() => {
                drawing = false;
                drawEdges();
            });
        }

        function drawEdges() {
            const bounds = surface.getBoundingClientRect();
            if (!bounds.width) return;
            const ns = 'http://www.w3.org/2000/svg';
            edgeLayer.replaceChildren();
            surface.dataset.edges = 'true';
            for (const {from, to, connector} of edges) {
                const start = anchors.get(from)?.getBoundingClientRect();
                const end = anchors.get(to)?.getBoundingClientRect();
                if (!start || !end) continue;
                const x1 = (start.left + start.width / 2 - bounds.left) / zoom;
                const y1 = (start.bottom - bounds.top) / zoom;
                const x2 = (end.left + end.width / 2 - bounds.left) / zoom;
                const y2 = (end.top - bounds.top) / zoom;
                const midpoint = (y1 + y2) / 2;
                const path = document.createElementNS(ns, 'path');
                path.setAttribute('d', `M ${x1} ${y1} V ${midpoint} H ${x2} V ${y2}`);
                edgeLayer.append(path);
                if (connector) {
                    const box = connector.getBoundingClientRect();
                    const centerX = (box.left + box.width / 2 - bounds.left) / zoom;
                    const centerY = (box.top + box.height / 2 - bounds.top) / zoom;
                    connector.style.setProperty('--flow-edge-x', ((x1 + x2) / 2 - centerX) + 'px');
                    connector.style.setProperty('--flow-edge-y', (midpoint - centerY) + 'px');
                }
            }
            alignOpenInsertionMenu();
        }

        function updateZoom(value) {
            zoom = Math.max(.6, Math.min(1.6, Number(value.toFixed(1))));
            if (surface.style) surface.style.zoom = zoom;
            find('zoom-label').textContent = Math.round(zoom * 100) + '%';
            find('zoom-out').disabled = zoom === .6;
            find('zoom-in').disabled = zoom === 1.6;
            scheduleEdges();
        }

        function fitCanvasHeight() {
            if (editor.hidden || !Number.isFinite(host.innerHeight)) return;
            const page = root.closest('.console-main') || root;
            const bottomPadding = parseFloat(host.getComputedStyle(page).paddingBottom) || 0;
            const top = viewport.getBoundingClientRect().top + host.scrollY;
            const height = Math.max(260, Math.floor(host.innerHeight - top - bottomPadding - 2)) + 'px';
            if (viewport.style.height !== height) viewport.style.height = height;
        }

        function resetViewport() {
            updateZoom(1);
            viewport.scrollLeft = Math.max(0, (viewport.scrollWidth - viewport.clientWidth) / 2);
            viewport.scrollTop = 0;
        }

        function zoomFromCenter(amount) {
            const centerX = (viewport.scrollLeft + viewport.clientWidth / 2) / zoom;
            const centerY = (viewport.scrollTop + viewport.clientHeight / 2) / zoom;
            updateZoom(zoom + amount);
            viewport.scrollLeft = centerX * zoom - viewport.clientWidth / 2;
            viewport.scrollTop = centerY * zoom - viewport.clientHeight / 2;
        }

        function alignOpenInsertionMenu() {
            for (const entry of connectors) entry.alignMenu?.();
        }

        function positionInsertionMenu(choices, anchor) {
            if (choices.hidden || !choices.style || !viewport.getBoundingClientRect) return;
            const bounds = viewport.getBoundingClientRect();
            const left = bounds.left + 8;
            const right = bounds.left + viewport.clientWidth - 8;
            const top = bounds.top + 8;
            const bottom = bounds.top + viewport.clientHeight - 8;
            if (right <= left || bottom <= top) return;
            choices.style.maxWidth = (right - left) / zoom + 'px';
            choices.style.maxHeight = (bottom - top) / zoom + 'px';
            choices.style.removeProperty('--flow-menu-x');
            choices.style.removeProperty('--flow-menu-y');
            const buttonRect = anchor.getBoundingClientRect();
            const rightSpace = right - buttonRect.right;
            const leftSpace = buttonRect.left - left;
            choices.dataset.side = rightSpace < choices.getBoundingClientRect().width + 8 * zoom
                && leftSpace > rightSpace ? 'left' : 'right';
            const box = choices.getBoundingClientRect();
            const shiftX = Math.max(left - box.left, Math.min(0, right - box.right));
            const shiftY = Math.max(top - box.top, Math.min(0, bottom - box.bottom));
            choices.style.setProperty('--flow-menu-x', shiftX / zoom + 'px');
            choices.style.setProperty('--flow-menu-y', shiftY / zoom + 'px');
        }

        function addInsertion(connector, target) {
            const entry = {el: connector, target};
            connectors.push(entry);
            const choices = element('div', 'autom-workflow-insert-options');
            choices.setAttribute('role', 'group');
            choices.setAttribute('aria-label', '插入节点');
            choices.hidden = true;
            const open = button('autom-workflow-plus', '+', () => {
                if (!choices.hidden) {
                    entry.close();
                    return;
                }
                for (const entry of connectors) entry.close?.();
                activeInsertion = target;
                updateInsertion();
                choices.hidden = false;
                open.setAttribute('aria-expanded', 'true');
                entry.alignMenu();
            });
            entry.close = () => {
                choices.hidden = true;
                open.setAttribute('aria-expanded', 'false');
            };
            entry.alignMenu = () => positionInsertionMenu(choices, open);
            open.setAttribute('aria-label', '在此插入节点');
            open.setAttribute('aria-expanded', 'false');
            const allowedTypes = insertionTypes(target.steps === working.steps, branching, flexible);
            for (const {label, types} of insertionGroups) {
                const available = types.filter(type => allowedTypes.includes(type));
                if (!available.length) continue;
                const group = element('div', 'autom-workflow-insert-group');
                group.append(element('p', 'autom-workflow-insert-group-title', label));
                for (const type of available) {
                    const option = button('autom-workflow-insert-option', '', () => addStep(target, type));
                    const icon = element('i', 'fa ' + nodeIcons[type]);
                    icon.setAttribute('aria-hidden', 'true');
                    option.dataset.insertType = type;
                    option.disabled = !canInsert(target, type);
                    option.append(icon, element('span', '', statusLabel(type)));
                    group.append(option);
                }
                choices.append(group);
            }
            connector.addEventListener('keydown', event => {
                if (event.key !== 'Escape' || choices.hidden) return;
                event.preventDefault();
                entry.close();
                open.focus();
            });
            connector.addEventListener('dragover', event => {
                if (!canInsert(target, dragType)) return;
                event.preventDefault();
                event.dataTransfer.dropEffect = 'copy';
                connector.dataset.over = 'true';
            });
            connector.addEventListener('dragleave', () => { connector.dataset.over = 'false'; });
            connector.addEventListener('drop', event => {
                event.preventDefault();
                connector.dataset.over = 'false';
                if (dragType) addStep(target, dragType);
                dragType = '';
            });
            connector.append(open, choices);
        }

        function addStep(target, type) {
            if (!canInsert(target, type)) return;
            const id = 'node-' + Date.now().toString(36) + '-' + (++sequence).toString(36);
            const step = newStep(type, id);
            target.steps.splice(target.index, 0, step);
            markChanged();
            openInspector(id);
        }

        function openInspector(id, scrollToNode = false) {
            selected = id;
            activeInsertion = null;
            inspector.hidden = false;
            renderNodes();
            if (scrollToNode) anchors.get(id)?.scrollIntoView?.({block: 'nearest', inline: 'nearest'});
            inspectorMove.focus();
        }

        function closeInspector(restoreFocus = true) {
            inspector.hidden = true;
            inspectorDrag = null;
            const opener = anchors.get(selected);
            opener?.setAttribute('aria-expanded', 'false');
            if (restoreFocus) opener?.focus();
        }

        function positionInspector(x, y) {
            const maxX = Math.max(0, canvasBody.clientWidth - inspector.offsetWidth);
            const maxY = Math.max(0, canvasBody.clientHeight - inspector.offsetHeight);
            inspectorPosition = {x: Math.min(maxX, Math.max(0, x)), y: Math.min(maxY, Math.max(0, y))};
            inspector.style.left = inspectorPosition.x + 'px';
            inspector.style.top = inspectorPosition.y + 'px';
            inspector.style.right = 'auto';
        }

        function renderSettings() {
            settings.replaceChildren();
            if (inspector.hidden) return;
            const location = locateStep(working.steps, selected);
            const step = location?.steps[location.index];
            inspectorTitle.textContent = step ? statusLabel(step.type) + '节点'
                : selected === triggerNode.id ? '触发设置' : '退出流程';
            if (!step) {
                if (selected === triggerNode.id) renderTriggerSettings();
                else renderExitSettings();
                return;
            }
            if (step.type === 'BRANCH') {
                renderBranchSettings(step);
                addRemoveControl(step);
                return;
            }
            if (step.type === 'AB') {
                renderAbSettings(step);
                addRemoveControl(step);
                return;
            }
            if (step.type === 'CONTINUE') {
                settings.append(element('p', 'autom-workflow-hint', '完成本路后进入汇合点，执行后续共用步骤。'));
                addRemoveControl(step);
                return;
            }
            if (step.type === 'EXIT') {
                settings.append(element('p', 'autom-workflow-hint', '执行到此节点时结束本次流程，跳过后续步骤。'));
                addRemoveControl(step);
                return;
            }
            if (step.type === 'ADD_TAG') {
                const tag = element('input');
                tag.type = 'text';
                tag.maxLength = 100;
                tag.value = step.tag || '';
                tag.placeholder = '请输入标签名称';
                tag.disabled = !canEditGraph() || busy;
                tag.addEventListener('input', () => {
                    step.tag = tag.value;
                    markChanged();
                    renderNodes(false);
                });
                labeledControl(settings, '客户标签', tag);
                settings.append(element('p', 'autom-workflow-hint', '执行到此节点时为客户添加标签。'));
                addRemoveControl(step);
                return;
            }
            if (step.type === 'EMAIL') {
                const channel = element('select');
                selectOptions(channel, [{id: 'EMAIL', name: '邮件'}, {id: 'SMS', name: '短信（待接入）'},
                    {id: 'WHATSAPP', name: 'WhatsApp（待接入）'}], step.channel || 'EMAIL', '选择通知渠道');
                channel.remove?.(0);
                for (const option of channel.options) {
                    option.disabled = option.value !== 'EMAIL';
                }
                channel.disabled = !canEditGraph() || busy;
                channel.addEventListener('change', () => {
                    if (channel.value !== 'EMAIL') return;
                    if (branching) step.channel = 'EMAIL';
                    markChanged();
                });
                labeledControl(settings, '通知渠道', channel);
                const provider = element('select');
                selectOptions(provider, providers, step.provider, '请选择发件通道');
                provider.disabled = !canEditGraph() || busy;
                provider.addEventListener('change', () => {
                    step.provider = provider.value;
                    markChanged();
                    renderNodes(false);
                });
                labeledControl(settings, '发件通道', provider);
            }
            const isWait = step.type === 'WAIT';
            const label = element('label', '', isWait ? '等待时长（分钟）' : '邮件模板');
            const input = element(isWait ? 'input' : 'select');
            if (isWait) {
                input.type = 'number';
                input.min = '1';
                input.max = '43200';
                input.step = '1';
                input.value = step.minutes;
            } else {
                selectOptions(input, selectableTemplates(), step.templateId, '请选择邮件模板');
            }
            input.disabled = !canEditGraph() || busy;
            input.addEventListener('change', () => {
                if (isWait && (!input.value || !input.checkValidity())) {
                    input.value = step.minutes;
                    message('等待时长请输入 1 至 43200 之间的整数分钟。', true);
                    return;
                }
                if (isWait) step.minutes = Number(input.value);
                else {
                    step.templateId = input.value;
                    const accepted = new Set(templateParameters(step).map(parameter => parameter.name));
                    step.parameters = Object.fromEntries(Object.entries(step.parameters || {})
                        .filter(([name]) => accepted.has(name)));
                }
                markChanged();
                message('');
                renderNodes(!isWait);
                if (!isWait) find('email-template')?.focus();
            });
            if (!isWait) input.setAttribute('data-workflow-email-template', '');
            label.append(input);
            settings.append(label);
            if (!isWait) renderTemplateParameters(step);
            if (!isWait && canManage) {
                const hint = element('p', 'autom-workflow-hint', selectedTrigger()?.paymentExit
                    ? '模板需已发布并同步到发件通道，并包含恢复结账按钮。'
                    : '模板需已发布并同步到发件通道，请选择适用于当前触发事件的邮件模板。');
                const link = element('a', 'autom-workflow-templates', '打开邮件模板');
                link.href = root.dataset.templatesUrl;
                link.target = '_blank';
                link.rel = 'noopener';
                settings.append(hint, link);
            }
            addRemoveControl(step);
        }

        function templateParameters(step) {
            return selectableTemplates().find(template => template.id === step.templateId)?.parameters || [];
        }

        function renderTemplateParameters(step) {
            const parameters = templateParameters(step);
            if (!parameters.length) return;
            const fields = element('fieldset', 'autom-workflow-parameters');
            fields.append(element('legend', '', '模板参数'));
            for (const parameter of parameters) {
                const row = element('div', 'autom-workflow-parameter');
                const input = element('input');
                input.type = 'text';
                input.maxLength = 2048;
                const reset = button('', '恢复默认', () => {
                    delete step.parameters[parameter.name];
                    updateValue();
                    markChanged();
                    input.focus();
                });
                const updateValue = () => {
                    const custom = Object.hasOwn(step.parameters, parameter.name);
                    input.value = custom ? step.parameters[parameter.name] : '';
                    input.placeholder = custom ? '' : parameter.defaultValue ?? '输入参数值';
                    reset.disabled = !canEditGraph() || busy || !custom;
                };
                reset.setAttribute('aria-label', '恢复 ' + parameter.name + ' 的模板默认值');
                input.disabled = !canEditGraph() || busy;
                input.addEventListener('input', () => {
                    step.parameters = {...step.parameters, [parameter.name]: input.value};
                    input.placeholder = '';
                    reset.disabled = false;
                    markChanged();
                });
                updateValue();
                labeledControl(row, parameter.name, input);
                row.append(reset);
                fields.append(row);
            }
            settings.append(fields);
        }

        function labeledControl(parent, title, input) {
            const label = element('label', '', title);
            label.append(input);
            parent.append(label);
        }

        function renderTriggerSettings() {
            if (!working.trigger) {
                settings.append(element('p', 'autom-workflow-hint', '同一次结账付款后，停止执行后续步骤。'));
                return;
            }
            const event = element('select');
            selectOptions(event, triggerOptions, working.trigger.event, '选择触发事件');
            if (!flexible) event.remove?.(0);
            event.disabled = !canEditGraph() || busy;
            event.addEventListener('change', () => {
                working.trigger.event = event.value;
                const option = selectedTrigger();
                working.exit.onPaid = Boolean(option?.paymentExit);
                if (!option?.requiresLinkUrl) delete working.trigger.linkUrl;
                if (!option?.paymentExit) find('paid-minute').value = '';
                markChanged();
                renderNodes();
                if (!find('interruptions-panel').hidden) renderInterruptionRules();
                if (!find('test-panel').hidden) renderTestInterruption();
                settings.querySelector?.('select')?.focus();
            });
            labeledControl(settings, '触发事件', event);
            if (!working.trigger.event) return;
            const option = selectedTrigger();
            if (!option) {
                settings.append(element('p', 'autom-workflow-hint', '此触发事件当前不可用，请选择一个可用事件。'));
                return;
            }
            if (option.requiresLinkUrl) {
                const link = element('input');
                link.type = 'url';
                link.maxLength = 2048;
                link.placeholder = 'https://';
                link.value = working.trigger.linkUrl || '';
                link.disabled = !canEditGraph() || busy;
                link.addEventListener('input', () => {
                    working.trigger.linkUrl = link.value;
                    markChanged();
                });
                labeledControl(settings, '目标链接', link);
            }
            renderConditions(working.trigger, ['ORDER_COUNT', 'TAG'], [], '', '进入条件');
        }

        function renderExitSettings() {
            settings.append(element('p', 'autom-workflow-hint', '所有步骤执行完毕后自动结束流程。以下条件可提前停止任意路径。'));
            if (!working.exit) return;
            if (selectedTrigger()?.paymentExit) {
                const paid = element('input');
                paid.type = 'checkbox';
                paid.checked = true;
                paid.disabled = true;
                const paidLabel = element('label', 'autom-workflow-check');
                paidLabel.append(paid, element('span', '', '同一次结账付款后退出'));
                settings.append(paidLabel);
            }

            const timeout = element('input');
            timeout.type = 'number';
            timeout.min = '1';
            timeout.max = '43200';
            timeout.step = '1';
            timeout.placeholder = '留空表示不按时长退出';
            timeout.value = working.exit.timeoutMinutes ?? '';
            timeout.disabled = !canEditGraph() || busy;
            timeout.addEventListener('change', () => {
                if (timeout.value && !timeout.checkValidity()) {
                    timeout.value = working.exit.timeoutMinutes ?? '';
                    message('退出时限请输入 1 至 43200 之间的整数分钟。', true);
                    return;
                }
                working.exit.timeoutMinutes = timeout.value === '' ? null : Number(timeout.value);
                markChanged();
                message('');
            });
            labeledControl(settings, '从触发事件计算的退出时限（分钟）', timeout);
        }

        function renderBranchSettings(step) {
            const prior = priorEmails(working.steps, step.id) || [];
            renderConditions(step.branch, Object.keys(ruleFields), prior,
                '条件成立时走「是」路，其余走「否」路。两路在后续步骤前汇合。', '分支条件');
        }

        function renderAbSettings(step) {
            const disabled = !canEditGraph() || busy;
            const ratio = element('input');
            ratio.type = 'number';
            ratio.min = '0';
            ratio.max = '100';
            ratio.step = '5';
            ratio.value = step.branch.percentA ?? 50;
            ratio.disabled = disabled;
            const summary = element('p', 'autom-workflow-hint');
            const showRatio = value => {
                summary.textContent = 'A 路 ' + value + '%，B 路 ' + (100 - value) + '%。客户的分流结果稳定。';
            };
            const applyRatio = value => {
                step.branch.percentA = value;
                ratio.value = value;
                showRatio(value);
                markChanged();
                renderNodes(false);
            };
            showRatio(Number(ratio.value));
            ratio.addEventListener('change', () => {
                if (!ratio.value || !ratio.checkValidity()) {
                    ratio.value = step.branch.percentA ?? 50;
                    message('A 路占比请输入 0 至 100，步长为 5。', true);
                    return;
                }
                applyRatio(Number(ratio.value));
                message('');
            });
            labeledControl(settings, 'A 路占比（%）', ratio);
            const presets = element('div', 'autom-workflow-ratio-presets');
            for (const [value, name] of [[100, '全部走 A'], [50, '各占一半'], [0, '全部走 B']]) {
                const choice = button('', name, () => applyRatio(value));
                choice.disabled = disabled;
                presets.append(choice);
            }
            settings.append(presets, summary);
        }

        function matchRadios(title, selectedValue, labels, disabled, change) {
            const group = element('fieldset', 'autom-workflow-match');
            group.append(element('legend', '', title));
            const choices = element('div', 'autom-workflow-match-options');
            const name = 'workflow-match-' + ++matchGroupId;
            for (const [value, labelText] of Object.entries(labels)) {
                const input = element('input');
                input.type = 'radio';
                input.name = name;
                input.value = value;
                input.checked = value === selectedValue;
                input.disabled = disabled;
                input.addEventListener('change', () => {
                    if (input.checked) change(value);
                });
                const label = element('label');
                label.append(input, element('span', '', labelText));
                choices.append(label);
            }
            group.append(choices);
            return group;
        }

        function renderConditions(config, fields, prior, hint, groupLabel) {
            const disabled = !canEditGraph() || busy;
            const toolbar = element('div', 'autom-workflow-condition-toolbar');
            const match = matchRadios(groupLabel, config.match, {
                ALL: '满足全部条件', ANY: '满足任一条件'
            }, disabled, value => {
                config.match = value;
                markChanged();
                renderNodes(false);
            });
            const add = button('autom-workflow-add-condition', '添加条件', () => {
                const condition = {field: 'ORDER_COUNT', operator: 'GTE', value: '1'};
                config.conditions.push(condition);
                expandedConditions.add(condition);
                markChanged();
                renderNodes();
                settings.querySelector?.('.autom-workflow-rule:last-of-type .autom-workflow-rule-fields select')?.focus();
            });
            add.disabled = disabled || config.conditions.length >= 5;
            toolbar.append(match, add);
            settings.append(toolbar);
            if (hint) settings.append(element('p', 'autom-workflow-hint', hint));
            config.conditions.forEach((condition, index) => {
                const row = element('fieldset', 'autom-workflow-rule');
                const legend = element('legend');
                const heading = element('span', 'autom-workflow-rule-heading');
                const controls = element('div', 'autom-workflow-rule-fields');
                controls.id = 'workflow-condition-fields-' + ++conditionPanelId;
                controls.hidden = !expandedConditions.has(condition);
                const toggle = button('autom-workflow-rule-toggle', '', () => {
                    controls.hidden = !controls.hidden;
                    toggle.setAttribute('aria-expanded', String(!controls.hidden));
                    if (controls.hidden) expandedConditions.delete(condition);
                    else expandedConditions.add(condition);
                });
                toggle.setAttribute('aria-controls', controls.id);
                toggle.setAttribute('aria-expanded', String(!controls.hidden));
                const chevron = element('i', 'fa fa-angle-right');
                chevron.setAttribute('aria-hidden', 'true');
                toggle.append(chevron, element('span', '', '条件 ' + (index + 1)));
                const remove = button('autom-workflow-remove autom-workflow-rule-remove', '', () => {
                    config.conditions.splice(index, 1);
                    markChanged();
                    renderNodes();
                });
                remove.setAttribute('aria-label', '移除条件 ' + (index + 1));
                remove.title = '移除条件';
                const icon = element('i', 'fa fa-trash-o');
                icon.setAttribute('aria-hidden', 'true');
                remove.append(icon);
                remove.disabled = disabled;
                heading.append(toggle, remove);
                legend.append(heading);
                row.append(legend, controls);
                renderRule(controls, condition, fields, prior, disabled);
                settings.append(row);
            });
        }

        function renderRule(row, condition, fields, prior, disabled) {
            const field = element('select');
            selectOptions(field, fields.map(id => ({id, name: ruleFields[id]})),
                condition.field, '选择条件字段');
            field.remove?.(0);
            field.disabled = disabled;
            field.addEventListener('change', () => {
                condition.field = field.value;
                condition.operator = condition.field === 'ORDER_COUNT' ? 'GTE' : 'EQ';
                condition.value = condition.field === 'ORDER_COUNT' ? '1' : condition.field === 'TAG' ? '' : 'true';
                delete condition.emailStepId;
                delete condition.tags;
                delete condition.tagMatch;
                markChanged();
                renderNodes();
            });
            labeledControl(row, '条件字段', field);

            const operator = element('select');
            const options = condition.field === 'ORDER_COUNT' ? Object.keys(ruleOperators) : ['EQ', 'NE'];
            selectOptions(operator, options.map(id => ({id, name: condition.field === 'TAG'
                ? (id === 'EQ' ? '包含标签' : '不包含标签') : ruleOperators[id]})),
                condition.operator, '选择比较方式');
            operator.remove?.(0);
            operator.disabled = disabled;
            operator.addEventListener('change', () => {
                condition.operator = operator.value;
                markChanged();
                if (condition.field === 'TAG') renderNodes();
            });
            labeledControl(row, '比较方式', operator);

            if (condition.field === 'TAG') {
                renderTagCondition(row, condition, disabled);
                return;
            }

            if (condition.field.startsWith('EMAIL_')) {
                const email = element('select');
                selectOptions(email, prior.map(step => ({id: step.id, name: emailLabel(step)})),
                    condition.emailStepId, '选择前序邮件');
                email.disabled = disabled || prior.length === 0;
                email.addEventListener('change', () => {
                    condition.emailStepId = email.value;
                    markChanged();
                });
                labeledControl(row, '前序邮件', email);
                if (!prior.length) row.append(element('p', 'autom-workflow-hint', '请先在该路径的分支前插入邮件。'));
                const expected = element('select');
                selectOptions(expected, [{id: 'true', name: '是'}, {id: 'false', name: '否'}], condition.value, '选择结果');
                expected.remove?.(0);
                expected.disabled = disabled;
                expected.addEventListener('change', () => {
                    condition.value = expected.value;
                    markChanged();
                });
                labeledControl(row, '结果', expected);
                return;
            }
            const value = element('input');
            value.type = 'number';
            value.min = '0';
            value.step = '1';
            value.value = condition.value || '';
            value.disabled = disabled;
            value.addEventListener('input', () => {
                condition.value = value.value;
                markChanged();
            });
            labeledControl(row, '次数', value);
        }

        function renderTagCondition(row, condition, disabled) {
            const tags = new Set(condition.tags ?? (condition.value ? [condition.value] : []));
            const exclude = condition.operator === 'NE';
            const picker = element('details', 'autom-workflow-tag-picker');
            const summary = element('summary');
            const summaryText = element('span');
            const arrow = element('i', 'fa fa-angle-down');
            arrow.setAttribute('aria-hidden', 'true');
            summary.append(summaryText, arrow);
            const search = element('input');
            search.type = 'search';
            search.placeholder = exclude ? '搜索排除标签' : '搜索包含标签';
            search.setAttribute('aria-label', '搜索店铺标签');
            const status = element('p', 'autom-workflow-hint');
            status.setAttribute('role', 'status');
            const limit = element('p', 'autom-workflow-hint', '最多选择 ' + maxRuleTags + ' 个标签。');
            const options = element('div', 'autom-workflow-tag-options');
            const filters = new URLSearchParams({shop});
            let matches = [];
            let searchVersion = 0;
            let searchTimer;
            let fetched = false;

            function updateSummary() {
                summaryText.textContent = tags.size ? [...tags].join('、')
                    : exclude ? '不包含标签（多选）' : '包含标签（多选）';
                summary.title = summaryText.textContent;
                limit.hidden = tags.size < maxRuleTags;
            }

            function renderOptions() {
                options.replaceChildren();
                for (const tag of new Set([...tags, ...matches])) {
                    const checkbox = element('input');
                    checkbox.type = 'checkbox';
                    checkbox.value = tag;
                    checkbox.checked = tags.has(tag);
                    checkbox.disabled = disabled || (!checkbox.checked && tags.size >= maxRuleTags);
                    checkbox.addEventListener('change', () => {
                        if (checkbox.checked) tags.add(tag);
                        else tags.delete(tag);
                        condition.tags = [...tags];
                        condition.tagMatch ||= 'ANY';
                        delete condition.value;
                        for (const choice of options.children) {
                            const box = choice.children[0];
                            box.disabled = disabled || (!box.checked && tags.size >= maxRuleTags);
                        }
                        updateSummary();
                        markChanged();
                    });
                    const choice = element('label', 'autom-workflow-tag-option');
                    choice.append(checkbox, element('span', '', tag));
                    options.append(choice);
                }
            }

            async function searchTags(version) {
                const query = (search.value || '').trim();
                if (query) filters.set('q', query);
                else filters.delete('q');
                status.textContent = '正在搜索标签…';
                matches = [];
                renderOptions();
                try {
                    const response = await host.fetch(root.dataset.tagOptionsUrl + '?' + filters, {
                        method: 'GET', credentials: 'same-origin', headers: {Accept: 'application/json'}
                    });
                    if (!response.ok || response.redirected) throw new Error('Tag options unavailable');
                    const result = await response.json();
                    if (!Array.isArray(result)) throw new Error('Invalid tag options');
                    if (version !== searchVersion) return;
                    matches = result.filter(tag => typeof tag === 'string' && tag.trim() && tag !== '__UNTAGGED__');
                    fetched = true;
                    status.textContent = matches.length ? '' : query ? '没有匹配标签' : '当前店铺暂无标签';
                    renderOptions();
                } catch {
                    if (version === searchVersion) {
                        fetched = false;
                        status.textContent = '无法加载标签，关闭后重新打开可重试。';
                    }
                }
            }

            picker.addEventListener('toggle', () => {
                if (picker.open && !fetched) searchTags(++searchVersion);
            });
            search.addEventListener('input', () => {
                const version = ++searchVersion;
                host.clearTimeout(searchTimer);
                searchTimer = host.setTimeout(() => searchTags(version), 180);
            });
            updateSummary();
            renderOptions();
            const label = element('p', 'autom-workflow-tag-label', '标签');
            const mode = matchRadios('标签匹配方式', condition.tagMatch || 'ANY',
                exclude
                    ? {ANY: '至少缺少一个', ALL: '不包含任何一个'}
                    : {ANY: '满足任意一个', ALL: '必须拥有全部'},
                disabled, value => {
                    condition.tagMatch = value;
                    condition.tags = [...tags];
                    delete condition.value;
                    markChanged();
                });
            const toolbar = element('div', 'autom-workflow-tag-toolbar');
            toolbar.append(search, mode);
            const panel = element('div', 'autom-workflow-tag-panel');
            panel.append(toolbar, status, options, limit);
            picker.append(summary, panel);
            row.append(label, picker);
        }

        function emailLabel(step) {
            const emails = flatSteps(working.steps).filter(item => item.type === 'EMAIL');
            const template = templates.find(option => option.id === step.templateId);
            return '邮件 ' + (emails.indexOf(step) + 1) + (template ? ' · ' + template.name : '');
        }

        function addRemoveControl(step) {
            const isFirstWait = step.type === 'WAIT' && working.steps.find(item => item.type !== 'ADD_TAG') === step;
            const onlyEmail = step.type === 'EMAIL' && flatSteps(working.steps).filter(item => item.type === 'EMAIL').length === 1;
            if (!canEditGraph() || busy || (!flexible && (isFirstWait || onlyEmail))) return;
            const branch = isSplit(step);
            settings.append(button('autom-workflow-remove', branch ? '删除分支及两路步骤' : '删除节点', () => {
                if (branch && !host.confirm('删除该分支及两路步骤？')) return;
                working.steps = removeStep(working.steps, step.id);
                if (working.layout) {
                    const remaining = new Set([triggerNode.id, endNode.id, ...flatSteps(working.steps).map(item => item.id)]);
                    working.layout = Object.fromEntries(Object.entries(working.layout).filter(([id]) => remaining.has(id)));
                }
                closeInspector(false);
                selected = triggerNode.id;
                activeInsertion = null;
                markChanged();
                renderNodes();
                nodeList.querySelector?.('[aria-pressed="true"]')?.focus();
            }));
        }

        async function run(task) {
            if (busy) return;
            busy = true;
            message('正在处理…');
            renderActions();
            renderNodes();
            try {
                await task();
            } catch (error) {
                message(error.message, true);
            } finally {
                busy = false;
                renderActions();
                renderNodes();
            }
        }

        function showDetail(kind) {
            find('test-panel').hidden = kind !== 'test';
            find('history-panel').hidden = kind !== 'history';
            find('preflight-panel').hidden = kind !== 'preflight';
            find('interruptions-panel').hidden = kind !== 'interruptions';
            find('interruptions').setAttribute('aria-expanded', String(kind === 'interruptions'));
            if (kind === 'interruptions') renderInterruptionRules();
            if (kind === 'test') {
                renderFacts();
                renderTestInterruption();
            }
            document.getElementById('workflow-' + kind + '-title').focus();
        }

        function configuredInterruptions() {
            return Array.isArray(working.exit?.interruptions) ? working.exit.interruptions : [];
        }

        function applicableInterruptions() {
            const trigger = working.trigger?.event;
            const supported = interruptionRules ? (interruptionRules[trigger] || []) : null;
            return interruptionOptions.filter(option => supported ? supported.includes(option.id)
                : option.triggers.includes(trigger));
        }

        function renderInterruptionRules() {
            const view = find('interruptions-result');
            const rules = configuredInterruptions();
            const applicable = applicableInterruptions();
            const options = applicable.concat(rules.filter(id => !applicable.some(option => option.id === id))
                .map(id => ({id, name: interruptionLabel(id)})));
            view.replaceChildren();
            if (!options.length) {
                view.append(element('p', 'autom-workflow-hint', working.trigger?.event
                    ? '当前触发事件暂无可用的中断规则。' : '先在触发节点选择触发事件。'));
                return;
            }
            for (const option of options) {
                const input = element('input');
                input.type = 'checkbox';
                input.dataset.interruption = option.id;
                input.checked = rules.includes(option.id);
                input.disabled = !interruptionsAvailable || !canEditGraph() || busy;
                input.addEventListener('change', () => {
                    const current = configuredInterruptions().filter(id => id !== option.id);
                    if (input.checked) current.push(option.id);
                    working.exit ||= {};
                    working.exit.interruptions = current;
                    markChanged();
                    if (!option.description) renderInterruptionRules();
                });
                const label = element('label', 'autom-workflow-interruption-rule');
                const copy = element('span');
                copy.append(element('strong', '', option.name), element('small', '',
                    option.description || '与当前触发事件不兼容，请移除后发布。'));
                label.append(input, copy);
                view.append(label);
            }
        }

        function renderTestInterruption() {
            const rules = configuredInterruptions();
            const options = interruptionsAvailable ? applicableInterruptions().filter(option => rules.includes(option.id)) : [];
            const field = find('interruption-event');
            const selectedEvent = options.some(option => option.id === field.value) ? field.value : '';
            find('test-interruption').hidden = !options.length;
            selectOptions(field, options, selectedEvent, '不模拟中断事件');
            updateTestInterruptionMinute();
        }

        function updateTestInterruptionMinute() {
            const minute = find('interruption-minute');
            const selected = Boolean(find('interruption-event').value);
            minute.disabled = !selected;
            minute.required = selected;
            if (selected && !minute.value) minute.value = '5';
        }

        function renderFacts() {
            const fields = find('test-facts');
            const steps = flatSteps(working.steps);
            const hasAb = steps.some(step => step.type === 'AB');
            const hasConditions = working.trigger?.conditions?.length || steps.some(step => step.type === 'BRANCH');
            fields.hidden = !hasConditions && !hasAb;
            find('test-ab-settings').hidden = !hasAb;
            find('test-condition-settings').hidden = !hasConditions;
            if (fields.hidden) return;
            const interactions = find('test-interactions');
            const previous = readFacts();
            interactions.replaceChildren();
            const usedEmails = new Set(steps.filter(step => step.type === 'BRANCH')
                .flatMap(step => step.branch.conditions.map(condition => condition.emailStepId)).filter(Boolean));
            for (const step of steps.filter(item => item.type === 'EMAIL' && usedEmails.has(item.id))) {
                const choices = element('fieldset', 'autom-workflow-test-email');
                choices.append(element('legend', '', emailLabel(step)));
                for (const [field, name] of [['openedEmailStepIds', '已打开'], ['clickedEmailStepIds', '已点击']]) {
                    const input = element('input');
                    input.type = 'checkbox';
                    input.dataset.simulationFact = field;
                    input.value = step.id;
                    input.checked = previous[field].includes(step.id);
                    labeledControl(choices, name, input);
                }
                interactions.append(choices);
            }
        }

        function readFacts() {
            const interactions = find('test-interactions');
            const inputs = interactions.querySelectorAll?.('[data-simulation-fact]:checked') || [];
            const tags = (find('test-tags').value || '').split(/[,，\n]/).map(value => value.trim()).filter(Boolean);
            const facts = {orderCount: Number(find('test-orders').value || 0), tags: [...new Set(tags)],
                openedEmailStepIds: [], clickedEmailStepIds: []};
            for (const input of inputs) facts[input.dataset.simulationFact].push(input.value);
            const ab = find('test-ab-variant');
            if (!find('test-ab-settings').hidden && (ab.value === 'A' || ab.value === 'B')) facts.abVariant = ab.value;
            return facts;
        }

        function decisionText(decision) {
            const email = locateStep(working.steps, decision.emailStepId);
            const context = email ? emailLabel(email.steps[email.index]) + ' · ' : '';
            const isTagGroup = decision.field === 'TAG' && decision.tags?.length;
            const value = isTagGroup ? decision.tags.join('、')
                : decision.field.startsWith('EMAIL_') ? (decision.value === 'true' ? '是' : '否') : decision.value;
            const operator = decision.field === 'TAG' ? (decision.operator === 'EQ' ? '包含' : '不包含')
                : ruleOperators[decision.operator];
            const parts = [ruleFields[decision.field], operator, value];
            if (isTagGroup) parts.push(decision.tagMatch === 'ALL' ? '全部条件' : '任一条件');
            return context + parts.concat(decision.matched ? '满足' : '未满足').join(' · ');
        }

        function renderDecisions(row, decisions) {
            if (!decisions?.length) return;
            const details = element('ul', 'autom-workflow-decisions');
            for (const decision of decisions) details.append(element('li', '', decisionText(decision)));
            row.append(details);
        }

        function renderAbOutcome(row, item) {
            if (item.status !== 'AB_A' && item.status !== 'AB_B') return;
            const details = [];
            if (item.percentA != null) details.push('A ' + item.percentA + '% / B ' + (100 - item.percentA) + '%');
            if (item.bucket != null) details.push('分桶 ' + item.bucket);
            if (details.length) row.append(element('small', '', details.join(' · ')));
        }

        function renderSimulation(result) {
            const view = find('test-result');
            view.replaceChildren(element('p', 'autom-workflow-result-title', statusLabel(result.status)));
            if (result.interruptionEvent) {
                view.append(element('p', 'autom-workflow-hint', '第 ' + result.interruptionAtMinute
                    + ' 分钟 · ' + interruptionLabel(result.interruptionEvent)));
            }
            const log = element('ol', 'autom-workflow-log');
            simulated = new Map((result.items || []).map(item => [item.stepId, item.status]));
            for (const item of result.items || []) {
                const row = element('li');
                row.append(element('strong', '', '第 ' + item.atMinute + ' 分钟'),
                    element('span', '', statusLabel(item.type) + ' · ' + statusLabel(item.status)));
                if (item.tag) row.append(element('small', '', item.tag));
                renderAbOutcome(row, item);
                renderDecisions(row, item.decisions);
                log.append(row);
            }
            view.append(log);
        }

        function renderPreflight(result) {
            if (!Array.isArray(result.checks)) throw new Error('未收到发布检查结果，请稍后重试。');
            const view = find('preflight-result');
            const blocked = result.checks.filter(item => item.status === 'FAIL').length;
            const warnings = result.checks.filter(item => item.status === 'WARN').length;
            const text = result.ready ? (warnings ? '检查通过，另有 ' + warnings + ' 项提醒。' : '检查通过。')
                : '发现 ' + blocked + ' 项发布阻塞。';
            const summary = element('p', 'autom-workflow-check-summary', text);
            summary.dataset.status = result.ready ? warnings ? 'WARN' : 'PASS' : 'FAIL';
            const list = element('ul', 'autom-workflow-check-list');
            for (const check of result.checks) {
                const item = element('li', 'autom-workflow-check-row');
                const status = element('span', 'autom-workflow-check-state', checkLabels[check.status] || '待核对');
                status.dataset.status = check.status;
                const copy = element('div', 'autom-workflow-check-copy');
                copy.append(element('strong', '', check.title), element('span', '', check.message));
                item.append(status, copy);
                if (check.stepId && anchors.has(check.stepId)) {
                    item.append(button('', '定位节点', () => {
                        openInspector(check.stepId, true);
                    }));
                }
                if (check.code === 'PUBLISHED_TEMPLATE_CHANGED' && check.status === 'FAIL' && working.id && canEditGraph()) {
                    item.append(button('', '保存新草稿版本', () => submit('save')));
                }
                list.append(item);
            }
            view.replaceChildren(summary, list);
        }

        function renderEntryDiagnostics(diagnostics) {
            const panel = find('entry-diagnostics');
            panel.hidden = !entryDiagnosticsAvailable && !diagnostics?.available;
            panel.replaceChildren();
            if (panel.hidden) return;
            panel.append(element('h4', '', '最近24小时未入场摘要'));
            if (!diagnostics?.available) {
                panel.append(element('p', 'autom-workflow-hint', '暂时无法读取未入场原因。'));
                return;
            }
            const recent = diagnostics.recent || [];
            panel.append(element('p', 'autom-workflow-hint', '按回调处理次数统计，可能包含重复回调。'));
            if (!recent.length) {
                panel.append(element('p', 'autom-workflow-hint', '最近24小时没有记录到未入场原因。'));
                return;
            }
            const reasons = element('ul', 'autom-workflow-reason-list');
            for (const entry of recent) {
                const row = element('li');
                row.append(element('strong', '', entryReasonLabels[entry.reason] || entry.reason),
                    element('span', '', String(entry.count) + ' 次'),
                    element('small', '', entry.lastSeenAt ? '最近 ' + formatTime(entry.lastSeenAt) : ''));
                reasons.append(row);
            }
            panel.append(reasons);
        }

        function renderHistory(result, filtered) {
            const view = find('history-result');
            view.replaceChildren();
            renderEntryDiagnostics(result.entryDiagnostics);
            for (const journey of result.items || []) {
                const details = element('details', 'autom-workflow-journey');
                details.open = view.childElementCount === 0;
                details.append(element('summary', '', statusLabel(journey.status) + ' · ' + journey.journeyId));
                if (journey.startedAt) details.append(element('p', '', '入场时间 ' + formatTime(journey.startedAt)));
                if (journey.nextAt) details.append(element('p', '', '下次执行 ' + formatTime(journey.nextAt)));
                if (journey.attempts > 0) details.append(element('p', '', '已失败尝试 ' + journey.attempts + ' 次'));
                if (journey.retryAt) details.append(element('p', '', '下次重试 ' + formatTime(journey.retryAt)));
                if (journey.exitReason) details.append(element('p', '', '退出原因 ' +
                    (exitLabels[journey.exitReason] || journey.exitReason)));
                if (journey.interruption) {
                    const {event, occurredAt, matchedAt, stepId} = journey.interruption;
                    if (event) details.append(element('p', '', '中断原因 ' + interruptionLabel(event)));
                    if (occurredAt) details.append(element('p', '', '事件时间 ' + formatTime(occurredAt)));
                    if (matchedAt) details.append(element('p', '', '中断时间 ' + formatTime(matchedAt)));
                    if (stepId) {
                        const step = flatSteps(working.steps).find(item => item.id === stepId);
                        const node = step ? statusLabel(step.type) + ' · ' + stepId : stepId;
                        details.append(element('p', '', '原待执行节点 ' + node));
                    }
                }
                const log = element('ol', 'autom-workflow-log');
                for (const step of journey.steps || []) {
                    const row = element('li');
                    const type = step.type || flatSteps(working.steps).find(item => item.id === step.stepId)?.type;
                    row.append(element('strong', '', formatTime(step.at)), element('span', '',
                        [type ? statusLabel(type) : step.stepId,
                            statusLabel(step.status), step.deliveryStatus && statusLabel(step.deliveryStatus)]
                            .filter(Boolean).join(' · ')));
                    if (step.orderCount > 0) row.append(element('span', '', '转化订单 ' + step.orderCount));
                    if (step.messageId) row.append(element('small', '', step.messageId));
                    if (step.tag) row.append(element('small', '', step.tag));
                    renderAbOutcome(row, step);
                    renderDecisions(row, step.decisions);
                    log.append(row);
                }
                if (log.childElementCount) details.append(log);
                view.append(details);
            }
            if (!view.childElementCount) view.append(element('p', 'autom-workflow-hint',
                filtered ? '没有符合筛选条件的运行记录。' : '暂无运行记录。'));
        }

        function loadHistory() {
            const fields = new URLSearchParams({shop, id: working.id});
            const filters = preflightAvailable ? {
                status: find('history-status').value,
                journeyId: find('history-journey').value,
                from: find('history-from').value,
                to: find('history-to').value
            } : {};
            if (filters.from && filters.to && filters.from > filters.to) {
                message('入场结束日期不能早于开始日期。', true);
                find('history-to').focus();
                return;
            }
            for (const [key, value] of Object.entries(filters)) {
                if (value && value.trim()) fields.set(key, value.trim());
            }
            run(async () => {
                const result = find('history-result');
                result.replaceChildren(element('p', 'autom-workflow-hint', '正在读取运行记录…'));
                try {
                    renderHistory(await request('/history', fields, 'GET'), fields.size > 2);
                    message('');
                } catch (error) {
                    find('entry-diagnostics').hidden = true;
                    result.replaceChildren(element('p', 'autom-workflow-hint',
                        (error.message || '无法读取运行记录。') + ' 请重新打开运行记录或再次筛选。'));
                }
            });
        }

        function submit(action) {
            if (!canManage || busy || (action !== 'pause' && !canEditGraph())) return;
            if (action === 'save' && !working.name.trim()) {
                message('请输入流程名称。', true);
                nameInput.focus();
                return;
            }
            if (action === 'publish' && (dirty || !working.id)) return;
            run(async () => {
                const result = await request('', commandFields(shop, action, working), 'POST');
                const flow = result.workflow;
                if (!flow || !flow.id) throw new Error('未收到流程状态，请刷新后核对。');
                workflows = [flow, ...workflows.filter(item => item.id !== flow.id)];
                if (action === 'pause' && dirty) {
                    working = {...flow, name: working.name, steps: working.steps,
                        layout: working.layout, trigger: working.trigger, exit: working.exit};
                } else {
                    working = copyFlow(flow, branching || flexible || triggerOptions.length > 1);
                    activeInsertion = null;
                    dirty = false;
                }
                updateList();
                updateEditor();
                if (action !== 'pause' || !dirty) {
                    invalidatePreflight(action === 'save' ? '草稿已保存，请重新运行发布检查。' : '流程状态已更新，请重新运行发布检查。');
                    if (!find('preflight-panel').hidden) document.getElementById('workflow-preflight-title').focus();
                }
                message({save: '草稿已保存。', publish: '流程已启用。', pause: '流程已暂停。'}[action]);
            });
        }

        find('new').addEventListener('click', () => {
            find('presets').hidden = !find('presets').hidden;
            find('new').setAttribute('aria-expanded', String(!find('presets').hidden));
            if (!find('presets').hidden) Array.from(presets).find(preset => !preset.hidden)?.focus();
        });
        for (const preset of presets) {
            preset.addEventListener('click', () => {
                if (!canManage || preset.hidden || (preset.dataset.workflowPreset === 'order-count' && !branching)) return;
                if (preset.dataset.workflowPreset === 'blank' && !flexible) return;
                openEditor(createDraft(preset.dataset.workflowPreset));
            });
        }
        for (const tool of tools) {
            tool.addEventListener('click', () => addStep(activeInsertion, tool.dataset.workflowTool));
            tool.addEventListener('dragstart', event => {
                if (!tool.draggable) return;
                dragType = tool.dataset.workflowTool;
                event.dataTransfer.setData('text/plain', dragType);
                event.dataTransfer.effectAllowed = 'copy';
            });
            tool.addEventListener('dragend', () => { dragType = ''; });
        }
        find('zoom-out').addEventListener('click', () => zoomFromCenter(-.1));
        find('zoom-in').addEventListener('click', () => zoomFromCenter(.1));
        find('zoom-reset').addEventListener('click', resetViewport);
        find('layout-reset').addEventListener('click', () => {
            if (!canEditGraph() || busy) return;
            working.layout = {};
            markChanged(true);
            renderNodes();
            resetViewport();
        });
        viewport.addEventListener('scroll', alignOpenInsertionMenu, {passive: true});
        viewport.addEventListener('pointerdown', event => {
            if (event.button !== 0 || event.target.closest?.('button, input, select, label, .autom-workflow-insert-options')) return;
            pan = {id: event.pointerId, x: event.clientX, y: event.clientY,
                left: viewport.scrollLeft, top: viewport.scrollTop};
            viewport.setPointerCapture(event.pointerId);
            viewport.dataset.panning = 'true';
        });
        viewport.addEventListener('pointermove', event => {
            if (pan?.id !== event.pointerId) return;
            viewport.scrollLeft = pan.left + pan.x - event.clientX;
            viewport.scrollTop = pan.top + pan.y - event.clientY;
        });
        for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
            viewport.addEventListener(event, () => {
                pan = null;
                viewport.dataset.panning = 'false';
            });
        }
        if (host.ResizeObserver) new host.ResizeObserver(scheduleEdges).observe(surface);
        if (host.ResizeObserver) {
            new host.ResizeObserver(() => host.requestAnimationFrame(fitCanvasHeight)).observe(root);
            const observer = new host.ResizeObserver(() => {
                if (!inspector.hidden && inspectorPosition) positionInspector(inspectorPosition.x, inspectorPosition.y);
            });
            observer.observe(canvasBody);
            observer.observe(inspector);
        }
        host.addEventListener?.('resize', fitCanvasHeight);
        inspectorMove.addEventListener('pointerdown', event => {
            if (event.button !== 0 || event.target?.closest('button')) return;
            event.preventDefault();
            inspectorDrag = {id: event.pointerId, x: event.clientX - inspector.offsetLeft,
                y: event.clientY - inspector.offsetTop};
            inspectorMove.setPointerCapture?.(event.pointerId);
        });
        inspectorMove.addEventListener('pointermove', event => {
            if (inspectorDrag?.id !== event.pointerId) return;
            positionInspector(event.clientX - inspectorDrag.x, event.clientY - inspectorDrag.y);
        });
        for (const eventName of ['pointerup', 'pointercancel', 'lostpointercapture']) {
            inspectorMove.addEventListener(eventName, event => {
                if (inspectorDrag?.id === event.pointerId) inspectorDrag = null;
            });
        }
        inspectorMove.addEventListener('keydown', event => {
            const direction = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]}[event.key];
            if (!direction || event.target !== inspectorMove) return;
            event.preventDefault();
            positionInspector(inspector.offsetLeft + direction[0] * 12, inspector.offsetTop + direction[1] * 12);
        });
        find('inspector-close').addEventListener('click', () => closeInspector());
        root.addEventListener('keydown', event => {
            if (event.key === 'Escape' && !event.defaultPrevented && !inspector.hidden) {
                event.preventDefault();
                closeInspector();
            }
        });
        nameInput.addEventListener('input', () => {
            working.name = nameInput.value;
            markChanged();
        });
        find('back').addEventListener('click', () => {
            if (dirty && !host.confirm('放弃未保存的更改并返回流程列表？')) return;
            closeInspector(false);
            working = null;
            editor.hidden = true;
            if (pageState) pageState.hidden = true;
            library.hidden = false;
            message('');
            find('title').focus();
        });
        for (const action of ['save', 'publish', 'pause']) {
            find(action).addEventListener('click', () => submit(action));
        }
        find('simulation').addEventListener('click', () => showDetail('test'));
        find('interruptions').addEventListener('click', () => {
            if (find('interruptions-panel').hidden) {
                showDetail('interruptions');
            } else {
                find('interruptions-panel').hidden = true;
                find('interruptions').setAttribute('aria-expanded', 'false');
            }
        });
        find('interruption-event').addEventListener('change', updateTestInterruptionMinute);
        find('test-form').addEventListener('submit', event => {
            event.preventDefault();
            const payment = selectedTrigger()?.paymentExit ? find('paid-minute').value : undefined;
            const facts = find('test-facts').hidden ? undefined : readFacts();
            const interruptionEvent = find('test-interruption').hidden ? '' : find('interruption-event').value;
            const minute = find('interruption-minute').value;
            if (interruptionEvent && (!/^\d+$/.test(minute) || Number(minute) > 43200)) {
                message('请输入 0 到 43200 之间的整数分钟。', true);
                return;
            }
            const interruption = interruptionEvent ? {event: interruptionEvent, minute} : undefined;
            run(async () => {
                find('test-result').replaceChildren();
                renderSimulation(await request('', commandFields(shop, 'simulate', working, payment, facts, interruption), 'POST'));
                message('');
            });
        });
        find('history').addEventListener('click', () => {
            showDetail('history');
            loadHistory();
        });
        find('history-form').addEventListener('submit', event => {
            event.preventDefault();
            loadHistory();
        });
        find('preflight').addEventListener('click', () => {
            showDetail('preflight');
            run(async () => {
                const result = find('preflight-result');
                result.replaceChildren(element('p', 'autom-workflow-hint', '正在检查当前配置…'));
                try {
                    renderPreflight(await request('', commandFields(shop, 'preflight', working), 'POST'));
                    message('');
                } catch (error) {
                    result.replaceChildren(element('p', 'autom-workflow-hint',
                        (error.message || '无法完成发布检查。') + ' 请再次运行发布检查。'));
                }
            });
        });

        request('', new URLSearchParams({shop}), 'GET').then(result => {
            if (!result.enabled) return;
            canManage = Boolean(result.canManage);
            canPublish = Boolean(result.canPublish);
            branching = Boolean(result.branching);
            flexible = Boolean(result.flexibleFlows);
            preflightAvailable = Boolean(result.preflightAvailable);
            entryDiagnosticsAvailable = Boolean(result.entryDiagnosticsAvailable);
            interruptionsAvailable = Boolean(result.interruptionsAvailable);
            workflows = result.workflows || [];
            templates = result.templates || [];
            providers = result.providers || [];
            if (Array.isArray(result.triggerOptions) && result.triggerOptions.length) {
                triggerOptions = result.triggerOptions;
            }
            if (result.platform && result.platform !== 'UNCONNECTED') {
                interruptionRules = result.interruptionRules || {};
            }
            find('new').hidden = !canManage;
            find('presets').hidden = true;
            const hasCheckout = triggerOptions.some(option => option.id === checkoutTrigger.id);
            find('template-choice').hidden = !hasCheckout;
            for (const preset of presets) {
                const kind = preset.dataset.workflowPreset;
                preset.hidden = kind === 'blank' ? !flexible : !hasCheckout || (kind === 'order-count' && !branching);
            }
            find('blank-choice').hidden = !flexible;
            find('live-note').hidden = !canManage || canPublish;
            const source = find('source');
            source.hidden = !result.platformLabel || result.platform === 'UNCONNECTED';
            if (!source.hidden) source.textContent = '事件来源 · ' + result.platformLabel;
            updateList();
            if (legacy) legacy.hidden = true;
            panel.hidden = false;
            root.hidden = false;
        }).catch(() => {
            // The legacy page is usable while the new store capability is unavailable.
        });
    }

    if (typeof module === 'object' && module.exports) {
        module.exports = {createDraft, copyFlow, insertStep, removeStep, canInsertStep, pathContinues, priorEmails,
            commandFields, moveCard, formatTime, mount};
    }
    if (typeof window === 'object') mount(window);
}());
