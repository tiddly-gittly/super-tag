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
    const traits: ITraitTagData[] = [];
    for (const name of $tw.wiki.getTiddler(title)?.fields.tags ?? []) {
      const trait = $tw.wiki.getTiddler(name);
      if (!trait?.fields.tags?.includes('$:/SuperTag/TraitTag') || !trait.hasField('schema')) continue;
      try {
        const schema = JSON.parse(trait.getFieldString('schema')) as JSONSchema4 | null;
        if (schema?.properties) traits.push({ schema: translateSchema(schema) });
      } catch (error) {
        console.error(`Invalid TraitTag schema: ${name}`, error);
      }
    }
    if (traits.length) result.push({ title, traits });
  }
  return result;
}
