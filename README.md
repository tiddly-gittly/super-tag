[English](/README.md) | [中文](/README_zh-CN.md)

# SuperTag plugin for TiddlyWiki5

Add the **Book** tag to a note and save. Open the Book tiddler and click Edit. Under **Design fields**, add Status (single select) and Author (tiddler reference), pin the fields you need, and save the tiddler. No JSON is required.

Choose **All fields** to expand the grouped editor in place. Its **Design fields** shortcut opens the tag tiddler for editing. Cancelling discards both template and body edits.

![Pinned properties in the tag row](docs/card.png)

[Expanded editor](docs/editor.png) · [Field designer](docs/builder.png)

See following resources to learn how to use:

* talk forum post [SuperTag plugin, auto-generate a field editor on view template](https://talk.tiddlywiki.org/t/supertag-plugin-auto-generate-a-field-editor-on-view-template/6245)
* Demo site [SuperTag plugin's demo site](https://tiddly-gittly.github.io/super-tag/)

## Storage and compatibility

- Use TiddlyWiki 5.3.8 or later. The summary shares the native tag row. For custom themes without that hook, enable **Place the summary below tags** in Control Panel → Settings → SuperTag.
- `st-pins` on the SuperTag is a TiddlyWiki list of field keys, e.g. `status author`. An empty list hides all pins. Unconfigured legacy templates show the first two populated fields. Pinning a shared field does not change its TraitTag.
- The designer stores definitions in `st-schema` on the tag tiddler. Saving the tag migrates private templates created by the previous designer, detaching the `$:/TraitTag/SuperTag/…` tag but retaining its source tiddler. Shared or hand-authored TraitTags are not automatically migrated.
- Renaming a label preserves its key. Removing a definition never deletes stored values. A `{"type":"string","format":"tiddler"}` reference stores a single title, not a rename-tracking ID.
- `<$supertag-form/>` and `<$json-editor-form filter="…"/>` now use the same WikiText template. This supports flat fields including text, enums, numbers, booleans, dates, colors and references, not full JSON Schema validation. Nested structures and protected fields are read-only. Later definitions still win on duplicate keys.

Run `pnpm run build` followed by `pnpm run test:card` to exercise the built plugin in a clean wiki with Playwright Chromium.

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
