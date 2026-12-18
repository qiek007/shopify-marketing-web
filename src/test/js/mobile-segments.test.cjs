const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
let segment;
try { segment = require('../../main/resources/META-INF/resources/shopify/mobile/segments.js'); }
catch (error) { if (error.code !== 'MODULE_NOT_FOUND') throw error; }

test('fixed segment dropdowns clear unsupported stored values and preserve known options', () => {
  const script = fs.readFileSync(path.resolve(__dirname,
    '../../main/resources/META-INF/resources/shopify/js/segment-rule-controls.js'), 'utf8');
  function render(fieldName, stored) {
    const field = {value:fieldName};
    const operator = {value:'EQ', options:[{value:'EQ',dataset:{}},{value:'NE',dataset:{}}],
      replaceChildren(...options){this.options=options;}};
    const value = {value:stored, required:true, removeAttribute(){}, classList:{toggle(){}}};
    const select = {options:[], setAttribute(){}, addEventListener(){},
      replaceChildren(...options){this.options=options;}, add(option){this.options.push(option);}};
    value.insertAdjacentElement=()=>{};
    const document = {createElement:tag=>tag==='select'?select:{dataset:{}, style:{}, appendChild(){}}};
    const row = {dataset:{}, querySelector:key=>({
      'select[name="fields"]':field, 'select[name="operators"]':operator, 'input[name="values"]':value
    })[key]};
    const window = {};
    vm.runInNewContext(script,{window, document, Option: function (label,key) {this.label=label;this.value=key;}});
    window.SegmentRuleControls.sync(row);
    return {value,select};
  }

  const invalid = render('CONSENT_STATE','former-value@example.invalid');
  assert.equal(invalid.value.value,'');
  assert.equal(invalid.select.value,'');
  assert.equal(invalid.select.required,true);
  assert.deepEqual(Array.from(invalid.select.options, option=>option.value),['','SUBSCRIBED','NOT_SUBSCRIBED','UNSUBSCRIBED']);
  const known = render('ACCOUNT_STATE',' enabled ');
  assert.equal(known.value.value,'ENABLED');
  assert.equal(known.select.value,'ENABLED');
  const suppressed = render('SUPPRESSED','YES');
  assert.deepEqual(suppressed.select.options.map(o=>o.label), ['请选择是否在抑制名单中','是','否']);
  assert.equal(suppressed.select.value,'YES');
  assert.equal(render('SUPPRESSED','NO').select.value,'NO');
  assert.equal(render('SUPPRESSED','unknown').value.value,'');
});

test('email keeps a saved exclusion and drops it when switching to customer name', () => {
  const base = path.resolve(__dirname, '../../main/resources/META-INF/resources');
  const window = {};
  vm.runInNewContext(fs.readFileSync(path.join(base, 'shopify/js/segment-rule-controls.js'), 'utf8'), {window});
  for (const theme of ['shopify', 'shopify-theme2']) {
    const markup = fs.readFileSync(path.join(base, 'WEB-INF', theme, 'fragments/segment-operator-options.jspf'), 'utf8');
    const field = {value:'EMAIL'};
    const operator = {value:'NOT_CONTAINS',
      options:Array.from(markup.matchAll(/<option value="(\w+)"[^>]*>([^<]*)/g),
        ([,value,label]) => ({value,label,dataset:{}})),
      replaceChildren(...options) { this.options = options; }};
    const row = {dataset:{}, querySelector:key => ({
      'select[name="fields"]':field, 'select[name="operators"]':operator, 'input[name="values"]':{}
    })[key]};
    window.SegmentRuleControls.sync(row, true);
    assert.deepEqual(operator.options.map(o => o.label), ['等于', '不等于', '包含', '不包含']);
    assert.equal(operator.value, 'NOT_CONTAINS');
    field.value = 'CUSTOMER_NAME';
    window.SegmentRuleControls.sync(row, true);
    assert.deepEqual(operator.options.map(o => o.value), ['CONTAINS']);
    assert.equal(operator.value, 'CONTAINS');
  }
});

