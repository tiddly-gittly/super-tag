/* global describe, it, expect, $tw */
describe('SuperTag schema', function () {
  const { wiki } = $tw;
  const tool = wiki.getTiddler('$:/plugins/linonetwo/super-tag/agent/schema.js');
  const { execute } = $tw.modules.execute(tool.fields.title, '');
  const title = '我的示例任务';

  it('lists the schema arguments on the module and keeps WMO independently discoverable', function () {
    expect(tool.hasTag('$:/tags/AI/Tool')).toBe(true);
    expect(tool.fields['module-type']).toBe('ai-tool');
    expect(tool.fields.kind).toBeUndefined();
    expect(tool.fields.module).toBeUndefined();
    const schema = JSON.parse(tool.fields.parameters);
    expect(schema.required).toEqual(['title']);
    expect(schema.properties.title.type).toBe('string');
    expect(schema.properties.field.type).toBe('string');
    expect(wiki.getTiddler('$:/plugins/linonetwo/wmo/agent/Describe').hasTag('$:/tags/AI/Prompt/Describe')).toBe(true);
  });

  it('merges the demo task traits and reads translated fields without editing', function () {
    const original = wiki.getTiddler(title);
    const schema = execute({ title });
    expect(schema.properties.color.format).toBe('color');
    expect(schema.properties.completeType.enum).toEqual(['Delay', 'AtTime', 'InAdvance']);
    expect(['完成类型', 'Complete Type']).toContain(schema.properties.completeType.title);
    expect(execute({ title, field: 'completeType' })).toEqual(schema.properties.completeType);
    expect(execute({ title, field: 'constructor' })).toBeNull();
    expect(wiki.getTiddler(title)).toBe(original);
  });

  it('uses the last tag for conflicting color definitions', function () {
    const base = 'tests/super-tag/WMO';
    const copy = 'tests/super-tag/颜色';
    wiki.addTiddler({ title: base, tags: ['$:/TraitTag/WMO/Core'] });
    try {
      wiki.addTiddler({ title: copy, tags: [base, '颜色和计数器'] });
      expect(execute({ title: copy, field: 'color' }).format).toBe('color');
      wiki.addTiddler({ title: copy, tags: ['颜色和计数器', base] });
      expect(execute({ title: copy, field: 'color' }).format).toBeUndefined();
    } finally {
      wiki.deleteTiddler(copy);
      wiki.deleteTiddler(base);
    }
  });

  it('distinguishes a missing tiddler from one without a schema', function () {
    expect(() => execute({ title: '不存在' })).toThrowError('找不到条目：不存在');
    expect(execute({ title: 'Index' })).toBeNull();
  });
});
