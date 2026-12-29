export function translator() {
  const base = '$:/plugins/linonetwo/super-tag/language/';
  const language = $tw.wiki.filterTiddlers('[[$:/language]get[text]get[name]else[en-GB]]')[0];
  return (key: string) => $tw.wiki.getTiddlerText(`${base}${language}/${key}`) || $tw.wiki.getTiddlerText(`${base}en-GB/${key}`, key);
}

export function element<K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, className: string, text?: string) {
  const node = parent.ownerDocument.createElement(tag);
  node.className = className;
  if (text) node.textContent = text;
  parent.appendChild(node);
  return node;
}

export function button(parent: HTMLElement, label: string, onClick: () => void, className = '') {
  const control = element(parent, 'button', className, label);
  control.type = 'button';
  control.onclick = onClick;
  return control;
}

export function option(parent: HTMLSelectElement, value: string, label: string) {
  const node = element(parent, 'option', '', label);
  node.value = value;
}
