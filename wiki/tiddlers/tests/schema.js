/* global describe, it, expect, afterEach, $tw */
describe('SuperTag schema', function () {
  const { execute } = $tw.modules.execute('$:/plugins/linonetwo/super-tag/agent/schema.js', '');
  const { wiki } = $tw;
  const title = 'tests/super-tag/整理笔记';
  const base = 'tests/super-tag/基础';
  const task = 'tests/super-tag/任务';
  const trait = 'tests/super-tag/任务字段';
  const language = 'tests/super-tag/中文';
  const originalLanguage = wiki.tiddlerExists('$:/language') && wiki.getTiddler('$:/language');
  afterEach(function () {
    for (const name of [title, base, task, trait, language]) wiki.deleteTiddler(name);
    if (originalLanguage) wiki.addTiddler(originalLanguage);
    else wiki.deleteTiddler('$:/language');
  });

  it('merges translated traits in tag order and reads individual fields without editing', function () {
    wiki.addTiddler({ title: '$:/language', text: language });
    wiki.addTiddler({ title: language, name: 'zh-Hans' });
    wiki.addTiddler({ title: base, tags: ['$:/TraitTag/WMO/Standard'] });
    const status = { type: 'string', title: '进度', enum: ['active', 'done'] };
    wiki.addTiddler({
      title: trait, tags: ['$:/SuperTag/TraitTag'],
      schema: JSON.stringify({ type: 'object', properties: { status, caption: { type: 'string', title: '任务名' } } }),
    });
    wiki.addTiddler({ title: task, tags: [trait] });
    wiki.addTiddler({ title, text: '条目正文', status: 'active', tags: [base, task] });
    const original = wiki.getTiddler(title);
    const schema = execute({ title });
    expect(schema.properties.title.title).toBe('标题');
    expect(schema.properties.caption.title).toBe('任务名');
    expect(JSON.stringify(schema)).not.toContain('条目正文');
    expect(execute({ title, field: 'status' })).toEqual(status);
    expect(execute({ title, field: 'constructor' })).toBeNull();
    expect(wiki.getTiddler(title)).toBe(original);

    wiki.addTiddler({ title, tags: [task, base] });
    expect(execute({ title, field: 'caption' }).title).toBe('标题文字');
  });

  it('distinguishes a missing tiddler from one without a schema', function () {
    expect(() => execute({ title })).toThrowError('找不到条目：' + title);
    wiki.addTiddler({ title });
    expect(execute({ title })).toBeNull();
  });
});
