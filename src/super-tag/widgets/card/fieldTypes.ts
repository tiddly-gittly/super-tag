import type { JSONSchema4 } from 'json-schema';

// A format is a stable storage identifier. Templates are chosen by installed
// modules, never by treating a schema value as a tiddler title or as WikiText.
interface FieldModule {
  name: string;
  label?: string | ((language: string) => string);
  editor?: string;
  summary?: string;
  validate?: (value: string, context: { tiddler: string; field: string; schema: JSONSchema4 }) => string | undefined;
}

export const builtins = ['text', 'select', 'tiddler', 'date', 'number', 'boolean'];
export const supported = new Set([...builtins, 'integer', 'color', 'email', 'url', 'uri', 'datetime-local', 'textarea']);
let extensions: Map<string, FieldModule> | undefined;

export function fieldModules() {
  if (extensions) return extensions;
  const modules = new Map<string, FieldModule>();
  extensions = modules;
  $tw.modules.forEachModuleOfType('supertag-field', (title, exports) => {
    const entry = exports as FieldModule;
    if (
      typeof entry.name !== 'string' || !/^[a-z][a-z0-9._-]*$/.test(entry.name) ||
      supported.has(entry.name) || ['readonly', 'validated', 'object', 'array'].includes(entry.name) || modules.has(entry.name) ||
      (entry.editor !== undefined && typeof entry.editor !== 'string') ||
      (entry.summary !== undefined && typeof entry.summary !== 'string') ||
      (entry.validate !== undefined && typeof entry.validate !== 'function') ||
      (!entry.editor && !entry.validate)
    ) {
      console.warn(`Invalid or duplicate supertag-field module: ${title}`);
      return;
    }
    modules.set(entry.name, entry);
  });
  return modules;
}

export function fieldLabels(language: string, translate: (key: string) => string) {
  const labels = new Map(builtins.map((name) => [name, translate(name)]));
  for (const { name, label } of fieldModules().values()) {
    try {
      labels.set(name, (typeof label === 'function' ? label(language) : label) || name);
    } catch (error) {
      console.warn(`Cannot translate supertag-field ${name}`, error);
      labels.set(name, name);
    }
  }
  return labels;
}