test('tag equality keeps one form value per rule and can restore either local match mode', () => {
  const window = {};
  const base = path.resolve(__dirname, '../../main/resources/META-INF/resources/');
  vm.runInNewContext(fs.readFileSync(path.join(base, 'shopify/js/segment-tag-picker.js'), 'utf8'), {window});
  const picker = window.SegmentTagPicker;
  const tags = ['北区,客户', 'VIP', 'A "B"'];
  for (const mode of ['ANY','ALL','NONE']) {
    const stored = picker.encode(tags,mode);
    assert.equal(stored.operator, 'TAG_' + mode);
    assert.deepEqual(JSON.parse(stored.value), tags);
    const restored = picker.decode(stored.operator,stored.value);
    assert.deepEqual(Array.from(restored.tags), tags);
    assert.equal(restored.mode, mode);
    for (const theme of ['shopify','shopify-theme2']) {
      const options = fs.readFileSync(path.join(base, 'WEB-INF', theme, 'fragments/segment-operator-options.jspf'), 'utf8');
      assert.ok(options.includes('value="' + stored.operator + '"'));
    }
  }
  assert.equal(picker.encode(['VIP'],'ANY').operator, 'EQ');
  assert.equal(picker.encode(['VIP'],'ALL').operator, 'TAG_ALL');
  assert.equal(picker.encode(['VIP'],'NONE').operator, 'NE');
  assert.equal(picker.decode('NE', 'VIP').mode, 'NONE');
  assert.equal(picker.encode([],'ANY').value, '');
  assert.deepEqual(Array.from(picker.decode('EQ', '["a","b"]').tags), ['["a","b"]']);
});

test('campaign participation lists the three modes and restores selected campaign IDs', () => {
  const base = path.resolve(__dirname, '../../main/resources/META-INF/resources/');
  const window = {};
  const campaign = {value:'CAMPAIGN_PARTICIPATION'};
  const choices = ['CAMPAIGN_ANY','CAMPAIGN_ALL','CAMPAIGN_NONE'];
  const operator = {value:'CAMPAIGN_NONE',options:choices.concat(['EQ','EXISTS']).map(value=>({value,dataset:{}})),
    replaceChildren(...options){this.options=options;}};
  const value = {value:'["first","second"]'};
  const row = {dataset:{}, querySelector:key => ({
    'select[name="fields"]':campaign, 'select[name="operators"]':operator, 'input[name="values"]':value
  })[key]};
  const controls = fs.readFileSync(path.join(base,'shopify/js/segment-rule-controls.js'),'utf8');
  vm.runInNewContext(controls,{window});
  assert.ok(window.SegmentRuleControls.supportsField(campaign.value));
  let selected;
  window.SegmentTagPicker = {mountCampaigns(input){ selected = JSON.parse(input.value); }};
  window.SegmentRuleControls.sync(row, true);
  assert.deepEqual(selected,['first','second']);
  assert.deepEqual(operator.options.map(o=>o.value),choices);
  assert.equal(operator.value,'CAMPAIGN_NONE');
  for (const theme of ['shopify','shopify-theme2','mobile']) {
    const dir = path.join(base,'WEB-INF',theme);
    const editor = fs.readFileSync(path.join(dir,'segment-editor.jsp'),'utf8');
    assert.ok(editor.includes('segment-campaign-options'));
    if (theme === 'mobile') continue;
    assert.ok(fs.readFileSync(path.join(dir,'fragments/segment-field-options.jspf'),'utf8').includes(campaign.value));
    const comparisons = fs.readFileSync(path.join(dir,'fragments/segment-operator-options.jspf'),'utf8');
    for (const name of choices) assert.ok(comparisons.includes(name));
  }
});

