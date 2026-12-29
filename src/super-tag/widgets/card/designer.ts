import { widget as Widget } from '$:/core/modules/widgets/widget.js';
import type { IChangedTiddlers, Tiddler } from 'tiddlywiki';
import { currentLanguage, translateSchema, translationPrefix } from '../utils/translateSchema';
import { type Change, newTraitName, pending } from './draft';
import { fieldLabels } from './fieldTypes';
import { choices, keyOf, locked, marker, readTemplate, serialize, validate } from './template';
import { button, element, option, translator } from './ui';

function traitNames(source: Tiddler) {
  if (source.fields.tags?.includes(marker)) return [source.getFieldString('draft.of')];
  return (source.fields.tags ?? []).filter((name) => $tw.wiki.getTiddler(name)?.fields.tags?.includes(marker));
}

function loadTraits(source: Tiddler, direct: boolean) {
  const names = traitNames(source);
  const changes = pending(source);
  const created = changes.find((item) => item.create);
  if (created || !names.length) {
    const { title } = newTraitName(source);
    if (created) created.title = title;
    names.push(title);
  }
  const pinned = source.getFieldList('st-pins');
  return names.map((title) => {
    const trait = direct ? source : $tw.wiki.getTiddler(title);
    const change: Change = changes.find((item) => item.title === title) ?? {
      title,
      before: trait?.getFieldString('schema') ?? '',
      create: !trait,
      translations: {},
    };
    const template = readTemplate(direct ? source.getFieldString('schema') : change.schema ?? change.before);
    if (!template) throw new Error(title);
    for (const field of template.fields) field.pinned = pinned.includes(keyOf(field));
    return { ...template, change };
  });
}

export class Designer extends Widget {
  private names: string[] = [];
  private directSchema = '';
  private updateName?: (draft: Tiddler, changes?: IChangedTiddlers) => void;

  public refresh(changes: IChangedTiddlers) {
    const title = this.getVariable('currentTiddler');
    const source = $tw.wiki.getTiddler(title);
    if (!source) return false;
    if (
      title in changes && (JSON.stringify(this.names) !== JSON.stringify(traitNames(source)) ||
        (source.fields.tags?.includes(marker) && source.getFieldString('schema') !== this.directSchema))
    ) {
      this.refreshSelf();
      return true;
    }
    this.updateName?.(source, changes);
    return this.refreshChildren(changes);
  }

