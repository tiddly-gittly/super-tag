import { widget as Widget } from '$:/core/modules/widgets/widget.js';
import { type Field, keyOf, marker, readTemplate, serialize, sharedProperties, types, validate } from './template';
import { button, element, option, translator } from './ui';

export class Designer extends Widget {
  public render(parent: HTMLElement, nextSibling: Element | null) {
    this.parentDomNode = parent;
    this.computeAttributes();
    const tag = this.getAttribute('tag');
    if (!tag || tag.startsWith('$:/')) return;
    const title = `$:/TraitTag/SuperTag/${encodeURIComponent(tag)}`;
    const original = $tw.wiki.getTiddler(title);
    const source = $tw.wiki.getTiddler(tag);
    const t = translator();
    const close = () => {
      this.dispatchEvent({ type: 'tm-close-tiddler' });
    };
    const root = parent.ownerDocument.createElement('div');
    root.className = 'st-ui st-designer';
    parent.insertBefore(root, nextSibling);
    this.domNodes.push(root);

    const loaded = original ? readTemplate(original.getFieldString('schema')) : [];
    const shared = sharedProperties(tag, title);
    const inUse = () => $tw.wiki.getTiddlersWithTag(title).some((name) => name !== tag);
    if (!loaded || !shared || inUse() || (original && (original.fields['st-owner'] !== tag || !original.fields.tags?.includes(marker)))) {
      element(root, 'div', 'st-error', t('Conflict'));
      button(root, t('Cancel'), close);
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
    if (source?.hasField('st-pins')) {
      const pinned = source.getFieldList('st-pins');
      for (const field of allFields()) field.pinned = pinned.includes(keyOf(field));
    }
    element(root, 'div', 'st-hint', `${t('Affected')} ${$tw.wiki.getTiddlersWithTag(tag).length}`);
    const preview = element(root, 'div', 'st-preview');
    const previewPins = () => {
      preview.replaceChildren();
      element(preview, 'span', 'st-label', t('Preview'));
      for (const field of allFields().filter((f) => f.pinned)) {
        const chip = element(preview, 'span', 'st-example', field.label || t('Label'));
        if (field.type === 'select') element(chip, 'span', 'st-select', field.choices.split(/[,，]/)[0]?.trim());
      }
      element(preview, 'span', 'st-label', `${t('Fields')} · ${allFields().length}  ▾`);
    };
    const pinControl = (row: HTMLElement, field: Field) => {
      const label = element(row, 'label', 'st-pin');
      const pin = element(label, 'input', '');
      pin.type = 'checkbox';
      pin.checked = field.pinned;
      pin.onchange = () => {
        field.pinned = pin.checked;
        previewPins();
      };
      label.append(t('Pin'));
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
    element(root, 'div', 'st-hint', t('Hint'));
    const error = element(root, 'div', 'st-error');
    error.setAttribute('role', 'alert');
    const actions = element(root, 'div', 'st-actions');
    button(actions, t('Cancel'), close);
    button(actions, t('Save'), () => {
      const existing = sharedProperties(tag, title);
      if (!existing || $tw.wiki.getTiddler(tag) !== source || $tw.wiki.getTiddler(title) !== original || inUse()) {
        error.textContent = t('Conflict');
        return;
      }
      const invalid = validate(fields, [...existing.keys()]);
      if (invalid || (!allFields().length && !original)) {
        error.textContent = t(invalid ?? 'Invalid');
        return;
      }
      const tags = [...(source?.fields.tags ?? [])];
      if (fields.length && !tags.includes(title)) tags.push(title);
      if (!fields.length && tags.includes(title)) tags.splice(tags.indexOf(title), 1);
      const wiki = $tw.wiki;
      if (fields.length || original) {
        wiki.addTiddler(
          new $tw.Tiddler(wiki.getCreationFields(), original ?? {}, {
            title,
            'st-owner': tag,
            tags: original?.fields.tags ?? [marker],
            schema: serialize(fields),
          }, wiki.getModificationFields()),
        );
      }
      const pins = $tw.utils.stringifyList(allFields().filter((field) => field.pinned).map(keyOf));
      wiki.addTiddler(new $tw.Tiddler(wiki.getCreationFields(), source ?? {}, { title: tag, tags, 'st-pins': pins }, wiki.getModificationFields()));
      close();
    }, 'st-save');

    function draw() {
      rows.replaceChildren();
      fields.forEach((field, index) => {
        const row = element(rows, 'div', 'st-row');
        const name = element(row, 'input', 'st-name');
        name.placeholder = t('Label');
        name.setAttribute('aria-label', t('Label'));
        name.value = field.label;
        const type = element(row, 'select', 'st-type');
        type.setAttribute('aria-label', t('Type'));
        for (const kind of types) option(type, kind, t(kind));
        type.value = field.type;
        pinControl(row, field);
        const tools = element(row, 'div', 'st-tools');
        const move = (offset: number) => {
          fields.splice(index, 1);
          fields.splice(index + offset, 0, field);
          draw();
        };
        const up = button(tools, '↑', () => {
          move(-1);
        });
        up.disabled = index === 0;
        up.title = t('Up');
        const down = button(tools, '↓', () => {
          move(1);
        });
        down.disabled = index === fields.length - 1;
        down.title = t('Down');
        button(tools, '×', () => {
          fields.splice(index, 1);
          draw();
        }).title = t('Remove');
        const values = element(row, 'input', 'st-options');
        values.placeholder = t('Options');
        values.setAttribute('aria-label', t('Options'));
        values.value = field.choices;
        values.oninput = () => {
          field.choices = values.value;
          previewPins();
        };
        values.hidden = field.type !== 'select';
        type.onchange = () => {
          field.type = type.value;
          values.hidden = type.value !== 'select';
          previewPins();
        };
        const update = () => {
          field.label = name.value;
          name.title = `${t('SavedKey')}: ${keyOf(field)}`;
        };
        name.oninput = () => {
          update();
          previewPins();
        };
        update();
      });
      previewPins();
    }
    if (fields.length || inherited.length) draw();
    else add();
  }
}
