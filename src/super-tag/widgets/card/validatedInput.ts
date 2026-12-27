import { widget as Widget } from '$:/core/modules/widgets/widget.js';
import type { JSONSchema4 } from 'json-schema';
import type { IChangedTiddlers } from 'tiddlywiki';
import { reserved } from './template';

// Unlike $edit-text, constrained inputs must validate *before* changing a field.
export class ValidatedInput extends Widget {
  private title = '';
  private update?: () => void;

  public render(parent: HTMLElement, nextSibling: Element | null) {
    this.parentDomNode = parent;
    this.computeAttributes();
    const key = this.getAttribute('field');
    this.title = this.getAttribute('tiddler') ?? this.getVariable('currentTiddler');
    if (!key || reserved.has(key)) return;
    const schema = JSON.parse(this.getAttribute('schema') ?? '{}') as JSONSchema4;
    const input = parent.ownerDocument.createElement('input');
    input.className = 'tc-edit-texteditor st-control';
    const numeric = schema.type === 'number' || schema.type === 'integer';
    const datetime = schema.format === 'datetime-local';
    input.type = numeric ? 'number' : datetime ? 'datetime-local' : schema.format === 'email'
      ? 'email'
      : schema.format === 'uri' || schema.format === 'url'
      ? 'url'
      : 'text';
    if (numeric) input.step = schema.type === 'integer' ? '1' : 'any';
    if (schema.minimum !== undefined) input.min = String(schema.minimum);
    if (schema.maximum !== undefined) input.max = String(schema.maximum);
    if (schema.minLength !== undefined) input.minLength = schema.minLength;
    if (schema.maxLength !== undefined) input.maxLength = schema.maxLength;
    if (schema.pattern) input.pattern = `.*(?:${schema.pattern}).*`;
    this.update = () => {
      const raw = $tw.wiki.getTiddler(this.title)?.getFieldString(key) ?? '';
      const date = datetime && /^\d{17}$/.test(raw) ? $tw.utils.parseDate(raw) : undefined;
      input.value = date && Number.isFinite(date.getTime())
        ? new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
        : raw;
    };
    this.update();
    input.onchange = () => {
      if (!input.reportValidity()) return;
      const value = datetime && input.value ? $tw.utils.stringifyDate(new Date(input.value)) : input.value;
      $tw.wiki.setText(this.title, key, undefined, value || undefined);
    };
    parent.insertBefore(input, nextSibling);
    this.domNodes.push(input);
  }

  public refresh(changes: IChangedTiddlers) {
    if (Object.keys(this.computeAttributes()).length) {
      this.refreshSelf();
      return true;
    }
    if (!(this.title in changes) || this.domNodes[0] === document.activeElement) return false;
    this.update?.();
    return true;
  }
}
