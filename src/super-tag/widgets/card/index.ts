import { widget as Widget } from '$:/core/modules/widgets/widget.js';
import type { JSONSchema4 } from 'json-schema';
import type { IChangedTiddlers } from 'tiddlywiki';
import { getFullSchemaFromFilter } from '../utils/getFullSchema';
import { getSuperTagTraits } from '../utils/getTraits';
import { Designer } from './designer';
import { saveChanges, SaveGuard } from './draft';
import { fieldModules, supported } from './fieldTypes';
import { fieldType, reserved } from './template';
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
  const extension = schema.type === 'string' && !schema.enum ? fieldModules().get(kind) : undefined;
  if (
    reserved.has(key) || schema.readOnly || schema.readonly || schema.$ref || schema.oneOf || schema.anyOf || schema.allOf ||
    (schema.enum && ((schema.format && !supported.has(schema.format)) || !Array.isArray(schema.enum) || schema.enum.some((value) => typeof value === 'object'))) ||
    (!supported.has(kind) && !extension)
  ) kind = 'readonly';
  const validated = kind !== 'readonly' && (extension || ['number', 'integer', 'datetime-local', 'email', 'uri', 'url'].includes(kind) ||
    (kind === 'text' && (schema.pattern || schema.minLength !== undefined || schema.maxLength !== undefined)));
  return {
    tag,
    label: schema.title || key,
    description: schema.description ?? key,
    kind,
    choices,
    schema,
    validated: validated ? 'yes' : 'no',
    editor: kind !== 'readonly' ? extension?.editor : undefined,
    summary: kind !== 'readonly' ? extension?.summary : undefined,
  };
}

// Keep schema parsing and translation out of WikiText. The actual UI is a normal
// transclusion: child widgets own their focus, changes and per-card reveal state.
class Form extends Widget {
  protected compact = false;
  private original = '';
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
    this.original = this.getAttribute('tiddler') ?? this.getVariable('currentTiddler');
    this.children = [];
    if (!this.original) return;
    // Use TW's field index rather than scanning the entire wiki per card.
    const context = this.makeFakeWidgetWithVariables({ supertagOriginal: this.original });
    this.note = $tw.wiki.filterTiddlers('[field:draft.of<supertagOriginal>limit[1]]', context)[0] ?? this.original;
    const tags = $tw.wiki.getTiddler(this.note)?.fields.tags ?? [];
    this.dependencies = ['$:/language', ...tags, ...tags.flatMap((tag) => $tw.wiki.getTiddler(tag)?.fields.tags ?? [])];
    const definitions = this.schemas();
    this.source = this.hasAttribute('filter') ? JSON.stringify(definitions) : JSON.stringify(tags);
    const fields = new Map<string, ReturnType<typeof describe>>();
    const pins = new Set<string>();
    const automatic = new Set<string>();
    for (const { title, traits } of definitions) {
      const tag = $tw.wiki.getTiddler(title);
      const pinned = tag?.hasField('st-pins') ? new Set(tag.getFieldList('st-pins')) : undefined;
      for (const { schema } of traits) {
        for (const [key, property] of Object.entries<JSONSchema4 | null>(schema.properties ?? {})) {
          if (!property || !key) continue;
          fields.set(key, describe(key, property, title));
          // Match mergeSchema's last-definition-wins rule, including ownership.
          pins.delete(key);
          automatic.delete(key);
          if (pinned?.has(key)) pins.add(key);
          if (!pinned) automatic.add(key);
        }
      }
    }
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
      supertagNote: this.note,
      supertagCompact: this.compact ? 'yes' : 'no',
      supertagFields: JSON.stringify(Object.fromEntries(fields)),
      supertagGroups: JSON.stringify(Array.from(groups, ([tag, keys]) => ({ tag, keys }))),
      supertagPins: JSON.stringify([...pins]),
      supertagAuto: JSON.stringify([...automatic]),
    };
    this.makeChildWidgets([{
      type: 'transclude',
      attributes: { tiddler: { type: 'string', value: template } },
    }], { variables });
    this.renderChildren(parent, nextSibling);
  }

  public refresh(changes: IChangedTiddlers) {
    const changed = Object.keys(this.computeAttributes()).length > 0;
    if (!this.original && !changed) return false;
    const draftChanged = this.note === this.original
      ? Object.keys(changes).some((title) => $tw.wiki.getTiddler(title)?.fields['draft.of'] === this.original)
      : this.note in changes && $tw.wiki.getTiddler(this.note)?.fields['draft.of'] !== this.original;
    const rebuild = changed || draftChanged || this.dependencies.some((title) => title in changes) ||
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
exports['supertag-save-guard'] = SaveGuard;
exports['supertag-validated'] = ValidatedInput;
