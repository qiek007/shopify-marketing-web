const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
for (const module of ['public']) {
  for (const theme of ['shopify', 'shopify-theme2']) {
    test(`${module}/${theme}: release action is wider and keeps icon spacing`, () => {
      const resources = path.resolve(__dirname, '../../..',
        'src/main/resources/META-INF/resources');
      const source = fs.readFileSync(path.join(resources, 'WEB-INF', theme, 'suppressions.jsp'), 'utf8');
      const css = fs.readFileSync(path.join(resources, theme, 'css/dashboard.css'), 'utf8');
      const rule = source.match(/\.suppression-filter-actions\s*>\s*\[data-suppression-release\]\s*\{([^}]+)\}/);
      assert.ok(rule, 'The release action must have scoped styling');
      assert.match(rule[1], /min-width:\s*150px;/);
      assert.match(rule[1], /gap:\s*8px;/);
      assert.match(rule[1], /flex-shrink:\s*0;/);
      assert.match(source, /\.suppression-filter-actions\s*>\s*\[data-suppression-release\]\s*>\s*i\s*\{[^}]*flex-shrink:\s*0;/);
      assert.match(source, /class="action-button danger-action" type="button" data-suppression-release/);
      assert.match(css, /^\.action-button\s*\{[^}]*white-space:\s*nowrap;/m);
      assert.ok(source.includes('type="button" data-suppression-release><i class="fa fa-unlock-alt"></i><span>移出抑制名单</span>'));
      assert.ok(source.includes('data-suppression-release-form'));
      assert.ok(source.includes("releaseDialog.showModal()"));
    });
  }
}
