[English](/README.md) | [中文](/README_zh-CN.md)

# SuperTag plugin for TiddlyWiki5

Add the **Book** tag to a note and save. Open the Book tiddler and click Edit. Under **Design fields**, add Status (single select) and Author (tiddler reference), pin the fields you need, and save the tiddler. No JSON is required.

Choose **All fields** to expand the grouped editor in place. Its **Design fields** shortcut opens the tag tiddler for editing. Cancelling discards both template and body edits.

![Pinned properties in the tag row](docs/card.png)

[Dark palette](docs/card-dark.png) · [Expanded editor](docs/editor.png) · [Field designer](docs/builder.png)

See following resources to learn how to use:

* talk forum post [SuperTag plugin, auto-generate a field editor on view template](https://talk.tiddlywiki.org/t/supertag-plugin-auto-generate-a-field-editor-on-view-template/6245)
* Demo site [SuperTag plugin's demo site](https://tiddly-gittly.github.io/super-tag/)

## Naming a TraitTag

Saving the first field on `Book` creates an ordinary tiddler called `Book fields` by default. [Choose a descriptive title](docs/naming.png) such as `Reading progress` to make it easy to find and reuse on `Magazine`. If a title is taken, the editor suggests a numbered alternative or offers to reuse an existing TraitTag.

The examples use `$:/TraitTag/Priority` to illustrate **plugin-provided definitions**. Plugin authors should use stable, language-independent system titles such as `$:/TraitTag/MyPlugin/Priority` to avoid collisions with notes and other plugins. `Task` and `任务` can then reference the same definition. Translate labels, not titles or storage keys.

Both kinds of TraitTag carry the `$:/SuperTag/TraitTag` marker and store field definitions in `schema`. A tiddler tagged with one or more TraitTags is a SuperTag. Neither a title prefix nor a separate SuperTag marker is required.

## Storage and compatibility

- Use TiddlyWiki 5.3.8 or later. The summary shares the native tag row. For custom themes without that hook, enable **Place the summary below tags** in Control Panel → Settings → SuperTag.
- The story uses `$:/tags/ViewTemplate/Tags` for the summary. Hosts that transclude only plugin templates from `$:/tags/ViewTemplate` get the full form for the current tiddler without having to detect SuperTag or invoke its widgets.
- `st-pins` on the SuperTag is a TiddlyWiki list of field keys, e.g. `status author`. An empty list hides all pins. Unconfigured legacy templates show the first two populated fields. Pinning a shared field does not change its TraitTag.
- Existing TraitTags link to their own tiddlers. Export the TraitTags and any translations with the SuperTag.
- Choose **Reuse an existing TraitTag** to link an existing group. Edit one group directly or switch tabs when there are several. Editing a TraitTag directly also works. Field definitions and translations affect every SuperTag using that TraitTag. Pending edits live only on the draft: `th-saving-tiddler` commits them on native save, and cancel discards them.
- For personal use, enter labels and options directly. No translation tiddlers are created. **Advanced settings → Edit translations** accepts installed languages or a language code. Translate labels, descriptions and option text without changing stored keys or values. Clear and save to remove a local override. [Screenshot](docs/translations.png)
- Language packs can supply shadow tiddlers at `$:/language/SuperTag/<language>/<full TraitTag title>/<field key>/Title`, `…/Description` and `…/Options/<stored value>`. If missing, existing `lingo-base` translations (current language, then English) and original text are used. Renaming a SuperTag does not affect translations; renaming the TraitTag requires updating its translation paths.
- Renaming a label preserves its key. Removing a definition never deletes stored values. A `{"type":"string","format":"tiddler"}` reference stores a single title, not a rename-tracking ID.
- `<$supertag-form/>` and `<$json-editor-form filter="…"/>` now use the same WikiText template. This supports flat fields including text, enums, numbers, booleans, dates, colors and references, not full JSON Schema validation. Nested structures and protected fields are read-only. Later definitions still win on duplicate keys.

Run `pnpm run build` followed by `pnpm run test:card` to exercise the built plugin in a clean wiki with Playwright Chromium.

## Theming

The default appearance lives in `@layer supertag`. It uses the active wiki palette and reads Tailwind's `--spacing`, `--radius-md` and `--radius-lg` when available. Tailwind is optional. Themes can target `.st-chip`, `.st-toggle`, `.st-group`, `.st-property`, `.st-result` and `.st-designer` directly.

```css
.st-chip[data-st-field="status"] { border-radius: 1em; }
.st-group[data-st-tag="Book"] .st-label { font-weight: 600; }
.st-property[data-st-kind="select"] .st-control { width: auto; }
```

## During development

There are some scripts you can run to boost your development.

After `npm i --legacy-peer-deps`:

- `npm run dev` to pack the plugin in the `dist/` directory, this will setup a site that will auto reload when you have changes. But this is development mode, will produce a much larget bundle than the final version, so only for dev.
- `npm run dev-html` to setup the demo site locally. Re-run this command and refresh browser to see changes. In this way you can see the real bundle size same as your user will get.

You will need `--legacy-peer-deps` when `npm i` if you are using latest nodejs. This is a bug in npm.

### Add a second ts file

Add new file name (without `.ts`) to `package.json`'s `tsFiles` field. And build script will read it and compile files in it.

## After the plugin is complete

### Publish

Enable github action in your repo (in your github repo - setting - action - general) if it is not allowed, and when you tagging a new version `vx.x.x` in a git commit and push, it will automatically publish to the github release.
