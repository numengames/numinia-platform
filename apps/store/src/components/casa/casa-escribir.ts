/**
 * The browser half of writing to a community's own file (its inventory, its care,
 * its papers): every form marked `data-inv="<action>"` sends its fields to the local
 * writer and, done, reloads (or goes to the new thing's page). Numbers travel as
 * numbers, empty fields not at all. The writer only answers on the machine that runs
 * the home, and only to its members.
 */
const NUEVO = 'casa-inventario-nuevo';

export function cablearFormularios(root: ParentNode = document): void {
  irAlNuevo();
  for (const form of root.querySelectorAll<HTMLFormElement>('form[data-inv]')) {
    if (form.dataset['invListo']) continue;
    form.dataset['invListo'] = '1';
    form.addEventListener('submit', (ev) => {
      ev.preventDefault();
      void enviar(form);
    });
  }
  for (const boton of root.querySelectorAll<HTMLButtonElement>('[data-inv-abre]')) {
    if (boton.dataset['invListo']) continue;
    boton.dataset['invListo'] = '1';
    boton.addEventListener('click', () => {
      const dialogo = document.getElementById(boton.dataset['invAbre'] ?? '');
      if (dialogo instanceof HTMLDialogElement) dialogo.showModal();
    });
  }
  for (const boton of root.querySelectorAll<HTMLButtonElement>('[data-inv-cierra]')) {
    boton.addEventListener('click', () => boton.closest('dialog')?.close());
  }
}

async function enviar(form: HTMLFormElement): Promise<void> {
  const fallo = form.querySelector<HTMLElement>('[data-inv-fallo]');
  const boton = form.querySelector<HTMLButtonElement>('button[type="submit"]');
  const cuerpo: Record<string, unknown> = { accion: form.dataset['inv'] };
  for (const [k, v] of new FormData(form)) {
    if (typeof v !== 'string' || v.trim() === '') continue;
    const campo = form.elements.namedItem(k);
    cuerpo[k] = campo instanceof HTMLInputElement && campo.type === 'number' ? Number(v) : v.trim();
  }
  if (fallo) fallo.hidden = true;
  if (boton) boton.disabled = true;
  // Writing the file makes the local server redraw the page at once, maybe before
  // the answer arrives: the new thing's name is kept so the list can open it.
  if (form.dataset['invVa'] === 'nuevo' && typeof cuerpo['n'] === 'string')
    sessionStorage.setItem(NUEVO, cuerpo['n']);
  try {
    const res = await fetch('/api/casa/inventario', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(cuerpo),
      credentials: 'same-origin',
    });
    const r = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      error?: string;
      href?: string;
    };
    if (!res.ok || !r.ok) throw new Error(r.error ?? `No se ha podido guardar (${res.status}).`);
    // The file changed: the page is drawn again from it.
    // The name stays kept: if the server's redraw wins, the list opens the thing.
    if (form.dataset['invVa'] === 'nuevo' && r.href) location.assign(r.href);
    else location.reload();
  } catch (e) {
    sessionStorage.removeItem(NUEVO);
    if (fallo) {
      fallo.textContent = e instanceof Error ? e.message : String(e);
      fallo.hidden = false;
    }
    if (boton) boton.disabled = false;
  }
}

/** Back on the list after adding a thing (the server redrew it first): open the thing. */
function irAlNuevo(): void {
  const n = sessionStorage.getItem(NUEVO);
  if (!n) return;
  sessionStorage.removeItem(NUEVO);
  // A card is a link whole, or carries one on its name.
  const tarjetas = [...document.querySelectorAll<HTMLElement>('[data-casa-item]')].filter(
    (t) => t.querySelector('.nombre')?.textContent?.trim() === n.trim(),
  );
  const ultima = tarjetas[tarjetas.length - 1];
  const href =
    ultima instanceof HTMLAnchorElement
      ? ultima.href
      : ultima?.querySelector<HTMLAnchorElement>('.nombre a')?.href;
  if (href) location.replace(href);
}
