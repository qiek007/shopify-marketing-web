(function (global) {
    'use strict';
    var states = new WeakMap();
    var nextId = 0;
    var limit = 20;

    function decode(operator, value) {
        var mode = operator === 'TAG_ALL' ? 'ALL' : operator === 'TAG_NONE' || operator === 'NE' ? 'NONE' : 'ANY';
        var tags = operator.startsWith('TAG_') ? JSON.parse(value) : value ? [value] : [];
        return {mode: mode, tags: tags};
    }

    function encode(tags, mode) {
        if (!tags.length || (tags.length === 1 && mode !== 'ALL')) {
            return {operator: mode === 'NONE' ? 'NE' : 'EQ', value: tags[0] || ''};
        }
        return {operator: 'TAG_' + mode, value: JSON.stringify(tags)};
    }

    function mount(value, operator, loadTags, showOperators) {
        var state = states.get(value);
        var contains = operator.value === 'CONTAINS';
        if (!state) {
            state = decode(operator.value, contains ? '' : value.value);
            state.keyword = contains ? value.value : '';
            state.includeMode = state.mode === 'ALL' ? 'ALL' : 'ANY';
            states.set(value, state);
        }
        var exclude = operator.value === 'NE' || operator.value === 'TAG_NONE';
        state.mode = exclude ? 'NONE' : state.includeMode;
        function sync() {
            var encoded = encode(state.tags, state.mode);
            var allowed = [exclude ? 'EQ' : encoded.operator, exclude ? encoded.operator : 'NE', 'CONTAINS'];
            showOperators(operator, allowed);
            operator.value = contains ? 'CONTAINS' : encoded.operator;
            value.value = contains ? state.keyword : encoded.value;
        }
        if (contains) sync();
        value.readOnly = false;
        value.classList.remove('fixed-rule-value');
        if (contains) {
            value.type = 'text';
            value.placeholder = '输入标签名中的文字，例如 2026';
            value.oninput = function () { state.keyword = value.value; };
            return;
        }
        mountList(value, state, sync, exclude, loadTags, null);
    }

    function mountCampaigns(value) {
        var campaigns = new Map();
        var options = document.getElementById('segment-campaign-options');
        Array.from(options.options).forEach(function (item) {
            campaigns.set(item.value, item.textContent.trim() + ' · ' + item.value.slice(-6));
        });
        var state = {tags: value.value ? JSON.parse(value.value) : []};
        mountList(value, state, function () {
            value.value = state.tags.length ? JSON.stringify(state.tags) : '';
        }, false, null, campaigns, options.dataset.available === 'false');
    }

    function mountList(value, state, sync, exclude, loadTags, campaigns, unavailable) {
        var noun = campaigns ? '营销活动' : '客户标签';
        function labelFor(id) {
            return campaigns ? campaigns.get(id) || ('不可用活动 · ' + id) : id;
        }
        value.type = 'hidden';
        value.oninput = null;
        var picker = document.createElement('details');
        picker.className = 'segment-tag-picker';
        picker.dataset.segmentValueControl = '';
        picker.innerHTML = '<summary><span></span></summary><div class="stp-panel">'
            + '<div class="stp-tools"><input type="search" data-segment-option-search autocomplete="off" aria-label="搜索客户标签" placeholder="搜索客户标签" maxlength="100">'
            + '<div class="stp-modes" role="radiogroup" aria-label="标签匹配方式"></div></div>'
            + '<div class="stp-list"></div><div class="stp-status" role="status"></div></div>';
        value.insertAdjacentElement('afterend', picker);
        var summary = picker.querySelector('summary');
        var search = picker.querySelector('input');
        var modes = picker.querySelector('.stp-modes');
        var list = picker.querySelector('.stp-list');
        var status = picker.querySelector('.stp-status');
        var name = 'segmentTagMode' + (++nextId);
        var version = 0, timer, results = [], message = '';
        var labels = {ANY: '满足任意一个', ALL: '必须拥有全部', NONE: '排除任一标签'};
        function choice(type, text, checked) {
            var label = document.createElement('label');
            var input = document.createElement('input');
            input.type = type;
            input.checked = checked;
            label.append(input, document.createTextNode(text));
            return input;
        }
        if (campaigns) {
            search.placeholder = '搜索活动名称、日期或编号';
            search.setAttribute('aria-label', '搜索营销活动');
            modes.removeAttribute('role');
            modes.removeAttribute('aria-label');
            modes.textContent = '以正式收件人名单为准，测试发送不计入';
        } else if (exclude) {
            modes.removeAttribute('role');
            modes.textContent = '拥有任一所选标签即排除';
        } else {
            ['ANY', 'ALL'].forEach(function (mode) {
                var radio = choice('radio', labels[mode], mode === state.mode);
                radio.name = name;
                radio.value = mode;
                radio.addEventListener('change', function () {
                    state.mode = state.includeMode = mode;
                    update();
                });
                modes.appendChild(radio.parentElement);
            });
        }

        function update() {
            sync();
            var text = state.tags.length
                ? (campaigns ? '' : labels[state.mode] + ' · ') + state.tags.map(labelFor).join('、')
                : exclude ? '选择要排除的标签（多选）' : '选择' + noun + '（多选）';
            summary.firstElementChild.textContent = text;
            summary.title = text;
            var missing = campaigns && state.tags.some(function (id) { return !campaigns.has(id); });
            search.setCustomValidity(missing ? '请移除不可用的活动' : state.tags.length ? '' : '请至少选择一个' + noun);
            list.querySelectorAll('input').forEach(function (box) {
                box.disabled = !box.checked && state.tags.length >= limit;
            });
            status.textContent = message || (state.tags.length >= limit ? '已选 20 个' + noun + '，已达上限' : '');
            status.hidden = !status.textContent;
        }
        function render() {
            var query = search.value.trim().toLowerCase();
            var seen = new Set();
            list.replaceChildren();
            state.tags.concat(results).forEach(function (tag) {
                var key = campaigns ? tag : tag.toLowerCase();
                var label = labelFor(tag);
                if (seen.has(key) || !(label + ' ' + tag).toLowerCase().includes(query)) return;
                seen.add(key);
                var box = choice('checkbox', label, state.tags.includes(tag));
                if (campaigns) box.parentElement.title = tag;
                box.addEventListener('change', function () {
                    if (box.checked) state.tags.push(tag);
                    else state.tags = state.tags.filter(function (item) { return item !== tag; });
                    update();
                });
                list.appendChild(box.parentElement);
            });
            if (!seen.size && !message) message = query ? '没有匹配的' + noun : '当前店铺没有可选的' + noun;
            update();
        }
        function load() {
            var request = ++version;
            clearTimeout(timer);
            var query = search.value.trim();
            if (campaigns) {
                results = Array.from(campaigns.keys());
                message = unavailable ? '暂时无法获取营销活动列表，请稍后刷新页面' : '';
                render();
                return;
            }
            results = [];
            message = '正在加载标签…';
            render();
            timer = setTimeout(function () {
                if (!picker.isConnected) return;
                loadTags(query).then(function (tags) {
                    if (!picker.isConnected || request !== version) return;
                    results = tags;
                    message = '';
                    render();
                }).catch(function () {
                    if (!picker.isConnected || request !== version) return;
                    message = '标签加载失败，请重新打开或搜索';
                    render();
                });
            }, query ? 180 : 0);
        }
        picker.addEventListener('toggle', function () {
            if (!picker.open) return;
            search.value = '';
            load();
            search.focus({preventScroll: true});
        });
        search.addEventListener('input', load);
        search.addEventListener('invalid', function () { picker.open = true; });
        picker.addEventListener('keydown', function (event) {
            if (event.key === 'Enter' && event.target === search) event.preventDefault();
            if (event.key === 'Escape') {
                event.preventDefault();
                picker.open = false;
                summary.focus();
            }
        });
        picker.addEventListener('focusout', function (event) {
            if (event.relatedTarget && !picker.contains(event.relatedTarget)) picker.open = false;
        });
        update();
    }

    if (global.document) {
        global.document.addEventListener('click', function (event) {
            global.document.querySelectorAll('.segment-tag-picker[open]').forEach(function (picker) {
                if (!picker.contains(event.target)) picker.open = false;
            });
        });
    }
    global.SegmentTagPicker = {mount: mount, mountCampaigns: mountCampaigns, encode: encode, decode: decode, reset: function (value) {
        states.delete(value);
        value.oninput = null;
        value.placeholder = '输入条件值';
    }};
}(window));
