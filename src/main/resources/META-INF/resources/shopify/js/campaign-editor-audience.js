(function () {
    'use strict';

    var root = document.querySelector('.campaign-audience-tags');
    if (!root) return;
    var pickers = Array.prototype.slice.call(root.querySelectorAll('.customer-tag-select'));
    var segment = document.querySelector('[name="segmentId"]');
    var confirmation = root.querySelector('.checkbox-row');
    var confirmationCheckbox = root.querySelector('[name="allCustomersConfirmed"]');

    function hasPositiveSelection() {
        return Boolean(segment && segment.value.trim())
            || Boolean(root.querySelector('input[name="segmentIds"]:checked,input[name="includeTags"]:checked'));
    }

    function syncAllCustomersConfirmation() {
        if (!confirmation || !confirmationCheckbox) return;
        var hasSelection = hasPositiveSelection();
        confirmation.hidden = hasSelection;
        confirmationCheckbox.disabled = hasSelection;
        confirmationCheckbox.required = !hasSelection;
        if (hasSelection) confirmationCheckbox.checked = false;
    }

    function checkedLabels(details) {
        return Array.prototype.map.call(
            details.querySelectorAll('.customer-tag-options input[type="checkbox"]:checked'),
            function (checkbox) {
                var label = checkbox.closest('label');
                var text = label && (label.querySelector('.campaign-segment-option-text strong') || label.querySelector('span'));
                return text ? text.textContent.trim() : checkbox.value;
            });
    }

    function renderSummary(details) {
        var summary = details.querySelector('summary span');
        if (!summary) return;
        if (!summary.dataset.emptyLabel) summary.dataset.emptyLabel = summary.textContent.trim();
        var labels = checkedLabels(details);
        if (!labels.length) {
            summary.textContent = summary.dataset.emptyLabel;
            summary.removeAttribute('title');
            return;
        }
        var names = document.createElement('span');
        names.className = 'campaign-segment-summary-names';
        names.textContent = labels.join('、');
        var count = document.createElement('span');
        count.className = 'campaign-segment-summary-count';
        count.textContent = '已选 ' + labels.length + ' 个';
        summary.replaceChildren(count, names);
        summary.title = labels.join('、');
    }

    function closeAll(except) {
        pickers.forEach(function (details) {
            if (details !== except) details.removeAttribute('open');
        });
    }

    pickers.forEach(function (details) {
        renderSummary(details);
        details.addEventListener('toggle', function () {
            if (details.open) closeAll(details);
        });
        details.querySelectorAll('input[type="checkbox"]').forEach(function (checkbox) {
            checkbox.addEventListener('change', function () {
                renderSummary(details);
                syncAllCustomersConfirmation();
            });
        });
    });
    root.querySelectorAll('#campaign-segment-multi [data-tag-search]').forEach(function (input) {
        var picker = input.closest('details');
        input.addEventListener('input', function () {
            var query = input.value.trim().toLocaleLowerCase();
            var found = 0;
            picker.querySelectorAll('.customer-tag-options > label').forEach(function (label) {
                label.hidden = !label.textContent.toLocaleLowerCase().includes(query);
                if (!label.hidden) found++;
            });
            picker.querySelector('[data-tag-search-empty]').hidden = found !== 0;
        });
        input.addEventListener('keydown', function (event) { if (event.key === 'Enter') event.preventDefault(); });
    });
    if (segment) segment.addEventListener('change', syncAllCustomersConfirmation);
    syncAllCustomersConfirmation();

    document.addEventListener('click', function (event) {
        if (event.target.closest('.customer-tag-select')) return;
        closeAll();
    });
    document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape') closeAll();
    });

    var form = root.closest('form');
    var preview = root.querySelector('[data-draft-audience-preview]')
        || form?.querySelector('[data-continuous-preview] [data-draft-audience-preview]');
    if (!preview) return;
    var status = preview.querySelector('[data-draft-preview-status]');
    var result = preview.querySelector('[data-draft-preview-result]');
    var rows = preview.querySelector('[data-draft-preview-rows]');
    var start = root.querySelector('[data-draft-preview-open]');
    var continuous = !start && preview.closest('[data-continuous-preview]');
    if (!start && !continuous) return;
    var dialog = start && preview.closest('[data-draft-preview-dialog]');
    var reload = preview.querySelector('[data-draft-preview-reload]');
    var previous = preview.querySelector('[data-draft-preview-prev]');
    var next = preview.querySelector('[data-draft-preview-next]');
    var pageLabel = preview.querySelector('[data-draft-preview-page]');
    var countStatus = preview.querySelector('[data-draft-preview-count]');
    var retryCount = preview.querySelector('[data-draft-preview-count-retry]');
    var audienceNames = ['shop','campaignId','segmentId','segmentIds','includeTags','excludeTags',
        'excludeSegmentIds','audienceRuleVersion','includeTagMode','segmentTagRelation','allCustomersConfirmed','repeatIntervalHours'];
    var PAGE_CACHE_SIZE = 4;
    var PAGE_CACHE_TTL_MS = 30000;
    var session;

    function showStatus(text) {
        status.textContent = text;
        status.hidden = !text;
        if (text) preview.hidden = false;
    }

    function clearSession() {
        if (session) session.controller.abort();
        session = null;
        if (start) start.disabled = false;
        rows.replaceChildren();
        result.hidden = true;
        countStatus.hidden = true;
        retryCount.hidden = true;
        if (reload) reload.hidden = true;
    }

    function invalidate() {
        var hadPreview = !preview.hidden;
        clearSession();
        if (hadPreview) showStatus('受众条件已修改，请重新预览。');
    }

    function validateAudience() {
        if (root.querySelectorAll('[name="segmentIds"]:checked').length > 20) return '最多选择 20 个基础客户分群。';
        if (root.querySelectorAll('[name="excludeSegmentIds"]:checked').length > 20) return '最多选择 20 个排除分群。';
        if (!hasPositiveSelection() && !confirmationCheckbox?.checked) return '请选择基础分群或包含标签，或明确确认以全店客户为候选。';
        return '';
    }

    function renderRows(customers) {
        rows.replaceChildren();
        for (var customer of customers) {
            var row = document.createElement('tr');
            for (var text of [customer.customerName, customer.email,
                    customer.consentState === 'NOT_SUBSCRIBED' ? '未订阅（发送需确认）' : '已订阅',
                    customer.sourceTypeDisplayName]) {
                var cell = document.createElement('td');
                cell.textContent = text || '—';
                row.appendChild(cell);
            }
            rows.appendChild(row);
        }
        result.hidden = customers.length === 0;
    }

    async function request(params, signal) {
        var response = await fetch(preview.dataset.draftAudiencePreview, {
            method: 'POST', body: params, signal: signal,
            headers: {'Accept': 'application/json'}, cache: 'no-store'
        });
        var data = await response.json().catch(function () { return {}; });
        if (!response.ok) {
            if (response.status === 429) throw Error('客户预览繁忙，请稍后重试。');
            if (response.status >= 500) throw Object.assign(new Error('预览连接暂不可用'), {transient:true});
            var message = data.message;
            if (!message || /nested exception|Exception:|^\d{3} [A-Z_]+/.test(message)) {
                message = '暂时无法预览受众，请稍后重试。';
            }
            throw Error(message);
        }
        return data;
    }

    async function loadCount(current) {
        if (current !== session || current.countPending) return;
        current.countPending = true;
        countStatus.hidden = false;
        countStatus.textContent = '正在统计符合条件的客户总数…';
        retryCount.hidden = true;
        var params = new URLSearchParams(current.query);
        params.set('countOnly', 'true');
        var slowCount = setTimeout(function () {
            if (current === session) countStatus.textContent = '仍在统计符合条件的客户总数，等待期间可继续翻页。';
        }, 5000);
        try {
            var data = await pollCampaignAudienceCount(function (key) {
                var query = new URLSearchParams(params);
                query.set('asyncCount', 'true');
                if (key) query.set('countKey',key);
                return request(query,current.controller.signal);
            },current.controller.signal);
            if (current !== session) return;
            countStatus.textContent = data.total === 0 && !result.hidden
                ? '受众数据已变化，请重新预览。'
                : '符合条件的客户：' + data.total.toLocaleString() + ' 人';
        } catch (error) {
            if (current !== session) return;
            countStatus.textContent = error.countError || error.message === '客户预览繁忙，请稍后重试。'
                ? error.message : '暂无法统计总人数。';
            retryCount.textContent = '重试总数';
            retryCount.hidden = false;
        } finally {
            clearTimeout(slowCount);
            current.countPending = false;
        }
    }

    function syncNavigation(current) {
        if (start) start.disabled = current.pagePending;
        previous.disabled = current.pagePending || current.page <= 1;
        next.disabled = current.pagePending || current.page === 0 || current.page >= current.cursors.length;
    }

    function renderPage(current, requestedPage, data) {
        var firstResponse = current.page === 0;
        current.page = requestedPage;
        current.cursors.length = requestedPage;
        if (data.nextCursor) current.cursors.push(data.nextCursor);
        renderRows(data.customers);
        var scroll = preview.querySelector('.draft-preview-scroll');
        if (scroll) scroll.scrollTop = 0;
        pageLabel.textContent = '第 ' + current.page + ' 页';
        showStatus(data.customers.length ? '' : '没有符合当前条件且具备发送资格的客户。');
        if (!continuous && firstResponse) {
            countStatus.hidden = false;
            countStatus.textContent = data.nextCursor ? '当前合格客户：尚未计算'
                : '符合条件的客户：' + data.customers.length + ' 人';
            retryCount.textContent = '计算总人数';
            retryCount.hidden = !data.nextCursor;
        }
    }

    async function loadPage(current, requestedPage) {
        if (current !== session || current.pagePending || requestedPage < 1 || requestedPage > current.cursors.length) return;
        var cursor = current.cursors[requestedPage - 1];
        var cached = current.pages.get(cursor);
        current.pages.delete(cursor);
        if (cached && cached.expiresAt > Date.now()) {
            current.pages.set(cursor, cached);
            renderPage(current, requestedPage, cached.data);
            syncNavigation(current);
            return;
        }
        current.pagePending = true;
        current.requestedPage = requestedPage;
        if (reload) reload.hidden = true;
        syncNavigation(current);
        showStatus('正在匹配客户…');
        var params = new URLSearchParams(current.query);
        params.set('cursorPaging', 'true');
        params.set('size', '20');
        if (cursor) params.set('cursor', cursor);
        try {
            var data = await request(params, current.controller.signal);
            if (current !== session) return;
            if (!Array.isArray(data.customers) || (data.nextCursor != null && typeof data.nextCursor !== 'string')) {
                throw Error('受众预览响应无效');
            }
            if (data.customers.length === 0 && requestedPage > 1) {
                current.cursors.length = requestedPage - 1;
                showStatus('没有更多符合条件的客户。');
                return;
            }
            if (current.pages.size >= PAGE_CACHE_SIZE) current.pages.delete(current.pages.keys().next().value);
            current.pages.set(cursor, {data: data, expiresAt: Date.now() + PAGE_CACHE_TTL_MS});
            renderPage(current, requestedPage, data);
        } catch (error) {
            if (current === session) {
                showStatus(error.message || '暂时无法预览受众，请稍后重试。');
                if (reload) reload.hidden = false;
            }
        } finally {
            current.pagePending = false;
            if (current === session) syncNavigation(current);
        }
    }

    function startPreview() {
        if (dialog && !dialog.open) dialog.showModal();
        var validationMessage = validateAudience();
        if (validationMessage) {
            clearSession();
            showStatus(validationMessage);
            return;
        }
        var params = new URLSearchParams();
        for (var entry of new FormData(form)) {
            if (audienceNames.includes(entry[0])) params.append(entry[0], entry[1]);
        }
        var query = params.toString();
        if (session?.query === query && (session.pagePending || session.countPending)) return;
        clearSession();
        session = {query: query, controller: new AbortController(), page: 0, cursors: [''], pages: new Map()};
        loadPage(session, 1);
    }

    form.addEventListener('change', function (event) {
        if (audienceNames.includes(event.target.name)) invalidate();
    });
    form.querySelector('[name="repeatIntervalHours"]')?.addEventListener('input', invalidate);
    if (continuous) {
        // The continuous batch preview already includes the count and validates the message.
        form.addEventListener('continuous-preview', startPreview);
        form.addEventListener('continuous-reset', function () {
            clearSession();
            preview.hidden = true;
        });
    } else {
        start.addEventListener('click', startPreview);
        if (dialog) {
            dialog.addEventListener('click', function (event) {
                if (event.target === dialog || event.target.closest('[data-draft-preview-close]')) dialog.close();
            });
            dialog.addEventListener('close', function () {
                clearSession();
                preview.hidden = true;
                start.focus?.();
            });
        }
    }
    if (reload) reload.addEventListener('click', function () {
        if (session) loadPage(session, session.requestedPage);
    });
    previous.addEventListener('click', function () { if (session) loadPage(session, session.page - 1); });
    next.addEventListener('click', function () { if (session?.page) loadPage(session, session.page + 1); });
    retryCount.addEventListener('click', function () { if (session) loadCount(session); });
})();
