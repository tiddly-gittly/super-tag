import type { JSONSchema4 } from 'json-schema';

export function currentLanguage() {
  return $tw.wiki.filterTiddlers('[[$:/language]get[text]get[name]else[en-GB]]')[0];
}

export function translationPrefix(trait: string, language: string) {
  return `$:/language/SuperTag/${language}/${trait}/`;
}

/** Only translate display strings. Native shadow resolution handles language packs and local overrides. */
export function translateSchema(schema: JSONSchema4, trait?: string, dependencies?: string[], language = currentLanguage()): JSONSchema4 {
  const base: unknown = schema['lingo-base'];
  const lookup = (title: string) => {
    dependencies?.push(title);
    return $tw.wiki.getTiddlerText(title);
  };
  const properties: Record<string, JSONSchema4> = Object.create(null) as Record<string, JSONSchema4>;
  for (const [key, field] of Object.entries<JSONSchema4 | null>(schema.properties ?? {})) {
    if (!field || typeof field !== 'object') continue;
    const result = { ...field };
    const translate = (part: string, source?: string) => {
      if (trait) {
        const text = lookup(`${translationPrefix(trait, language)}${key}/${part}`);
        if (text) return text;
      }
      if (source && typeof base === 'string' && base) {
        return lookup(`${base}${language}/${source}`) || lookup(`${base}en-GB/${source}`) || source;
      }
      return source;
    };
    result.title = translate('Title', field.title) || key;
    result.description = translate('Description', field.description);
    const options = field.options as { enum_titles?: string[] } | undefined;
    if (Array.isArray(field.enum)) {
      const labels = field.enum.map((value, index) => {
        const stored = typeof value === 'object' ? JSON.stringify(value) : String(value);
        return translate(`Options/${stored}`, options?.enum_titles?.[index]) || stored;
      });
      result.options = { ...options, enum_titles: labels };
    }
    properties[key] = result;
  }
  return { ...schema, properties };
}
