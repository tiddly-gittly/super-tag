import { getFullSchemaFromCurrentTiddler } from '../widgets/utils/getFullSchema';

export function execute({ title, field }: { title: string; field?: string }) {
  if (!$tw.wiki.getTiddler(title)) throw new Error(`找不到条目：${title}`);
  const schema = getFullSchemaFromCurrentTiddler(title)?.fullSchema;
  if (field === undefined) return schema ?? null;
  const properties = schema?.properties;
  return properties && Object.hasOwn(properties, field) ? properties[field] : null;
}
