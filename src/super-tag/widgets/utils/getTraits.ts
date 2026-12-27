import type { JSONSchema4 } from 'json-schema';
import { translateSchema } from './translateSchema';

export interface ITraitTagData {
  schema: JSONSchema4;
}
export interface ISuperTagData {
  title: string;
  traits: ITraitTagData[];
}
export function getSuperTagTraits(currentTiddlerTitle: string): ISuperTagData[] {
  const result: ISuperTagData[] = [];
  for (const title of $tw.wiki.getTiddler(currentTiddlerTitle)?.fields.tags ?? []) {
    const tag = $tw.wiki.getTiddler(title);
    const traits: ITraitTagData[] = [];
    for (const name of tag?.fields.tags ?? []) {
      const trait = $tw.wiki.getTiddler(name);
      if (!trait?.fields.tags?.includes('$:/SuperTag/TraitTag') || !trait.hasField('schema')) continue;
      try {
        const schema = JSON.parse(trait.getFieldString('schema')) as JSONSchema4 | null;
        if (schema?.properties) traits.push({ schema: translateSchema(schema) });
      } catch (error) {
        console.error(`Invalid TraitTag schema: ${name}`, error);
      }
    }
    // The designer's fields travel with the tag (including draft, rename and export).
    if (tag?.hasField('st-schema')) {
      try {
        const schema = JSON.parse(tag.getFieldString('st-schema')) as JSONSchema4 | null;
        if (schema?.properties) traits.push({ schema: translateSchema(schema) });
      } catch (error) {
        console.error(`Invalid SuperTag schema: ${title}`, error);
      }
    }
    if (traits.length) result.push({ title, traits });
  }
  return result;
}
