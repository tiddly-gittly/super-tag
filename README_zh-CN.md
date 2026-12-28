[English](/README.md) | [中文](/README_zh-CN.md)

# TiddlyWiki5的SuperTag插件

给笔记添加「书籍」标签并保存。打开「书籍」条目，点铅笔编辑，在标签栏下方的**设计字段**里添加「状态」（单选）和「作者」（条目引用）。勾选「卡头常显」，用条目右上角的对勾保存。无需编写 JSON。

摘要和标签共用一行。点「全部字段」展开表单，收起后只保留常显项。展开时点「设计字段」可以直接编辑对应的标签条目。取消编辑会一并放弃对模板和正文的改动。

![标签行内的常显字段](docs/card.png)

[深色调色板](docs/card-dark.png) · [展开属性和引用搜索](docs/editor.png) · [字段生成器](docs/builder.png)

请看以下资源来学习如何使用：

* talk论坛帖子 [SuperTag插件，在视图模板上自动生成一个字段编辑器](https://talk.tiddlywiki.org/t/supertag-plugin-auto-generate-a-field-editor-on-view-template/6245)
* 演示网站 [SuperTag插件的演示网站](https://tiddly-gittly.github.io/super-tag/)

## 特质标签怎么命名？

给「书籍」首次添加字段并保存时，生成器默认创建普通条目「书籍字段」。可以[自行命名](docs/naming.png)，例如改成「阅读进度」，以后给「期刊」也加上「阅读进度」标签，就能复用同一组字段。个人使用建议选方便搜索、容易辨认的普通标题。重名时会提示带序号的新标题，也可以选择复用。

示例中的 `$:/TraitTag/Priority` 演示的是**插件提供的字段组**。建议插件作者使用稳定、与界面语言无关的系统标题，例如 `$:/TraitTag/MyPlugin/Priority`，避免与个人笔记或其他插件重名。「任务」和 `Task` 可以引用同一个定义，只翻译显示文字，不必改标题或存储键。

两种命名的识别规则相同：特质标签条目带有 `$:/SuperTag/TraitTag` 标记，字段定义存放在 `schema` 中。带有一个或多个特质标签的条目就是超级标签，无需额外标记。标题前缀不参与判断。

## 数据与兼容性

- 建议 TiddlyWiki 5.3.8 及以上版本。若主题替换了原生标签栏，可在控制面板 → 设置 → 超级标签中启用「将摘要放在标签下一行」。
- 在故事河中，SuperTag 通过 `$:/tags/ViewTemplate/Tags` 显示摘要。只加载 `$:/tags/ViewTemplate` 插件模板的容器会得到当前条目的完整表单，无需识别 SuperTag 或调用它的微件。
- 超级标签条目的 `st-pins` 是原生字段名列表（如 `status author`）。空列表表示全部取消常显；没有该字段的旧模板默认显示前两个已有值的字段。勾选共享字段只影响当前标签。
- 可以点已有特质标签的链接打开原条目。导出时请同时导出特质标签和翻译（如有）。
- 每个字段组都有自己的页签。点「特质标签」可打开插件自带的中英文帮助，点组名可打开原条目。通过[复用已有特质标签](docs/reuse.png)页签添加其他字段组。字段定义和翻译影响所有使用它的超级标签。修改只暂存在草稿上，原生 `th-saving-tiddler` 钩子在确认保存时写入关联条目，取消不创建任何条目。
- 改显示名保留字段键，移除定义不清除笔记中的值。笔记直接保存原生字段。`{"type":"string","format":"tiddler"}` 存储单个条目标题，不自动追踪重命名。
- `<$supertag-form/>` 和 `<$json-editor-form filter="…"/>` 仍可使用。WikiText 模板支持平铺的文本、单选、数字、布尔、日期、颜色和引用等字段，不是完整 JSON Schema 验证器。嵌套结构和受保护字段只读。多标签同名字段沿用后者优先。

## 翻译字段

个人使用时直接填写中文名称和选项即可，不会创建翻译条目。需要多语言时在「高级设置」页签选择字段组和语言，编辑名称、说明和单选项的显示文字。卡头预览跟随所选语言，存储键和选项值不变。清空后保存可撤销本地覆盖。[编辑器截图](docs/translations.png)

第三方语言包可直接提供同名影子条目。以名为 `阅读进度` 的特质标签和 `status` 字段为例，`.multids` 文件可以写成：

```text
title: $:/language/SuperTag/zh-Hans/阅读进度/

status/Title: 阅读状态
status/Description: 当前阅读阶段
status/Options/reading: 在读
```

使用特质标签的完整标题（含 `$:/TraitTag/` 等前缀）。按当前语言查找上述条目，再回退到原 `lingo-base` 的当前语言、英语和原始文字。重命名超级标签不影响翻译；重命名特质标签时需同步调整翻译路径。

安装依赖后，用 `pnpm run build` 和 `pnpm run test:card` 在干净的 Wiki 中测试发布包（需要 Playwright Chromium）。

## 主题适配

默认外观在 `@layer supertag` 中，颜色来自太微调色板，间距和圆角可读取 Tailwind 的 `--spacing`、`--radius-md` 和 `--radius-lg`。无需安装 Tailwind。主题可直接覆盖 `.st-chip`（常显项）、`.st-toggle`（展开/收起）、`.st-group`（分组）、`.st-property`（字段行）、`.st-result`（引用候选）和 `.st-designer`（设计器）。

```css
.st-chip[data-st-field="状态"] { border-radius: 1em; }
.st-group[data-st-tag="书籍"] .st-label { font-weight: 600; }
.st-property[data-st-kind="select"] .st-control { width: auto; }
```

## 开发期间

有一些脚本你可以运行来促进你的开发。

在`npm i --legacy-peer-deps`之后：

- `npm run dev`将插件打包到`dist/`目录下，这将建立一个网站，当你有变化时，会自动重新加载。但这是开发模式，会产生一个比最终版本大得多的包，所以只能用于开发。
- `npm run dev-html`在本地设置演示网站。重新运行此命令并刷新浏览器以查看变化。通过这种方式，你可以看到真正的包的大小与你的用户将得到的相同。

如果你使用最新的nodejs，在`npm i`时需要`--legacy-peer-deps`。这是npm的一个错误。

### 添加第二个ts文件

在`package.json`的`tsFiles`字段中添加新的文件名（不带`.ts`）。而构建脚本将读取它并编译其中的文件。

## 在插件完成后

### 发布

在你的repo中启用github动作（在你的github repo-设置-动作-一般），如果不允许的话，当你在git提交和推送中标记一个新版本`vx.x.x`，它将自动发布到github release。
