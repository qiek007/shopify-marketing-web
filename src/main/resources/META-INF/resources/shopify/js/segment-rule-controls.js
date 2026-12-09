(function (global) {
    'use strict';

    var timeOperators = ['EXISTS', 'BEFORE', 'AFTER', 'ON_OR_AFTER'];
    var operatorsByField = {
        ALL_CUSTOMERS: ['EXISTS'], SEARCH_TEXT: ['CONTAINS'],
        CONSENT_STATE: ['EQ', 'NE'], ORDER_COUNT: ['EQ', 'GTE', 'LTE'],
        TOTAL_SPENT: ['EQ', 'GTE', 'LTE'], TAG: ['EQ', 'CONTAINS'], NO_TAG: ['EXISTS'],
        LAST_ORDER_AT: timeOperators, RECENCY_DAYS: ['EQ', 'GTE', 'LTE'],
        LAST_ACTIVITY_AT: timeOperators, CUSTOMER_CREATED_AT: ['BEFORE', 'AFTER'],
        EMAIL: ['EQ', 'NE', 'CONTAINS'], CUSTOMER_NAME: ['CONTAINS'],
        LOCALE: ['EQ', 'NE'], ACCOUNT_STATE: ['EQ', 'NE'],
        WEB_VIEWED_AT: timeOperators, WEB_CARTED_AT: timeOperators,
        EMAIL_DELIVERED_AT: timeOperators, EMAIL_OPENED_AT: timeOperators,
        EMAIL_CLICKED_AT: timeOperators, EMAIL_FAILED_AT: timeOperators,
        EMAIL_DELIVERED_NOT_OPENED_AT: timeOperators,
        EMAIL_OPENED_NOT_CLICKED_AT: timeOperators
    };
    var dictionaries = {
        CONSENT_STATE: {
            label: '营销订阅状态',
            options: [['SUBSCRIBED', '已订阅'], ['NOT_SUBSCRIBED', '未订阅'], ['UNSUBSCRIBED', '已退订']]
        },
        ACCOUNT_STATE: {
            label: 'Shopify 账号状态',
            options: [['ENABLED', '已激活'], ['DISABLED', '未激活'], ['INVITED', '已邀请'], ['DECLINED', '已拒绝邀请']]
        }
    };
    var originalOperators = new WeakMap();
    var shopTags = new WeakMap();
    var shopLocales = new WeakMap();
    var languageNames = typeof Intl.DisplayNames === 'function'
            ? new Intl.DisplayNames(['zh-CN'], {type: 'language', fallback: 'none'}) : null;

    function showOperators(operator, allowed) {
        var options = originalOperators.get(operator);
        if (!options) {
            options = Array.from(operator.options).filter(function (option) {
                return option.dataset.originalOption !== 'true';
            });
            originalOperators.set(operator, options);
        }
        var current = operator.value;
        operator.replaceChildren.apply(operator, options.filter(function (option) {
            option.disabled = false;
            return allowed.includes(option.value);
        }));
        operator.value = allowed.includes(current) ? current : allowed[0];
    }

    function createValueSelect(value, label) {
        var control = document.createElement('div');
        control.dataset.segmentValueControl = '';
        control.style.display = 'grid';
        control.style.gap = '4px';
        control.style.minWidth = '0';
        var select = document.createElement('select');
        select.setAttribute('aria-label', label);
        select.required = value.required;
        select.addEventListener('change', function () { value.value = select.value; });
        control.appendChild(select);
        value.type = 'hidden';
        value.insertAdjacentElement('afterend', control);
        return select;
    }

    function renderValueOptions(select, current, options, placeholder) {
        var empty = new Option(placeholder, '');
        empty.disabled = true;
        select.replaceChildren(empty);
        options.forEach(function (option) { select.add(new Option(option[1], option[0])); });
        if (current && !options.some(function (option) { return option[0] === current; })) {
            select.add(new Option('当前值：' + current, current));
        }
        select.value = current;
    }

    function showDictionary(value, dictionary) {
        var select = createValueSelect(value, dictionary.label);
        var normalized = value.value.trim().toUpperCase();
        var known = dictionary.options.some(function (option) { return option[0] === normalized; });
        value.value = known ? normalized : '';
        renderValueOptions(select, value.value, dictionary.options, '请选择' + dictionary.label);
    }

    function fetchShopOptions(form, endpoint, query) {
        var url = new URL(endpoint, document.baseURI);
        url.searchParams.set('shop', form.elements.namedItem('shop').value);
        if (query) url.searchParams.set('q', query);
        return global.fetch(url, {
            credentials: 'same-origin', headers: {Accept: 'application/json'}
        }).then(function (response) {
            if (!response.ok) throw new Error('Customer options unavailable');
            return response.json();
        });
    }

    function fetchTags(form, query) {
        return fetchShopOptions(form, form.dataset.segmentTagOptionsUrl, query).then(function (tags) {
            if (!Array.isArray(tags)) throw new Error('Invalid tag options');
            return tags.filter(function (tag) {
                return typeof tag === 'string' && tag.trim() && tag !== '__UNTAGGED__';
            });
        });
    }

    function showTagOptions(value) {
        var form = value.form;
        var select = createValueSelect(value, '客户标签');
        var allTags, timer, searchVersion = 0, loading = false;

        function render(tags, placeholder) {
            if (!select.isConnected) return;
            renderValueOptions(select, value.value, tags.map(function (tag) { return [tag, tag]; }), placeholder);
        }

        function addSearch() {
            var search = document.createElement('input');
            search.type = 'search';
            search.maxLength = 100;
            search.dataset.segmentOptionSearch = '';
            search.placeholder = '搜索已存在的标签';
            search.setAttribute('aria-label', '搜索客户标签');
            select.insertAdjacentElement('beforebegin', search);
            search.addEventListener('keydown', function (event) {
                if (event.key === 'Enter') event.preventDefault();
            });
            search.addEventListener('input', function () {
                clearTimeout(timer);
                var query = search.value.trim();
                var version = ++searchVersion;
                if (!query) {
                    render(allTags, '请选择客户标签');
                    return;
                }
                timer = setTimeout(function () {
                    fetchTags(form, query).then(function (tags) {
                        if (version === searchVersion) render(tags, tags.length ? '请选择客户标签' : '没有匹配的标签');
                    }).catch(function () {
                        if (version === searchVersion) render([], '标签搜索失败，请重试');
                    });
                }, 200);
            });
        }

        function loadTags() {
            if (loading || allTags) return;
            loading = true;
            render([], '正在加载标签…');
            var request = shopTags.get(form);
            if (!request) {
                request = fetchTags(form).catch(function (error) {
                    shopTags.delete(form);
                    throw error;
                });
                shopTags.set(form, request);
            }
            request.then(function (tags) {
                allTags = tags;
                render(tags, tags.length ? '请选择客户标签' : '当前店铺没有可选标签');
                if (tags.length >= 200 && select.isConnected) addSearch();
            }).catch(function () {
                render([], '标签加载失败，重新聚焦后重试');
            }).finally(function () { loading = false; });
        }

        select.addEventListener('focus', loadTags);
        loadTags();
    }

    function localeLabel(locale) {
        if (languageNames) {
            try {
                var label = languageNames.of(locale.replaceAll('_', '-'));
                if (label && label !== locale) return label + ' · ' + locale;
            } catch (invalidLocale) {
                // Keep a nonstandard stored locale selectable by its original code.
            }
        }
        return locale;
    }

    function showLocaleOptions(value) {
        var form = value.form;
        var select = createValueSelect(value, '语言地区');
        var loading = false, loaded = false;

        function loadLocales() {
            if (loading || loaded) return;
            loading = true;
            renderValueOptions(select, value.value, [], '正在加载语言地区…');
            var request = shopLocales.get(form);
            if (!request) {
                request = fetchShopOptions(form, form.dataset.segmentLocaleOptionsUrl).then(function (body) {
                    if (!body || !Array.isArray(body.items)) throw new Error('Invalid locale options');
                    return body.items.map(function (locale) { return [locale, localeLabel(locale)]; });
                }).catch(function (error) {
                    shopLocales.delete(form);
                    throw error;
                });
                shopLocales.set(form, request);
            }
            request.then(function (options) {
                loaded = true;
                if (!select.isConnected) return;
                var normalized = value.value.toLowerCase();
                var known = options.some(function (option) { return option[0] === normalized; });
                renderValueOptions(select, known ? normalized : value.value, options,
                        options.length ? '请选择语言地区' : '当前店铺暂无语言地区');
            }).catch(function () {
                if (select.isConnected) {
                    renderValueOptions(select, value.value, [], '语言地区加载失败，重新聚焦后重试');
                }
            }).finally(function () { loading = false; });
        }

        select.addEventListener('focus', loadLocales);
        loadLocales();
    }

    function usesDictionary(field) {
        return field === 'TAG' || field === 'LOCALE' || Boolean(dictionaries[field]);
    }

    function sync(row, keepValueType) {
        var field = row.querySelector('select[name="fields"]');
        var operator = row.querySelector('select[name="operators"]');
        var value = row.querySelector('input[name="values"]');
        var previous = row.dataset.segmentField;
        var control = row.querySelector('[data-segment-value-control]');
        if (control) control.remove();
        if (previous && previous !== field.value &&
                (usesDictionary(previous) || usesDictionary(field.value))) {
            value.value = '';
        }

        var behavior = global.SegmentBehaviorMetric &&
                global.SegmentBehaviorMetric.sync(row, field, operator, value);
        row.dataset.segmentField = field.value;
        if (behavior) {
            showOperators(operator, ['EXISTS']);
            return;
        }
        showOperators(operator, operatorsByField[field.value] || ['EQ']);
        if (keepValueType && !usesDictionary(field.value)) return;
        var numeric = ['ORDER_COUNT', 'TOTAL_SPENT', 'RECENCY_DAYS'].includes(field.value);
        var dated = field.value.endsWith('_AT');
        var fixed = operator.value === 'EXISTS';
        value.type = fixed ? 'text' : numeric ? 'number' : dated ? 'date' : 'text';
        if (numeric) {
            value.min = '0';
            value.step = field.value === 'TOTAL_SPENT' ? '0.01' : '1';
        } else {
            value.removeAttribute('min');
            value.removeAttribute('step');
        }
        if (fixed) value.value = 'true';
        value.readOnly = fixed;
        value.classList.toggle('fixed-rule-value', fixed);
        if (dictionaries[field.value]) showDictionary(value, dictionaries[field.value]);
        if (field.value === 'TAG') showTagOptions(value);
        if (field.value === 'LOCALE') showLocaleOptions(value);
    }

    global.SegmentRuleControls = {
        sync: sync,
        showOperators: showOperators,
        supportsField: function (field) {
            return Object.prototype.hasOwnProperty.call(operatorsByField, field);
        }
    };
}(window));
