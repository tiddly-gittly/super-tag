import { legacyTemplate } from './widgets/card/template';

export const name = 'super-tag-migrate';

// No migration on read or cancel. Keep the source tiddler as a backup.
export function startup() {
  $tw.hooks.addHook('th-saving-tiddler', (saved, draft) => {
    if (!draft.fields.tags?.some((tag) => tag.startsWith('$:/TraitTag/SuperTag/'))) return saved;
    const legacy = legacyTemplate(draft);
    if (!legacy || saved.hasField('st-schema') || !saved.fields.tags?.includes(legacy.title)) return saved;
    return new $tw.Tiddler(saved, {
      tags: saved.fields.tags.filter((title) => title !== legacy.title),
      'st-schema': legacy.schema,
    });
  });
}
