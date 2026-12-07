(function () {
    'use strict';

    function mount(doc, win) {
        const embedded = win.DidaShoplineWorkspace
            || new URL(win.location.href).searchParams.get('embedded') === '1';
        const number = new Intl.NumberFormat('zh-CN');
        const statusLabels = { QUEUED: '等待处理', RUNNING: '处理中', COMPLETED: '已完成', FAILED: '失败' };
        const pending = task => task.status === 'QUEUED' || task.status === 'RUNNING';
        let current = null;

        async function request(url, options = {}) {
            const client = embedded ? win.ShopifyEmbeddedRequests : win;
            if (!client || typeof client.fetch !== 'function') throw new Error('当前环境无法发起标签调整。');
            const response = await client.fetch(new URL(url, win.location.href).href, {
                credentials: 'same-origin', headers: { Accept: 'application/json' }, ...options
            });
            const data = await response.json().catch(() => null);
            if (!response.ok || !data) {
                const error = new Error((data && (data.message || data.errorMessage)) || '请求失败，请稍后重试。');
                error.status = response.status;
                throw error;
            }
            return data;
        }

        function urlFor(path, values) {
            const url = new URL(path, win.location.href);
            Object.entries(values).forEach(([key, value]) => url.searchParams.set(key, value));
            return url.href;
        }

        function isOpen(state) {
            return current === state && state.dialog.isConnected && state.dialog.open;
        }

        function node(tag, text, className) {
            const element = doc.createElement(tag);
            if (text !== undefined) element.textContent = text;
            if (className) element.className = className;
            return element;
        }

        function renderTasks(state) {
            const rows = state.tasks.map(task => {
                const row = node('li', undefined, 'import-tag-adjustment-task');
                const heading = node('div', undefined, 'import-tag-adjustment-task-heading');
                heading.append(node('strong', (task.action === 'REMOVE' ? '移除标签 ' : '添加标签 ') + task.tag));
                heading.append(node('span', statusLabels[task.status] || task.status));
                row.append(heading);
                if (task.createdAt) {
                    const created = node('time', task.createdAt);
                    created.setAttribute('datetime', task.createdAt);
                    created.setAttribute('data-browser-time', task.createdAt);
                    row.append(created);
                }
                if (pending(task) || task.status === 'FAILED') {
                    const processed = Number(task.processedRows) || 0;
                    const total = Number(task.totalRows) || 0;
                    if (total > 0) {
                        const progress = node('progress');
                        progress.max = total;
                        progress.value = Math.min(processed, total);
                        progress.setAttribute('aria-label', '标签调整进度');
                        row.append(progress);
                    }
                    row.append(node('p', '已处理 ' + number.format(processed) + ' / ' + number.format(total) + ' 行'));
                }
                row.append(node('p', '匹配 ' + number.format(task.matched) + ' 位 · 预计变更 '
                    + number.format(task.plannedChanges) + ' 位 · 已变更 ' + number.format(task.changed) + ' 位'));
                if (task.errorMessage) row.append(node('p', task.errorMessage, 'import-tag-adjustment-error'));
                return row;
            });
            state.history.replaceChildren(...rows);
            state.historyStatus.textContent = rows.length ? '' : '这个批次还没有标签调整记录。';
            if (win.BrowserTime) win.BrowserTime.formatRoot(state.history);
        }

        async function refreshTasks(state) {
            win.clearTimeout(state.poll);
            if (!isOpen(state)) return;
            const requestId = ++state.historyRequest;
            let retry = false;
            try {
                const data = await request(urlFor(state.dialog.dataset.tasksUrl, { shop: state.shop, jobId: state.jobId }));
                if (!isOpen(state) || requestId !== state.historyRequest) return;
                if (!Array.isArray(data.tasks)) throw new Error('暂时无法读取最近的调整记录。');
                state.tasks = data.tasks;
                renderTasks(state);
                retry = state.tasks.some(pending);
            } catch (error) {
                if (!isOpen(state) || requestId !== state.historyRequest) return;
                state.historyStatus.textContent = '暂时无法读取调整记录，正在重试。';
                retry = true;
            }
            if (retry) state.poll = win.setTimeout(() => refreshTasks(state), 2500);
        }

        async function suggestTags(state) {
            const input = state.form.elements.tag;
            const term = input.value.trim();
            const requestId = ++state.tagRequest;
            try {
                const data = await request(urlFor(state.dialog.dataset.tagsUrl, { shop: state.shop, q: term }));
                if (!isOpen(state) || requestId !== state.tagRequest || input.value.trim() !== term) return;
                const tags = Array.isArray(data) ? data : data.items;
                if (!Array.isArray(tags)) return;
                input.list.replaceChildren(...tags.filter(tag => typeof tag === 'string').map(tag => {
                    const option = node('option');
                    option.value = tag;
                    return option;
                }));
            } catch (error) {
                // Suggestions are optional. The label can still be entered directly.
            }
        }

        function invalidatePreview(state) {
            state.previewRequest++;
            state.selection = null;
            state.confirm.disabled = true;
            state.summary.hidden = true;
            state.previewButton.disabled = false;
        }

        async function previewChanges(state) {
            invalidatePreview(state);
            const requestId = state.previewRequest;
            const action = state.form.elements.action.value;
            const tag = state.form.elements.tag.value.trim();
            if (!tag) {
                state.status.textContent = '请先输入客户标签。';
                state.form.elements.tag.focus();
                return;
            }
            state.previewButton.disabled = true;
            state.status.textContent = '正在核对这个批次的客户…';
            try {
                const data = await request(urlFor(state.dialog.dataset.previewUrl,
                    { shop: state.shop, jobId: state.jobId, action, tag }));
                if (!isOpen(state) || requestId !== state.previewRequest) return;
                const [matched, changed, successfulRows] = [data.matched, data.changed, data.successfulRows].map(Number);
                if (![matched, changed, successfulRows].every(n => Number.isSafeInteger(n) && n >= 0)) {
                    throw new Error('暂时无法确认预计变更数量。');
                }
                state.summary.querySelector('[data-preview-successful]').textContent = number.format(successfulRows);
                state.summary.querySelector('[data-preview-matched]').textContent = number.format(matched);
                state.summary.querySelector('[data-preview-changed]').textContent = number.format(changed);
                state.summary.hidden = false;
                if (changed === 0) {
                    state.status.textContent = '这个批次没有需要调整该标签的客户。';
                    return;
                }
                const requestToken = Array.from(win.crypto.getRandomValues(new Uint8Array(16)),
                    byte => byte.toString(16).padStart(2, '0')).join('');
                state.selection = { action, tag, expectedMatched: matched, expectedChanged: changed, requestToken };
                state.confirm.disabled = false;
                state.status.textContent = '请确认本次操作。';
            } catch (error) {
                if (isOpen(state) && requestId === state.previewRequest) state.status.textContent = error.message;
            } finally {
                if (isOpen(state) && requestId === state.previewRequest) state.previewButton.disabled = false;
            }
        }

        async function submitChanges(state) {
            if (state.submitting || !state.selection) return;
            const selection = state.selection;
            if (state.form.elements.action.value !== selection.action
                    || state.form.elements.tag.value.trim() !== selection.tag) {
                invalidatePreview(state);
                state.status.textContent = '操作或标签已更改，请重新预览。';
                return;
            }
            state.submitting = true;
            const controls = [state.form.elements.action, state.form.elements.tag, state.previewButton, state.confirm, state.close];
            controls.forEach(control => { control.disabled = true; });
            state.status.textContent = '正在提交标签调整…';
            try {
                const task = await request(state.dialog.dataset.tasksUrl, {
                    method: 'POST',
                    body: new URLSearchParams({ shop: state.shop, jobId: state.jobId, ...selection })
                });
                if (!isOpen(state)) return;
                if (!task.taskId) throw new Error('暂时无法确认是否已提交，请查看最近调整。');
                invalidatePreview(state);
                state.tasks = [task, ...state.tasks.filter(item => item.taskId !== task.taskId)];
                renderTasks(state);
                state.status.textContent = '标签调整任务已提交，进度在下方更新。';
            } catch (error) {
                if (!isOpen(state)) return;
                if (error.status === 409) invalidatePreview(state);
                state.status.textContent = error.message;
            } finally {
                if (isOpen(state)) {
                    state.submitting = false;
                    controls.forEach(control => { control.disabled = false; });
                    state.confirm.disabled = !state.selection;
                    refreshTasks(state);
                }
            }
        }

        function openAdjustment(button) {
            const dialog = doc.querySelector('[data-import-tag-adjustment-dialog]');
            if (!dialog || dialog.open || typeof dialog.showModal !== 'function') return;
            const form = dialog.querySelector('[data-import-tag-adjustment-form]');
            form.reset();
            const state = {
                dialog, form, shop: dialog.dataset.shop, jobId: button.dataset.jobId,
                status: dialog.querySelector('[data-adjustment-status]'),
                summary: dialog.querySelector('[data-adjustment-preview-summary]'),
                confirm: dialog.querySelector('[data-adjustment-confirm]'),
                previewButton: form.querySelector('[type="submit"]'),
                history: dialog.querySelector('[data-adjustment-history]'),
                historyStatus: dialog.querySelector('[data-adjustment-history-status]'),
                close: dialog.querySelector('[data-adjustment-close]'),
                tasks: [], previewRequest: 0, historyRequest: 0, tagRequest: 0
            };
            current = state;
            invalidatePreview(state);
            state.history.replaceChildren();
            state.status.textContent = '';
            state.historyStatus.textContent = '正在加载调整记录…';
            dialog.querySelector('[data-adjustment-batch]').textContent = '导入批次 ' + state.jobId;
            form.elements.tag.list.replaceChildren();
            dialog.showModal();
            refreshTasks(state);
            suggestTags(state);
        }

        doc.addEventListener('click', event => {
            const button = event.target.closest('[data-import-tag-adjustment-open]');
            if (button) {
                openAdjustment(button);
            } else if (current && isOpen(current)) {
                if (event.target.closest('[data-adjustment-confirm]')) submitChanges(current);
                if (event.target.closest('[data-adjustment-close]') && !current.submitting) current.dialog.close();
            }
        });
        doc.addEventListener('submit', event => {
            if (!current || event.target !== current.form) return;
            event.preventDefault();
            if (!current.submitting) previewChanges(current);
        });
        doc.addEventListener('input', event => {
            const state = current;
            if (!state || event.target !== state.form.elements.tag) return;
            invalidatePreview(state);
            state.status.textContent = '';
            win.clearTimeout(state.tagDelay);
            state.tagDelay = win.setTimeout(() => { if (isOpen(state)) suggestTags(state); }, 180);
        });
        doc.addEventListener('change', event => {
            if (!current || event.target !== current.form.elements.action) return;
            invalidatePreview(current);
            current.status.textContent = '';
        });
        doc.addEventListener('cancel', event => {
            if (current && event.target === current.dialog && current.submitting) event.preventDefault();
        }, true);
        doc.addEventListener('close', event => {
            if (!current || event.target !== current.dialog) return;
            win.clearTimeout(current.poll);
            win.clearTimeout(current.tagDelay);
            current = null;
        }, true);
    }

    if (typeof module === 'object' && module.exports) module.exports = mount;
    else mount(document, window);
}());
