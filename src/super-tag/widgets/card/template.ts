import type { JSONSchema4 } from 'json-schema';
import { builtins, fieldModules } from './fieldTypes';

export const marker = '$:/SuperTag/TraitTag';
export const reserved = new Set(
  'title text type tags list created creator modified modifier draft.of draft.title revision _canonical_uri plugin-type module-type schema st-changes st-trait-name st-pins __proto__ prototype constructor'
    .split(
      ' ',
    ),
);

export interface Field {
  original?: JSONSchema4;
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

export function choices(field: Field) {
  return field.choices.split(/[,，]/).map((s) => s.trim()).filter(Boolean);
}

export function validate(fields: Field[], shared: string[]) {
  const keys = new Set(shared);
  const names = new Set<string>();
  for (const field of fields) {
    const key = keyOf(field);
    const name = field.label.trim();
    if (!name || names.has(name) || keys.has(key) || (!field.original && (reserved.has(key) || !/^[\p{L}_][\p{L}\p{M}\p{N}_.-]*$/u.test(key)))) return 'Invalid';
    keys.add(key);
    names.add(name);
    const options = choices(field);
    if (field.type === 'select' && !locked(field) && (options.length < 2 || options.length !== new Set(options).size)) return 'InvalidOptions';
  }
}

// Advanced constraints and plugin-defined option maps must survive visual edits.
export function locked(field: Field) {
  const original = field.original;
  return !!original && ((!builtins.includes(fieldType(original)) && !(original.type === 'string' && fieldModules().has(fieldType(original)))) ||
    Object.keys(original).some((key) => !['title', 'type', 'format', 'enum', 'description'].includes(key)) ||
    (original.enum && (original.type !== 'string' || original.format !== undefined ||
      original.enum.some((value) => typeof value !== 'string' || /[,，]/.test(value) || !value || value.trim() !== value))));
}

export function serialize(fields: Field[], schema: JSONSchema4) {
  const properties = Object.fromEntries(fields.map((field): [string, JSONSchema4] => {
    const original = field.original;
    const key = keyOf(field);
    const title = field.label.trim();
    const property = { ...original };
    if (title !== (original?.title ?? key) || !original) property.title = title;
    if (locked(field)) return [key, property];
    const type = field.type === 'boolean' || field.type === 'number' ? field.type : 'string';
    return [key, {
      ...property,
      type,
      format: fieldModules().has(field.type) || ['date', 'tiddler'].includes(field.type) ? field.type : original?.format === 'text' && field.type === 'text' ? 'text' : undefined,
      enum: field.type === 'select' ? choices(field) : undefined,
    }];
  }));
  const result = { ...schema, properties };
  if (Array.isArray(schema.required)) {
    const required = schema.required.filter((key) => Object.hasOwn(properties, key));
    result.required = required.length ? required : undefined;
  }
  return JSON.stringify(result);
}

export function readTemplate(raw: string) {
  try {
    const schema = raw ? JSON.parse(raw) as JSONSchema4 : { type: 'object', properties: {} } as JSONSchema4;
    if (!schema.properties || typeof schema.properties !== 'object' || Array.isArray(schema.properties)) return;
    const fields: Field[] = Object.entries(schema.properties).map(([key, property]) => ({
      original: property,
      key,
      label: property.title ?? key,
      type: fieldType(property),
      choices: property.enum?.filter((v): v is string => typeof v === 'string').join(', ') ?? '',
      pinned: false,
    }));
    return { schema, fields };
  } catch {
    return undefined;
  }
}
