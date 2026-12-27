import { widget as Widget } from '$:/core/modules/widgets/widget.js';
import { type Field, keyOf, legacyTemplate, readTemplate, serialize, sharedProperties, types, validate } from './template';
import { button, element, option, translator } from './ui';

export class Designer extends Widget {
  public render(parent: HTMLElement, nextSibling: Element | null) {
    this.parentDomNode = parent;
    this.computeAttributes();
    const title = this.getVariable('currentTiddler');
    const source = $tw.wiki.getTiddler(title);
    const tag = source?.getFieldString('draft.of');
    if (!source || !tag || tag.startsWith('$:/')) return;
    const t = translator();
    const root = parent.ownerDocument.createElement('div');
    root.className = 'st-ui st-designer';
    parent.insertBefore(root, nextSibling);
    this.domNodes.push(root);

    const legacy = legacyTemplate(source);
    const raw = legacy?.schema ?? source.getFieldString('st-schema');
    const loaded = raw ? readTemplate(raw) : [];
    const shared = sharedProperties(title, legacy?.title);
    if (!loaded || !shared) {
      element(root, 'div', 'st-error', t('Conflict'));
      return;
    }
    const fields: Field[] = loaded;
    const inherited: Field[] = Array.from(shared, ([key, property]) => ({
      key,
      label: property.title || key,
      type: 'text',
      choices: '',
      pinned: property['x-st-pin'] === true,
    }));
    const allFields = () => [...inherited, ...fields];
    if (source.hasField('st-pins')) {
      const pinned = source.getFieldList('st-pins');
      for (const field of allFields()) field.pinned = pinned.includes(keyOf(field));
    }
    if (legacy) element(root, 'div', 'st-hint', t('Migrate'));
    const error = element(root, 'div', 'st-error');
    error.setAttribute('role', 'alert');
    const preview = element(root, 'div', 'st-preview');
    const previewPins = () => {
      preview.replaceChildren();
      if (!allFields().length) return;
      element(preview, 'span', 'st-label', t('Preview'));
      for (const field of allFields().filter((f) => f.pinned)) {
        const chip = element(preview, 'span', 'st-example', field.label || t('Label'));
        if (field.type === 'select') element(chip, 'span', 'st-select', field.choices.split(/[,，]/)[0]?.trim());
      }
      element(preview, 'span', 'st-label', `${t('Fields')} · ${allFields().length}  ▾`);
    };
    // Always merge into the latest TW draft: title, body and ordinary tags may
    // have changed since render. Native save/cancel owns the actual tag.
    const updateDraft = () => {
      previewPins();
      const current = $tw.wiki.getTiddler(title);
      const existing = sharedProperties(title, legacy?.title);
      if (!current || current.getFieldString('draft.of') !== tag || !existing) {
        error.textContent = t('Conflict');
        return;
      }
      const invalid = validate(fields, [...existing.keys()]);
      error.textContent = invalid ? `${t(invalid)} ${t('NotApplied')}` : '';
      if (invalid) return;
      const pins = allFields().filter((field) => field.pinned).map(keyOf);
      const draft = new $tw.Tiddler(current, {
        ...(legacy ? { tags: current.fields.tags?.filter((name) => name !== legacy.title) } : {}),
        'st-schema': fields.length ? serialize(fields) : undefined,
        'st-pins': allFields().length ? $tw.utils.stringifyList(pins) : undefined,
      }, $tw.wiki.getModificationFields());
      $tw.wiki.addTiddler(draft);
    };
    const pinControl = (row: HTMLElement, field: Field) => {
      const label = element(row, 'label', 'tc-checkbox st-pin');
      const pin = element(label, 'input', '');
      pin.type = 'checkbox';
      pin.checked = field.pinned;
      label.classList.toggle('tc-checkbox-checked', pin.checked);
      pin.onchange = () => {
        field.pinned = pin.checked;
        label.classList.toggle('tc-checkbox-checked', pin.checked);
        updateDraft();
      };
      element(label, 'span', '', t('Pin'));
    };
    if (inherited.length) element(root, 'div', 'st-hint', t('Shared'));
    for (const field of inherited) {
      const row = element(root, 'div', 'st-inherited');
      element(row, 'span', '', field.label).title = keyOf(field);
      pinControl(row, field);
    }
    const rows = element(root, 'div', 'st-rows');
    const add = () => {
      fields.push({ type: 'text', label: '', choices: '', pinned: allFields().length < 2 });
      draw();
      rows.querySelector<HTMLInputElement>('.st-row:last-child input')?.focus();
    };
    button(root, `＋ ${t('Add')}`, add, 'st-add');
    element(root, 'div', 'st-hint', `${t('Affected')} ${$tw.wiki.getTiddlersWithTag(tag).length} · ${t('Hint')}`);

    function draw() {
      rows.replaceChildren();
      fields.forEach((field, index) => {
        const row = element(rows, 'div', 'st-row');
        const name = element(row, 'input', 'tc-edit-texteditor st-name');
        name.placeholder = t('Label');
        name.setAttribute('aria-label', t('Label'));
        name.value = field.label;
        const type = element(row, 'select', 'tc-edit-texteditor st-type');
        type.setAttribute('aria-label', t('Type'));
        for (const kind of types) option(type, kind, t(kind));
        type.value = field.type;
        pinControl(row, field);
        const tools = element(row, 'div', 'st-tools');
        const move = (offset: number) => {
          fields.splice(index, 1);
          fields.splice(index + offset, 0, field);
          draw();
          updateDraft();
        };
        const up = button(tools, '↑', () => {
          move(-1);
        });
        up.disabled = index === 0;
        up.title = t('Up');
        up.setAttribute('aria-label', up.title);
        const down = button(tools, '↓', () => {
          move(1);
        });
        down.disabled = index === fields.length - 1;
        down.title = t('Down');
        down.setAttribute('aria-label', down.title);
        const remove = button(tools, '×', () => {
          fields.splice(index, 1);
          draw();
          updateDraft();
        });
        remove.title = t('Remove');
        remove.setAttribute('aria-label', remove.title);
        const values = element(row, 'input', 'tc-edit-texteditor st-options');
        values.placeholder = t('Options');
        values.setAttribute('aria-label', t('Options'));
        values.value = field.choices;
        values.oninput = () => {
          field.choices = values.value;
          updateDraft();
        };
        values.hidden = field.type !== 'select';
        type.onchange = () => {
          field.type = type.value;
          values.hidden = type.value !== 'select';
          updateDraft();
        };
        const update = () => {
          field.label = name.value;
          name.title = `${t('SavedKey')}: ${keyOf(field)}`;
        };
        name.oninput = () => {
          update();
          updateDraft();
        };
        update();
      });
      previewPins();
    }
    draw();
  }
}
