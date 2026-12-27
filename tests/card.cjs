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
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('dialog', (dialog) => dialog.accept());
    await page.goto(pathToFileURL(join(output, 'index.html')).href);
    await page.evaluate(() => {
      const wiki = $tw.wiki;
      wiki.setText('$:/config/AnimationDuration', 'text', undefined, '0');
      for (const title of ['A', 'B']) wiki.addTiddler({ title, text: 'Body', tags: ['Reading list'], extra: 'keep' });
      wiki.addTiddler({ title: '$:/StoryList', list: ['A', 'B'] });
    });
    const a = page.locator('.tc-tiddler-frame[data-tiddler-title="A"]');
    const b = page.locator('.tc-tiddler-frame[data-tiddler-title="B"]');
    const edit = page.locator('.tc-tiddler-edit-frame');
    const designer = edit.locator('.st-template .st-designer');
    const save = async () => {
      await edit.locator('.tc-image-done-button').click();
      await edit.waitFor({ state: 'detached' });
    };
    const cancel = async () => {
      await edit.locator('.tc-image-cancel-button').click();
      await edit.waitFor({ state: 'detached' });
    };
    const field = (name, title = 'A') => page.evaluate(([key, note]) => $tw.wiki.getTiddler(note).fields[key], [name, title]);
    await a.locator('.tc-tag-label').click();
    assert.equal(await a.locator('.tc-drop-down .st-design-tag').count(), 0);
    await a.locator('.tc-drop-down a').filter({ hasText: 'Reading list' }).click();
    const tag = page.locator('.tc-tiddler-frame[data-tiddler-title="Reading list"]');
    await tag.locator('.tc-tiddler-controls .tc-image-edit-button').click();
    await designer.locator('.st-add').click();
    await designer.locator('.st-name').fill('title');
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
    assert.equal(await page.locator('.tc-modal').count(), 0);
    assert.equal(await page.evaluate(() => $tw.wiki.tiddlerExists('Reading list')), false);
    await save();
    assert.ok(await field('st-schema', 'Reading list'));
    assert.deepEqual(await field('tags', 'Reading list') ?? [], []);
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
    await save();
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
    await designer.locator('.st-add').scrollIntoViewIfNeeded();
    assert.ok(await designer.evaluate((node) => node.scrollWidth <= node.clientWidth));
    await designer.locator('.st-name').nth(1).fill('Unsaved');
    await cancel();
    assert.equal(JSON.parse(await field('st-schema', 'Reading list')).properties.page.title, 'Progress');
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
      // A host can embed plugin view templates without knowing which plugins
      // are installed. Its story tiddler differs from the item being edited.
      wiki.addTiddler({
        title: 'Host',
        text: `<$tiddler tiddler="C">
          <$list filter="[all[shadows+tiddlers]tag[$:/tags/ViewTemplate]prefix[$:/plugins/]]" variable="part">
            <$transclude tiddler=<<part>>/>
          </$list>
        </$tiddler>`,
      });
      wiki.addTiddler({ title: '$:/StoryList', list: ['C', 'D', 'Host'] });
    });
    const c = page.locator('.tc-tiddler-frame[data-tiddler-title="C"]');
    const d = page.locator('.tc-tiddler-frame[data-tiddler-title="D"]');
    const host = page.locator('.tc-tiddler-frame[data-tiddler-title="Host"]');
    assert.equal((await c.locator('.st-chip').innerText()).replace(/\s+/g, ''), 'rank3');
    assert.equal(await c.locator('.st-card').count(), 1);
    assert.equal(await host.getByLabel('rank').inputValue(), '3');
    assert.equal(await host.locator('.st-all, .st-design').count(), 0);
    await host.getByLabel('rank').fill('5');
    await host.getByLabel('rank').blur();
    assert.equal(await field('rank', 'C'), '5');
    assert.equal(await field('rank', 'Host'), undefined);
    await d.locator('.st-control').nth(1).fill('2');
    await d.locator('.st-control').nth(1).blur();
    await page.waitForFunction(() => document.querySelector('[data-tiddler-title="D"] .st-control').value === '2');
    assert.equal(await field('rank', 'C'), '2');
    const sharedBefore = await field('schema', 'Shared');
    await c.locator('.st-all').click();
    await c.locator('.st-group-name button').click();
    await designer.locator('.st-inherited input').check();
    await designer.locator('.st-inherited input').uncheck();
    await save();
    await c.locator('.st-collapse').click();
    await page.waitForFunction(() => !document.querySelector('[data-tiddler-title="C"] .st-chip'));
    assert.equal(await field('st-pins', 'Task'), '');
    await c.locator('.st-all').click();
    await c.locator('.st-group-name button').click();
    await designer.locator('.st-inherited input').check();
    await save();
    await c.locator('.st-collapse').click();
    await c.locator('.st-chip').waitFor();
    assert.equal(await field('st-pins', 'Task'), 'rank');
    assert.equal(await field('schema', 'Shared'), sharedBefore);
    await page.evaluate(() => $tw.wiki.setText('$:/config/SuperTag/BelowTags', 'text', undefined, 'yes'));
    await page.waitForFunction(() => !document.querySelector('.tc-tags-wrapper .st-chip'));
    assert.equal(await c.locator('.st-chip').count(), 1);
    assert.equal(await c.locator('.st-card').count(), 1);
    assert.equal(await host.getByLabel('rank').inputValue(), '2');
    // Editing a Chinese tag must preserve its ordinary tags and text.
    await page.setViewportSize({ width: 1000, height: 800 });
    await page.evaluate(() => {
      const wiki = $tw.wiki;
      const schema = JSON.stringify({ type: 'object', properties: {
        状态: { type: 'string', title: '状态', enum: ['在读', '已读'] },
      } });
      wiki.addTiddler({ title: '书籍', tags: ['分类'], 'st-schema': schema, 'st-pins': '状态', text: '原始正文' });
      wiki.addTiddler({ title: '一本书', tags: ['书籍'], 状态: '在读' });
      wiki.addTiddler({ title: '$:/StoryList', list: ['书籍', '一本书'] });
    });
    const bookTag = page.locator('.tc-tiddler-frame[data-tiddler-title="书籍"]');
    const book = page.locator('.tc-tiddler-frame[data-tiddler-title="一本书"]');
    await book.locator('.tc-image-edit-button').click();
    await edit.waitFor();
    assert.equal(await designer.count(), 0);
    await cancel();
    await bookTag.locator('.tc-image-edit-button').click();
    assert.equal(await designer.locator('.st-name').inputValue(), '状态');
    await designer.locator('.st-pin input').uncheck();
    await cancel();
    assert.equal(await field('st-pins', '书籍'), '状态');
    assert.deepEqual(await field('tags', '书籍'), ['分类']);
    assert.equal(await field('text', '书籍'), '原始正文');
    assert.equal(await book.locator('.st-quick select').inputValue(), '在读');
    const chip = book.locator('.st-chip[data-st-field="状态"][data-st-kind="select"]');
    const light = await chip.evaluate((node) => getComputedStyle(node).backgroundColor);
    await page.evaluate(() => $tw.wiki.setText('$:/palette', 'text', undefined, '$:/palettes/Nord'));
    await page.waitForFunction((oldColor) => getComputedStyle(document.querySelector('.st-chip')).backgroundColor !== oldColor, light);
    const theme = await page.addStyleTag({ content: '.st-card { --radius-md: 11px; --spacing: 5px; }' });
    assert.deepEqual(await chip.evaluate((node) => {
      const css = getComputedStyle(node);
      return [css.borderRadius, css.paddingLeft];
    }), ['11px', '10px']);
    await theme.evaluate((node) => node.remove());
    await page.addStyleTag({ content: '.st-chip { background-color: rgb(4, 5, 6); }' });
    assert.equal(await chip.evaluate((node) => getComputedStyle(node).backgroundColor), 'rgb(4, 5, 6)');
    await bookTag.locator('.tc-image-edit-button').click();
    assert.match(await edit.locator('.tc-edit-tags .tc-tag-label').innerText(), /分类/);
    assert.ok(!(await edit.innerText()).includes('st-schema'));
    // A theme should be able to style the real controls with simple selectors.
    await page.addStyleTag({ content: `
      .tc-tiddler-frame :is(button,input,select),
      .tc-tiddler-frame :is(input,select).tc-edit-texteditor {
        border-radius: 17px;
        background-color: rgb(19, 31, 55);
      }` });
    for (const input of [designer.locator('.st-add'), designer.locator('.st-name'), designer.locator('select'), book.locator('.st-quick select')]) {
      assert.deepEqual(await input.evaluate((node) => {
        const style = getComputedStyle(node);
        return [style.borderRadius, style.backgroundColor, style.opacity];
      }), ['17px', 'rgb(19, 31, 55)', '1']);
    }
    await edit.locator('.tc-titlebar.tc-edit-texteditor').fill('藏书');
    await designer.locator('.st-name').fill('阅读进度');
    await save();
    assert.equal(JSON.parse(await field('st-schema', '藏书')).properties.状态.title, '阅读进度');
    assert.equal(await field('st-pins', '藏书'), '状态');
    assert.deepEqual(await field('tags', '藏书'), ['分类']);
    assert.equal(await field('状态', '一本书'), '在读');
    const renamed = page.locator('.tc-tiddler-frame[data-tiddler-title="藏书"]');
    await renamed.locator('.tc-image-edit-button').click();
    await designer.locator('.st-tools button').last().click();
    await save();
    assert.equal(await field('st-schema', '藏书'), undefined);
    assert.equal(await field('st-pins', '藏书'), undefined);
    assert.equal(await field('状态', '一本书'), '在读');
    assert.deepEqual(await field('tags', '藏书'), ['分类']);
    assert.deepEqual(errors, []);
    console.log('Card and designer checks passed');
  } finally {
    await browser.close();
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
