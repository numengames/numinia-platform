/**
 * Behaviour of components/piezas/Conversacion: the review step and the
 * `conversacion:enviar` event.
 */

type Control = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

/** The detail of `conversacion:enviar`. */
export interface ConversationDetail {
  valores: Record<string, string>;
}

function shown(control: Control): string {
  if (control instanceof HTMLSelectElement)
    return control.value ? (control.selectedOptions[0]?.textContent?.trim() ?? '') : '';
  return control.value.trim();
}

function setup(root: HTMLElement): void {
  const form = root.querySelector<HTMLFormElement>('[data-conv-form]');
  const review = root.querySelector<HTMLElement>('[data-conv-review]');
  const rows = root.querySelector<HTMLElement>('[data-conv-rows]');
  const template = root.querySelector<HTMLTemplateElement>('[data-conv-row]');
  const missing = root.querySelector<HTMLElement>('[data-conv-missing]');
  if (!form || !review || !rows || !template || !missing) return;
  const controls = () =>
    Array.from(form.querySelectorAll<Control>('[data-conv-story], [data-conv-field]'));

  const edit = (control: Control | undefined) => {
    review.hidden = true;
    form.hidden = false;
    control?.focus();
  };

  const draw = () => {
    rows.replaceChildren();
    const empty: Control[] = [];
    for (const control of controls()) {
      const value = shown(control);
      if (!value) {
        empty.push(control);
        continue;
      }
      const row = template.content.firstElementChild?.cloneNode(true) as HTMLElement;
      const term = row.querySelector('dt');
      const description = row.querySelector('dd');
      if (term) term.textContent = control.dataset['label'] ?? control.name;
      if (description) description.textContent = value;
      const ok = row.querySelector('[data-row-ok]');
      ok?.addEventListener('click', () => {
        ok.setAttribute('aria-pressed', String(ok.getAttribute('aria-pressed') !== 'true'));
      });
      row.querySelector('[data-row-fix]')?.addEventListener('click', () => edit(control));
      row.querySelector('[data-row-remove]')?.addEventListener('click', () => {
        control.value = '';
        draw();
      });
      rows.append(row);
    }
    missing.hidden = empty.length === 0;
    const line = missing.querySelector('p');
    if (line) line.textContent = empty.map((c) => c.dataset['label'] ?? c.name).join(' · ');
    missing.querySelector<HTMLButtonElement>('[data-conv-answer]')!.onclick = () => edit(empty[0]);
  };

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    draw();
    form.hidden = true;
    review.hidden = false;
    review.querySelector<HTMLElement>('h2')?.focus();
  });
  review.querySelector('[data-conv-back]')?.addEventListener('click', () => edit(undefined));
  review.querySelector('[data-conv-accept]')?.addEventListener('click', () => {
    // A removed value may have been required: the form says which.
    if (!form.checkValidity()) {
      edit(undefined);
      form.reportValidity();
      return;
    }
    const valores: Record<string, string> = {};
    for (const [name, value] of new FormData(form))
      if (typeof value === 'string') valores[name] = value.trim();
    root.dispatchEvent(
      new CustomEvent<ConversationDetail>('conversacion:enviar', {
        bubbles: true,
        detail: { valores },
      }),
    );
  });
}

for (const root of document.querySelectorAll<HTMLElement>('[data-conversacion]')) setup(root);
