(function () {
    'use strict';

    function bodyFor(form, part, page, cursor) {
        var body = new FormData();
        form.forEach(function (value, key) {
            if (!['previewPage','previewPart','previewAfterType','previewAfterId'].includes(key)) {
                body.append(key, value);
            }
        });
        if (part) body.set('previewPart', part);
        body.set('previewPage', String(page));
        if (cursor) {
            body.set('previewAfterType', cursor.type);
            body.set('previewAfterId', cursor.id);
        }
        return body;
    }

    function create(request, view) {
        var current, sequence = 0;

        function reset() {
            sequence++;
            if (current) current.controller.abort();
            current = null;
        }

        async function count(state) {
            if (state !== current || state.pending) return;
            state.pending = true;
            try {
                view.summary(null);
                var html = await request(bodyFor(state.form, 'summary', 1), state.controller.signal);
                if (state !== current) return;
                view.summary(html);
                state.html = html;
            } catch (error) {
                if (state === current) view.summary(null, function () { count(state); });
            } finally {
                state.pending = false;
            }
        }

        async function load(form, page, fresh, signal) {
            var key = JSON.stringify(Array.from(form.entries()).filter(function (entry) {
                return entry[0] !== 'previewPage';
            }));
            page = Number(page);
            // A server-rendered full preview has a page number but no cursor history.
            if (!fresh && !current && view.legacy && view.legacy()) {
                var legacyToken = ++sequence;
                var full = await request(bodyFor(form, null, page), signal);
                if (legacyToken !== sequence || signal.aborted) return false;
                view.page(full, true);
                return true;
            }
            if (fresh || !current || key !== current.key) {
                reset();
                current = {key:key, form:form, cursors:[], controller:new AbortController()};
                page = 1;
            }
            var state = current, token = ++sequence;
            var cursor = state.cursors[page];
            if (page > 1 && !cursor) throw new Error('Missing preview cursor');
            var html = await request(bodyFor(form, 'page', page, cursor), signal);
            if (state !== current || token !== sequence || signal.aborted) return false;
            var slice = view.page(html);
            state.cursors.length = page + 1;
            if (slice.nextType && slice.nextId) {
                state.cursors[page + 1] = {type:slice.nextType, id:slice.nextId};
            }
            if (state.html) view.summary(state.html);
            else if (!state.started) {
                state.started = true;
                count(state);
            } else if (!state.pending) view.summary(null, function () { count(state); });
            return true;
        }
        return {load:load, reset:reset};
    }

    create.forElement = function (request, result) {
        var template = document.createElement('template');
        var slot;
        return create(request, {
            legacy: function () {
                return !slot && result.querySelector('[data-segment-summary]');
            },
            page: function (html, legacy) {
                template.innerHTML = html;
                slot = template.content.querySelector('[data-segment-slice]');
                if (legacy && template.content.querySelector('[data-segment-summary]')) {
                    result.replaceChildren(template.content);
                    return;
                }
                if (!slot) throw new Error('Invalid preview page');
                result.replaceChildren(template.content);
                return slot.dataset;
            },
            summary: function (html, retry) {
                if (html !== null) {
                    template.innerHTML = html;
                    var summary = template.content.querySelector('[data-segment-summary]');
                    if (!summary) throw new Error('Invalid preview summary');
                    slot.replaceChildren(summary);
                } else if (retry) {
                    var button = document.createElement('button');
                    button.type = 'button';
                    button.textContent = '汇总加载失败，点击重试';
                    button.addEventListener('click', retry, {once:true});
                    slot.replaceChildren(button);
                } else {
                    slot.textContent = '正在统计本次预览的客户数，您可以继续翻页。';
                }
            }
        });
    };
    if (typeof module !== 'undefined' && module.exports) module.exports = create;
    else window.SegmentPreviewPager = create;
})();
