# Changelog / 更新记录

## [0.5.0](https://github.com/tiddly-gittly/super-tag/releases/tag/v0.5.0) — Visual field designer and card summaries

**Upgrade:** Requires TiddlyWiki 5.3.8 or later. Download `__plugins_linonetwo_super-tag.json`, import it into your wiki, save and reload. The separate WMO plugin is not required.

- **Design fields without JSON.** Edit a tag such as `Book` to create or reuse a TraitTag. Each group has a tab. Advanced settings translate labels, descriptions and option text without changing stored keys or values.
- **Keep important fields visible.** Pin properties beside the tags, change a selection or checkbox in place, and expand **All fields** for the rest. Search for and link to another tiddler. References store titles and do not track renames.
- **Use native drafts.** Embedded forms such as the calendar's More settings follow the target note's draft. Conflicting shared edits leave the story editor open. Editing `schema` directly refreshes the designer.
- **Extend the form.** Register a `supertag-field` module for validation, WikiText editors and summaries. See the [book code and star rating examples](https://github.com/tiddly-gittly/super-tag/tree/v0.5.0/examples/fields). Themes can target `.supertag-*` and `data-supertag-*` using the wiki palette.
- **Compatibility:** Existing flat TraitTag schemas, note values, `<$supertag-form/>` and `<$json-editor-form/>` need no migration. Native WikiText and widgets replace JSON Editor and Spectre. Nested data, protected fields and unknown formats are read-only. Full JSON Schema validation is not provided. Themes without the native tag row can place the summary below tags in Control Panel → Settings → SuperTag.

### 中文说明

**升级要求：太微 5.3.8 或更高版本。** 下载 `__plugins_linonetwo_super-tag.json`，导入 Wiki，保存并重新加载。无需安装另一个附件 WMO。

- **可视化设计字段。** 编辑「书籍」等标签条目，直接创建或复用特质标签，无需手写 JSON。每组字段有独立页签。「高级设置」可翻译字段名、说明和选项，不改变存储键和值。
- **卡头常显。** 常用属性与标签并排，单选和复选框可直接修改。展开「全部字段」编辑其余属性。新增可搜索、跳转的条目引用，按标题存储，不自动跟随改名。
- **原生草稿。** 日历「更多设置」等嵌入表单跟随目标笔记的草稿。共享字段发生编辑冲突时，故事河编辑器保留草稿。直接修改 `schema` 后，设计器同步刷新。
- **扩展与主题。** 第三方插件可通过 `supertag-field` 模块提供校验、WikiText 编辑器和摘要，参见[图书编号和星级评分示例](https://github.com/tiddly-gittly/super-tag/tree/v0.5.0/examples/fields)。主题可通过 `.supertag-*` 和 `data-supertag-*` 适配外观，默认配色跟随太微调色板。
- **兼容范围。** 已有扁平特质标签定义、笔记字段值、`<$supertag-form/>` 和 `<$json-editor-form/>` 无需迁移。原生 WikiText 和微件取代 JSON Editor 与 Spectre。嵌套数据、受保护字段和未知格式只读，不提供完整的 JSON Schema 校验。主题缺少原生标签栏时，可在「控制面板 → 设置 → 超级标签」将摘要移到标签下方。

[PR #44](https://github.com/tiddly-gittly/super-tag/pull/44) · [Full diff / 完整变更](https://github.com/tiddly-gittly/super-tag/compare/v0.4.4...v0.5.0)
