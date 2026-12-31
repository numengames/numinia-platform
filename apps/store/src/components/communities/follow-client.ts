/**
 * «Follow» for real: the toggle writes to the till through /api/follow, so «Following» means the city
 * remembers it, from any browser. Signed out the button is the door to sign in, coming back here.
 *
 * The list this browser used to keep (`numinia-follows`, a JSON array of ids) is carried over once:
 * each id is POSTed, and the key is cleared only when every one of them went through. The key stays
 * declared in lib/consent.ts and the cookie notice until this carry-over code goes.
 */
import { FOLLOWS_KEY } from '../../lib/communities';
import { jsonOf } from '../../lib/json-body';

interface FollowView {
  readonly mine: readonly string[];
  readonly counts: Readonly<Record<string, number>>;
}
type Words = Readonly<
  Record<'off' | 'on' | 'followed' | 'unfollowed' | 'failed' | 'one' | 'many', string>
>;

const HEADERS = { accept: 'application/json' };

async function read(response: Response): Promise<FollowView | null> {
  return (await jsonOf(response)) as FollowView | null;
}

async function post(communityId: string, on: boolean): Promise<FollowView | null> {
  try {
    return await read(
      await fetch('/api/follow', {
        method: 'POST',
        headers: { ...HEADERS, 'content-type': 'application/json' },
        body: JSON.stringify({ communityId, on }),
      }),
    );
  } catch {
    return null;
  }
}

/** The ids this browser kept before the till knew: each POSTed once. The list of communities does it too. */
export async function carryOver(): Promise<void> {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(FOLLOWS_KEY) ?? '[]');
    const ids = Array.isArray(list)
      ? list.filter((id): id is string => typeof id === 'string')
      : [];
    if (ids.length === 0) return;
    let all = true;
    for (const id of ids) all = (await post(id, true)) !== null && all;
    if (all) localStorage.removeItem(FOLLOWS_KEY);
  } catch {
    // Storage closed to the page: nothing to carry over.
  }
}

/** The page's notice (TxAviso). */
function say(text: string, tone: 'aviso' | 'exito'): void {
  const notice = (window as { numiniaAviso?: (text: string, tone: string) => void }).numiniaAviso;
  notice?.(text, tone);
}

function mount(button: HTMLButtonElement): void {
  const id = button.dataset['follow'] ?? '';
  const words = JSON.parse(button.dataset['followWords'] ?? '{}') as Words;
  const label = button.querySelector<HTMLElement>('[data-follow-label]');
  const counter = document.querySelector<HTMLElement>(`[data-follow-count="${id}"]`);
  const root = document.documentElement;
  const signedIn = (): boolean => root.dataset['session'] === 'in';

  const paint = (view: FollowView): void => {
    const on = view.mine.includes(id);
    button.setAttribute('aria-pressed', String(on));
    if (label) label.textContent = on ? words.on : words.off;
    const n = view.counts[id] ?? 0;
    if (!counter) return;
    counter.hidden = n <= 0;
    counter.textContent = n === 1 ? words.one : words.many.replace('{n}', String(n));
  };
  const load = async (): Promise<void> => {
    await carryOver();
    try {
      const view = await read(
        await fetch(`/api/follow?ids=${encodeURIComponent(id)}`, { headers: HEADERS }),
      );
      if (view) paint(view);
    } catch {
      // The button stays as built.
    }
  };

  if (signedIn()) void load();
  else {
    // The chrome answers who is here after load: ask once it says «in».
    const watcher = new MutationObserver(() => {
      if (!signedIn()) return;
      watcher.disconnect();
      void load();
    });
    watcher.observe(root, { attributes: true, attributeFilter: ['data-session'] });
  }
  button.addEventListener('click', () => {
    if (!signedIn()) {
      // Only a path of this site: whatever else the attribute held goes to the home page.
      const door = new URL(button.dataset['followSignin'] ?? '/', location.origin);
      location.assign(door.origin === location.origin ? door.href : '/');
      return;
    }
    const on = button.getAttribute('aria-pressed') !== 'true';
    button.disabled = true;
    void post(id, on).then((view) => {
      button.disabled = false;
      if (view) paint(view);
      say(view ? (on ? words.followed : words.unfollowed) : words.failed, view ? 'exito' : 'aviso');
    });
  });
}

const button = document.querySelector<HTMLButtonElement>('button[data-follow]');
if (button) mount(button);
