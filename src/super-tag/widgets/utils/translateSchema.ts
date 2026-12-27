import type { JSONSchema4 } from 'json-schema';

/** Translate display strings only. Field keys, option values and constraints are data. */
export function translateSchema(schema: JSONSchema4): JSONSchema4 {
  const base: unknown = schema['lingo-base'];
  if (!base || typeof base !== 'string') return schema;
  const language = $tw.wiki.filterTiddlers('[[$:/language]get[text]get[name]else[en-GB]]')[0];
  const translate = (key: string) => $tw.wiki.getTiddlerText(`${base}${language}/${key}`, key);
  const properties: Record<string, JSONSchema4> = Object.create(null) as Record<string, JSONSchema4>;
  for (const [key, field] of Object.entries<JSONSchema4 | null>(schema.properties ?? {})) {
    if (!field || typeof field !== 'object') continue;
    const result = { ...field };
    if (field.title) result.title = translate(field.title);
    if (field.description) result.description = translate(field.description);
    const options = field.options as { enum_titles?: string[] } | undefined;
    if (Array.isArray(options?.enum_titles)) {
      result.options = { ...options, enum_titles: options.enum_titles.map(translate) };
    }
    properties[key] = result;
  }
  return { ...schema, properties };
}
