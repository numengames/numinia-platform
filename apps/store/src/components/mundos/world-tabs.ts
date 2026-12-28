/**
 * A world's page, the browser's side of its profile: the tabs and «Tu huella» (the line inside the
 * challenge card, and the state of each seal listed in it).
 *
 * The page draws every panel stacked and the tab list `hidden`: with no script that is the whole
 * page, in reading order. This turns it into tabs (role tablist / tab / tabpanel; arrows, Home and
 * End; the chosen tab in the URL hash, so a reload keeps it) and, for a signed-in person, fills the
 * footprint line from GET /api/seasons/progress. The rules (which tab a key or a hash means, what
 * the route's answer says) are lib/world-profile.ts and lib/world-footprint.ts, both tested.
 */
import { tabAfterKey, tabFromHash, tabHash } from '../../lib/world-profile';
import { progressAddress, readFootprint } from '../../lib/world-footprint';

function startTabs(list: HTMLElement): void {
  const tabs = Array.from(list.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
  const ids = tabs.flatMap((tab) => (tab.dataset['tab'] === undefined ? [] : [tab.dataset['tab']]));
  const panels = new Map<string, HTMLElement>();
  for (const id of ids) {
    const panel = document.querySelector<HTMLElement>(`[data-world-panel="${id}"]`);
    if (panel !== null) panels.set(id, panel);
  }
  if (panels.size === 0) return;
  const rtl = getComputedStyle(list).direction === 'rtl';

  for (const [id, panel] of panels) {
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', `mundo-tab-${id}`);
    panel.tabIndex = 0;
  }

  const select = (id: string, options: { focus?: boolean; remember?: boolean } = {}): void => {
    for (const tab of tabs) {
      const on = tab.dataset['tab'] === id;
      tab.setAttribute('aria-selected', String(on));
      tab.tabIndex = on ? 0 : -1;
      if (on) {
        if (options.focus === true) tab.focus();
        // A phone's strip scrolls: the tab the person chose comes into view (never on load).
        if (options.focus === true || options.remember === true) {
          tab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        }
      }
    }
    for (const [panelId, panel] of panels) {
      if (panelId === id) panel.removeAttribute('data-off');
      else panel.setAttribute('data-off', '');
    }
    if (options.remember === true) history.replaceState(null, '', tabHash(id));
  };

  list.addEventListener('click', (event) => {
    const tab = (event.target as Element).closest<HTMLElement>('[role="tab"]');
    const id = tab?.dataset['tab'];
    if (id !== undefined) select(id, { remember: true });
  });
  list.addEventListener('keydown', (event) => {
    const current = (event.target as Element).closest<HTMLElement>('[role="tab"]')?.dataset['tab'];
    if (current === undefined) return;
    const next = tabAfterKey(ids, current, event.key, rtl);
    if (next === null) return;
    event.preventDefault();
    select(next, { focus: true, remember: true });
  });
  window.addEventListener('hashchange', () => {
    const named = tabFromHash(location.hash, ids);
    if (named !== null) select(named);
  });

  list.hidden = false;
  const first = tabFromHash(location.hash, ids);
  if (first !== null) select(first);
}

function startFootprint(block: HTMLElement): void {
  const { season, door, seals } = block.dataset;
  if (season === undefined || door === undefined) return;
  let sealIds: string[] = [];
  try {
    const parsed: unknown = JSON.parse(seals ?? '[]');
    sealIds = Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === 'string')
      : [];
  } catch {
    sealIds = [];
  }
  const signedIn = (): boolean => document.documentElement.getAttribute('data-session') === 'in';
  let asked = false;

  const draw = async (): Promise<void> => {
    if (asked || !signedIn()) return;
    asked = true;
    try {
      const response = await fetch(progressAddress(season), {
        headers: { accept: 'application/json' },
      });
      if (!response.ok) return;
      const footprint = readFootprint(await response.json(), door, sealIds);
      if (footprint === null) return;
      block
        .querySelector('[data-footprint-door]')
        ?.setAttribute('data-state', footprint.crossed ? 'yes' : 'no');
      // The seals are listed beside the line, in «Lo que te llevas»: each wears its own state.
      for (const seal of footprint.seals) {
        document
          .querySelector(`[data-seal="${CSS.escape(seal.id)}"]`)
          ?.setAttribute('data-state', seal.held ? 'yes' : 'no');
      }
      const count = block.querySelector('[data-footprint-count]');
      const template = block.dataset['count'];
      if (count !== null && template !== undefined) {
        const held = footprint.seals.filter((seal) => seal.held).length;
        count.textContent = ` · ${template
          .replace('{n}', String(held))
          .replace('{of}', String(footprint.seals.length))}`;
      }
      block.hidden = false;
    } catch {
      // Nothing to say: the block stays hidden, never a made-up state.
    }
  };

  void draw();
  // The session face is settled after load: ask again the moment it says «in».
  new MutationObserver(() => void draw()).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-session'],
  });
}

const list = document.querySelector<HTMLElement>('[data-world-tabs]');
if (list !== null) startTabs(list);
const footprint = document.querySelector<HTMLElement>('[data-world-footprint]');
if (footprint !== null) startFootprint(footprint);
