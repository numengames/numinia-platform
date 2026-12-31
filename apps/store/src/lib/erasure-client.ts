/**
 * The Settings control that asks to erase personal data (POST
 * /api/personal-data): the person types DELETE, and only a 202 is reported
 * as recorded. The words travel on the button's `data-*`, per locale.
 */

/** Whether the site says the deletion is open; anything but a plain yes is a no. */
export async function erasureOffered(
  fetcher: (url: string) => Promise<Response>,
): Promise<boolean> {
  try {
    const response = await fetcher('/api/personal-data/erasure');
    if (!response.ok) return false;
    const body = (await response.json()) as { open?: unknown } | null;
    return body?.open === true;
  } catch {
    return false;
  }
}

interface ErasureButton {
  disabled: boolean;
  readonly dataset: Readonly<Record<string, string | undefined>>;
  addEventListener(type: 'click', listener: () => Promise<void>): void;
}

export function wireErasure(
  button: ErasureButton | null,
  status: { textContent: string | null } | null,
  ask: (message: string) => string | null,
  fetcher: (url: string, init: RequestInit) => Promise<Response>,
): void {
  if (!button || !status) return;
  button.addEventListener('click', async () => {
    if (ask(button.dataset['confirm'] ?? '') !== 'DELETE') return;
    button.disabled = true;
    status.textContent = '';
    try {
      const response = await fetcher('/api/personal-data', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ confirm: 'DELETE' }),
      });
      if (response.status !== 202) throw new Error('not confirmed');
      status.textContent = button.dataset['pending'] ?? '';
    } catch {
      status.textContent = button.dataset['failure'] ?? '';
      button.disabled = false;
    }
  });
}
