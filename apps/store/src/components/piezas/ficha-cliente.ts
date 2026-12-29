/** The record's small controls: share, the pencil that opens the edit block, and the confirmation step. */

import { milisegundos } from '../../lib/tx-recoloca';

const openers = new WeakMap<HTMLElement, HTMLElement>();

function closeConfirm(box: HTMLElement): void {
  box.hidden = true;
  openers.get(box)?.focus();
}

async function share(button: HTMLElement): Promise<void> {
  const url = location.origin + location.pathname;
  let said = button.dataset.done ?? '';
  try {
    if (typeof navigator.share === 'function' && matchMedia('(pointer: coarse)').matches) {
      await navigator.share({ title: button.dataset.name ?? document.title, url });
      return;
    }
    await navigator.clipboard.writeText(url);
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return;
    said = button.dataset.failed ?? '';
  }
  const status = button.parentElement?.querySelector<HTMLElement>('[data-share-status]');
  if (!status) return;
  status.textContent = said;
  setTimeout(
    () => {
      status.textContent = '';
    },
    milisegundos(
      getComputedStyle(document.documentElement).getPropertyValue('--tx-aviso-queda'),
      4000,
    ),
  );
}

document.addEventListener('click', (event) => {
  const target = event.target instanceof Element ? event.target : null;
  const hit = (selector: string): HTMLElement | null =>
    target?.closest<HTMLElement>(selector) ?? null;
  const sharer = hit('[data-record-share]');
  if (sharer) void share(sharer);
  const pencil = hit('[data-record-edit]');
  const edit = document.querySelector<HTMLElement>('[data-pz-edicion]');
  if (pencil && edit) {
    edit.hidden = !edit.hidden;
    pencil.setAttribute('aria-expanded', String(!edit.hidden));
    if (!edit.hidden) edit.focus();
  }
  const opener = hit('[data-confirm-open]');
  const box = opener ? document.getElementById(opener.dataset.confirmOpen ?? '') : null;
  if (opener && box) {
    openers.set(box, opener);
    box.hidden = false;
    box.focus();
    box.scrollIntoView({ block: 'nearest' });
  }
  const open = hit('[data-confirm]');
  if (open && hit('[data-confirm-back]')) closeConfirm(open);
  if (open && hit('[data-confirm-yes]')) {
    open.dispatchEvent(new CustomEvent<string>('confirm:yes', { bubbles: true, detail: open.id }));
    closeConfirm(open);
  }
});
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  const open = document.querySelector<HTMLElement>('[data-confirm]:not([hidden])');
  if (open) closeConfirm(open);
});
