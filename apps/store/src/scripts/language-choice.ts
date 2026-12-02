/**
 * An explicit language choice is a chrome preference (D17, MISSION-029): it
 * silences the first-visit detection for good. Every language control on the
 * page (`[data-lang-menu] a[lang]`) keeps it; «follow my system»
 * (`[data-lang-system]`, Settings) forgets it and goes to the browser's own.
 */

import { languageOfTag, languagePath } from '../lib/languages';

const KEY = 'numinia-lang';
let wired = false;

export function keepLanguageChoice(): void {
  if (wired) return;
  wired = true;
  document.querySelectorAll<HTMLAnchorElement>('[data-lang-menu] a[lang]').forEach((link) => {
    link.addEventListener('click', () => {
      try {
        localStorage.setItem(KEY, link.getAttribute('lang') ?? 'en');
      } catch {
        /* private mode: the choice lives in the URL they navigate to */
      }
    });
  });
  const system = document.querySelector<HTMLButtonElement>('[data-lang-system]');
  let kept: string | null;
  try {
    kept = localStorage.getItem(KEY);
  } catch {
    kept = null;
  }
  const mine = languageOfTag(navigator.language);
  const here = document.documentElement.lang.toLowerCase();
  // «System» is pressed when nothing was chosen, or the choice is what the system says anyway.
  const following = kept === null || (kept === mine && here === mine);
  system?.setAttribute('aria-pressed', String(following && here === mine));
  if (following && here === mine) {
    document
      .querySelectorAll('[data-lang-menu][data-lang-settings] a[aria-current]')
      .forEach((link) => {
        link.removeAttribute('aria-current');
      });
  }
  system?.addEventListener('click', () => {
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* private mode: nothing was kept */
    }
    const target = languagePath(mine, system.dataset['basePath'] ?? '/');
    if (here !== mine) location.assign(target);
    else location.reload();
  });
}
