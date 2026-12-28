import type { Tiddler } from 'tiddlywiki';
import { translationPrefix } from '../utils/translateSchema';
import { marker, readTemplate } from './template';
import { translator } from './ui';

export interface Change {
  title: string;
  create?: boolean;
  before: string;
  schema?: string;
  translations: Record<string, { before?: string; text: string }>;
}

export function pending(draft: Tiddler): Change[] {
  const data = JSON.parse(draft.getFieldString('st-changes') || '[]') as Change[];
  if (!Array.isArray(data)) throw new Error('Invalid draft');
  return data;
}

// The edit-text default follows draft.title until the user supplies a suffix.
// Resolve again on save: another draft or plugin may have taken the title.
export function newTraitName(draft: Tiddler) {
  const base = draft.getFieldString('draft.title').trim();
  const name = draft.hasField('st-trait-name') ? draft.getFieldString('st-trait-name').trim() : base;
  const requested = `$:/TraitTag/${name || base}`;
  return { base, requested, title: $tw.wiki.generateNewTitle(requested, {}) };
}

// th-saving-tiddler runs after TW confirms a rename, but before it writes the
// original. The change set lives only on the draft; native cancel discards it.
export function saveChanges(saved: Tiddler, draft?: Tiddler) {
  if (!draft?.hasField('draft.of') || (!draft.hasField('st-changes') && !draft.hasField('st-trait-name'))) return saved;
  const wiki = $tw.wiki;
  const clean = new $tw.Tiddler(saved, { 'st-changes': undefined, 'st-trait-name': undefined });
  if (!draft.hasField('st-changes')) return clean;
  const writes: Tiddler[] = [];
  const remove: string[] = [];
  const tags = [...(saved.fields.tags ?? [])];
  try {
    for (const change of pending(draft)) {
      const { before, schema, create, translations } = change;
      const title = create ? newTraitName(draft).title : change.title;
      const direct = tags.includes(marker) && title === draft.getFieldString('draft.of');
      const source = wiki.getTiddler(title);
      if (create) {
        if (source || !title.startsWith('$:/TraitTag/') || !schema || title === saved.fields.title) throw new Error(title);
        tags.push(title);
      } else if (!direct && !tags.includes(title)) {
        continue; // The user removed this relation in TW's tag editor.
      } else if (!direct && (!source?.fields.tags?.includes(marker) || wiki.findDraft(title) || source.getFieldString('schema') !== before)) {
        throw new Error(title);
      }
      if (!direct && schema !== undefined) {
        if (!readTemplate(schema)) throw new Error(title);
        writes.push(
          new $tw.Tiddler(source ?? wiki.getCreationFields(), {
            title,
            tags: source?.fields.tags ?? [marker],
            schema,
          }, wiki.getModificationFields()),
        );
      }
      for (const [path, translation] of Object.entries(translations)) {
        const language = path.split('/')[0];
        if (!/^[a-zA-Z0-9-]+$/.test(language)) throw new Error(path);
        const target = translationPrefix(direct ? saved.fields.title : title, language) + path.slice(language.length + 1);
        if (wiki.getTiddlerText(target) !== translation.before || wiki.findDraft(target)) throw new Error(target);
        if (!translation.text) remove.push(target);
        else {
          writes.push(
            new $tw.Tiddler(wiki.getTiddler(target) ?? wiki.getCreationFields(), {
              title: target,
              text: translation.text,
            }, wiki.getModificationFields()),
          );
        }
      }
    }
  } catch (error) {
    window.alert(`${translator()('Conflict')} ${String(error)}`);
    return clean;
  }
  for (const tiddler of writes) wiki.addTiddler(tiddler);
  for (const title of remove) wiki.deleteTiddler(title);
  return tags.length === saved.fields.tags?.length ? clean : new $tw.Tiddler(clean, { tags });
}
