import type { JSONSchema4 } from 'json-schema';
import type { Tiddler } from 'tiddlywiki';
import { translateSchema } from '../utils/translateSchema';

export const types = ['text', 'select', 'tiddler', 'date', 'number', 'boolean'];
export const marker = '$:/SuperTag/TraitTag';
export const reserved = new Set(
  'title text type tags list created creator modified modifier draft.of draft.title revision _canonical_uri plugin-type module-type schema st-schema st-pins st-owner __proto__ prototype constructor'
    .split(
      ' ',
    ),
);

export interface Field {
  key?: string;
  label: string;
  type: string;
  choices: string;
  pinned: boolean;
}

export function keyOf(field: Field) {
  return field.key ?? field.label.trim().toLowerCase().replace(/\s+/g, '-');
}

export function fieldType(property: JSONSchema4) {
  if (property.enum) return 'select';
  if (property.type === 'string') return property.format || 'text';
  return String(property.type);
}

function choices(field: Field) {
  return field.choices.split(/[,，]/).map((s) => s.trim()).filter(Boolean);
}

export function validate(fields: Field[], shared: string[]) {
  const keys = new Set(shared);
  const names = new Set<string>();
  for (const field of fields) {
    const key = keyOf(field);
    const name = field.label.trim();
    if (!name || names.has(name) || keys.has(key) || reserved.has(key) || !/^[\p{L}_][\p{L}\p{M}\p{N}_.-]*$/u.test(key)) return 'Invalid';
    keys.add(key);
    names.add(name);
    const options = choices(field);
    if (field.type === 'select' && (options.length < 2 || options.length !== new Set(options).size)) return 'InvalidOptions';
  }
}

export function serialize(fields: Field[], legacyPins = false) {
  const properties = Object.fromEntries(fields.map((field) => {
    const type = ['boolean', 'number'].includes(field.type) ? field.type : 'string';
    return [keyOf(field), {
      type,
      title: field.label.trim(),
      format: ['date', 'tiddler'].includes(field.type) ? field.type : undefined,
      enum: field.type === 'select' ? choices(field) : undefined,
      'x-st-pin': legacyPins ? field.pinned : undefined,
    }];
  }));
  return JSON.stringify({ type: 'object', properties });
}

// Refuse lossy round trips: a manually extended schema belongs in the advanced editor.
export function readTemplate(raw: string): Field[] | undefined {
  try {
    const schema = JSON.parse(raw) as JSONSchema4;
    const fields = Object.entries(schema.properties ?? {}).map(([key, property]) => ({
      key,
      label: property.title ?? key,
      type: fieldType(property),
      choices: property.enum?.filter((v): v is string => typeof v === 'string').join(', ') ?? '',
      pinned: property['x-st-pin'] === true,
    }));
    if ([serialize(fields), serialize(fields, true)].includes(JSON.stringify(schema))) return fields;
  } catch {
    return undefined;
  }
}

// Only the previous designer's private, losslessly editable template is eligible.
// Hand-authored or shared TraitTags must keep their existing links.
export function legacyTemplate(draft: Tiddler) {
  const tag = draft.getFieldString('draft.of');
  if (!tag || draft.hasField('st-schema') || !draft.fields.tags?.length) return;
  const title = `$:/TraitTag/SuperTag/${encodeURIComponent(tag)}`;
  if (!draft.fields.tags.includes(title)) return;
  const trait = $tw.wiki.getTiddler(title);
  if (!trait?.fields.tags?.includes(marker) || trait.fields['st-owner'] !== tag) return;
  if ($tw.wiki.getTiddlersWithTag(title).some((name) => name !== tag && name !== draft.fields.title)) return;
  const schema = trait.getFieldString('schema');
  if (readTemplate(schema)) return { title, schema };
}

export function sharedProperties(tag: string, own?: string) {
  const result = new Map<string, JSONSchema4>();
  for (const title of $tw.wiki.getTiddler(tag)?.fields.tags ?? []) {
    if (title === own) continue;
    const trait = $tw.wiki.getTiddler(title);
    if (!trait?.fields.tags?.includes(marker)) continue;
    try {
      const schema = JSON.parse(trait.getFieldString('schema')) as JSONSchema4;
      for (const [key, property] of Object.entries(translateSchema(schema).properties ?? {})) {
        result.set(key, property);
      }
    } catch {
      return undefined;
    }
  }
  return result;
}
