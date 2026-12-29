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
    '--load', 'dist/$__plugins_linonetwo_super-tag.json', '--load', 'examples/fields', '--output', output,
    '--render', '$:/core/save/all', 'index.html', 'text/plain',
  ]);
  const browser = await chromium.launch({ executablePath: process.env.SUPERTAG_CHROMIUM });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', (error) => {
      console.error(error);
      errors.push(error.message);
    });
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
    const designer = edit.locator('.supertag-template .supertag-designer');
    const help = page.locator('[data-tiddler-title="$:/plugins/linonetwo/super-tag/docs/TraitTag"]');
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
    assert.equal(await a.locator('.tc-drop-down .supertag-design-tag').count(), 0);
    await a.locator('.tc-drop-down a').filter({ hasText: 'Reading list' }).click();
    const tag = page.locator('.tc-tiddler-frame[data-tiddler-title="Reading list"]');
    await tag.locator('.tc-tiddler-controls .tc-image-edit-button').click();
    await designer.locator('.supertag-trait-help').click();
    await help.getByRole('heading', { name: 'What is a TraitTag?' }).waitFor();
    assert.equal(await designer.locator('.supertag-trait-name').innerText(), 'TraitTag name');
    await designer.locator('.supertag-tab-fields').press('ArrowRight');
    assert.match(await designer.locator('.supertag-reuse').innerText(), /No other TraitTags/);
    await designer.locator('.supertag-tab-reuse').press('ArrowRight');
    assert.match(await designer.locator('.supertag-trait').innerText(), /no fields yet/);
    await designer.locator('.supertag-tab-advanced').press('Home');
    await designer.locator('.supertag-add').click();
    await designer.locator('.supertag-name').fill('title');
    assert.ok(await designer.locator('[role=alert]').innerText());
    await designer.locator('.supertag-name').fill('状态');
    await designer.locator('.supertag-type').selectOption('select');
    await designer.locator('.supertag-options').fill('在读，读完');
    for (const [name, type] of [['Page', 'number'], ['Author', 'text'], ['Owned', 'boolean'], ['Link', 'tiddler'], ['Start', 'date']]) {
      await designer.locator('.supertag-add').click();
      await designer.locator('.supertag-name').last().fill(name);
      await designer.locator('.supertag-type').last().selectOption(type);
      if (name === 'Link') await designer.locator('.supertag-pin input').last().check();
    }
    assert.equal(await page.locator('.tc-modal').count(), 0);
    assert.equal(await page.evaluate(() => $tw.wiki.tiddlerExists('Reading list')), false);
    await save();
    const reading = 'Reading list fields';
    assert.ok(await field('schema', reading));
    assert.deepEqual(await field('tags', reading), ['$:/SuperTag/TraitTag']);
    assert.equal(await field('schema', 'Reading list'), undefined);
    assert.equal(await field('st-changes', 'Reading list'), undefined);
    assert.deepEqual(await field('tags', 'Reading list'), [reading]);
    await a.locator('.supertag-quick select').selectOption('在读');
    assert.equal(await field('st-pins', 'Reading list'), '状态 page link');
    assert.equal(await a.locator('.tc-tags-wrapper .supertag-chip').count(), 3);
    await b.locator('.supertag-quick select').selectOption('读完');
    assert.equal(await field('状态'), '在读');
    assert.equal(await field('状态', 'B'), '读完');
    await a.locator('.supertag-all').click();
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
    await a.locator('.supertag-query').fill('Reading');
    assert.equal(await field('link'), undefined);
    await a.locator('.supertag-results button').getByText('Reading list', { exact: true }).click();
    assert.equal(await field('link'), 'Reading list');
    await a.locator('.supertag-collapse').click();
    await a.locator('.supertag-chip a').waitFor();
    assert.equal(await a.locator('.supertag-chip a').innerText(), 'Reading list');
    await a.locator('.supertag-all').click();
    await a.locator('.supertag-clear').click();
    assert.equal(await field('link'), undefined);
    await a.locator('.supertag-group-name button').click();
    await designer.locator('.supertag-name').nth(1).fill('Progress');
    await designer.locator('.supertag-row').last().locator('button').last().click();
    await save();
    assert.equal(await a.getByLabel('Progress').inputValue(), '0');
    assert.equal(await field('start'), '2026-12-25');
    await b.locator('.supertag-all').click();
    await b.getByLabel('Progress').fill('17');
    await b.getByLabel('Progress').blur();
    assert.equal(await field('page', 'B'), '17');
    await a.getByLabel('Progress').fill('');
    await a.getByLabel('Progress').blur();
    assert.equal(await field('page'), undefined);
    await page.setViewportSize({ width: 320, height: 600 });
    await a.locator('.supertag-group-name button').click();
    await designer.locator('.supertag-add').scrollIntoViewIfNeeded();
    assert.ok(await designer.evaluate((node) => node.scrollWidth <= node.clientWidth));
    await designer.locator('.supertag-name').nth(1).fill('Unsaved');
    await cancel();
    assert.equal(JSON.parse(await field('schema', reading)).properties.page.title, 'Progress');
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
    const stage = a.locator('.supertag-property select[title=Stage]');
    assert.equal(await stage.locator('option:checked').innerText(), 'New item');
    assert.equal(await a.locator('.supertag-group').count(), 2);
    assert.equal(await a.getByLabel('Writer').inputValue(), 'First');
    assert.equal(await a.locator('.supertag-property input[aria-label=Author]').count(), 0);
    await stage.selectOption('done');
    assert.equal(await field('stage'), 'done');
    await a.locator('.supertag-collapse').click();
    await a.locator('.supertag-chip[data-supertag-field="stage"]').waitFor();
    assert.equal(await a.locator('.supertag-chip').count(), 5);
    await page.evaluate(() => $tw.wiki.setText('Other', 'st-pins', undefined, ''));
    await a.locator('[data-supertag-field="stage"]').waitFor({ state: 'detached' });
    assert.equal(await a.locator('.supertag-chip').count(), 3);
    await a.locator('.supertag-all').click();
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
    assert.equal((await c.locator('.supertag-chip').innerText()).replace(/\s+/g, ''), 'rank3');
    assert.equal(await c.locator('.supertag-card').count(), 1);
    assert.equal(await host.getByLabel('rank').inputValue(), '3');
    assert.equal(await host.locator('.supertag-all, .supertag-design').count(), 0);
    await host.getByLabel('rank').fill('5');
    await host.getByLabel('rank').blur();
    assert.equal(await field('rank', 'C'), '5');
    assert.equal(await field('rank', 'Host'), undefined);
    await d.locator('.supertag-control').nth(1).fill('2');
    await d.locator('.supertag-control').nth(1).blur();
    await page.waitForFunction(() => document.querySelector('[data-tiddler-title="D"] .supertag-control').value === '2');
    assert.equal(await field('rank', 'C'), '2');
    assert.match(await page.evaluate(() => $tw.wiki.renderText('text/html', 'text/vnd.tiddlywiki', '<$supertag-form tiddler="C"/>')), />2</);
    const sharedBefore = await field('schema', 'Shared');
    await c.locator('.supertag-all').click();
    await c.locator('.supertag-group-name button').click();
    await designer.locator('.supertag-pin input').check();
    await designer.locator('.supertag-pin input').uncheck();
    await save();
    await c.locator('.supertag-collapse').click();
    await page.waitForFunction(() => !document.querySelector('[data-tiddler-title="C"] .supertag-chip'));
    assert.equal(await field('st-pins', 'Task'), '');
    await c.locator('.supertag-all').click();
    await c.locator('.supertag-group-name button').click();
    await designer.locator('.supertag-pin input').check();
    await save();
    await c.locator('.supertag-collapse').click();
    await c.locator('.supertag-chip').waitFor();
    assert.equal(await field('st-pins', 'Task'), 'rank');
    assert.equal(await field('schema', 'Shared'), sharedBefore);
    await page.evaluate(() => $tw.wiki.setText('$:/config/SuperTag/BelowTags', 'text', undefined, 'yes'));
    await page.waitForFunction(() => !document.querySelector('.tc-tags-wrapper .supertag-chip'));
    assert.equal(await c.locator('.supertag-chip').count(), 1);
    assert.equal(await c.locator('.supertag-card').count(), 1);
    assert.equal(await host.getByLabel('rank').inputValue(), '2');
    // Editing a Chinese tag must preserve its ordinary tags and text.
    await page.setViewportSize({ width: 1000, height: 800 });
    await page.evaluate(() => {
      const wiki = $tw.wiki;
      const schema = JSON.stringify({ type: 'object', properties: {
        状态: { type: 'string', title: '状态', enum: ['在读', '已读'] },
      } });
      wiki.addTiddler({ title: '阅读', tags: ['$:/SuperTag/TraitTag'], schema });
      wiki.addTiddler({ title: '书籍', tags: ['分类', '阅读'], 'st-pins': '状态', text: '原始正文' });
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
    assert.equal(await designer.locator('.supertag-name').inputValue(), '状态');
    await designer.locator('.supertag-pin input').uncheck();
    await cancel();
    assert.equal(await field('st-pins', '书籍'), '状态');
    assert.deepEqual(await field('tags', '书籍'), ['分类', '阅读']);
    assert.equal(await field('text', '书籍'), '原始正文');
    assert.equal(await book.locator('.supertag-quick select').inputValue(), '在读');
    const chip = book.locator('.supertag-chip[data-supertag-field="状态"][data-supertag-kind="select"]');
    const light = await chip.evaluate((node) => getComputedStyle(node).backgroundColor);
    await page.evaluate(() => $tw.wiki.setText('$:/palette', 'text', undefined, '$:/palettes/Nord'));
    await page.waitForFunction((oldColor) => getComputedStyle(document.querySelector('.supertag-chip')).backgroundColor !== oldColor, light);
    const theme = await page.addStyleTag({ content: '.supertag-card { --radius-md: 11px; --spacing: 5px; }' });
    assert.deepEqual(await chip.evaluate((node) => {
      const css = getComputedStyle(node);
      return [css.borderRadius, css.paddingLeft];
    }), ['11px', '10px']);
    await theme.evaluate((node) => node.remove());
    await page.addStyleTag({ content: '.supertag-chip { background-color: rgb(4, 5, 6); }' });
    assert.equal(await chip.evaluate((node) => getComputedStyle(node).backgroundColor), 'rgb(4, 5, 6)');
    await bookTag.locator('.tc-image-edit-button').click();
    assert.match(await edit.locator('.tc-edit-tags').innerText(), /分类/);
    assert.equal(await designer.getByRole('tab').count(), 3);
    assert.equal(await designer.locator('details, button.tc-tiddlylink').count(), 0);
    assert.equal(await designer.locator('.supertag-tab-reuse').evaluate((el) => getComputedStyle(el).cursor), 'pointer');
    // A theme should be able to style the real controls with simple selectors.
    await page.addStyleTag({ content: `
      .tc-tiddler-frame :is(button,input,select),
      .tc-tiddler-frame :is(input,select).tc-edit-texteditor {
        border-radius: 17px;
        background-color: rgb(19, 31, 55);
      }` });
    for (const input of [designer.locator('.supertag-add'), designer.locator('.supertag-name'), designer.locator('select'), book.locator('.supertag-quick select')]) {
      assert.deepEqual(await input.evaluate((node) => {
        const style = getComputedStyle(node);
        return [style.borderRadius, style.backgroundColor, style.opacity];
      }), ['17px', 'rgb(19, 31, 55)', '1']);
    }
    await edit.locator('.tc-titlebar.tc-edit-texteditor').fill('藏书');
    await designer.locator('.supertag-name').fill('阅读进度');
    await save();
    assert.equal(JSON.parse(await field('schema', '阅读')).properties.状态.title, '阅读进度');
    assert.equal(await field('st-pins', '藏书'), '状态');
    assert.deepEqual(await field('tags', '藏书'), ['分类', '阅读']);
    assert.equal(await field('状态', '一本书'), '在读');
    const renamed = page.locator('.tc-tiddler-frame[data-tiddler-title="藏书"]');
    await renamed.locator('.tc-image-edit-button').click();
    await designer.locator('.supertag-tools button').last().click();
    await save();
    assert.equal(await field('schema', '藏书'), undefined);
    assert.equal(await field('st-pins', '藏书'), undefined);
    assert.equal(await field('状态', '一本书'), '在读');
    assert.deepEqual(await field('tags', '藏书'), ['分类', '阅读']);
    await page.evaluate(() => {
      const wiki = $tw.wiki;
      wiki.addTiddler({ title: '$:/TraitTag/出版', tags: ['$:/SuperTag/TraitTag'], text: 'Trait notes', schema: JSON.stringify({
        type: 'object', required: ['year'], properties: { year: { type: 'integer', minimum: 0, title: 'Year' } },
      }) });
      wiki.addTiddler({ title: '状态组', tags: ['$:/SuperTag/TraitTag'], schema: JSON.stringify({
        type: 'object', 'lingo-base': 'labels/', properties: {
          progress: { type: 'string', title: 'Progress', enum: ['open', 'done'], options: { enum_titles: ['New', 'Done'] } },
        },
      }) });
      wiki.addTiddler({ title: 'Books', tags: ['分类', '$:/TraitTag/出版', '状态组'], text: 'Keep this', 'st-pins': 'progress' });
      wiki.addTiddler({ title: 'Films', tags: ['状态组'], 'st-pins': '' });
      wiki.addTiddler({ title: 'Novel', tags: ['Books'], progress: 'open' });
      wiki.addTiddler({ title: '$:/StoryList', list: ['Books', 'Novel', '$:/TraitTag/出版'] });
    });
    const books = page.locator('[data-tiddler-title="Books"] .tc-image-edit-button');
    const novel = page.locator('[data-tiddler-title="Novel"]');
    const original = await field('schema', '状态组');
    const originalPublication = await field('schema', '$:/TraitTag/出版');
    const key = '$:/language/SuperTag/en-GB/状态组/progress/';
    for (const commit of [false, true]) {
      await books.click();
      await designer.getByRole('tab', { name: '出版' }).waitFor();
      assert.equal(await designer.getByRole('tab').count(), 4);
      await designer.locator('.supertag-name').fill('Published');
      await designer.locator('.supertag-pin input').check();
      await designer.getByRole('tab', { name: '状态组' }).click();
      assert.match(await designer.locator('.supertag-shared').innerText(), /Films/);
      await designer.locator('.supertag-tab-advanced').click();
      assert.equal(await designer.locator('.supertag-translation-trait').inputValue(), '状态组');
      await designer.locator('.supertag-translation-trait').selectOption('$:/TraitTag/出版');
      assert.match(await designer.locator('.supertag-translations strong').innerText(), /Published/);
      await designer.locator('.supertag-translation-trait').selectOption('状态组');
      await designer.locator('.supertag-translation').nth(0).fill('Reading status');
      await designer.locator('.supertag-translation').nth(1).fill('Reading progress');
      await designer.locator('.supertag-translation').nth(2).fill('Currently reading');
      await designer.locator('.supertag-locale').fill('zh-Hans');
      await designer.locator('.supertag-locale').blur();
      await designer.locator('.supertag-translation').first().fill('正在读吗');
      assert.match(await designer.locator('.supertag-preview').innerText(), /正在读吗/);
      await designer.locator('.supertag-tab-reuse').click();
      assert.equal(await designer.locator('.supertag-translations, .supertag-row, .supertag-trait-link').count(), 0);
      await designer.getByRole('tab', { name: '出版' }).click();
      assert.equal(await designer.locator('.supertag-name').inputValue(), 'Published');
      assert.equal(await field('schema', '$:/TraitTag/出版'), originalPublication);
      if (commit) await save();
      else {
        await cancel();
        assert.equal(await field('schema', '$:/TraitTag/出版'), originalPublication);
        assert.equal(await page.evaluate((title) => $tw.wiki.tiddlerExists(title), key + 'Title'), false);
      }
    }
    assert.equal(await field('schema', '状态组'), original);
    assert.equal(await field('text', '$:/TraitTag/出版'), 'Trait notes');
    const updated = JSON.parse(await field('schema', '$:/TraitTag/出版'));
    assert.deepEqual(updated.properties.year, { type: 'integer', minimum: 0, title: 'Published' });
    assert.deepEqual(updated.required, ['year']);
    assert.equal(await field('text', 'Books'), 'Keep this');
    assert.equal(await field('st-changes', 'Books'), undefined);
    assert.equal(await field('st-pins', 'Films'), '');
    assert.equal(await field('text', key + 'Description'), 'Reading progress');
    assert.equal(await field('text', key.replace('en-GB', 'zh-Hans') + 'Title'), '正在读吗');
    assert.equal(await novel.locator('select[title="Reading status"] option:checked').innerText(), 'Currently reading');
    assert.equal(await field('progress', 'Novel'), 'open');
    await page.evaluate((title) => $tw.wiki.deleteTiddler(title), key + 'Title');
    await novel.locator('select[title="Stage"]').waitFor();
    await page.locator('[data-tiddler-title="$:/TraitTag/出版"] .tc-image-edit-button').click();
    await designer.locator('.supertag-name').fill('Publication year');
    assert.equal(await designer.locator('.supertag-pin').count(), 0);
    await save();
    assert.equal(JSON.parse(await field('schema', '$:/TraitTag/出版')).properties.year.title, 'Publication year');
    await books.click();
    await edit.locator('.supertag-tab-reuse').click();
    await edit.locator('.supertag-reuse button').filter({ hasText: 'Reading list' }).click();
    await designer.getByRole('tab', { name: 'Reading list', selected: true }).waitFor();
    assert.equal(await designer.locator('.supertag-name').nth(1).inputValue(), 'Progress');
    await save();
    assert.deepEqual(await field('tags', 'Books'), ['分类', '$:/TraitTag/出版', '状态组', reading]);
    await page.evaluate(() => {
      $tw.wiki.addTiddler({ title: '$:/languages/zh-Hans', name: 'zh-Hans' });
      $tw.wiki.setText('$:/language', 'text', undefined, '$:/languages/zh-Hans');
      $tw.wiki.addTiddler({ title: '新标签', text: '普通标签' });
      $tw.wiki.addTiddler({ title: '卡片', tags: ['新标签'] });
      $tw.wiki.addTiddler({ title: '$:/StoryList', list: ['新标签'] });
    });
    const newTag = page.locator('[data-tiddler-title="新标签"] .tc-image-edit-button');
    await newTag.click();
    await designer.locator('.supertag-add').click();
    await designer.locator('.supertag-name').fill('作者');
    await cancel();
    assert.equal(await page.evaluate(() => $tw.wiki.tiddlerExists('新标签字段')), false);
    await newTag.click();
    await designer.locator('.supertag-add').click();
    await designer.locator('.supertag-name').fill('作者');
    await save();
    assert.deepEqual(await field('tags', '新标签'), ['新标签字段']);
    assert.deepEqual(await field('tags', '新标签字段'), ['$:/SuperTag/TraitTag']);
    assert.equal(await page.evaluate(() => $tw.wiki.tiddlerExists('$:/TraitTag/新标签')), false);
    assert.equal(await field('text', '新标签'), '普通标签');
    await page.evaluate(() => {
      const wiki = $tw.wiki;
      for (const name of ['私人书单', '收藏', '期刊', '资料']) {
        wiki.addTiddler({ title: name, text: 'My notes' });
        wiki.addTiddler({ title: name + '笔记', tags: [name] });
      }
      wiki.addTiddler({ title: '收藏字段', text: 'Keep this ordinary tiddler' });
      wiki.addTiddler({ title: 'Busy draft', 'draft.of': '收藏字段 1', 'draft.title': '收藏字段 1' });
      wiki.addTiddler({ title: '$:/StoryList', list: ['私人书单', '收藏', '期刊', '资料'] });
    });
    const startEdit = (name) => page.locator(`[data-tiddler-title="${name}"] .tc-image-edit-button`).click();
    const traitName = designer.locator('.supertag-trait-input');
    const rename = edit.locator('.tc-titlebar.tc-edit-texteditor');
    const setField = async (name) => {
      await designer.locator('.supertag-add').click();
      await designer.locator('.supertag-name').last().fill(name);
    };
    const translations = () => page.evaluate(() => $tw.wiki.filterTiddlers('[all[tiddlers]prefix[$:/language/SuperTag/]]'));
    const beforePersonal = await translations();
    await startEdit('私人书单');
    await designer.getByRole('link', { name: '特质标签', exact: true }).click();
    await help.getByRole('heading', { name: '什么是特质标签？' }).waitFor();
    assert.equal(await traitName.inputValue(), '私人书单字段');
    assert.doesNotMatch(await designer.locator('.supertag-trait-name').innerText(), /\$:\/TraitTag\//);
    await setField('页数');
    assert.equal(await designer.locator('.supertag-translation').count(), 0);
    await rename.fill('藏书架');
    await page.waitForFunction(() => document.querySelector('.supertag-trait-input').value === '藏书架字段');
    await traitName.fill('个人阅读');
    assert.match(await designer.locator('button.supertag-auto-name').innerText(), /重置为.*藏书架字段/);
    await rename.fill('藏书架二');
    assert.equal(await traitName.inputValue(), '个人阅读');
    await traitName.fill('藏书架二');
    assert.match(await designer.locator('.supertag-name-conflict').innerText(), /藏书架二字段/);
    await designer.locator('.supertag-auto-name').click();
    await page.waitForFunction(() => document.querySelector('.supertag-trait-input').value === '藏书架二字段');
    await save();
    assert.deepEqual(await field('tags', '藏书架二'), ['藏书架二字段']);
    assert.equal(await field('st-trait-name', '藏书架二'), undefined);
    await startEdit('收藏');
    assert.match(await designer.locator('.supertag-name-conflict').innerText(), /收藏字段 2/);
    assert.equal(await designer.locator('.supertag-reuse-match').count(), 0);
    await setField('藏品');
    await save();
    assert.deepEqual(await field('tags', '收藏'), ['收藏字段 2']);
    assert.equal(await field('text', '收藏字段'), 'Keep this ordinary tiddler');
    await startEdit('期刊');
    await traitName.fill('藏书架二字段');
    await designer.locator('.supertag-reuse-match').click();
    await designer.locator('.supertag-trait-source').waitFor();
    assert.equal(await designer.locator('.supertag-name').inputValue(), '页数');
    await save();
    assert.deepEqual(await field('tags', '期刊'), ['藏书架二字段']);
    assert.equal(await field('st-trait-name', '期刊'), undefined);
    await startEdit('资料');
    await setField('评分');
    await traitName.fill('藏书架二字段');
    await designer.locator('.supertag-reuse-match').click();
    await designer.getByRole('tab', { name: '藏书架二字段 1' }).click();
    assert.equal(await designer.locator('.supertag-name').inputValue(), '评分');
    await traitName.fill('我的评分');
    await save();
    assert.deepEqual(await field('tags', '资料'), ['藏书架二字段', '我的评分']);
    assert.equal(await field('st-trait-name', '资料'), undefined);
    assert.equal(await field('text', '资料'), 'My notes');
    assert.deepEqual(Object.keys(JSON.parse(await field('schema', '我的评分')).properties), ['评分']);
    assert.deepEqual(Object.keys(JSON.parse(await field('schema', '藏书架二字段')).properties), ['页数']);
    assert.deepEqual(await translations(), beforePersonal);
    await startEdit('期刊');
    await designer.locator('.supertag-trait-source').click();
    await page.locator('[data-tiddler-title="藏书架二字段"]').waitFor();
    await cancel();
    await page.evaluate(() => {
      $tw.wiki.setText('$:/language', 'text', undefined, '$:/languages/en-GB');
      $tw.wiki.addTiddler({ title: '计划' });
      $tw.wiki.addTiddler({ title: '本周计划', tags: ['计划'] });
      $tw.wiki.addTiddler({ title: '$:/StoryList', list: ['计划'] });
    });
    await startEdit('计划');
    await setField('截止日');
    await designer.locator('.supertag-tab-advanced').click();
    await designer.locator('.supertag-translation').first().fill('Deadline');
    await designer.locator('.supertag-tab-fields').click();
    await traitName.fill('时间安排');
    await page.evaluate(() => $tw.wiki.addTiddler({ title: '时间安排', text: 'Added during edit' }));
    assert.match(await designer.locator('.supertag-name-conflict').innerText(), /时间安排 1/);
    await save();
    assert.equal(await field('text', '时间安排'), 'Added during edit');
    assert.deepEqual(await field('tags', '计划'), ['时间安排 1']);
    assert.equal(await field('text', '$:/language/SuperTag/en-GB/时间安排 1/截止日/Title'), 'Deadline');
    // A system title is allowed, but the prefix alone must never activate a schema.
    await page.evaluate(() => {
      $tw.wiki.addTiddler({ title: '任务', tags: ['$:/TraitTag/Priority'] });
      $tw.wiki.addTiddler({ title: '示例任务', tags: ['任务'], priority: 'P1' });
      $tw.wiki.addTiddler({ title: '$:/TraitTag/Priority', schema: JSON.stringify({
        type: 'object', properties: { priority: { type: 'string', title: 'Priority' } },
      }) });
      $tw.wiki.addTiddler({ title: '$:/StoryList', list: ['示例任务'] });
    });
    const task = page.locator('[data-tiddler-title="示例任务"]');
    await task.waitFor();
    assert.equal(await task.locator('.supertag-card').count(), 0);
    await page.evaluate(() => $tw.wiki.setText('$:/TraitTag/Priority', 'tags', undefined, ['$:/SuperTag/TraitTag']));
    await task.locator('.supertag-chip[data-supertag-field="priority"]').waitFor();
    // Boot real third-party modules, not mocks of the registry or the widgets.
    await page.evaluate(() => {
      $tw.wiki.addTiddler({ title: 'Library' });
      $tw.wiki.addTiddler({ title: 'Volume', tags: ['Library'] });
      $tw.wiki.addTiddler({ title: 'Mirror', text: '<$supertag-form tiddler="Volume"/>' });
      $tw.wiki.addTiddler({ title: '$:/StoryList', list: ['Library', 'Volume', 'Mirror'] });
    });
    await startEdit('Library');
    await setField('Rating');
    await designer.locator('.supertag-type').selectOption({ label: 'Star rating' });
    await setField('Code');
    await designer.locator('.supertag-type').last().selectOption({ label: 'Book code' });
    await save();
    const volume = page.locator('[data-tiddler-title="Volume"]');
    const mirror = page.locator('[data-tiddler-title="Mirror"]');
    const schema = JSON.parse(await field('schema', 'Library fields'));
    assert.deepEqual(schema.properties.rating, { type: 'string', format: 'reading.rating', title: 'Rating' });
    await mirror.getByRole('button', { name: '4★' }).click();
    assert.equal(await field('rating', 'Volume'), '4');
    assert.equal(await field('rating', 'Mirror'), undefined);
    await volume.locator('[data-supertag-kind="reading.rating"]').getByText('4 ★').waitFor();
    await volume.locator('.supertag-all').click();
    const code = volume.getByLabel('Code');
    await code.fill('BK-42');
    await code.blur();
    assert.equal(await field('code', 'Volume'), 'BK-42');
    await code.fill('xyz');
    await code.blur();
    assert.match(await code.evaluate((node) => node.validationMessage), /Code: use BK-123/);
    assert.equal(await field('code', 'Volume'), 'BK-42');
    await code.fill('BK-123');
    await code.blur();
    assert.equal(await field('code', 'Volume'), 'BK-123');
    await volume.getByRole('button', { name: '2★' }).click();
    assert.equal(await field('rating', 'Volume'), '2');
    await mirror.locator('.reading-rating .tc-tab-selected').filter({ hasText: '2★' }).waitFor();
    for (const commit of [false, true]) {
      await startEdit('Volume');
      const draft = await edit.getAttribute('data-tiddler-title');
      await mirror.getByRole('button', { name: '5★' }).click();
      assert.equal(await field('rating', 'Volume'), '2');
      assert.equal(await field('rating', draft), '5');
      if (commit) await save();
      else await cancel();
      assert.equal(await field('rating', 'Volume'), commit ? '5' : '2');
    }
    schema.properties.rating.format = 'missing.rating';
    schema.properties.rating.settings = { max: 10 };
    schema.properties.title = { type: 'string', format: 'reading.rating' };
    schema.properties.locked = { type: 'string', format: 'reading.rating', readOnly: true };
    schema.properties.unsafe = { type: 'string', format: 'reading.book-code', enum: ['INVALID', 'OTHER'] };
    schema.properties.unknown = { type: 'string', format: 'missing.rating', enum: ['A', 'B'] };
    await page.evaluate((definition) => $tw.wiki.setText('Library fields', 'schema', undefined, JSON.stringify(definition)), schema);
    await volume.locator('.supertag-readonly').first().waitFor();
    assert.equal(await volume.locator('.supertag-readonly').count(), 5);
    assert.equal(await volume.locator('.reading-rating').count(), 0);
    assert.match(await volume.locator('.supertag-readonly').first().innerText(), /5/);
    await startEdit('Library');
    assert.ok(await designer.locator('.supertag-type').first().isDisabled());
    await designer.locator('.supertag-name').nth(1).fill('Shelf code');
    await save();
    assert.deepEqual(JSON.parse(await field('schema', 'Library fields')).properties.rating, schema.properties.rating);
    assert.equal(JSON.parse(await field('schema', 'Library fields')).properties.code.title, 'Shelf code');
    await page.evaluate(() => {
      $tw.wiki.addTiddler({ title: '$:/StoryList', list: ['Library fields', 'Library'] });
    });
    await startEdit('Library fields');
    await page.evaluate(() => {
      const draft = $tw.wiki.findDraft('Library fields');
      const definition = JSON.parse($tw.wiki.getTiddler(draft).fields.schema);
      definition.properties.artist = { type: 'string', title: 'Artist' };
      $tw.wiki.setText(draft, 'schema', undefined, JSON.stringify(definition));
    });
    await page.waitForFunction(() => document.querySelector('.supertag-row:last-child .supertag-name')?.value === 'Artist');
    await designer.locator('.supertag-name').nth(1).fill('Stock code');
    await save();
    const changed = JSON.parse(await field('schema', 'Library fields'));
    assert.equal(changed.properties.artist.title, 'Artist');
    assert.equal(changed.properties.code.title, 'Stock code');
    await startEdit('Library');
    await designer.locator('.supertag-name').nth(1).fill('Conflicting change');
    await designer.locator('.supertag-pin input').nth(1).uncheck();
    const previousPins = await field('st-pins', 'Library');
    changed.properties.code.title = 'External change';
    await page.evaluate((definition) => $tw.wiki.setText('Library fields', 'schema', undefined, JSON.stringify(definition)), changed);
    const conflict = page.waitForEvent('dialog');
    await edit.locator('.tc-image-done-button').click();
    assert.match((await conflict).message(), /Library fields/);
    assert.equal(await designer.locator('.supertag-name').nth(1).inputValue(), 'Conflicting change');
    assert.equal(await field('st-pins', 'Library'), previousPins);
    assert.equal(JSON.parse(await field('schema', 'Library fields')).properties.code.title, 'External change');
    await cancel();
    await page.evaluate(() => {
      $tw.wiki.addTiddler({ title: 'Unused', tags: ['Library fields'] });
      $tw.wiki.addTiddler({ title: 'Empty target', text: '<$supertag-form tiddler="" filter="[[Library fields]get[schema]]"/>' });
      $tw.wiki.addTiddler({ title: '$:/StoryList', list: ['Unused', 'Empty target'] });
    });
    await startEdit('Unused');
    assert.equal(await page.locator('[data-tiddler-title="Empty target"] .supertag-card').count(), 0);
    await designer.locator('.supertag-name').nth(1).fill('Pending title');
    await page.evaluate(() => $tw.wiki.deleteTiddler('Library fields'));
    await designer.waitFor({ state: 'detached' });
    const removed = page.waitForEvent('dialog');
    await edit.locator('.tc-image-done-button').click();
    assert.match((await removed).message(), /Library fields/);
    assert.match(await field('st-changes', await edit.getAttribute('data-tiddler-title')), /Pending title/);
    await cancel();
    assert.deepEqual(errors, []);
    console.log('Card and designer checks passed');
  } finally {
    await browser.close();
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