test('time rules switch between fixed dates and rolling days without losing either input', () => {
  const base = path.resolve(__dirname, '../../main/resources/META-INF/resources');
  const window = {};
  vm.runInNewContext(fs.readFileSync(path.join(base, 'shopify/js/segment-rule-controls.js'), 'utf8'), {window});
  const markup = fs.readFileSync(path.join(base, 'WEB-INF/shopify-theme2/fragments/segment-operator-options.jspf'), 'utf8');
  const field = {value:'EMAIL_DELIVERED_AT'};
  const operator = {value:'ON_OR_AFTER', options:Array.from(markup.matchAll(/<option value="(\w+)"/g),
      ([,value]) => ({value,dataset:{}})), replaceChildren(...options) {this.options = options;}};
  const value = {value:'2026-12-07', removeAttribute(key){delete this[key];}, classList:{toggle(){}}};
  const row = {dataset:{}, querySelector:key => ({
    'select[name="fields"]':field, 'select[name="operators"]':operator, 'input[name="values"]':value
  })[key]};
  const sync = () => window.SegmentRuleControls.sync(row);
  sync();
  assert.equal(value.type, 'date');
  assert.ok(operator.options.some(o => o.value === 'WITHIN_LAST_DAYS'));
  operator.value = 'WITHIN_LAST_DAYS';
  sync();
  assert.equal(value.type, 'number');
  assert.equal(value.min, '1');
  assert.equal(value.value, '7');
  value.value = '3';
  operator.value = 'OLDER_THAN_DAYS';
  sync();
  assert.equal(value.value, '3');
  operator.value = 'BEFORE';
  sync();
  assert.equal(value.type, 'date');
  assert.equal(value.value, '2026-12-07');
  assert.equal(value.max, undefined);
  operator.value = 'OLDER_THAN_DAYS';
  sync();
  assert.equal(value.value, '3');
  for (const name of ['CUSTOMER_CREATED_AT','LAST_ACTIVITY_AT','LAST_ORDER_AT','RECENCY_DAYS',
      'WEB_CARTED_AT','WEB_VIEWED_AT','EMAIL_DELIVERED_AT','EMAIL_OPENED_AT','EMAIL_CLICKED_AT',
      'EMAIL_FAILED_AT','EMAIL_DELIVERED_NOT_OPENED_AT','EMAIL_OPENED_NOT_CLICKED_AT']) {
    field.value = name;
    sync();
    assert.equal(operator.value, 'OLDER_THAN_DAYS', name);
    assert.equal(value.type, 'number');
  }
  field.value = 'EMAIL';
  sync();
  assert.equal(operator.value, 'EQ');
  assert.equal(value.type, 'text');
  assert.equal(value.value, '');
});

test('switching between metric and event time keeps days and submits only the active range', () => {
  const base = path.resolve(__dirname, '../../main/resources/META-INF/resources/shopify/js');
  const inputs = {};
  const editor = {querySelector:key => inputs[key] ||= {
    get value(){return this.text || '';}, set value(input){this.text = String(input);}
  }, addEventListener(){}, remove(){mounted = null;}};
  const window = {}, document = {getElementById:()=>true, createElement:()=>editor};
  for (const script of ['segment-behavior-metric.js','segment-rule-controls.js']) {
    vm.runInNewContext(fs.readFileSync(path.join(base,script),'utf8'), {window, document});
  }
  const field = {value:'BEHAVIOR_EMAIL_OPENED',dataset:{segmentOptionsGrouped:'true'}};
  const operator = {value:'WITHIN_LAST_DAYS', options:['WITHIN_LAST_DAYS','OLDER_THAN_DAYS','EXISTS']
    .map(value=>({value,dataset:{}})), replaceChildren(...options){this.options=options;}};
  const metric = {activity:'EMAIL_OPENED',relativeDays:14,minTotalCount:2,maxTotalCount:null,
    minUniqueCount:1,maxUniqueCount:null};
  const value = {value:JSON.stringify(metric),removeAttribute(key){delete this[key];},classList:{toggle(){}}};
  let mounted;
  const row = {dataset:{},classList:{add(){},remove(){}},appendChild(el){mounted=el;},querySelector:key=>({
    'select[name="fields"]':field,'select[name="operators"]':operator,'input[name="values"]':value,
    '.behavior-metric-editor':mounted
  })[key]};
  const sync = () => window.SegmentRuleControls.sync(row);
  sync();
  assert.deepEqual(JSON.parse(value.value),metric);
  operator.value = 'EXISTS';
  sync();
  inputs['[data-metric-from]'].value = '2026-11-01';
  sync();
  assert.equal(JSON.parse(value.value).fromDate, '2026-11-01');
  assert.equal(JSON.parse(value.value).relativeDays, undefined);
  operator.value = 'WITHIN_LAST_DAYS';
  sync();
  assert.deepEqual(JSON.parse(value.value),metric);
  field.value = 'EMAIL_OPENED_AT';
  sync();
  assert.equal(value.type,'number');
  assert.equal(value.value,'14');
  value.value = '9';
  field.value = 'BEHAVIOR_EMAIL_OPENED';
  sync();
  assert.equal(JSON.parse(value.value).relativeDays,9);
});

