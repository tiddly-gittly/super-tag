// pnpm build && node tests/card.cjs — exercise the shipped plugin in an unpatched wiki.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { mkdtempSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('@playwright/test');

async function main() {
  const output = mkdtempSync(join(tmpdir(), 'super-tag-'));
  execFileSync(process.execPath, [
    'node_modules/tiddlywiki/tiddlywiki.js', 'node_modules/tiddlywiki/editions/empty',
    '--load', 'dist/$__plugins_linonetwo_super-tag.json', '--output', output,
    '--render', '$:/core/save/all', 'index.html', 'text/plain',
  ]);
  const browser = await chromium.launch({ executablePath: process.env.SUPERTAG_CHROMIUM });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(4000);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(pathToFileURL(join(output, 'index.html')).href);
    await page.evaluate(() => {
      const wiki = $tw.wiki;
      wiki.setText('$:/config/AnimationDuration', 'text', undefined, '0');
      for (const title of ['A', 'B']) wiki.addTiddler({ title, text: 'Body', tags: ['Reading list'], extra: 'keep' });
      wiki.addTiddler({ title: '$:/StoryList', list: ['A', 'B'] });
    });
    const a = page.locator('.tc-tiddler-frame[data-tiddler-title="A"]');
    const b = page.locator('.tc-tiddler-frame[data-tiddler-title="B"]');
    const designer = page.locator('.st-designer');
    const field = (name, title = 'A') => page.evaluate(([key, note]) => $tw.wiki.getTiddler(note).fields[key], [name, title]);
    await a.locator('.tc-tag-label').click();
    await a.locator('.st-design-tag').click();
    await designer.locator('.st-name').fill('title');
    await designer.locator('.st-save').click();
    assert.ok(await designer.locator('[role=alert]').innerText());
    await designer.locator('.st-name').fill('状态');
    await designer.locator('.st-type').selectOption('select');
    await designer.locator('.st-options').fill('在读，读完');
    for (const [name, type] of [['Page', 'number'], ['Author', 'text'], ['Owned', 'boolean'], ['Link', 'tiddler'], ['Start', 'date']]) {
      await designer.locator('.st-add').click();
      await designer.locator('.st-name').last().fill(name);
      await designer.locator('.st-type').last().selectOption(type);
      if (name === 'Link') await designer.locator('.st-pin input').last().check();
    }
    await designer.locator('.st-save').click();
    await a.locator('.st-quick select').selectOption('在读');
    assert.equal(await field('st-pins', 'Reading list'), '状态 page link');
    assert.equal(await a.locator('.tc-tags-wrapper .st-chip').count(), 3);
    await b.locator('.st-quick select').selectOption('读完');
    assert.equal(await field('状态'), '在读');
    assert.equal(await field('状态', 'B'), '读完');
    await a.locator('.st-all').click();
    await a.getByLabel('Page').fill('0');
    await a.getByLabel('Author').fill('First');
    await a.getByLabel('Owned').check();
    await a.getByLabel('Start').fill('2026-12-25');
    await a.getByLabel('Start').blur();
    assert.equal(await field('page'), '0');
    assert.equal(await field('author'), 'First');
    assert.equal(await field('owned'), 'true');
    assert.equal(await field('start'), '2026-12-25');
    assert.equal(await field('text'), 'Body');
    assert.equal(await field('extra'), 'keep');
    await a.locator('.st-query').fill('Reading');
    assert.equal(await field('link'), undefined);
    await a.locator('.st-results button').getByText('Reading list', { exact: true }).click();
    assert.equal(await field('link'), 'Reading list');
    await a.locator('.st-collapse').click();
    await a.locator('.st-chip a').waitFor();
    assert.equal(await a.locator('.st-chip a').innerText(), 'Reading list');
    await a.locator('.st-all').click();
    await a.locator('.st-clear').click();
    assert.equal(await field('link'), undefined);
    await a.locator('.st-group-name button').click();
    await designer.locator('.st-name').nth(1).fill('Progress');
    await designer.locator('.st-row').last().locator('button').last().click();
    await designer.locator('.st-save').click();
    assert.equal(await a.getByLabel('Progress').inputValue(), '0');
    assert.equal(await field('start'), '2026-12-25');
    await b.locator('.st-all').click();
    await b.getByLabel('Progress').fill('17');
    await b.getByLabel('Progress').blur();
    assert.equal(await field('page', 'B'), '17');
    await a.getByLabel('Progress').fill('');
    await a.getByLabel('Progress').blur();
    assert.equal(await field('page'), undefined);
    await page.setViewportSize({ width: 320, height: 600 });
    await a.locator('.st-group-name button').click();
    await designer.locator('.st-save').scrollIntoViewIfNeeded();
    assert.ok(await designer.evaluate((node) => node.scrollWidth <= node.clientWidth));
    await designer.locator('.st-actions button').first().click();
    await page.evaluate(() => {
      const wiki = $tw.wiki;
      wiki.setText('labels/en-GB/Progress', 'text', undefined, 'Stage');
      wiki.setText('labels/en-GB/New', 'text', undefined, 'New item');
      const schema = JSON.stringify({
        type: 'object', 'lingo-base': 'labels/',
        properties: {
          stage: { type: 'string', title: 'Progress', enum: ['open', 'done'], options: { enum_titles: ['New', 'Done'] } },
          author: { type: 'string', title: 'Writer' },
        },
      });
      wiki.addTiddler({ title: 'Shared', tags: ['$:/SuperTag/TraitTag'], schema });
      wiki.addTiddler({ title: 'Other', tags: ['Shared'] });
      wiki.addTiddler(new $tw.Tiddler(wiki.getTiddler('A'), { tags: ['Reading list', 'Other'], stage: 'open' }));
    });
    const stage = a.locator('.st-property select[title=Stage]');
    assert.equal(await stage.locator('option:checked').innerText(), 'New item');
    assert.equal(await a.locator('.st-group').count(), 2);
    assert.equal(await a.getByLabel('Writer').inputValue(), 'First');
    assert.equal(await a.locator('.st-property input[aria-label=Author]').count(), 0);
    await stage.selectOption('done');
    assert.equal(await field('stage'), 'done');
    await page.evaluate(() => {
      $tw.wiki.setText('Shared', 'schema', undefined, JSON.stringify({
        type: 'object', properties: { rank: { type: 'integer', minimum: 0, maximum: 5 } },
      }));
    });
    const rank = a.getByLabel('rank');
    await rank.fill('8');
    await rank.blur();
    assert.equal(await field('rank'), undefined);
    await rank.fill('4');
    await rank.blur();
    assert.equal(await field('rank'), '4');
    assert.equal(await field('text'), 'Body');
    await page.evaluate(() => {
      const wiki = $tw.wiki;
      wiki.addTiddler({ title: 'Task', tags: ['Shared'] });
      wiki.addTiddler({ title: 'C', tags: ['Task'], rank: '3' });
      wiki.addTiddler({ title: 'D', text: '<$supertag-form tiddler="C"/> <$json-editor-form filter="[[Shared]get[schema]]" tiddler="C"/>' });
      wiki.addTiddler({ title: '$:/StoryList', list: ['C', 'D'] });
    });
    const c = page.locator('.tc-tiddler-frame[data-tiddler-title="C"]');
    const d = page.locator('.tc-tiddler-frame[data-tiddler-title="D"]');
    assert.equal((await c.locator('.st-chip').innerText()).replace(/\s+/g, ''), 'rank3');
    await d.locator('.st-control').nth(1).fill('2');
    await d.locator('.st-control').nth(1).blur();
    await page.waitForFunction(() => document.querySelector('[data-tiddler-title="D"] .st-control').value === '2');
    assert.equal(await field('rank', 'C'), '2');
    const sharedBefore = await field('schema', 'Shared');
    await c.locator('.tc-tag-label').click();
    await c.locator('.st-design-tag').click();
    await designer.locator('.st-save').click();
    await page.waitForFunction(() => !document.querySelector('[data-tiddler-title="C"] .st-chip'));
    assert.equal(await field('st-pins', 'Task'), '');
    await c.locator('.st-all').click();
    await c.locator('.st-group-name button').click();
    await designer.locator('.st-inherited input').check();
    await designer.locator('.st-save').click();
    await c.locator('.st-collapse').click();
    await c.locator('.st-chip').waitFor();
    assert.equal(await field('st-pins', 'Task'), 'rank');
    assert.equal(await field('schema', 'Shared'), sharedBefore);
    await page.evaluate(() => $tw.wiki.setText('$:/config/SuperTag/BelowTags', 'text', undefined, 'yes'));
    await page.waitForFunction(() => !document.querySelector('.tc-tags-wrapper .st-chip'));
    assert.equal(await c.locator('.st-chip').count(), 1);
    assert.deepEqual(errors, []);
    console.log('Card and designer checks passed');
  } finally {
    await browser.close();
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
