(function (global) {
    'use strict';

    var relativeOperators = ['WITHIN_LAST_DAYS', 'OLDER_THAN_DAYS'];
    var timeOperators = ['EXISTS', 'BEFORE', 'AFTER', 'ON_OR_AFTER'].concat(relativeOperators);
    var metricOperators = ['EXISTS'].concat(relativeOperators);
    var metricLabels = {EXISTS: '固定日期范围', WITHIN_LAST_DAYS: '最近 N 个自然日', OLDER_THAN_DAYS: 'N 天前及更早'};
    var operatorsByField = {
        ALL_CUSTOMERS: ['EXISTS'], SEARCH_TEXT: ['CONTAINS'],
        CONSENT_STATE: ['EQ', 'NE'], SUPPRESSED: ['EQ'], HAS_PHONE: ['EQ'], PHONE_REGION: ['EQ'], ORDER_COUNT: ['EQ', 'GTE', 'LTE'],
        TOTAL_SPENT: ['EQ', 'GTE', 'LTE'], TAG: ['EQ', 'NE', 'CONTAINS'], NO_TAG: ['EXISTS'],
        CAMPAIGN_PARTICIPATION: ['CAMPAIGN_ANY', 'CAMPAIGN_ALL', 'CAMPAIGN_NONE'],
        LAST_ORDER_AT: timeOperators, RECENCY_DAYS: ['EQ', 'GTE', 'LTE'].concat(relativeOperators),
        LAST_ACTIVITY_AT: timeOperators, CUSTOMER_CREATED_AT: ['BEFORE', 'AFTER', 'ON_OR_AFTER'].concat(relativeOperators),
        EMAIL: ['EQ', 'NE', 'CONTAINS', 'NOT_CONTAINS'], CUSTOMER_NAME: ['CONTAINS'],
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
        HAS_PHONE: {
            label: '是否有手机号',
            options: [['YES', '是'], ['NO', '否']]
        },
        SUPPRESSED: {
            label: '是否在抑制名单中',
            options: [['YES', '是'], ['NO', '否']]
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
            if (metricLabels[option.value]) {
                if (!option.dataset.originalLabel) option.dataset.originalLabel = option.textContent;
                option.textContent = allowed === metricOperators ? metricLabels[option.value] : option.dataset.originalLabel;
            }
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

    // A single form value keeps the rules, preview, copy and export payloads identical.
    function showPhoneRegions(value) {
        var pick = createValueSelect(value, '添加手机号归属地');
        pick.required = false;
        var display = typeof Intl.DisplayNames === 'function'
            ? new Intl.DisplayNames(['zh-CN'], {type: 'region', fallback: 'none'}) : null;
        var selected = Array.from(new Set(value.value.toUpperCase().split(/[,，]/).map(function (v) {
            return v.trim();
        }).filter(Boolean)));
        var codes = ('HK MO TW CN SG MY US CA GB AU NZ JP KR IN ID PH VN TH DE FR IT ES AE BR MX ' +
            'AD AF AG AI AL AM AO AQ AR AS AT AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BS BT BV BW BY BZ ' +
            'CC CD CF CG CH CI CK CL CM CO CR CU CV CW CX CY CZ DJ DK DM DO DZ EC EE EG EH ER ET FI FJ FK FM FO ' +
            'GA GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HM HN HR HT HU IE IL IM IO IQ IR IS JE JM JO ' +
            'KE KG KH KI KM KN KP KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MP MQ MR MS MT MU MV MW MZ ' +
            'NA NC NE NF NG NI NL NO NP NR NU OM PA PE PF PG PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW ' +
            'SA SB SC SD SE SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TJ TK TL TM TN TO TR TT TV TZ ' +
            'UA UG UM UY UZ VA VC VE VG VI VU WF WS XK YE YT ZA ZM ZW').split(' ');
        var chips = document.createElement('div');
        chips.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px';
        pick.parentNode.appendChild(chips);
        function title(code) {
            var name = display && /^[A-Z]{2}$/.test(code) && display.of(code);
            return name ? name+' · '+code : code;
        }
        function draw() {
            value.value = selected.join(',');
            pick.required = selected.length === 0;
            pick.replaceChildren(new Option(selected.length ? '继续添加归属地（任一匹配）' : '请选择归属地，可多选', ''));
            pick.disabled = selected.length >= 30;
            codes.forEach(function (code) {
                if (!selected.includes(code)) pick.add(new Option(title(code), code));
            });
            chips.replaceChildren();
            selected.forEach(function (code) {
                var remove = document.createElement('button');
                remove.type = 'button';
                remove.className = 'action-button';
                remove.textContent = title(code)+' ×';
                remove.setAttribute('aria-label','移除 '+title(code));
                remove.onclick = function () {
                    selected = selected.filter(function (v) { return v !== code; });
                    draw();
                    value.dispatchEvent(new Event('input',{bubbles:true}));
                };
                chips.appendChild(remove);
            });
        }
        pick.addEventListener('change', function () {
            if (pick.value && !selected.includes(pick.value)) selected.push(pick.value);
            draw();
            value.dispatchEvent(new Event('input',{bubbles:true}));
        });
        draw();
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

    function loadShopTags(form, query) {
        if (query) return fetchTags(form, query);
        if (!shopTags.has(form)) {
            shopTags.set(form, fetchTags(form).catch(function (error) {
                shopTags.delete(form);
                throw error;
            }));
        }
        return shopTags.get(form);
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
        return field === 'PHONE_REGION' || field === 'CAMPAIGN_PARTICIPATION' || field === 'TAG' || field === 'LOCALE' || Boolean(dictionaries[field]);
    }

    function sync(row, keepValueType) {
        var field = row.querySelector('select[name="fields"]');
        var operator = row.querySelector('select[name="operators"]');
        var value = row.querySelector('input[name="values"]');
        var previous = row.dataset.segmentField;
        if (previous === 'TAG' && field.value !== 'TAG') global.SegmentTagPicker.reset(value);
        var control = row.querySelector('[data-segment-value-control]');
        if (control) control.remove();
        if (previous && previous !== field.value &&
                (usesDictionary(previous) || usesDictionary(field.value))) {
            value.value = '';
        }

        var lastMode = row.dataset.timeMode;
        if (lastMode === 'days') {
            row.dataset.relativeDays = value.value;
            value.removeAttribute('max');
            value.removeAttribute('title');
            value.placeholder = '输入条件值';
        }
        if (lastMode === 'date') row.dataset.fixedDate = value.value;
        var behavior = global.SegmentBehaviorMetric &&
                global.SegmentBehaviorMetric.sync(row, field, operator, value);
        row.dataset.segmentField = field.value;
        if (behavior) {
            delete row.dataset.timeMode;
            return;
        }
        if (field.value === 'TAG') {
            if (previous && previous !== 'TAG') showOperators(operator, ['EQ']);
            global.SegmentTagPicker.mount(value, operator, function (query) {
                return loadShopTags(value.form, query);
            }, showOperators);
            delete row.dataset.timeMode;
            return;
        }
        showOperators(operator, operatorsByField[field.value] || ['EQ']);
        if (field.value === 'CAMPAIGN_PARTICIPATION') {
            delete row.dataset.timeMode;
            global.SegmentTagPicker.mountCampaigns(value);
            return;
        }
        var dated = field.value.endsWith('_AT');
        if (dated && previous && !previous.endsWith('_AT') && !relativeOperators.includes(operator.value)) {
            operator.value = 'WITHIN_LAST_DAYS';
        }
        var relative = relativeOperators.includes(operator.value);
        var fixed = operator.value === 'EXISTS';
        var mode = relative ? 'days' : dated ? (fixed ? 'exists' : 'date') : '';
        if (lastMode && lastMode !== mode) value.value = '';
        if (previous && previous !== field.value && !lastMode && mode) value.value = '';
        if (mode && mode !== lastMode && !value.value) {
            if (relative) value.value = row.dataset.relativeDays || (operator.value === 'WITHIN_LAST_DAYS' ? '7' : '3');
            if (mode === 'date') value.value = row.dataset.fixedDate || '';
        }
        row.dataset.timeMode = mode;
        if (keepValueType && !mode && !usesDictionary(field.value)) return;
        var numeric = relative || ['ORDER_COUNT', 'TOTAL_SPENT', 'RECENCY_DAYS'].includes(field.value);
        // Preserve legacy ISO instants, which an HTML date input would silently clear.
        var calendar = dated && !fixed && !relative && !value.value.includes('T');
        value.type = numeric ? 'number' : calendar ? 'date' : 'text';
        if (relative) {
            value.max = '36500';
            value.title = '请输入 1 到 36500 的整数，每天按 24 小时计算';
            value.placeholder = '输入天数';
        }
        if (numeric) {
            value.min = relative ? '1' : '0';
            value.step = field.value === 'TOTAL_SPENT' ? '0.01' : '1';
        } else {
            value.removeAttribute('min');
            value.removeAttribute('step');
        }
        if (fixed) value.value = 'true';
        value.readOnly = fixed;
        value.classList.toggle('fixed-rule-value', fixed);
        if (dictionaries[field.value]) showDictionary(value, dictionaries[field.value]);
        if (field.value === 'LOCALE') showLocaleOptions(value);
        if (field.value === 'PHONE_REGION') showPhoneRegions(value);
    }

    global.SegmentRuleControls = {
        sync: sync,
        showOperators: showOperators,
        showMetricOperators: function (operator) { showOperators(operator, metricOperators); },
        supportsField: function (field) {
            return Object.prototype.hasOwnProperty.call(operatorsByField, field);
        }
    };
}(window));
