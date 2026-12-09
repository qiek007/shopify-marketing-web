const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '../../main/resources/META-INF/resources');
for (const module of ['public']) {
  for (const theme of ['shopify', 'shopify-theme2']) {
    test(`${module}/${theme} shows separate and conservative audit labels`, () => {
      const page = fs.readFileSync(path.join(root, 'WEB-INF', theme, 'fragments/campaign-recipient-results.jsp'), 'utf8');
      assert.ok(page.includes('邮件明细覆盖'));
      assert.ok(page.includes('通道接收核验'));
      assert.ok(page.includes('回调统计一致性'));
      assert.ok(page.includes('数量对齐，尚未逐条核验'));
      assert.ok(page.includes('recipientQuality.coverage'));
      assert.ok(page.includes('recipientQuality.callbacks'));
      assert.ok(page.includes('recipientQuality.differences'));
      assert.ok(page.includes('汇总记录'));
      assert.ok(page.includes('明细投影'));
      assert.ok(page.includes('不能单凭差异判断哪一侧有误'));
    });
  }
}

for (const theme of ['shopify', 'shopify-theme2']) {
  test(`${theme} shares in-flight filters and ignores replaced requests`, async () => {
    const page = fs.readFileSync(path.join(root, 'WEB-INF',
      theme, 'campaign-detail.jsp'), 'utf8');
    const start = page.indexOf('        function loadRecipients(page)');
    const end = page.indexOf('        var recipientExportPanel', start);
    const calls = [];
    const form = {action: '/campaigns/detail/recipients', values: {q: '', provider: 'ALL', lifecycle: 'FAILED'}};
    const attributes = new Map();
    const host = {innerHTML: '', querySelector: () => null, setAttribute: (k,v) => attributes.set(k,v),
      removeAttribute: k => attributes.delete(k)};
    let canExport = false;
    const context = {recipientForm: form, recipientHost: host, recipientRequest: null,
      FormData: class { constructor(f) { return Object.entries(f.values); } },
      URLSearchParams, AbortController,
      fetch: (url, options) => new Promise(resolve => calls.push({url, options, resolve})),
      markRecipientExportQueried: () => { canExport = true; },
      markRecipientExportUnqueried: () => { canExport = false; }};
    vm.runInNewContext(page.slice(start, end), context);
    const flush = () => new Promise(resolve => setImmediate(resolve));
    const reply = text => ({ok: true, text: async () => text});

    context.loadRecipients(1);
    context.loadRecipients(1);
    assert.equal(calls.length, 1);
    form.values.lifecycle = 'OPENED';
    context.loadRecipients(1);
    assert.equal(calls.length, 2);
    assert.equal(calls[0].options.signal.aborted, true);
    calls[0].resolve(reply('stale'));
    await flush();
    assert.notEqual(host.innerHTML, 'stale');
    assert.equal(attributes.get('aria-busy'), 'true');

    form.values.q = 'not yet queried';
    calls[1].resolve(reply('latest'));
    await flush();
    assert.equal(host.innerHTML, 'latest');
    assert.equal(attributes.has('aria-busy'), false);
    assert.equal(canExport, false);

    context.loadRecipients(2);
    assert.equal(calls.length, 3);
    assert.match(calls[2].url, /page=2/);
    calls[2].resolve(reply('page 2'));
    await flush();
    assert.equal(host.innerHTML, 'page 2');
    assert.equal(canExport, true);
  });
}
