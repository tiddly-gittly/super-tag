// pnpm exec tiddlywiki-plugin-dev build --output dist && node tests/agent.cjs
const assert = require('node:assert/strict');
const tw = require('tiddlywiki').TiddlyWiki();
const plugin = require('../dist/$__plugins_linonetwo_super-tag.json');
const wmo = require('../dist/$__plugins_linonetwo_wmo.json');
tw.preloadTiddler(plugin);
tw.preloadTiddler(wmo);
tw.boot.argv = [require('node:path').join(__dirname, 'empty'), '--version'];
tw.boot.boot(() => {
  const { wiki } = tw;
  const introductions = wiki.filterTiddlers('[all[tiddlers+shadows]tag[$:/tags/AI/Prompt/Describe]!is[draft]]');
  assert.deepEqual(Array.from(introductions, title => wiki.getShadowSource(title)).sort(), [plugin.title, wmo.title]);
  for (const intro of introductions) assert.equal(wiki.getTiddler(intro).fields.language, 'zh-Hans');
  const tools = wiki.getTiddlersWithTag('$:/tags/AI/Tool');
  assert.equal(tools.length, 1);
  const { fields } = wiki.getTiddler(tools[0]);
  assert.equal(wiki.getShadowSource(fields.title), plugin.title);
  assert.equal(fields.language, 'zh-Hans');
  assert.equal(fields.name, 'super_tag_schema');
  assert.deepEqual(JSON.parse(fields.parameters).required, ['title']);
  assert.equal(fields.kind, 'module');
  assert.equal(fields.module, fields.title);
  assert.equal(tw.modules.titles[fields.title].moduleType, 'tidgi-ai-tool');
  assert.equal(tw.modules.titles[fields.title].definition, fields.text);
  const { execute } = tw.modules.execute(fields.title, '');

  wiki.addTiddler({ title: '$:/language', text: '中文' });
  wiki.addTiddler({ title: '中文', name: 'zh-Hans' });
  wiki.addTiddler({ title: '基础', tags: ['$:/TraitTag/WMO/Standard'] });
  const status = { type: 'string', title: '进度', enum: ['active', 'done'] };
  wiki.addTiddler({
    title: '任务字段', tags: ['$:/SuperTag/TraitTag'],
    schema: JSON.stringify({ type: 'object', properties: { status, caption: { type: 'string', title: '任务名' } } }),
  });
  wiki.addTiddler({ title: '任务', tags: ['任务字段'] });
  const title = '整理笔记';
  wiki.addTiddler({ title, text: '条目正文', status: 'active', tags: ['基础', '任务'] });
  const original = wiki.getTiddler(title);
  const schema = execute({ title });
  assert.equal(schema.properties.title.title, '标题');
  assert.equal(schema.properties.caption.title, '任务名');
  assert.deepEqual(JSON.parse(JSON.stringify(execute({ title, field: 'status' }))), status);
  assert.doesNotMatch(JSON.stringify(schema), /条目正文/);
  assert.equal(execute({ title, field: 'constructor' }), null);
  assert.equal(execute({ title: '中文' }), null);
  assert.throws(() => execute({ title: '未知' }), /找不到条目/);
  assert.equal(wiki.getTiddler(title), original);

  wiki.addTiddler({ title, tags: ['任务', '基础'] });
  assert.equal(execute({ title, field: 'caption' }).title, '标题文字');
  console.log('WMO introduction, translated SuperTag schema, tag order and field projection OK');
});
