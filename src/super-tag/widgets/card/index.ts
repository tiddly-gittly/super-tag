import { widget as Widget } from '$:/core/modules/widgets/widget.js';
import type { JSONSchema4 } from 'json-schema';
import type { IChangedTiddlers } from 'tiddlywiki';
import { getFullSchemaFromFilter } from '../utils/getFullSchema';
import { getSuperTagTraits } from '../utils/getTraits';
import { Designer } from './designer';
import { saveChanges } from './draft';
import { fieldType, reserved, types } from './template';
import { translator } from './ui';
import { ValidatedInput } from './validatedInput';

const template = '$:/plugins/linonetwo/super-tag/Card';
$tw.hooks.addHook('th-saving-tiddler', saveChanges);

function describe(key: string, schema: JSONSchema4, tag: string) {
  let kind = fieldType(schema);
  const options = (schema.options as { enum_titles?: string[] } | undefined)?.enum_titles;
  const choices = Array.isArray(schema.enum)
    ? schema.enum.map((value, index) => ({
      value: String(value as string | number | boolean),
      label: options?.[index] ?? String(value as string | number | boolean),
    }))
    : [];
  if (
    reserved.has(key) || schema.readOnly || schema.readonly || schema.$ref || schema.oneOf || schema.anyOf ||
    ![...types, 'integer', 'color', 'email', 'url', 'uri', 'datetime-local', 'textarea'].includes(kind)
  ) {
    kind = 'readonly';
  } else if (
    kind === 'number' || kind === 'integer' || kind === 'datetime-local' || schema.pattern ||
    schema.minLength !== undefined || schema.maxLength !== undefined || ['email', 'uri', 'url'].includes(kind)
  ) {
    kind = 'validated';
  }
  return { tag, label: schema.title || key, description: schema.description ?? key, kind, choices, schema };
}

// Keep schema parsing and translation out of WikiText. The actual UI is a normal
// transclusion: child widgets own their focus, changes and per-card reveal state.
class Form extends Widget {
  protected compact = false;
  private note = '';
  private dependencies: string[] = [];
  private source = '';

  private schemas() {
    const filter = this.getAttribute('filter');
    if (filter === undefined) return getSuperTagTraits(this.note, this.dependencies);
    const { fullSchema } = getFullSchemaFromFilter(filter, this.note, this);
    return [{ title: '', traits: [{ schema: fullSchema }] }];
  }

  public render(parent: Element, nextSibling: Element | null) {
    this.parentDomNode = parent;
    this.computeAttributes();
    this.note = this.getAttribute('tiddler') ?? this.getVariable('currentTiddler');
    const tags = $tw.wiki.getTiddler(this.note)?.fields.tags ?? [];
    this.dependencies = ['$:/language', ...tags, ...tags.flatMap((tag) => $tw.wiki.getTiddler(tag)?.fields.tags ?? [])];
    const definitions = this.schemas();
    this.source = this.hasAttribute('filter') ? JSON.stringify(definitions) : JSON.stringify(tags);
    const fields = new Map<string, ReturnType<typeof describe>>();
    const pins = new Set<string>();
    let configured = false;
    for (const { title, traits } of definitions) {
      const tag = $tw.wiki.getTiddler(title);
      const pinned = tag?.hasField('st-pins') ? new Set(tag.getFieldList('st-pins')) : undefined;
      if (pinned) configured = true;
      for (const { schema } of traits) {
        for (const [key, property] of Object.entries<JSONSchema4 | null>(schema.properties ?? {})) {
          if (!property || !key) continue;
          fields.set(key, describe(key, property, title));
          // Match mergeSchema's last-definition-wins rule, including ownership.
          pins.delete(key);
          if (pinned?.has(key)) pins.add(key);
        }
      }
    }
    this.children = [];
    if (!fields.size) return;
    const groups = new Map<string, string[]>();
    for (const [key, field] of fields) {
      if (!groups.has(field.tag)) groups.set(field.tag, []);
      groups.get(field.tag)?.push(key);
    }
    const t = translator();
    const variables = {
      emptyLabel: t('Empty'),
      searchLabel: t('Search'),
      clearLabel: t('Clear'),
      stNote: this.note,
      stCompact: this.compact ? 'yes' : 'no',
      stFields: JSON.stringify(Object.fromEntries(fields)),
      stGroups: JSON.stringify(Array.from(groups, ([tag, keys]) => ({ tag, keys }))),
      stPins: JSON.stringify([...pins]),
      stAuto: configured ? 'no' : 'yes',
    };
    this.makeChildWidgets([{
      type: 'transclude',
      attributes: { tiddler: { type: 'string', value: template } },
    }], { variables });
    this.renderChildren(parent, nextSibling);
  }

  public refresh(changes: IChangedTiddlers) {
    const changed = Object.keys(this.computeAttributes()).length > 0;
    const rebuild = changed || this.dependencies.some((title) => title in changes) ||
      (this.hasAttribute('filter')
        ? this.source !== JSON.stringify(this.schemas())
        : this.note in changes && this.source !== JSON.stringify($tw.wiki.getTiddler(this.note)?.fields.tags ?? []));
    if (!rebuild) return this.refreshChildren(changes);
    this.refreshSelf();
    return true;
  }
}

class Card extends Form {
  protected compact = true;
}

declare const exports: Record<string, typeof Widget>;
exports['supertag-card'] = Card;
exports['supertag-form'] = Form;
exports['json-editor-form'] = Form;
exports['supertag-designer'] = Designer;
exports['supertag-validated'] = ValidatedInput;