  public render(parent: HTMLElement, nextSibling: Element | null) {
    this.parentDomNode = parent;
    this.computeAttributes();
    const title = this.getVariable('currentTiddler');
    const source = $tw.wiki.getTiddler(title);
    const tag = source?.getFieldString('draft.of') ?? '';
    if (!source || !tag) return;
    const direct = !!source.fields.tags?.includes(marker);
    this.directSchema = source.getFieldString('schema');
    this.updateName = undefined;
    this.children = [];
    const previousNames = this.names;
    this.names = traitNames(source);
    const t = translator();
    const types = fieldLabels(currentLanguage(), t);
    const root = parent.ownerDocument.createElement('div');
    root.className = 'supertag-ui supertag-designer';
    parent.insertBefore(root, nextSibling);
    this.domNodes.push(root);
    const error = element(root, 'div', 'supertag-error');
    error.setAttribute('role', 'alert');
    let traits: ReturnType<typeof loadTraits>;
    try {
      traits = loadTraits(source, direct);
    } catch (cause) {
      error.textContent = `${t('Conflict')} ${String(cause)}`;
      return;
    }
    let active = traits.find(({ change }) => !change.create && !previousNames.includes(change.title)) ?? traits[0];
    let page: 'fields' | 'reuse' | 'advanced' = 'fields';
    let language = currentLanguage();
    const allFields = () => traits.flatMap((trait) => trait.fields);
    const preview = element(root, 'div', 'supertag-preview');
    const previewPins = () => {
      preview.replaceChildren();
      if (direct || !allFields().length) return;
      element(preview, 'span', 'supertag-label', t('Preview'));
      for (const { fields, change, schema } of traits) {
        const lang = page === 'advanced' ? language : currentLanguage();
        const defaults = schema['lingo-base'] ? translateSchema(schema, undefined, undefined, lang).properties : undefined;
        for (const field of fields.filter((item) => item.pinned)) {
          const chip = element(preview, 'span', 'supertag-example');
          const key = keyOf(field);
          const translated = translation(change, lang, `${key}/Title`);
          element(chip, 'span', 'supertag-label', translated || defaults?.[key]?.title || field.label || t('Label'));
          const first = choices(field)[0];
          if (field.type === 'select' && first) {
            const labels = (defaults?.[key]?.options as { enum_titles?: string[] } | undefined)?.enum_titles;
            element(chip, 'span', 'supertag-value', translation(change, lang, `${key}/Options/${first}`) || labels?.[0] || first);
          }
        }
      }
      element(preview, 'span', 'supertag-label', `${t('Fields')} · ${allFields().length}  ▾`);
    };
    const tabSet = element(root, 'div', 'tc-tab-set');
    const tabs = element(tabSet, 'div', 'tc-tab-buttons supertag-tabs');
    tabs.setAttribute('role', 'tablist');
    tabs.setAttribute('aria-label', t('Design'));
    const content = element(tabSet, 'div', 'tc-tab-content');
    content.setAttribute('role', 'tabpanel');
    const header = element(content, 'div', 'supertag-trait-header');
    const panel = element(content, 'div', 'supertag-trait');
    const created = traits.find(({ change }) => change.create);
    let previous = source;
    this.updateName = (draft, changes) => {
      // Avoid scanning all drafts for a unique title on every field keystroke.
      const nameChanged = previous.fields['draft.title'] !== draft.fields['draft.title'] ||
        previous.fields['st-trait-name'] !== draft.fields['st-trait-name'];
      previous = draft;
      if (created && (!changes || nameChanged || Object.keys(changes).some((name) => name !== title))) {
        const { base, requested, title: resolved } = newTraitName(draft);
        this.setVariable('supertagBase', base);
        this.setVariable('supertagRequested', requested);
        if (created.change.title !== resolved) {
          created.change.title = resolved;
          if (active === created) panel.dataset.supertagTrait = resolved;
          const tab = tabs.children.item(traits.indexOf(created));
          if (tab) tab.textContent = resolved.replace(/^\$:\/TraitTag\//, '');
          previewPins();
        }
      }
      this.setVariable('supertagCreate', active.change.create ? 'yes' : 'no');
      this.setVariable('supertagTrait', active.change.title);
      this.setVariable('supertagPage', page);
    };
    const updateDraft = (kind: 'schema' | 'pin' | 'translation') => {
      previewPins();
      const current = $tw.wiki.getTiddler(title);
      if (!current || current.getFieldString('draft.of') !== tag) return;
      if (direct && current.getFieldString('schema') !== this.directSchema) {
        this.refreshSelf();
        return;
      }
      const shared = traits.filter((trait) => trait !== active).flatMap((trait) => trait.fields.map(keyOf));
      const invalid = kind === 'schema' || error.textContent ? validate(active.fields, shared) : undefined;
      error.textContent = invalid ? `${t(invalid)} ${t('NotApplied')}` : '';
      if (invalid) return;
      if (kind === 'schema') active.change.schema = serialize(active.fields, active.schema);
      const changes = traits.filter(({ change, fields }) =>
        (!change.create || fields.length > 0) && ((!direct && change.schema !== undefined) || Object.keys(change.translations).length)
      ).map(({ change }) => change);
      const pins = allFields().filter((field) => field.pinned).map(keyOf);
      const draft = new $tw.Tiddler(current, {
        'st-changes': changes.length ? JSON.stringify(changes) : undefined,
        ...(direct && kind === 'schema' ? { schema: active.change.schema } : {}),
        ...(!direct && (kind === 'pin' || (kind === 'schema' && (active.change.create || current.hasField('st-pins') || pins.length)))
          ? { 'st-pins': allFields().length ? $tw.utils.stringifyList(pins) : undefined }
          : {}),
      }, $tw.wiki.getModificationFields());
      if (direct) this.directSchema = draft.getFieldString('schema');
      $tw.wiki.addTiddler(draft);
    };

    function translation(change: Change, language: string, path: string) {
      const id = `${language}/${path}`;
      return Object.hasOwn(change.translations, id) ? change.translations[id].text : $tw.wiki.getTiddlerText(translationPrefix(change.title, language) + path, '');
    }

    const draw = () => {
      tabs.replaceChildren();
      panel.replaceChildren();
      this.updateName?.($tw.wiki.getTiddler(title) ?? source);
      this.refreshChildren({});
      const { fields, change } = active;
      const addTab = (label: string, target: typeof page, trait = active) => {
        const selected = page === target && trait === active;
        const tab = button(tabs, label, () => {
          if (selected || error.textContent) return;
          if (page === 'fields' && fields.some((field) => !keyOf(field))) {
            panel.querySelector<HTMLInputElement>('.supertag-name:placeholder-shown')?.focus();
            return;
          }
          active = trait;
          page = target;
          draw();
          tabs.querySelector<HTMLButtonElement>('[aria-selected=true]')?.focus();
        }, `supertag-tab-${target}${selected ? ' tc-tab-selected' : ''}`);
        tab.setAttribute('role', 'tab');
        tab.setAttribute('aria-selected', String(selected));
        tab.tabIndex = selected ? 0 : -1;
        if (selected) content.setAttribute('aria-label', label);
        tab.onkeydown = (event) => {
          const items = Array.from(tabs.querySelectorAll('button'));
          const index = items.indexOf(tab);
          const next = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: items.length - 1 };
          if (!Object.hasOwn(next, event.key)) return;
          event.preventDefault();
          items[(next[event.key as keyof typeof next] + items.length) % items.length].click();
        };
      };
      for (const trait of traits) addTab(trait.change.title.replace(/^\$:\/TraitTag\//, ''), 'fields', trait);
      if (!direct) addTab(t('Reuse'), 'reuse');
      addTab(t('Advanced'), 'advanced');
      previewPins();
      panel.dataset.supertagTrait = page === 'reuse' ? '' : change.title;
      if (page === 'reuse') return;
      if (page === 'advanced') {
        const settings = element(panel, 'div', 'supertag-advanced');
        element(settings, 'strong', '', t('Translate'));
        if (traits.length > 1) {
          const picker = element(settings, 'select', 'tc-edit-texteditor supertag-translation-trait');
          picker.setAttribute('aria-label', t('Trait'));
          for (const trait of traits) option(picker, trait.change.title, trait.change.title);
          picker.value = change.title;
          picker.onchange = () => {
            active = traits[picker.selectedIndex];
            draw();
          };
        } else element(settings, 'span', 'supertag-label', change.title);
      }
      const others = $tw.wiki.getTiddlersWithTag(change.title).filter((name) => name !== tag && !$tw.wiki.getTiddler(name)?.hasField('draft.of'));
      if (others.length) element(panel, 'div', 'supertag-shared', `${t('Shared')} ${others.join(' · ')}`);
      if (page === 'advanced') {
        if (!fields.length) {
          element(panel, 'div', 'supertag-hint', t('NoFields'));
          return;
        }
        const controls = element(panel, 'div', 'supertag-languages');
        const locale = element(controls, 'input', 'tc-edit-texteditor supertag-locale');
        locale.setAttribute('aria-label', t('Language'));
        locale.value = language;
        const languages = new Set(['en-GB', ...$tw.wiki.filterTiddlers('[all[shadows+tiddlers]plugin-type[language]get[name]]')]);
        for (const code of languages) {
          if (code !== language) {
            button(controls, code, () => {
              language = code;
              draw();
            }, 'supertag-language');
          }
        }
        locale.onchange = () => {
          const code = locale.value.trim();
          if (!/^[a-zA-Z0-9-]+$/.test(code)) {
            locale.value = language;
            return;
          }
          language = code;
          draw();
        };
        element(panel, 'div', 'supertag-hint', t('TranslationHint'));
        const defaults = translateSchema(active.schema, undefined, undefined, language).properties;
        for (const field of fields) {
          const row = element(panel, 'div', 'supertag-translations');
          const key = keyOf(field);
          element(row, 'strong', '', field.label === key || active.schema['lingo-base'] ? key : `${field.label} · ${key}`);
          const input = (part: string, label: string, fallback?: string) => {
            const path = `${key}/${part}`;
            const id = `${language}/${path}`;
            const target = translationPrefix(change.title, language) + path;
            const wrapper = element(row, 'label', '', label);
            const text = element(wrapper, 'input', 'tc-edit-texteditor supertag-translation');
            text.title = target;
            text.placeholder = fallback ?? '';
            text.value = translation(change, language, path);
            text.oninput = () => {
              field.key = key;
              const before = Object.hasOwn(change.translations, id) ? change.translations[id].before : $tw.wiki.getTiddlerText(target);
              if (text.value === (before ?? '')) Reflect.deleteProperty(change.translations, id);
              else change.translations[id] = { before, text: text.value };
              updateDraft('translation');
            };
          };
          const fallback = defaults?.[key];
          input('Title', t('Label'), active.schema['lingo-base'] ? fallback?.title : field.label);
          input('Description', t('FieldDescription'), fallback?.description);
          if (field.type === 'select') {
            const values = locked(field) ? field.original?.enum : choices(field);
            const labels = (fallback?.options as { enum_titles?: string[] } | undefined)?.enum_titles;
            for (const [index, value] of (values ?? []).entries()) {
              if (typeof value !== 'object') input(`Options/${String(value)}`, String(value), labels?.[index] ?? String(value));
            }
          }
        }
        return;
      }
      const defaults = active.schema['lingo-base'] ? translateSchema(active.schema, change.title).properties : undefined;
      const rows = element(panel, 'div', 'supertag-rows');
      button(panel, `＋ ${t('Add')}`, () => {
        fields.push({ type: 'text', label: '', choices: '', pinned: !direct && allFields().length < 2 });
        draw();
        panel.querySelector<HTMLInputElement>('.supertag-row:last-child input')?.focus();
      }, 'supertag-add');
      if (!direct) element(panel, 'div', 'supertag-hint', `${t('Affected')} ${$tw.wiki.getTiddlersWithTag(tag).length} · ${t('Hint')}`);
      fields.forEach((field, index) => {
        const row = element(rows, 'div', 'supertag-row');
        const name = element(row, 'input', 'tc-edit-texteditor supertag-name');
        name.placeholder = t('Label');
        name.setAttribute('aria-label', t('Label'));
        name.value = defaults?.[keyOf(field)]?.title ?? field.label;
        name.readOnly = !!(active.schema['lingo-base'] && field.original?.title);
        const type = element(row, 'select', 'tc-edit-texteditor supertag-type');
        type.setAttribute('aria-label', t('Type'));
        for (const [kind, label] of types) option(type, kind, label);
        if (!types.has(field.type)) option(type, field.type, field.type);
        type.value = field.type;
        type.disabled = !!locked(field);
        if (!direct) {
          const label = element(row, 'label', 'tc-checkbox supertag-pin');
          const pin = element(label, 'input', '');
          pin.type = 'checkbox';
          pin.checked = field.pinned;
          label.classList.toggle('tc-checkbox-checked', pin.checked);
          pin.onchange = () => {
            field.pinned = pin.checked;
            label.classList.toggle('tc-checkbox-checked', pin.checked);
            updateDraft('pin');
          };
          element(label, 'span', '', t('Pin'));
        }
        const tools = element(row, 'div', 'supertag-tools');
        const tool = (icon: string, key: string, offset: number) => {
          const target = index + offset;
          const control = button(tools, icon, () => {
            fields.splice(index, 1);
            if (offset) fields.splice(target, 0, field);
            draw();
            updateDraft('schema');
          }, `supertag-${key.toLowerCase()}`);
          control.disabled = target < 0 || target >= fields.length;
          control.title = t(key);
          control.setAttribute('aria-label', control.title);
        };
        tool('↑', 'Up', -1);
        tool('↓', 'Down', 1);
        tool('×', 'Remove', 0);
        const values = element(row, 'input', 'tc-edit-texteditor supertag-options');
        values.placeholder = t('Options');
        values.setAttribute('aria-label', t('Options'));
        values.value = field.choices;
        values.readOnly = !!locked(field);
        values.oninput = () => {
          field.choices = values.value;
          updateDraft('schema');
        };
        values.hidden = field.type !== 'select';
        type.onchange = () => {
          field.type = type.value;
          values.hidden = field.type !== 'select';
          updateDraft('schema');
        };
        name.title = `${t('SavedKey')}: ${keyOf(field)}`;
        name.oninput = () => {
          field.label = name.value;
          name.title = `${t('SavedKey')}: ${keyOf(field)}`;
          updateDraft('schema');
        };
      });
    };
    draw();
    if (!direct) {
      this.makeChildWidgets([{
        type: 'transclude',
        attributes: { tiddler: { type: 'string', value: '$:/plugins/linonetwo/super-tag/EditTemplate/TraitName' } },
      }]);
      this.renderChildren(header, null);
    }
  }
}