test('mobile allows relative behavior day counts and rejects malformed ranges', () => {
  const valid = {activity:'EMAIL_CLICKED',relativeDays:7,minTotalCount:2};
  assert.equal(segment.safeBehaviorValue(JSON.stringify(valid)), true);
  for (const bad of [0, -1, 0.5, 36501]) {
    assert.equal(segment.safeBehaviorValue(JSON.stringify({...valid,relativeDays:bad})), false);
  }
  assert.equal(segment.safeBehaviorValue(JSON.stringify({...valid,toDate:'2026-01-01'})), false);
});

test('rule controls explain minimum groups and conditions and enforce the twenty rule limit', () => {
  function group(count) {
    const buttons = {h2: {textContent: ''}, '.remove-group': {}, '.add-group-rule': {}};
    const rows = Array.from({length: count}, () => {
      const remove = {};
      return {remove, querySelector: () => remove};
    });
    return {buttons, rows, querySelector: name => buttons[name], querySelectorAll: () => rows};
  }
  const first = group(1), add = {};
  let items = [first];
  const host = {querySelectorAll: name => name === '.segment-rule-group' ? items : items.flatMap(g => g.rows)};
  segment.updateRuleControls(host, add);
  assert.equal(first.buttons['.remove-group'].disabled, true);
  assert.equal(first.rows[0].remove.disabled, true);
  assert.equal(add.disabled, false);
  items = [first, group(1)];
  segment.updateRuleControls(host, add);
  assert.equal(first.buttons['.remove-group'].disabled, false);
  assert.equal(items[1].buttons.h2.textContent, '条件组 2');
  items = [group(20)];
  segment.updateRuleControls(host, add);
  assert.equal(add.disabled, true);
  assert.equal(items[0].buttons['.add-group-rule'].disabled, true);
  assert.equal(items[0].rows[0].remove.disabled, false);
});

test('existing behavior rules are editable only when all structure is understood', () => {
  assert.ok(segment);
  const rule = {activity:'EMAIL_OPENED',fromDate:null,toDate:null,minTotalCount:1,maxTotalCount:null,minUniqueCount:null,maxUniqueCount:null};
  assert.equal(segment.safeBehaviorValue(JSON.stringify(rule)), true);
  assert.equal(segment.safeBehaviorValue(JSON.stringify({...rule, extra: 'must-preserve'})), false);
  assert.equal(segment.safeBehaviorValue('{broken'), false);
  assert.equal(segment.safeBehaviorValue(JSON.stringify({...rule, activity:'UNKNOWN'})), false);
});

test('only explicit rule edits trigger synchronization', () => {
  const state = segment.createRuleState('BEHAVIOR_METRIC', 'EXISTS', '{"extra":"keep"}');
  assert.deepEqual(state.submission(), {field:'BEHAVIOR_METRIC',operator:'EXISTS',value:'{"extra":"keep"}'});
  state.update('EMAIL', 'CONTAINS', 'example');
  assert.deepEqual(state.submission(), {field:'EMAIL',operator:'CONTAINS',value:'example'});
});

test('mobile views preserve group arrays and use a read-only preview fragment', () => {
  const base = path.join(__dirname, '../../main/resources/META-INF/resources/WEB-INF/mobile');
  const editor = fs.readFileSync(path.join(base, 'segment-editor.jsp'), 'utf8');
  const preview = fs.readFileSync(path.join(base, 'fragments/segment-preview-results.jsp'), 'utf8');
  for (const field of ['groupIds','groupMatchModes','ruleGroupIds','fields','operators','values']) assert.ok(editor.includes('name="'+field+'"'));
  assert.ok(editor.includes('segment-behavior-metric.js'));
  assert.ok(editor.includes('data-segment-tag-options-url='));
  assert.ok(editor.includes('data-segment-locale-options-url='));
  assert.ok(editor.indexOf('segment-rule-controls.js') < editor.indexOf('/mobile/segments.js?v='));
  assert.ok(preview.includes('segmentPreview.matchedCount'));
  assert.ok(preview.includes('customer.eligibilityLabel'));
  assert.ok(preview.includes("customer.consentState eq 'NOT_SUBSCRIBED'"));
  assert.ok(!preview.includes('method="post"'));
});

