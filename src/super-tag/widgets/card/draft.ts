import { widget as Widget } from '$:/core/modules/widgets/widget.js';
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

// A TraitTag is identified by its marker tag, not a title prefix.
// Resolve again on save: another draft or plugin may have taken the title.
export function newTraitName(draft: Tiddler) {
  const tag = draft.getFieldString('draft.title').trim();
  const base = translator()('DefaultTraitName').replace('{tag}', () => tag);
  const requested = draft.getFieldString('st-trait-name').trim() || base;
  const title = $tw.wiki.generateNewTitle(requested, {});
  // A pending rename can target a title not yet present in the wiki.
  return { base, requested, title: title === tag ? $tw.wiki.generateNewTitle(base, {}) : title };
}

// th-saving-tiddler cannot veto a save. Catch conflicts while the message is
// still inside this tag's edit template, before Navigator removes the draft.
export class SaveGuard extends Widget {
  public render(parent: Element, nextSibling: Element | null) {
    this.addEventListener('tm-save-tiddler', (event) => {
      const title = event.param || event.tiddlerTitle;
      if (!title || title !== this.getVariable('currentTiddler')) return true;
      const draft = $tw.wiki.getTiddler(title);
      if (!draft?.hasField('st-changes')) return true;
      return !!planChanges(new $tw.Tiddler(draft, { title: draft.getFieldString('draft.title').trim() }), draft);
    });
    super.render(parent, nextSibling);
  }
}

function planChanges(saved: Tiddler, draft: Tiddler) {
  const wiki = $tw.wiki;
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
        if (source || !title || !schema || title === saved.fields.title) throw new Error(title);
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
    return undefined;
  }
  return { writes, remove, tags };
}

// Recheck and commit only after TW confirms a rename. Cancel does no work.
export function saveChanges(saved: Tiddler, draft?: Tiddler) {
  if (!draft?.hasField('draft.of') || (!draft.hasField('st-changes') && !draft.hasField('st-trait-name'))) return saved;
  const clean = new $tw.Tiddler(saved, { 'st-changes': undefined, 'st-trait-name': undefined });
  if (!draft.hasField('st-changes')) return clean;
  const plan = planChanges(saved, draft);
  if (!plan) return clean;
  for (const tiddler of plan.writes) $tw.wiki.addTiddler(tiddler);
  for (const title of plan.remove) $tw.wiki.deleteTiddler(title);
  return plan.tags.length === saved.fields.tags?.length ? clean : new $tw.Tiddler(clean, { tags: plan.tags });
}
