(function () {
    'use strict';

    const labels = {
        DRAFT: '草稿', ACTIVE: '运行中', PAUSED: '已暂停', WAITING: '等待中',
        COMPLETED: '已完成', EXITED: '已退出', EXITED_PAID: '付款退出', PAID: '付款退出',
        FAILED: '执行失败', QUEUED: '已排队', ENQUEUED: '已排队', ACCEPTED: '渠道已接收',
        SENT: '已发送', DELIVERED: '已送达', SUPPRESSED: '已抑制', SKIPPED: '已跳过',
        CANCELLED: '已取消', OPENED: '已打开', CLICKED: '已点击', WAIT: '等待', EMAIL: '邮件',
        WAIT_COMPLETED: '等待结束', WOULD_SEND: '计划发送', TRIGGER: '开始结账', TRIGGER_MATCHED: '已入场',
        EXIT: '结束本次流程', END: '退出流程',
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
        PRODUCT_UNAVAILABLE: '邮件节点的商品不可用', PRODUCT_SLOT_LIMIT: '所选商品超过模板槽位',
        PRODUCT_TEMPLATE_UNSUPPORTED: '邮件模板不支持关联商品',
        COUPON_UNAVAILABLE: '邮件节点的优惠券已失效或不可用',
        COUPON_TEMPLATE_UNSUPPORTED: '邮件模板不支持优惠券',
        COUPON_LINK_UNAVAILABLE: '所选优惠券没有可用链接',
        TEMPLATE_INVALID: '邮件模板缺少必需链接', NOT_ELIGIBLE: '收件人不符合发送条件',
        CUSTOMER_NOT_FOUND: '找不到收件人', RECIPIENT_CHANGED: '收件人信息已变更',
        BRANCH_FACTS_UNAVAILABLE: '无法获取分支条件的数据', CUSTOMER_UNAVAILABLE: '客户已不可用',
        TIMEOUT: '达到最长运行时间', NODE_EXIT: '到达退出节点', INTERRUPTED: '命中提前退出条件'};
    const interruptionOptions = [
        {id: 'CHECKOUT_STARTED', name: '开始结账', description: '客户开始为关联购物车结账。',
            triggers: ['PRODUCT_ADDED_TO_CART']},
        {id: 'CART_ITEM_REMOVED', name: '移出触发商品', description: '客户从关联购物车移出触发流程的商品。',
            triggers: ['PRODUCT_ADDED_TO_CART']},
        {id: 'ORDER_CANCELLED', name: '关联订单取消', description: '与本次旅程关联的订单已取消。',
            triggers: ['CHECKOUT_STARTED', 'ORDER_CREATED']},
        {id: 'CART_ITEM_ADDED', name: '关联购物车再次加购', description: '入场后往同一购物车添加商品。'},
        {id: 'ORDER_CREATED', name: '关联订单已下单', description: '关联购物车或结账已创建订单。'},
        {id: 'ORDER_PAID', name: '关联订单已付款', description: '关联购物车或订单已完成付款。'},
        {id: 'ELAPSED', name: '进入流程已满指定时长'}
    ];
    const ruleGroups = [
        ['客户', [
            {id: 'TAG', name: '客户标签', kind: 'tags'},
            {id: 'CUSTOMER_AGE_DAYS', name: '注册距今天数', kind: 'days'},
            {id: 'EMAIL_CONSENT', name: '邮件订阅状态', kind: 'consent'}
        ]],
        ['活跃', [
            {id: 'LAST_ACTIVITY_DAYS', name: '距上次站内活跃天数', kind: 'days'},
            {id: 'LAST_VIEW_DAYS', name: '距上次浏览天数', kind: 'days'},
            {id: 'LAST_CART_DAYS', name: '距上次加购天数', kind: 'days'}
        ]],
        ['订单', [
            {id: 'ORDER_COUNT', name: '历史下单次数', kind: 'count'},
            {id: 'LAST_ORDER_DAYS', name: '距上次下单天数', kind: 'days'},
            {id: 'LAST_ORDER_AMOUNT', name: '最近一笔有效订单金额', kind: 'money'},
            {id: 'TOTAL_SPENT', name: '累计消费', kind: 'money'}
        ]],
        ['邮件', [
            {id: 'LAST_MARKETING_SENT_DAYS', name: '距上次营销邮件发送天数', kind: 'days'},
            {id: 'LAST_EMAIL_DELIVERED_DAYS', name: '距上次邮件送达天数', kind: 'days'},
            {id: 'LAST_EMAIL_CLICKED_DAYS', name: '距上次邮件点击天数', kind: 'days'},
            {id: 'EMAIL_OPENED', name: '已打开前序邮件', kind: 'previous-email'},
            {id: 'EMAIL_CLICKED', name: '已点击前序邮件', kind: 'previous-email'}
        ]]
    ];
    const ruleFields = Object.fromEntries(ruleGroups.flatMap(([, fields]) => fields.map(field => [field.id, field])));
    const legacyRuleFields = ['ORDER_COUNT', 'TAG', 'EMAIL_OPENED', 'EMAIL_CLICKED'];
    const consentLabels = {
        SUBSCRIBED: '已订阅', NOT_SUBSCRIBED: '未订阅', UNSUBSCRIBED: '已退订',
        PENDING: '待确认', INVALID: '无效', UNKNOWN: '未知'
    };
    const simulationDateLabels = {
        CUSTOMER_AGE_DAYS: '客户注册时间',
        LAST_ACTIVITY_DAYS: '最近一次站内活跃',
        LAST_VIEW_DAYS: '最近一次浏览',
        LAST_CART_DAYS: '最近一次加购',
        LAST_ORDER_DAYS: '最近一次下单',
        LAST_MARKETING_SENT_DAYS: '最近一次发送营销邮件',
        LAST_EMAIL_DELIVERED_DAYS: '最近一次邮件送达',
        LAST_EMAIL_CLICKED_DAYS: '最近一次邮件点击'
    };
    const simulationDateOptions = [
        {id: '0', name: '今天'}, {id: '1', name: '昨天'}, {id: '7', name: '7 天前'},
        {id: '30', name: '30 天前'}, {id: '90', name: '90 天前'}, {id: 'CUSTOM', name: '自定义天数'}
    ];
    const simulationUnavailable = {id: 'UNAVAILABLE', name: '暂时取不到数据'};
    const maxRuleTags = 20;
    const defaultTimeoutMinutes = 60;
    const checkLabels = {PASS: '通过', WARN: '提醒', FAIL: '未通过'};
    const ruleOperators = {EQ: '等于', NE: '不等于', GT: '大于', GTE: '大于或等于', LT: '小于', LTE: '小于或等于'};
    const nodeIcons = {TRIGGER: 'fa-bolt', WAIT: 'fa-clock-o', EMAIL: 'fa-envelope-o', BRANCH: 'fa-code-fork',
        CONTINUE: 'fa-arrow-down', ADD_TAG: 'fa-tag', AB: 'fa-random', END: 'fa-stop-circle-o', EXIT: 'fa-stop-circle-o'};
    const insertionGroups = [
        {label: '消息与等待', types: ['WAIT', 'EMAIL']},
        {label: '流程动作', types: ['BRANCH', 'AB', 'ADD_TAG', 'EXIT']}
    ];
    const checkoutTrigger = {
        id: 'CHECKOUT_STARTED', name: '客户开始结账', description: '客户开始结账时触发。', paymentExit: true
    };
    const dateFormat = new Intl.DateTimeFormat('zh-CN', {
        dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Shanghai'
    });
    const historyDateFormat = new Intl.DateTimeFormat('zh-CN', {
        dateStyle: 'short', timeStyle: 'medium', timeZone: 'Asia/Shanghai', hourCycle: 'h23'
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
            return {id, type, branch: {...branch, yes: [], no: []}};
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

    function insertionTypes(branching, flexible) {
        return ['WAIT', 'EMAIL', ...(branching ? ['BRANCH', 'AB', 'ADD_TAG'] : []),
            ...(flexible ? ['EXIT'] : [])];
    }

    function canInsertStep(root, target, type, branching, flexible) {
        if (!target || !insertionTypes(branching, flexible).includes(type)) return false;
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
        if (graph.length + 1 > (flexible || branchingPlan ? 36 : 12)) return false;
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
            copy.exit ||= {onPaid: copy.trigger.event === checkoutTrigger.id};
            copy.exit.timeoutMinutes ??= defaultTimeoutMinutes;
        }
        return copy;
    }

    function edgeBox(left, top, right, bottom) {
        return {left, top, right, bottom, x: (left + right) / 2, y: (top + bottom) / 2};
    }

    function edgeMarker(start, end, badge) {
        const verticalGap = Math.max(end.top - start.bottom, start.top - end.bottom);
        const horizontalGap = Math.max(end.left - start.right, start.left - end.right);
        if (verticalGap >= badge.bottom - badge.top + 12) {
            return {x: end.x, y: start.y < end.y ? (start.bottom + end.top) / 2 : (start.top + end.bottom) / 2};
        }
        if (horizontalGap >= badge.right - badge.left + 12) {
            return {x: start.x < end.x ? (start.right + end.left) / 2 : (start.left + end.right) / 2, y: end.y};
        }
        const clearance = (badge.right - badge.left) / 2 + 12;
        const x = badge.x < end.x ? Math.min(start.left, end.left) - clearance : Math.max(start.right, end.right) + clearance;
        return {x, y: end.y};
    }

    function edgePath(start, end) {
        if (end.top < start.bottom && start.top < end.bottom
            && (end.left >= start.right || start.left >= end.right)) {
            const rightward = start.x < end.x;
            const x1 = rightward ? start.right : start.left;
            const x2 = rightward ? end.left : end.right;
            const x = (x1 + x2) / 2;
            return {path: `M ${x1} ${start.y} H ${x} V ${end.y} H ${x2}`, x, y: (start.y + end.y) / 2};
        }
        const downward = start.y <= end.y;
        const y1 = downward ? start.bottom : start.top;
        const y2 = downward ? end.top : end.bottom;
        const y = (y1 + y2) / 2;
        return {path: `M ${start.x} ${y1} V ${y} H ${end.x} V ${y2}`, x: (start.x + end.x) / 2, y};
    }

    const maxCardDownOffset = 4000;

    function moveCard(layout, id, x, y) {
        const coordinate = value => Math.max(-1000, Math.min(1000, Math.round(value)));
        const offset = {x: coordinate(x), y: Math.max(-1000, Math.min(maxCardDownOffset, Math.round(y)))};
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
        if (action === 'simulate' && Array.isArray(interruption) && interruption.length) {
            fields.set('interruptionEvents', JSON.stringify(interruption));
        } else if (action === 'simulate' && interruption && !Array.isArray(interruption)) {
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

    function formatTime(value, formatter = dateFormat) {
        if (value == null || value === '') return '—';
        let normalized = value;
        if (typeof value === 'number' || /^\d+(\.\d+)?$/.test(value)) {
            normalized = Number(value);
            if (Math.abs(normalized) < 1000000000000) normalized *= 1000;
        }
        const date = new Date(normalized);
        return Number.isNaN(date.getTime()) ? String(value) : formatter.format(date);
    }

    function mount(host) {
        const document = host.document;
        const root = document.querySelector('[data-workflow-root]');
        const styles = document.querySelector('link[data-workflow-styles]');
        if (!root || !styles) return;
        const find = name => root.querySelector('[data-workflow-' + name + ']');
        const legacy = document.querySelector('[data-workflow-legacy]');
        const panel = find('panel');
        const library = find('library');
        const editor = find('editor');
        const nameInput = find('name');
        const pageHeading = find('page-heading');
        const pageState = find('state');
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
            'preflight', 'run-history'];
        const presets = root.querySelectorAll('[data-workflow-preset]');
        const tools = root.querySelectorAll('[data-workflow-tool]');
        let workflows = [];
        let flowPage = null;
        let emailPage = null;
        let emailFilters = new URLSearchParams();
        let canExportEmails = false;
        let listRequest = 0;
        let mailRequest = 0;
        let trackingOnly = false;
        let templates = [];
        let providers = [];
        const productLabels = new Map();
        const discountLabels = new Map();
        let triggerOptions = [checkoutTrigger];
        let canManage = false;
        let canPublish = false;
        let branching = false;
        let flexible = false;
        let preflightAvailable = false;
        let interruptionsAvailable = false;
        let earlyExitAvailable = false;
        const testEventMinutes = new Map();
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
        let branchMarkers = [];
        let zoom = 1;
        let pan = null;
        let drawing = false;
        let inspectorPosition = null;
        let inspectorDrag = null;
        let matchGroupId = 0;
        let conditionPanelId = 0;
        let expandedConditions = new WeakSet();
        let extendedRuleConditions = false;
        let simulationObservationInputs = new Map();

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

        function request(suffix, fields, method) {
            return requestJson(api + suffix, fields, method);
        }

        async function requestJson(url, fields, method) {
            const isPost = method === 'POST';
            const response = await host.fetch(url + (isPost ? '' : '?' + fields), {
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
                list.append(emptyTableRow('暂无流程。', 6));
            }
            for (const workflow of workflows) {
                const row = element('tr');
                const status = element('td');
                status.append(element('span', 'autom-workflow-status', statusLabel(workflow.status)));
                const actions = element('td', 'autom-workflow-row-actions');
                actions.append(button('', '编辑', () => openListedFlow(workflow, false)),
                    button('', '状态跟踪', () => openListedFlow(workflow, true)));
                row.append(element('th', '', workflow.name), status,
                    element('td', '', workflow.createdAt == null ? '未记录' : formatTime(workflow.createdAt)),
                    element('td', 'autom-workflow-number', workflow.inJourney ?? '—'),
                    element('td', 'autom-workflow-number', workflow.queuedEmails ?? '—'), actions);
                row.children[0].setAttribute('scope', 'row');
                list.append(row);
            }
            renderPager('list', flowPage);
        }

        function emptyTableRow(text, columns) {
            const row = element('tr');
            const cell = element('td', 'autom-workflow-empty', text);
            cell.colSpan = columns;
            row.append(cell);
            return row;
        }

        function renderPager(kind, data, loading = false) {
            const pager = find(kind + '-pager');
            pager.hidden = !data || data.total === 0;
            if (pager.hidden) return;
            const pages = Math.max(1, Math.ceil(data.total / data.pageSize));
            find(kind + '-page-label').textContent = '共 ' + data.total + ' 条 · 第 ' + data.page + ' / ' + pages + ' 页';
            const previous = find(kind + '-prev');
            const next = find(kind + '-next');
            previous.disabled = loading || data.page <= 1;
            next.disabled = loading || data.page >= pages;
            previous.hidden = data.page <= 1;
            next.hidden = data.page >= pages;
            const size = find(kind + '-size');
            size.disabled = loading;
            if (!loading) size.value = String(data.pageSize);
        }

        async function loadFlowPage(page, size = flowPage.pageSize) {
            const current = ++listRequest;
            renderPager('list', flowPage, true);
            try {
                const result = await request('/flows', new URLSearchParams({shop, page, size}), 'GET');
                if (current !== listRequest || library.hidden) return;
                flowPage = result;
                workflows = result.items;
                updateList();
            } catch (error) {
                if (current === listRequest) {
                    message(error.message || '无法读取流程列表。', true);
                    renderPager('list', flowPage);
                }
            }
        }

        async function openListedFlow(item, tracking) {
            const current = ++listRequest;
            try {
                let flow = item;
                if (!item.steps) {
                    const result = await request('/flow', new URLSearchParams({shop, id: item.id}), 'GET');
                    if (current !== listRequest || library.hidden) return;
                    flow = result.workflow;
                    for (const [id, name] of Object.entries(result.productLabels || {})) productLabels.set(id, name);
                    for (const [id, name] of Object.entries(result.discountLabels || {})) discountLabels.set(id, name);
                }
                openEditor(flow, tracking);
                if (tracking) openHistory();
            } catch (error) {
                if (current === listRequest) {
                    message(error.message || '无法打开流程。', true);
                    renderPager('list', flowPage);
                }
            }
        }

        function openEditor(flow, tracking = false) {
            trackingOnly = tracking;
            editor.dataset.tracking = String(tracking);
            ++mailRequest;
            emailPage = null;
            emailFilters = new URLSearchParams();
            for (const field of ['recipient', 'from', 'to']) find('email-' + field).value = '';
            find('email-export').hidden = true;
            find('email-list').replaceChildren();
            renderPager('email', null);
            working = copyFlow(flow, branching || flexible || triggerOptions.length > 1);
            expandedConditions = new WeakSet(flow.id ? [] : [
                ...(working.trigger?.conditions || []),
                ...flatSteps(working.steps).flatMap(step => step.branch?.conditions || [])
            ]);
            selected = triggerNode.id;
            inspector.hidden = true;
            simulationObservationInputs.clear();
            find('test-observations').replaceChildren();
            inspectorPosition = null;
            inspector.style.left = '';
            inspector.style.top = '';
            inspector.style.right = '';
            activeInsertion = null;
            simulated = new Map();
            showSimulationNotice();
            dirty = !flow.id;
            message('');
            find('test-panel').hidden = true;
            find('history-panel').hidden = true;
            find('preflight-panel').hidden = true;
            find('preflight-result').replaceChildren();
            find('history-form').hidden = !preflightAvailable;
            find('history-journey').value = '';
            find('history-status').value = '';
            find('history-from').value = '';
            find('history-to').value = '';
            find('paid-minute').value = '';
            testEventMinutes.clear();
            find('test-orders').value = '0';
            find('test-tags').value = '';
            find('test-ab-variant').value = '';
            find('test-interactions').replaceChildren();
            find('test-extra-interactions').replaceChildren();
            find('test-extra').open = false;
            library.hidden = true;
            pageHeading.hidden = false;
            editor.hidden = false;
            updateEditor();
            fitCanvasHeight();
            resetViewport();
            (tracking ? find('tracking-name') : nameInput.disabled ? find('back') : nameInput).focus();
        }

        function updateEditor() {
            nameInput.value = working.name;
            nameInput.hidden = trackingOnly;
            const name = find('tracking-name');
            name.hidden = !trackingOnly;
            name.textContent = working.name;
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
            const version = find('version');
            version.hidden = trackingOnly;
            version.textContent = published
                ? '草稿版本 ' + working.revision + ' · 已发布版本 ' + working.publishedRevision + (dirty ? ' · 有未保存的更改' : '')
                : (dirty ? '有未保存的更改' : '尚未发布');
            nameInput.disabled = !canManage || busy;
            nameInput.readOnly = trackingOnly;
            for (const control of controls) find(control).disabled = busy;
            const editable = canEditGraph();
            find('save').hidden = find('simulation').hidden = !editable;
            find('publish').hidden = !canPublish;
            find('preflight').hidden = !preflightAvailable || !canManage;
            find('pause').hidden = !canManage || working.status !== 'ACTIVE';
            find('history').hidden = !working.id;
            find('test-payment').hidden = !selectedTrigger()?.paymentExit;
            find('history').textContent = preflightAvailable ? '运行排查' : '运行记录';
            find('history-panel').setAttribute('aria-label', find('history').textContent);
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
                showSimulationNotice();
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
            if (trackingOnly) return;
            expandCanvas(working.layout);
            nodeList.replaceChildren();
            connectors = [];
            edges = [];
            anchors = new Map();
            branchMarkers = [];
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
                const incomplete = !count || step.branch.conditions.some(rule => !String(rule.value ?? '').trim()
                        || (rule.field.startsWith('EMAIL_') && !rule.emailStepId));
                details.BRANCH = count ? (step.branch.match === 'ANY' ? '满足任一条件' : '满足全部条件') + ' · ' + count + ' 条'
                    : '请配置条件';
                action.dataset.incomplete = String(incomplete);
            }
            if (step.type === 'AB') {
                const percentA = step.branch.percentA ?? 50;
                details.AB = 'A ' + percentA + '% · B ' + (100 - percentA) + '%';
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
            const markers = [];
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
                const first = step.branch[name][0]?.id;
                const badge = element('span', 'autom-workflow-route-label',
                    first ? caption : caption + ' · 直接汇入主线');
                anchors.set(laneKey, badge);
                markers.push({id: laneKey, first});
                edges.push({from: step.id, to: laneKey});
                lane.append(badge, renderConnector(step.branch[name], 0, true, laneKey, first || join));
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
            branchMarkers.push({source: step.id, routes, lanes: markers, join});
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
            if (allow && insertionTypes(branching, flexible).some(type => canInsert(target, type))) addInsertion(connector, target);
            return connector;
        }

        function applyOffset(card, offset) {
            if (!card.style) return;
            card.style.translate = offset ? offset.x + 'px ' + offset.y + 'px' : '';
        }

        function expandCanvas(layout) {
            const extra = Math.max(0, ...Object.values(layout || {}).map(offset => offset.y));
            surface.style.setProperty?.('--flow-extra-bottom', extra + 'px');
        }

        function offsetBounds(card, start) {
            const box = card.getBoundingClientRect();
            const bounds = surface.getBoundingClientRect();
            const left = start.x + (bounds.left - box.left) / zoom + 8;
            const right = start.x + (bounds.right - box.right) / zoom - 8;
            const top = start.y + (bounds.top - box.top) / zoom + 8;
            return (x, y) => [Math.min(right, Math.max(left, x)), Math.max(top, y)];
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
                const startScrollTop = viewport.scrollTop || 0;
                let next = working.layout;
                let pointerX = startX;
                let pointerY = startY;
                let scrollFrame;
                const update = () => {
                    const scrollDelta = (viewport.scrollTop || 0) - startScrollTop;
                    const [x, y] = constrain(start.x + (pointerX - startX) / zoom,
                        start.y + (pointerY - startY + scrollDelta) / zoom);
                    next = moveCard(working.layout, step.id, x, y);
                    applyOffset(card, next[step.id]);
                    expandCanvas(next);
                    scheduleEdges();
                };
                const scrollDown = () => {
                    scrollFrame = undefined;
                    const bottom = viewport.getBoundingClientRect?.().bottom;
                    const speed = Math.min(20, Math.ceil((pointerY - bottom + 42) / 3));
                    if (handle.dataset.dragging !== 'true' || !(speed > 0) || next[step.id]?.y >= maxCardDownOffset) return;
                    const previous = viewport.scrollTop;
                    viewport.scrollTop += speed;
                    if (viewport.scrollTop === previous) return;
                    update();
                    scrollFrame = host.requestAnimationFrame(scrollDown);
                };
                const move = pointer => {
                    pointerX = pointer.clientX;
                    pointerY = pointer.clientY;
                    update();
                    if (scrollFrame == null && host.requestAnimationFrame) scrollFrame = host.requestAnimationFrame(scrollDown);
                };
                const end = pointer => {
                    handle.removeEventListener('pointermove', move);
                    handle.removeEventListener('pointerup', end);
                    handle.removeEventListener('pointercancel', end);
                    handle.dataset.dragging = 'false';
                    if (scrollFrame != null) host.cancelAnimationFrame?.(scrollFrame);
                    if (pointer.type === 'pointercancel') {
                        applyOffset(card, working.layout[step.id]);
                        expandCanvas(working.layout);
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
                expandCanvas(working.layout);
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
            const measure = element => {
                const box = element.getBoundingClientRect();
                return edgeBox((box.left - bounds.left) / zoom, (box.top - bounds.top) / zoom,
                    (box.right - bounds.left) / zoom, (box.bottom - bounds.top) / zoom);
            };
            const markerIds = branchMarkers.flatMap(({lanes, join}) => [
                ...lanes.map(lane => lane.id), ...(join == null ? [] : [join])
            ]);
            for (const id of markerIds) applyOffset(anchors.get(id));
            const boxes = new Map(Array.from(anchors, ([id, anchor]) => [id, measure(anchor)]));
            const markerPositions = new Map();
            const placeMarker = (id, position) => {
                const box = boxes.get(id);
                const width = box.right - box.left;
                const height = box.bottom - box.top;
                const left = Math.max(0, Math.min(bounds.width / zoom - width, position.x - width / 2));
                const top = Math.max(0, Math.min(bounds.height / zoom - height, position.y - height / 2));
                markerPositions.set(id, {x: left - box.left, y: top - box.top});
                boxes.set(id, edgeBox(left, top, left + width, top + height));
            };
            const mergeEdges = new Map(branchMarkers.filter(branch => branch.join != null)
                .map(branch => [branch.join, {incoming: [], outgoing: null}]));
            for (const {from, to} of edges) {
                mergeEdges.get(to)?.incoming.push(from);
                const merge = mergeEdges.get(from);
                if (merge) merge.outgoing = to;
            }
            for (const {source, routes, lanes} of branchMarkers) {
                const split = boxes.get(source);
                const laneCenter = measure(routes).x;
                for (const {id, first} of lanes) {
                    const badge = boxes.get(id);
                    const next = boxes.get(first);
                    placeMarker(id, next ? edgeMarker(split, next, badge) : {
                        x: split.x + badge.x - laneCenter,
                        y: split.bottom + (badge.bottom - badge.top) / 2 + 14
                    });
                }
            }
            // Nested merges are rendered before the parent merge that receives their paths.
            for (const [join, {incoming, outgoing}] of mergeEdges) {
                const tails = incoming.map(id => boxes.get(id));
                const next = boxes.get(outgoing);
                if (!tails.length || !next) continue;
                const span = edgeBox(Math.min(...tails.map(box => box.left)), Math.min(...tails.map(box => box.top)),
                    Math.max(...tails.map(box => box.right)), Math.max(...tails.map(box => box.bottom)));
                placeMarker(join, edgeMarker(span, next, boxes.get(join)));
            }
            for (const [id, position] of markerPositions) applyOffset(anchors.get(id), position);
            edgeLayer.replaceChildren();
            surface.dataset.edges = 'true';
            for (const {from, to, connector} of edges) {
                const start = boxes.get(from);
                const end = boxes.get(to);
                if (!start || !end) continue;
                const line = edgePath(start, end);
                const path = document.createElementNS(ns, 'path');
                path.setAttribute('d', line.path);
                edgeLayer.append(path);
                if (connector) {
                    const box = measure(connector);
                    connector.style.setProperty('--flow-edge-x', (line.x - box.x) + 'px');
                    connector.style.setProperty('--flow-edge-y', (line.y - box.y) + 'px');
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
            const allowedTypes = insertionTypes(branching, flexible);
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
                renderTagAction(step);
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
            if (step.type === 'WAIT') {
                const input = element('input');
                input.type = 'number';
                input.min = '1';
                input.max = '43200';
                input.step = '1';
                input.value = step.minutes;
                input.disabled = !canEditGraph() || busy;
                input.addEventListener('change', () => {
                    if (!input.value || !input.checkValidity()) {
                        input.value = step.minutes;
                        message('等待时长请输入 1 至 43200 之间的整数分钟。', true);
                        return;
                    }
                    step.minutes = Number(input.value);
                    markChanged();
                    message('');
                    renderNodes(false);
                });
                labeledControl(settings, '等待时长（分钟）', input);
            } else {
                renderEmailTemplatePicker(step);
                renderTemplateParameters(step);
                const template = selectableTemplates().find(item => item.id === step.templateId);
                if (template?.productSlotCount > 0) renderTemplateAssetPicker(step, template, 'products');
                if (template?.supportsCoupon) renderTemplateAssetPicker(step, template, 'discounts');
            }
            addRemoveControl(step);
        }

        function renderEmailTemplatePicker(step) {
            const templates = selectableTemplates();
            const current = templates.find(item => item.id === step.templateId);
            const selectedName = current?.name || (step.templateId ? '当前模板不可用' : '请选择邮件模板');
            const editable = canEditGraph() && !busy;
            const picker = element('details', 'autom-workflow-template-picker');
            const summary = element('summary');
            summary.setAttribute('data-workflow-email-template', '');
            summary.setAttribute('aria-label', '邮件模板，' + selectedName);
            const arrow = element('i', 'fa fa-angle-down');
            arrow.setAttribute('aria-hidden', 'true');
            summary.append(element('span', '', selectedName), arrow);
            if (!editable) {
                summary.setAttribute('aria-disabled', 'true');
                summary.addEventListener('click', event => event.preventDefault());
            }

            const panel = element('div', 'autom-workflow-template-panel');
            const search = element('input');
            search.type = 'search';
            search.placeholder = '搜索邮件模板';
            search.setAttribute('aria-label', '搜索邮件模板');
            const options = element('div', 'autom-workflow-template-options');
            const status = element('p', 'autom-workflow-hint');
            status.setAttribute('role', 'status');
            panel.append(search, status, options);

            function selectTemplate(id) {
                if (!canEditGraph() || busy) return;
                if (id === step.templateId) {
                    picker.open = false;
                    summary.focus();
                    return;
                }
                step.templateId = id;
                const next = templates.find(item => item.id === id);
                if (next?.productSlotCount > 0) {
                    step.productSourceIds = (step.productSourceIds || []).slice(0, next.productSlotCount);
                } else delete step.productSourceIds;
                if (next?.supportsCoupon) step.discountSourceId ??= '';
                else delete step.discountSourceId;
                const accepted = new Set(templateParameters(step).map(parameter => parameter.name));
                step.parameters = Object.fromEntries(Object.entries(step.parameters || {})
                    .filter(([name]) => accepted.has(name)));
                markChanged();
                message('');
                renderNodes();
                find('email-template')?.focus();
            }

            function renderOptions() {
                const query = (search.value || '').trim().toLocaleLowerCase();
                const matches = templates.filter(item => !query || item.name.toLocaleLowerCase().includes(query));
                options.replaceChildren();
                status.textContent = matches.length ? '' : query ? '没有匹配的邮件模板' : '没有可用的邮件模板';
                if (!query && step.templateId && editable) {
                    options.append(button('autom-workflow-template-option', '清除选择', () => selectTemplate('')));
                }
                for (const item of matches) {
                    const option = button('autom-workflow-template-option', item.name, () => selectTemplate(item.id));
                    option.dataset.templateId = item.id;
                    option.setAttribute('aria-pressed', String(item.id === step.templateId));
                    option.disabled = !editable;
                    options.append(option);
                }
            }

            search.addEventListener('input', renderOptions);
            picker.addEventListener('toggle', () => {
                if (!picker.open || !editable) return;
                search.value = '';
                renderOptions();
                search.focus();
            });
            picker.addEventListener('keydown', event => {
                if (event.key !== 'Escape' || !picker.open) return;
                event.preventDefault();
                picker.open = false;
                summary.focus();
            });
            picker.append(summary, panel);
            settings.append(element('p', 'autom-workflow-template-label', '邮件模板'), picker);
        }

        function renderTemplateAssetPicker(step, template, kind) {
            const products = kind === 'products';
            const title = products ? '关联商品' : '优惠券';
            const labels = products ? productLabels : discountLabels;
            const url = products ? root.dataset.productOptionsUrl : root.dataset.discountOptionsUrl;
            const max = template.productSlotCount;
            const editable = canEditGraph() && !busy;
            const selection = () => products ? step.productSourceIds || []
                : step.discountSourceId ? [step.discountSourceId] : [];
            const displayName = id => labels.get(id) || id;

            const picker = element('details', 'autom-workflow-template-picker autom-workflow-asset-picker');
            picker.dataset.assetPicker = kind;
            const summary = element('summary');
            const summaryText = element('span');
            const arrow = element('i', 'fa fa-angle-down');
            arrow.setAttribute('aria-hidden', 'true');
            summary.append(summaryText, arrow);
            const panel = element('div', 'autom-workflow-template-panel');
            const search = element('input');
            search.type = 'search';
            search.maxLength = 120;
            search.placeholder = products ? '搜索本店商品' : '搜索券名或优惠码';
            search.setAttribute('aria-label', search.placeholder);
            const status = element('p', 'autom-workflow-hint');
            status.setAttribute('role', 'status');
            const options = element('div', 'autom-workflow-template-options');
            const list = {matches: [], revision: 0, timer: null};
            const limit = products ? element('p', 'autom-workflow-asset-limit') : null;
            const sourceTemplate = products && root.querySelector('template[data-storefront-template]');
            const storeSource = sourceTemplate?.content?.querySelector('select')?.cloneNode(true);
            if (storeSource) {
                panel.append(storeSource);
                storeSource.addEventListener('change', () => {
                    host.clearTimeout(list.timer);
                    load(++list.revision);
                });
            }
            panel.append(search, status, options);
            if (limit) panel.append(limit);
            picker.append(summary, panel);

            function renderOptions() {
                const selected = selection();
                let value = selected.map(displayName).join('、');
                if (products && selected.length) value = '（' + selected.length + '）' + value;
                if (!value && products) value = template.defaultProductSourceId
                    ? '模板默认商品 · ' + displayName(template.defaultProductSourceId) : '选择商品';
                if (!value) value = step.discountSourceId == null ? '选择优惠券' : '不使用优惠券';
                summaryText.textContent = value;
                summary.title = value;
                summary.setAttribute('aria-label', title + '，' + value);
                if (limit) limit.textContent = '已选 ' + selected.length + ' / ' + max;
                options.replaceChildren();
                if (!products && editable) {
                    const clear = button('autom-workflow-template-option', '不使用优惠券', () => choose(''));
                    clear.setAttribute('aria-pressed', String(step.discountSourceId === ''));
                    options.append(clear);
                }
                for (const id of new Set([...selected, ...list.matches])) {
                    const index = selected.indexOf(id);
                    const option = button('autom-workflow-template-option autom-workflow-asset-option', '', () => choose(id));
                    if (products) {
                        const icon = element('i', index >= 0 ? 'fa fa-check-square-o' : 'fa fa-square-o');
                        icon.setAttribute('aria-hidden', 'true');
                        option.append(icon);
                    }
                    option.append(element('span', '', products && index >= 0
                        ? '槽位 ' + (index + 1) + ' · ' + displayName(id) : displayName(id)));
                    option.dataset.assetId = id;
                    option.setAttribute('aria-pressed', String(index >= 0));
                    option.disabled = !editable || (products && index < 0 && selected.length >= max);
                    options.append(option);
                }
            }

            function choose(id) {
                if (!canEditGraph() || busy) return;
                if (products) {
                    const selected = selection();
                    if (selected.includes(id)) step.productSourceIds = selected.filter(item => item !== id);
                    else if (selected.length < max) step.productSourceIds = [...selected, id];
                    else return;
                } else {
                    if (step.discountSourceId !== id) {
                        step.discountSourceId = id;
                        markChanged();
                    }
                    renderOptions();
                    picker.open = false;
                    summary.focus();
                    return;
                }
                markChanged();
                renderOptions();
                const active = Array.from(options.children).find(item => item.dataset.assetId === id);
                (active || search).focus({preventScroll: true});
            }

            async function load(revision) {
                const query = (search.value || '').trim();
                const params = new URLSearchParams({shop});
                if (query) params.set('q', query);
                if (storeSource && storeSource.value) params.set('storeSource',storeSource.value);
                list.matches = [];
                status.textContent = '正在搜索…';
                renderOptions();
                try {
                    const response = await host.fetch(url + '?' + params, {
                        method: 'GET', credentials: 'same-origin', headers: {Accept: 'application/json'}
                    });
                    const items = await response.json();
                    if (!response.ok || response.redirected || !Array.isArray(items)) throw new Error();
                    if (revision !== list.revision || picker.isConnected === false) return;
                    list.matches = items.filter(item => typeof item?.sourceId === 'string' && item.sourceId).map(item => {
                        labels.set(item.sourceId, [item.title, products && item.originLabel, !products && item.code].filter(Boolean).join(' · ') || item.sourceId);
                        return item.sourceId;
                    });
                    status.textContent = list.matches.length ? '' : (products ? '没有匹配的商品' : '没有匹配的有效优惠券');
                    renderOptions();
                } catch {
                    if (revision === list.revision) status.textContent = '加载失败，请重新搜索。';
                }
            }

            search.addEventListener('input', () => {
                host.clearTimeout(list.timer);
                const revision = ++list.revision;
                list.timer = host.setTimeout(() => load(revision), 180);
            });
            picker.addEventListener('toggle', () => {
                host.clearTimeout(list.timer);
                const revision = ++list.revision;
                if (!picker.open) return;
                search.value = '';
                load(revision);
                search.focus();
            });
            picker.addEventListener('keydown', event => {
                if (event.key !== 'Escape' || !picker.open) return;
                event.preventDefault();
                picker.open = false;
                summary.focus();
            });
            renderOptions();
            settings.append(element('p', 'autom-workflow-template-label', title), picker);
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
            renderConditions(working.trigger, availableRuleFields(false), [], '', '进入条件');
        }

        function renderExitSettings() {
            const hint = element('p', 'autom-workflow-hint', '所有步骤执行完毕后自动结束流程。');
            hint.append(element('br'), element('span', '', '提前退出条件在流程运行期间一直生效。'));
            settings.append(hint);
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
            timeout.placeholder = '默认 60 分钟';
            timeout.value = working.exit.timeoutMinutes;
            timeout.disabled = !canEditGraph() || busy;
            timeout.addEventListener('change', () => {
                if (timeout.value && !timeout.checkValidity()) {
                    timeout.value = working.exit.timeoutMinutes;
                    message('退出时限请输入 1 至 43200 之间的整数分钟。', true);
                    return;
                }
                working.exit.timeoutMinutes = timeout.value === '' ? defaultTimeoutMinutes : Number(timeout.value);
                timeout.value = working.exit.timeoutMinutes;
                markChanged();
                message('');
            });
            labeledControl(settings, '最长运行时间（从入场起算，分钟）', timeout);
            renderEarlyExit();
        }

        function renderBranchSettings(step) {
            const prior = priorEmails(working.steps, step.id) || [];
            renderConditions(step.branch, availableRuleFields(true), prior,
                '条件成立时走「是」路，其余走「否」路。空路径直接汇入主线，其他路径执行完后汇合。', '分支条件');
        }

        function renderAbSettings(step) {
            const percentA = step.branch.percentA ?? 50;
            const ratio = element('input', 'autom-workflow-ratio-slider');
            ratio.type = 'range';
            ratio.min = '1';
            ratio.max = '100';
            ratio.step = '1';
            ratio.value = Math.max(1, percentA);
            ratio.disabled = !canEditGraph() || busy;
            const summary = element('p', 'autom-workflow-ratio-value');
            const showRatio = value => {
                const text = 'A 路 ' + value + '%，B 路 ' + (100 - value) + '%';
                ratio.setAttribute('aria-valuetext', text);
                summary.textContent = value === 0 ? text + '。拖动后可设置 1%–100%。' : text;
            };
            const applyRatio = () => {
                const value = Number(ratio.value);
                if (ratio.disabled || value === step.branch.percentA) return;
                step.branch.percentA = value;
                showRatio(value);
                markChanged();
                renderNodes(false);
            };
            showRatio(percentA);
            ratio.addEventListener('input', applyRatio);
            ratio.addEventListener('pointerup', () => {
                if (step.branch.percentA === 0) applyRatio();
            });
            labeledControl(settings, 'A 路占比', ratio);
            settings.append(summary);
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

        function availableRuleFields(includePreviousEmails) {
            const fields = extendedRuleConditions ? Object.keys(ruleFields) : legacyRuleFields;
            return fields.filter(id => includePreviousEmails || ruleFields[id].kind !== 'previous-email');
        }

        function selectRuleField(fields, current) {
            const field = element('select');
            if (!extendedRuleConditions) {
                selectOptions(field, fields.map(id => ruleFields[id]), current, '选择条件字段');
                field.remove?.(0);
                return field;
            }
            for (const [label, items] of ruleGroups) {
                const available = items.filter(item => fields.includes(item.id));
                if (!available.length) continue;
                const group = element('optgroup');
                group.label = label;
                for (const item of available) {
                    const option = element('option', '', item.name);
                    option.value = item.id;
                    group.append(option);
                }
                field.append(group);
            }
            field.value = current;
            return field;
        }

        function conditionValueInput(kind, value, placeholder) {
            if (kind === 'consent') {
                const select = element('select');
                selectOptions(select, Object.entries(consentLabels).map(([id, name]) => ({id, name})),
                    value, placeholder || '选择订阅状态');
                return select;
            }
            const input = element('input');
            input.type = 'number';
            input.min = '0';
            input.step = kind === 'money' ? 'any' : '1';
            input.value = value || '';
            if (placeholder) input.placeholder = placeholder;
            return input;
        }

        function currencyInput(value, change) {
            const input = element('input');
            input.type = 'text';
            input.maxLength = 3;
            input.pattern = '[A-Z]{3}';
            input.placeholder = '如 USD';
            input.value = value || '';
            input.addEventListener('input', () => {
                input.value = input.value.toUpperCase();
                change?.(input.value);
            });
            return input;
        }

        function renderRule(row, condition, fields, prior, disabled) {
            const field = selectRuleField(fields, condition.field);
            field.disabled = disabled;
            field.addEventListener('change', () => {
                condition.field = field.value;
                const kind = ruleFields[condition.field].kind;
                condition.operator = ['count', 'days', 'money'].includes(kind) ? 'GTE' : 'EQ';
                condition.value = kind === 'count' ? '1' : kind === 'previous-email' ? 'true' : '';
                delete condition.emailStepId;
                delete condition.tags;
                delete condition.tagMatch;
                delete condition.currency;
                markChanged();
                renderNodes();
            });
            labeledControl(row, '条件字段', field);

            const kind = ruleFields[condition.field]?.kind;
            const operator = element('select');
            const options = ['count', 'days', 'money'].includes(kind) ? Object.keys(ruleOperators) : ['EQ', 'NE'];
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

            if (kind === 'previous-email') {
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
            const value = conditionValueInput(kind, condition.value);
            value.disabled = disabled;
            value.addEventListener(kind === 'consent' ? 'change' : 'input', () => {
                condition.value = value.value;
                markChanged();
            });
            const valueLabel = {count: '次数', days: '天数', money: '金额', consent: '订阅状态'}[kind];
            if (kind === 'money') {
                const amount = element('div', 'autom-workflow-currency-value');
                const currency = currencyInput(condition.currency, next => {
                    condition.currency = next;
                    markChanged();
                });
                currency.disabled = disabled;
                labeledControl(amount, valueLabel, value);
                labeledControl(amount, '币种', currency);
                row.append(amount);
            } else {
                labeledControl(row, valueLabel, value);
            }
        }

        async function fetchShopTags(query) {
            const filters = new URLSearchParams({shop});
            if (query) filters.set('q', query);
            const result = await requestJson(root.dataset.tagOptionsUrl, filters, 'GET');
            if (!Array.isArray(result)) throw new Error('Invalid tag options');
            return result.filter(tag => typeof tag === 'string' && tag.trim() && tag !== '__UNTAGGED__');
        }

        function renderTagAction(step) {
            const picker = element('details', 'autom-workflow-template-picker autom-workflow-create-tag-picker');
            const summary = element('summary');
            const value = element('span');
            const arrow = element('i', 'fa fa-angle-down');
            arrow.setAttribute('aria-hidden', 'true');
            summary.append(value, arrow);
            const search = element('input');
            search.type = 'search';
            search.maxLength = 100;
            search.placeholder = '搜索或输入新标签';
            search.setAttribute('aria-label', search.placeholder);
            const status = element('p', 'autom-workflow-hint');
            status.setAttribute('role', 'status');
            const options = element('div', 'autom-workflow-template-options');
            const panel = element('div', 'autom-workflow-template-panel');
            panel.append(search, status, options);
            picker.append(summary, panel);
            settings.append(element('p', 'autom-workflow-tag-label', '客户标签'), picker);
            const editable = canEditGraph() && !busy;
            search.disabled = !editable;
            let matches = [];
            let timer;
            let version = 0;
            let creating = false;
            const query = () => (search.value || '').trim();
            const exactMatch = name => matches.find(tag => tag.toLowerCase() === name.toLowerCase());

            function updateSummary() {
                value.textContent = step.tag || '请选择或输入标签';
                summary.setAttribute('aria-label', '客户标签，' + value.textContent);
            }

            function choose(tag) {
                const location = working && locateStep(working.steps, step.id);
                if (!editable || !location || location.steps[location.index] !== step) return;
                if (step.tag !== tag) {
                    step.tag = tag;
                    markChanged();
                    renderNodes(false);
                }
                updateSummary();
                search.value = '';
                picker.open = false;
                summary.focus();
                if (selected === step.id && picker.isConnected === false) renderSettings();
            }

            async function create() {
                const name = query();
                if (!editable || creating || !name) return;
                if (name.toUpperCase() === '__UNTAGGED__') {
                    status.textContent = '这是系统保留名称，请输入其他标签名称。';
                    return;
                }
                const match = exactMatch(name);
                if (match) {
                    choose(match);
                    return;
                }
                creating = true;
                ++version;
                search.disabled = true;
                status.textContent = '正在创建标签…';
                renderOptions();
                try {
                    const result = await requestJson(root.dataset.tagCreateUrl, new URLSearchParams({shop, tag: name}), 'POST');
                    if (typeof result.tag !== 'string' || !result.tag.trim()) throw new Error('未收到已创建的标签。');
                    choose(result.tag);
                } catch (error) {
                    status.textContent = error.message || '创建标签失败，请重试。';
                } finally {
                    creating = false;
                    search.disabled = !editable;
                    renderOptions();
                }
            }

            function renderOptions() {
                const name = query();
                options.replaceChildren();
                for (const tag of new Set([...(!name && step.tag ? [step.tag] : []), ...matches])) {
                    const option = button('autom-workflow-template-option', tag, () => choose(tag));
                    option.dataset.tagOption = tag;
                    option.disabled = !editable || creating;
                    option.setAttribute('aria-pressed', String(step.tag === tag));
                    options.append(option);
                }
                if (name && name.toUpperCase() !== '__UNTAGGED__' && !exactMatch(name) && editable) {
                    const add = button('autom-workflow-template-option', '创建并选用「' + name + '」', create);
                    add.dataset.createTag = 'true';
                    add.disabled = creating;
                    options.append(add);
                }
                if (!name && step.tag && editable) {
                    const clear = button('autom-workflow-template-option', '清除标签', () => choose(''));
                    clear.disabled = creating;
                    options.append(clear);
                }
            }

            async function load(currentVersion) {
                if (creating || currentVersion !== version) return;
                const name = query();
                status.textContent = '正在搜索标签…';
                try {
                    const result = await fetchShopTags(name);
                    if (currentVersion !== version) return;
                    matches = result;
                    status.textContent = matches.length ? '' : name ? '没有匹配的标签' : '当前店铺暂无标签';
                } catch {
                    if (currentVersion !== version) return;
                    status.textContent = '无法加载标签，请重新搜索。';
                }
                renderOptions();
            }

            picker.addEventListener('toggle', () => {
                if (!picker.open || creating) return;
                if (editable) search.focus({preventScroll: true});
                load(++version);
            });
            search.addEventListener('input', () => {
                const currentVersion = ++version;
                matches = [];
                renderOptions();
                host.clearTimeout(timer);
                timer = host.setTimeout(() => load(currentVersion), 180);
            });
            search.addEventListener('keydown', event => {
                if (event.key !== 'Enter' || event.isComposing) return;
                event.preventDefault();
                create();
            });
            updateSummary();
            renderOptions();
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
                status.textContent = '正在搜索标签…';
                matches = [];
                renderOptions();
                try {
                    const result = await fetchShopTags(query);
                    if (version !== searchVersion) return;
                    matches = result;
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
            if (kind === 'test') {
                renderFacts();
                renderTestInterruption();
            }
            const focusTarget = kind === 'history' ? find('history-panel') : document.getElementById('workflow-' + kind + '-title');
            focusTarget.focus();
        }

        function openHistory() {
            showDetail('history');
            find('tracking-tabs').hidden = !flowPage;
            showHistoryView(false);
        }

        function showHistoryView(emails) {
            find('history-view').hidden = emails;
            find('emails-view').hidden = !emails;
            find('track-history').setAttribute('aria-pressed', String(!emails));
            find('track-emails').setAttribute('aria-pressed', String(emails));
            if (emails) loadEmails(emailPage?.page ?? 1);
            else loadHistory();
        }

        function renderEmails(result) {
            const list = find('email-list');
            list.replaceChildren();
            if (!result.items.length) list.append(emptyTableRow('暂无符合条件的邮件。', 10));
            const statusNames = {READY: '待发', QUEUED: '已入队', LEASED: '发送中', ACCEPTED: '通道已受理',
                COMPLETED: '已完成', DELIVERED: '已送达', BOUNCED: '退信', FAILED: '发送失败',
                CANCELLED: '已取消', RETRY_WAIT: '待重试', RESULT_PENDING: '待回传', UNKNOWN: '结果待确认',
                RESERVED: '已预留', PENDING_SETTLEMENT: '待核销', SETTLED: '已核销', NO_CHARGE: '无需核销'};
            const label = status => status ? statusNames[status] || status : '—';
            const names = new Map(providers.map(provider => [provider.id, provider.name]));
            for (const email of result.items) {
                const row = element('tr');
                const journey = element('td', 'autom-workflow-table-token', email.journeyId);
                journey.title = email.journeyId;
                row.append(element('td', '', email.recipient || '—'), journey,
                    element('td', '', formatTime(email.queuedAt)), element('td', '', formatTime(email.sentAt)),
                    element('td', '', label(email.sendStatus)), element('td', '', names.get(email.provider) || email.provider || '—'),
                    element('td', '', label(email.deliveryStatus)),
                    element('td', '', email.openedAt ? '已打开 · ' + formatTime(email.openedAt) : '未记录打开'),
                    element('td', '', email.clickedAt ? '已点击 · ' + formatTime(email.clickedAt) : '未记录点击'),
                    element('td', '', label(email.quotaStatus)));
                list.append(row);
            }
            renderPager('email', result);
        }

        async function loadEmails(page, size = emailPage?.pageSize) {
            if (!working?.id) return;
            const current = ++mailRequest;
            const id = working.id;
            const list = find('email-list');
            list.replaceChildren(emptyTableRow('正在读取发送邮件…', 10));
            const exportLink = find('email-export');
            exportLink.hidden = true;
            renderPager('email', emailPage, true);
            try {
                const fields = new URLSearchParams({shop, id, page});
                if (size != null) fields.set('size', size);
                for (const [key, value] of emailFilters) fields.set(key, value);
                const result = await request('/emails', fields, 'GET');
                if (current !== mailRequest || id !== working?.id) return;
                emailPage = result;
                renderEmails(result);
                const exportFields = new URLSearchParams(fields);
                exportFields.delete('page');
                exportFields.delete('size');
                exportLink.href = api + '/emails/export.csv?' + exportFields;
                exportLink.hidden = !canExportEmails || result.total === 0;
            } catch (error) {
                if (current === mailRequest && id === working?.id) {
                    list.replaceChildren(emptyTableRow(error.message || '无法读取发送邮件。', 10));
                    renderPager('email', emailPage);
                }
            }
        }

        function configuredInterruptions() {
            return Array.isArray(working.exit?.interruptions) ? working.exit.interruptions : [];
        }

        function applicableInterruptions() {
            const trigger = working.trigger?.event;
            const supported = interruptionRules ? (interruptionRules[trigger] || []) : null;
            return interruptionOptions.filter(option => supported ? supported.includes(option.id)
                : option.triggers?.includes(trigger));
        }

        function renderEarlyExit() {
            const view = element('fieldset', 'autom-workflow-parameters autom-workflow-early-exit');
            view.append(element('legend', '', '提前退出'));
            const rules = configuredInterruptions();
            const applicable = applicableInterruptions();
            const disabled = !canEditGraph() || busy;
            const update = () => {
                markChanged();
                renderSettings();
            };
            view.append(matchRadios('匹配方式', working.exit.earlyExitMatch || 'ANY',
                {ALL: '满足全部条件', ANY: '满足任一条件'}, disabled || !earlyExitAvailable, value => {
                    working.exit.earlyExitMatch = value;
                    markChanged();
                }));
            const row = (title, remove) => {
                const line = element('div', 'autom-workflow-exit-rule');
                const removal = button('autom-workflow-remove', '移除', remove);
                removal.setAttribute('aria-label', '移除' + title);
                removal.disabled = disabled;
                line.append(element('span', '', title), removal);
                view.append(line);
                return line;
            };
            for (const id of rules) {
                const available = applicable.some(option => option.id === id);
                row(interruptionLabel(id) + (available ? '' : '（当前事件不适用）'), () => {
                    working.exit.interruptions = rules.filter(value => value !== id);
                    update();
                });
            }
            if (working.exit.earlyExitAfterMinutes != null) {
                const elapsed = row('进入流程已满指定时长', () => {
                    working.exit.earlyExitAfterMinutes = null;
                    update();
                });
                const input = element('input');
                input.type = 'number';
                input.min = '1';
                input.max = '43200';
                input.step = '1';
                input.value = working.exit.earlyExitAfterMinutes;
                input.disabled = disabled || !earlyExitAvailable;
                input.addEventListener('change', () => {
                    if (!input.value || !input.checkValidity()) {
                        input.value = working.exit.earlyExitAfterMinutes;
                        message('请输入 1 至 43200 之间的整数分钟。', true);
                        return;
                    }
                    working.exit.earlyExitAfterMinutes = Number(input.value);
                    markChanged();
                });
                labeledControl(elapsed, '入场后经过（分钟）', input);
            }
            const choices = applicable.filter(option => interruptionsAvailable && !rules.includes(option.id));
            if (earlyExitAvailable && working.exit.earlyExitAfterMinutes == null) {
                choices.unshift({id: 'ELAPSED', name: interruptionLabel('ELAPSED')});
            }
            const chooser = element('select');
            chooser.setAttribute('aria-label', '选择提前退出条件');
            selectOptions(chooser, choices, '', '选择提前退出条件');
            chooser.disabled = disabled || !choices.length;
            const add = button('autom-workflow-add-condition', '添加条件', () => {
                if (!choices.some(option => option.id === chooser.value)) return;
                if (chooser.value === 'ELAPSED') working.exit.earlyExitAfterMinutes = 10;
                else working.exit.interruptions = [...rules, chooser.value];
                update();
            });
            add.disabled = true;
            chooser.addEventListener('change', () => { add.disabled = chooser.disabled || !chooser.value; });
            const toolbar = element('div', 'autom-workflow-condition-toolbar');
            toolbar.append(chooser, add);
            view.append(toolbar);
            settings.append(view);
        }

        function renderTestInterruption() {
            const rules = configuredInterruptions();
            const options = interruptionsAvailable ? applicableInterruptions().filter(option => rules.includes(option.id)) : [];
            const elapsed = earlyExitAvailable ? working.exit?.earlyExitAfterMinutes : null;
            find('test-interruption').hidden = !options.length && elapsed == null;
            const elapsedHint = find('test-elapsed');
            elapsedHint.hidden = elapsed == null;
            elapsedHint.textContent = elapsed == null ? '' : '入场后第 ' + elapsed + ' 分钟自动计入时长条件。';
            const list = find('test-interruption-events');
            list.replaceChildren();
            for (const option of options) {
                const minute = element('input');
                minute.type = 'number';
                minute.min = '0';
                minute.max = '43200';
                minute.step = '1';
                minute.placeholder = '留空表示未发生';
                minute.value = testEventMinutes.get(option.id) || '';
                minute.dataset.event = option.id;
                minute.addEventListener('input', () => testEventMinutes.set(option.id, minute.value));
                labeledControl(list, option.name + '（入场后第几分钟）', minute);
            }
        }

        function renderFacts() {
            const fields = find('test-facts');
            const steps = flatSteps(working.steps);
            const branchRules = steps.filter(step => step.type === 'BRANCH')
                .flatMap(step => step.branch.conditions);
            const rules = [...(working.trigger?.conditions || []), ...branchRules];
            const usedFields = new Set(rules.map(rule => rule.field));
            const previous = readFacts();
            const available = new Set([...availableRuleFields(true), ...usedFields]);
            const basics = [['ORDER_COUNT', find('test-orders-label')], ['TAG', find('test-tags-label')]];
            const title = find('test-condition-title');
            const active = find('test-condition-settings');
            const extras = find('test-extra-fields');
            const activeObservations = find('test-observations');
            const extraObservations = find('test-extra-observations');
            const activeInteractions = find('test-interactions');
            const extraInteractions = find('test-extra-interactions');
            active.replaceChildren(title, ...basics.filter(([id]) => usedFields.has(id)).map(([, input]) => input),
                activeObservations, activeInteractions);
            extras.replaceChildren(...basics.filter(([id]) => !usedFields.has(id)).map(([, input]) => input),
                extraObservations, extraInteractions);
            renderObservationInputs(rules, usedFields, available, activeObservations, extraObservations);
            activeInteractions.replaceChildren();
            extraInteractions.replaceChildren();
            for (const step of steps.filter(item => item.type === 'EMAIL')) {
                const options = [
                    {condition: 'EMAIL_OPENED', fact: 'openedEmailStepIds', label: '已打开'},
                    {condition: 'EMAIL_CLICKED', fact: 'clickedEmailStepIds', label: '已点击'}
                ];
                const used = new Set(branchRules.filter(rule => rule.emailStepId === step.id).map(rule => rule.field));
                renderSimulationEmail(activeInteractions, step, options.filter(option => used.has(option.condition)), previous);
                renderSimulationEmail(extraInteractions, step, options.filter(option => !used.has(option.condition)), previous);
            }
            active.hidden = usedFields.size === 0;
            find('test-extra').hidden = basics.every(([id]) => usedFields.has(id))
                && extraObservations.hidden && !extraInteractions.childElementCount;
            find('test-ab-settings').hidden = !steps.some(step => step.type === 'AB');
            fields.hidden = false;
        }

        function renderSimulationEmail(view, step, options, previous) {
            if (!options.length) return;
            const choices = element('fieldset', 'autom-workflow-test-email');
            choices.append(element('legend', '', emailLabel(step)));
            for (const option of options) {
                const input = element('input');
                input.type = 'checkbox';
                input.dataset.simulationFact = option.fact;
                input.value = step.id;
                input.checked = previous[option.fact].includes(step.id);
                labeledControl(choices, option.label, input);
            }
            view.append(choices);
        }

        function renderObservationInputs(rules, usedFields, available, active, extra) {
            const previous = new Map(simulationObservationInputs);
            active.replaceChildren();
            extra.replaceChildren();
            simulationObservationInputs.clear();
            for (const [groupName, fields] of ruleGroups) {
                const optional = element('section', 'autom-workflow-test-observation-group');
                optional.append(element('h5', '', groupName));
                for (const field of fields) {
                    if (!available.has(field.id) || legacyRuleFields.includes(field.id)) continue;
                    const referenced = usedFields.has(field.id);
                    const observation = renderSimulationObservation(field, rules, previous.get(field.id), referenced);
                    (referenced ? active : optional).append(observation);
                }
                if (optional.childElementCount > 1) extra.append(optional);
            }
            active.hidden = !active.childElementCount;
            extra.hidden = !extra.childElementCount;
        }

        function renderSimulationObservation(field, rules, prior, referenced) {
            const observation = element('div', 'autom-workflow-test-observation');
            observation.dataset.field = field.id;
            const choice = element('select');
            labeledControl(observation, simulationDateLabels[field.id] || field.name, choice);
            if (field.kind === 'consent') {
                const options = Object.entries(consentLabels).map(([id, name]) => ({id, name}));
                selectOptions(choice, [...options, simulationUnavailable], prior?.choice.value, '没有记录');
                simulationObservationInputs.set(field.id, {choice, referenced});
                return observation;
            }

            const money = field.kind === 'money';
            const group = element('div', money ? 'autom-workflow-currency-value' : '');
            const custom = conditionValueInput(field.kind, prior?.custom.value, money ? '如 299.00' : '如 14');
            labeledControl(group, money ? '金额' : '自定义天数（天）', custom);
            let currency = null;
            if (money) {
                const configured = [...new Set(rules.filter(rule => rule.field === field.id && rule.currency)
                    .map(rule => rule.currency))];
                currency = currencyInput(prior?.currency?.value ?? (configured.length === 1 ? configured[0] : ''));
                labeledControl(group, '币种', currency);
            }
            const options = money ? [{id: 'CUSTOM', name: '填写金额'}] : simulationDateOptions;
            selectOptions(choice, [...options, simulationUnavailable],
                prior?.choice.value ?? (money && referenced ? 'CUSTOM' : ''), '没有记录');
            const update = () => {
                group.hidden = choice.value !== 'CUSTOM';
                custom.disabled = group.hidden;
                if (currency) currency.disabled = group.hidden;
            };
            choice.addEventListener('change', update);
            update();
            observation.append(group);
            simulationObservationInputs.set(field.id, {choice, custom, currency, referenced});
            return observation;
        }

        function readFacts() {
            const inputs = find('test-facts').querySelectorAll?.('[data-simulation-fact]:checked') || [];
            const tags = (find('test-tags').value || '').split(/[,，\n]/).map(value => value.trim()).filter(Boolean);
            const facts = {orderCount: Number(find('test-orders').value || 0), tags: [...new Set(tags)],
                openedEmailStepIds: [], clickedEmailStepIds: []};
            for (const input of inputs) facts[input.dataset.simulationFact].push(input.value);
            const observations = {};
            for (const [field, {choice, custom, currency, referenced}] of simulationObservationInputs) {
                const selected = choice.value;
                const unavailable = selected === simulationUnavailable.id;
                const value = unavailable ? null : (selected === 'CUSTOM' ? custom.value : selected) || null;
                if (!referenced && value === null && !unavailable) continue;
                const code = value === null ? null : currency?.value || null;
                const status = unavailable || (value !== null && currency && !/^[A-Z]{3}$/.test(code || ''))
                    ? 'UNAVAILABLE' : value === null ? 'NO_RECORD' : 'OBSERVED';
                observations[field] = {value: status === 'OBSERVED' ? value : null,
                    currency: status === 'OBSERVED' ? code : null, status};
            }
            if (Object.keys(observations).length) facts.observations = observations;
            const ab = find('test-ab-variant');
            if (!find('test-ab-settings').hidden && (ab.value === 'A' || ab.value === 'B')) facts.abVariant = ab.value;
            return facts;
        }

        function decisionText(decision) {
            const email = locateStep(working.steps, decision.emailStepId);
            const context = email ? emailLabel(email.steps[email.index]) + ' · ' : '';
            const isTagGroup = decision.field === 'TAG' && decision.tags?.length;
            const field = ruleFields[decision.field];
            const value = isTagGroup ? decision.tags.join('、')
                : describeObservationValue(field?.kind, decision.value, decision.currency);
            const operator = decision.field === 'TAG' ? (decision.operator === 'EQ' ? '包含' : '不包含')
                : ruleOperators[decision.operator];
            const parts = [field?.name || decision.field, operator, value];
            if (isTagGroup) parts.push(decision.tagMatch === 'ALL' ? '全部条件' : '任一条件');
            if (decision.observed) {
                const {status, value: observedValue, currency} = decision.observed;
                parts.push(status === 'NO_RECORD' ? '无记录' : status === 'OBSERVED'
                    ? '实际 ' + describeObservationValue(field?.kind, observedValue, currency) : '数据不足');
            }
            return context + parts.concat(decision.matched ? '满足' : '未满足').join(' · ');
        }

        function describeObservationValue(kind, value, currency) {
            if (kind === 'previous-email') return value === 'true' ? '是' : '否';
            if (kind === 'consent') return consentLabels[value] || value;
            if (kind === 'days') return value + ' 天';
            if (kind === 'money' && currency) return value + ' ' + currency;
            return value;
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

        function showSimulationNotice(text = '运行模拟后，这里会显示经过的节点和退出原因。', error = false) {
            find('test-status').hidden = true;
            const notice = element('p', 'autom-workflow-hint autom-workflow-simulation-notice', text);
            notice.dataset.error = String(error);
            find('test-result').replaceChildren(notice);
        }

        function renderSimulation(result) {
            const items = result.items || [];
            const trigger = selectedTrigger()?.name || '进入流程';
            const hits = result.exitHits?.length ? result.exitHits : result.interruptionEvent
                ? [{event: result.interruptionEvent, atMinute: result.interruptionAtMinute}] : [];
            const events = hits.map(hit => ({atMinute: hit.atMinute, event: hit.event}));
            const entries = [...events, ...items];
            simulated = new Map(items.map(item => [item.stepId, item.status]));
            if (!simulated.has(triggerNode.id) && (items.length || hits.length)) {
                entries.unshift({stepId: triggerNode.id, atMinute: 0, status: 'TRIGGER_MATCHED'});
                simulated.set(triggerNode.id, 'TRIGGER_MATCHED');
            }
            entries.sort((a, b) => a.atMinute - b.atMinute);
            const nodes = new Map(flatSteps(working.steps).map(step => [step.id, step]));
            const templateNames = new Map(templates.map(template => [template.id, template.name]));
            const providerNames = new Map(providers.map(provider => [provider.id, provider.name]));
            const log = element('ol', 'autom-workflow-timeline');
            for (const item of entries) {
                const time = '第 ' + item.atMinute + ' 分钟';
                if (item.event) {
                    addTimelineEntry(log, time, 'EXIT', '命中提前退出条件 · ' + interruptionLabel(item.event));
                    continue;
                }
                const node = nodes.get(item.stepId);
                const type = item.stepId === triggerNode.id ? 'TRIGGER' : item.type || node?.type;
                const name = type === 'TRIGGER' ? trigger : statusLabel(type);
                const stopped = ['EXITED_PAID', 'EXITED_TIMEOUT', 'EXITED_INTERRUPTED'].includes(item.status);
                const body = addTimelineEntry(log, time, stopped ? 'END' : type,
                    stopped ? '退出流程 · ' + statusLabel(item.status) : name + ' · ' + statusLabel(item.status));
                if (stopped && node) body.append(element('small', '', '原待执行节点 ' + name));
                renderTimelineDetails(body, {...item, waitMinutes: node?.minutes, templateId: node?.templateId,
                    provider: node?.provider}, templateNames, providerNames);
            }
            if (result.status === 'COMPLETED') {
                addTimelineEntry(log, '第 ' + (items.at(-1)?.atMinute ?? 0) + ' 分钟', 'END', '流程执行完毕');
            }
            const status = find('test-status');
            status.dataset.status = result.status === 'COMPLETED' ? 'COMPLETED' : 'EXITED';
            status.textContent = statusLabel(result.status);
            status.hidden = false;
            find('test-result').replaceChildren(log.childElementCount ? log
                : element('p', 'autom-workflow-hint autom-workflow-simulation-notice', '本次模拟没有节点记录。'));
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

        function addTimelineEntry(list, time, type, title) {
            const entry = element('li', 'autom-workflow-timeline-entry');
            entry.dataset.type = type;
            const marker = element('span', 'autom-workflow-timeline-marker');
            marker.setAttribute('aria-hidden', 'true');
            marker.append(element('i', 'fa ' + (nodeIcons[type] || (type === 'PENDING' ? nodeIcons.WAIT : 'fa-circle-o'))));
            const body = element('div', 'autom-workflow-timeline-body');
            body.append(element('strong', '', title));
            entry.append(element('span', 'autom-workflow-timeline-time', time), marker, body);
            list.append(entry);
            return body;
        }

        function renderTimelineDetails(body, step, templateNames, providerNames) {
            if (step.deliveryStatus) body.append(element('span', 'autom-workflow-timeline-status', statusLabel(step.deliveryStatus)));
            if (step.waitMinutes != null) body.append(element('small', '', '配置等待 ' + step.waitMinutes + ' 分钟'));
            if (step.templateId) body.append(element('small', '', '模板 ' + (templateNames.get(step.templateId) || step.templateId)));
            if (step.provider) body.append(element('small', '', '发件通道 ' + (providerNames.get(step.provider) || step.provider)));
            if (step.orderCount > 0) body.append(element('small', '', '转化订单 ' + step.orderCount));
            if (step.tag) body.append(element('small', '', '标签 ' + step.tag));
            if (step.messageId) body.append(element('small', 'autom-workflow-timeline-identifier', '邮件编号 ' + step.messageId));
            renderAbOutcome(body, step);
            renderDecisions(body, step.decisions);
        }

        function renderHistory(result, filtered) {
            const view = find('history-result');
            view.replaceChildren();
            const templateNames = new Map(templates.map(template => [template.id, template.name]));
            const providerNames = new Map(providers.map(provider => [provider.id, provider.name]));
            for (const journey of result.items || []) {
                const details = element('details', 'autom-workflow-journey');
                details.open = view.childElementCount === 0;
                const summary = element('summary');
                const avatar = element('span', 'autom-workflow-journey-avatar');
                avatar.setAttribute('aria-hidden', 'true');
                avatar.append(element('i', 'fa fa-user-o'));
                const identity = element('span', 'autom-workflow-journey-identity');
                identity.append(element('strong', '', journey.customerName || (journey.customerEmail ? '未记录姓名' : '客户资料不可用')));
                if (journey.customerEmail) identity.append(element('span', '', journey.customerEmail));
                const meta = element('span', 'autom-workflow-journey-meta');
                if (journey.startedAt) meta.append(element('span', '', '入场时间 ' + formatTime(journey.startedAt, historyDateFormat)));
                meta.append(element('small', '', journey.journeyId));
                const state = element('span', 'autom-workflow-journey-state',
                    journey.status === 'WAITING' ? '进行中' : statusLabel(journey.status));
                state.dataset.status = journey.status;
                const arrow = element('i', 'fa fa-angle-down autom-workflow-journey-arrow');
                arrow.setAttribute('aria-hidden', 'true');
                summary.append(avatar, identity, meta, state, arrow);
                details.append(summary);

                const draw = () => renderJourneyTimeline(details, journey, templateNames, providerNames);
                if (details.open) draw();
                else details.addEventListener('toggle', () => { if (details.open && details.childElementCount === 1) draw(); });
                view.append(details);
            }
            if (!view.childElementCount) view.append(element('p', 'autom-workflow-hint',
                filtered ? '没有符合筛选条件的运行记录。' : '暂无运行记录。'));
        }

        function renderJourneyTimeline(details, journey, templateNames, providerNames) {
            const steps = journey.steps || [];
            const log = element('ol', 'autom-workflow-timeline');
            const trigger = triggerOptions.find(option => option.id === journey.triggerEvent)?.name || '进入流程';
            if (journey.startedAt && !steps.some(step => step.type === 'TRIGGER')) {
                addTimelineEntry(log, formatTime(journey.startedAt, historyDateFormat), 'TRIGGER', trigger);
            }
            for (const step of steps) {
                const name = step.type === 'TRIGGER' ? trigger : step.type ? statusLabel(step.type) : step.stepId;
                const body = addTimelineEntry(log, formatTime(step.at, historyDateFormat), step.type,
                    name + ' · ' + statusLabel(step.status));
                renderTimelineDetails(body, step, templateNames, providerNames);
            }
            const exitReason = exitLabels[journey.exitReason] || journey.exitReason;
            if (journey.interruption) {
                const {event, occurredAt, matchedAt, stepId, hits} = journey.interruption;
                const body = addTimelineEntry(log, formatTime(matchedAt || journey.finishedAt, historyDateFormat), 'EXIT', '提前退出时间');
                if (hits?.length) {
                    for (const hit of hits) body.append(element('small', 'autom-workflow-timeline-identifier',
                        '命中 ' + interruptionLabel(hit.event) + ' · ' + formatTime(hit.occurredAtMillis, historyDateFormat)));
                } else if (event) {
                    body.append(element('small', '', interruptionLabel(event)));
                    if (occurredAt) body.append(element('small', '', '事件时间 ' + formatTime(occurredAt, historyDateFormat)));
                }
                if (stepId) body.append(element('small', '', '原待执行节点 ' + stepId));
            } else if (journey.finishedAt || exitReason) {
                addTimelineEntry(log, formatTime(journey.finishedAt, historyDateFormat), 'END',
                    exitReason ? '退出流程 · ' + exitReason : '流程执行完毕');
            }
            if (journey.status === 'WAITING' && (journey.retryAt || journey.nextAt)) {
                const upcoming = addTimelineEntry(log, formatTime(journey.retryAt || journey.nextAt, historyDateFormat), 'PENDING',
                    journey.retryAt ? '下次重试' : '下次执行');
                if (journey.attempts > 0) upcoming.append(element('small', '', '已失败尝试 ' + journey.attempts + ' 次'));
            }
            details.append(log.childElementCount ? log : element('p', 'autom-workflow-hint', '暂无节点记录。'));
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
                if (!flowPage) workflows = [flow, ...workflows.filter(item => item.id !== flow.id)];
                else if (!working.id) flowPage.page = 1;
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
        document.addEventListener('pointerdown', event => {
            if (inspector.hidden) return;
            for (const kind of ['autom-workflow-asset-picker', 'autom-workflow-create-tag-picker']) {
                for (const picker of settings.querySelectorAll('.' + kind + '[open]')) {
                    if (!picker.contains(event.target)) picker.open = false;
                }
            }
        }, true);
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
            ++mailRequest;
            working = null;
            editor.hidden = true;
            pageHeading.hidden = true;
            if (pageState) pageState.hidden = true;
            library.hidden = false;
            message('');
            find('title').focus();
            if (flowPage) loadFlowPage(flowPage.page);
        });
        for (const [suffix, delta] of [['prev', -1], ['next', 1]]) {
            find('list-' + suffix).addEventListener('click', () => { if (flowPage) loadFlowPage(flowPage.page + delta); });
            find('email-' + suffix).addEventListener('click', () => { if (emailPage) loadEmails(emailPage.page + delta); });
        }
        find('list-size').addEventListener('change', event => {
            if (flowPage) loadFlowPage(1, event.target.value);
        });
        find('email-size').addEventListener('change', event => {
            if (emailPage) loadEmails(1, event.target.value);
        });
        find('email-form').addEventListener('submit', event => {
            event.preventDefault();
            const next = new URLSearchParams();
            for (const field of ['recipient', 'from', 'to']) {
                const value = find('email-' + field).value.trim();
                if (value) next.set(field, value);
            }
            if (next.has('from') && next.has('to') && next.get('from') > next.get('to')) {
                message('发送结束日期不能早于开始日期。', true);
                find('email-to').focus();
                return;
            }
            message('');
            emailFilters = next;
            loadEmails(1);
        });
        find('track-history').addEventListener('click', () => showHistoryView(false));
        find('track-emails').addEventListener('click', () => showHistoryView(true));
        for (const action of ['save', 'publish', 'pause']) {
            find(action).addEventListener('click', () => submit(action));
        }
        find('simulation').addEventListener('click', () => showDetail('test'));
        const extraSimulationFields = find('test-extra');
        extraSimulationFields.addEventListener('invalid', () => { extraSimulationFields.open = true; }, true);
        find('test-form').addEventListener('submit', event => {
            event.preventDefault();
            if (busy) return;
            const payment = selectedTrigger()?.paymentExit ? find('paid-minute').value : undefined;
            const facts = find('test-facts').hidden ? undefined : readFacts();
            const interruptions = [...find('test-interruption-events').children].map(label => label.children[0])
                .filter(input => input.value !== '');
            if (interruptions.some(input => !/^\d+$/.test(input.value) || Number(input.value) > 43200)) {
                message('请输入 0 到 43200 之间的整数分钟。', true);
                return;
            }
            const timeline = interruptions.map(input => ({event: input.dataset.event, atMinute: Number(input.value)}));
            simulated.clear();
            run(async () => {
                showSimulationNotice('正在模拟执行…');
                try {
                    renderSimulation(await request('', commandFields(shop, 'simulate', working, payment, facts, timeline), 'POST'));
                } catch (error) {
                    showSimulationNotice(error.message || '模拟执行失败，请重试。', true);
                }
                message('');
            });
        });
        find('history').addEventListener('click', openHistory);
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

        request('', new URLSearchParams({shop, paged: 'true'}), 'GET').then(result => {
            if (!result.enabled) return;
            canManage = Boolean(result.canManage);
            canPublish = Boolean(result.canPublish);
            branching = Boolean(result.branching);
            extendedRuleConditions = Boolean(result.extendedRuleConditions);
            flexible = Boolean(result.flexibleFlows);
            preflightAvailable = Boolean(result.preflightAvailable);
            canExportEmails = Boolean(result.canExportEmails);
            interruptionsAvailable = Boolean(result.interruptionsAvailable);
            earlyExitAvailable = Boolean(result.earlyExitAvailable);
            flowPage = result.flowPage || null;
            workflows = flowPage?.items || result.workflows || [];
            templates = result.templates || [];
            providers = result.providers || [];
            for (const [id, name] of Object.entries(result.productLabels || {})) productLabels.set(id, name);
            for (const [id, name] of Object.entries(result.discountLabels || {})) discountLabels.set(id, name);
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
            function showWorkspace() {
                if (legacy) legacy.hidden = true;
                panel.hidden = false;
                root.hidden = false;
            }
            if (styles.sheet) showWorkspace();
            else styles.addEventListener('load', showWorkspace, {once: true});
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