test('new rule initializes default operator without syncing existing rules', () => {
  const base = path.join(__dirname, '../../main/resources/META-INF/resources/WEB-INF/mobile');
  const editor = fs.readFileSync(path.join(base, 'segment-editor.jsp'), 'utf8');
  const script = fs.readFileSync(path.join(__dirname, '../../main/resources/META-INF/resources/shopify/mobile/segments.js'), 'utf8');
  assert.ok(editor.includes('data-new-rule="true"'));
  assert.ok(script.includes("row.dataset.newRule === 'true'"));
  assert.ok(editor.includes('segment-behavior-options.jspf'));
  assert.ok(editor.includes('data-segment-options-grouped="true"'));
});

test('unknown behavior JSON is locked and keeps the original rule on attempted edit', () => {
  const fields = {value:'BEHAVIOR_METRIC'}, operators = {value:'EXISTS'}, values = {value:'{"activity":"EMAIL_OPENED","future":"keep"}',readOnly:false};
  const row = {dataset:{}, querySelector(selector) { return selector.includes('fields') ? fields : selector.includes('operators') ? operators : values; }};
  const state = segment.createRuleState(fields.value, operators.value, values.value);
  assert.equal(segment.lockUnknownRule(row), true);
  assert.equal(values.readOnly, true);
  fields.value = 'EMAIL'; operators.value = 'NE';
  segment.restoreLockedRule(row, state);
  assert.equal(fields.value, 'BEHAVIOR_METRIC');
  assert.equal(operators.value, 'EXISTS');
  assert.equal(values.value, '{"activity":"EMAIL_OPENED","future":"keep"}');
});

test('preview rejects unexpected login or non-fragment html', () => {
  assert.equal(segment.isPreviewHtml('<section class="ms-result"><h2>受众预览</h2></section>'), true);
  assert.equal(segment.isPreviewHtml('<html><title>登录</title></html>'), false);
});

test('opening a metric editor alone preserves exact original rule during preview or save', () => {
  const state = segment.createRuleState('BEHAVIOR_METRIC', 'EXISTS', '{"activity":"EMAIL_OPENED","minTotalCount":1}');
  const field = {value:'BEHAVIOR_EMAIL_OPENED'}, operator = {value:'EXISTS'}, value = {value:'{"activity":"EMAIL_OPENED","fromDate":null,"minTotalCount":1}'};
  const row = {dataset:{},querySelector(selector) { return selector.includes('fields') ? field : selector.includes('operators') ? operator : value; }};
  assert.deepEqual(segment.submissionForRow(row,state), state.submission());
  row.dataset.dirty = 'true';
  assert.deepEqual(segment.submissionForRow(row,state), {field:field.value,operator:operator.value,value:value.value});
});

test('existing enum options use matching Chinese labels without changing the selected value', () => {
  const original = {value:'EMAIL', textContent:'EMAIL', dataset:{originalOption:'true'}, hidden:true};
  const known = {value:'EMAIL', textContent:'邮箱', dataset:{}, hidden:false};
  const select = {value:'EMAIL', querySelectorAll: () => [original, known]};
  segment.labelOriginalOption(select);
  assert.equal(original.textContent, '邮箱');
  assert.equal(select.value, 'EMAIL');
  const originalOperator = {value:'EQ', textContent:'EQ', dataset:{originalOption:'true'}, hidden:true};
  segment.labelOriginalOption({value:'EQ', querySelectorAll: () => [originalOperator, {value:'EQ', textContent:'等于', dataset:{}, hidden:false}]});
  assert.equal(originalOperator.textContent, '等于');
  const future = {value:'FUTURE', textContent:'FUTURE', dataset:{originalOption:'true'}, hidden:true};
  segment.labelOriginalOption({value:'FUTURE', querySelectorAll: () => [future, known]});
  assert.equal(future.textContent, 'FUTURE');
});
