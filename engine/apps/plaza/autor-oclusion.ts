// Real checks on the live HUD at the current window: which controls are blocked or painted over, which texts are clipped.
// Only hit tests and computed styles. Never clicks or focuses, and returns piece ids and numbers, never text or markup.
// The page must not be inert: a modal dialog has to be closed while this runs.
export type Oculto = { id: string; control: number; kind: "blocked" | "covered"; by: string; points: number };
export type Revision = { controls: number; found: Oculto[]; texts: string[] };

const CONTROL = "button,input:not([type=hidden]),select,textarea,a[href],[role=button]";
const visible = (n: Element) => n.checkVisibility({ visibilityProperty: true, opacityProperty: true });
const solid = (color: string) => color !== "transparent" && !/^rgba\(.*,\s*0\)$|\/\s*0\)$/.test(color);

function paints(n: Element, x: number, y: number): boolean {
  if (n.matches("img,video,canvas,svg,svg *,iframe,input,select,textarea")) return true;
  const s = getComputedStyle(n);
  if (solid(s.backgroundColor) || s.backgroundImage !== "none") return true;
  // A border paints only its strip, not what it frames. Widths are layout px: scale them to the screen.
  const box = n.getBoundingClientRect(), el = n as HTMLElement;
  const sx = el.offsetWidth ? box.width / el.offsetWidth : 1, sy = el.offsetHeight ? box.height / el.offsetHeight : 1;
  const inside = { Left: (x - box.left) / sx, Right: (box.right - x) / sx, Top: (y - box.top) / sy, Bottom: (box.bottom - y) / sy };
  if ((["Top", "Right", "Bottom", "Left"] as const).some(k => inside[k] >= 0 && inside[k] < parseFloat(s[`border${k}Width`])
    && solid(s[`border${k}Color`]))) return true;
  const range = document.createRange();
  return [...n.childNodes].some(t => {
    if (t.nodeType !== Node.TEXT_NODE || !t.textContent!.trim()) return false;
    range.selectNodeContents(t);
    return [...range.getClientRects()].some(r => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom);
  });
}

// Text cut by a hidden/clip ancestor or by the window. A scroll container is not a cut: it can be scrolled.
function clipped(line: HTMLElement, rect: DOMRect): boolean {
  let { left, right, top, bottom } = rect;
  let position = "static";
  for (let p: HTMLElement | null = line; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
    const s = getComputedStyle(p);
    // An absolute or fixed box escapes the overflow of ancestors that do not contain it.
    if (position === "absolute" || position === "fixed") {
      const transformed = s.transform !== "none" || s.translate !== "none" || s.scale !== "none";
      if (!transformed && (position === "fixed" || s.position === "static")) continue;
    }
    position = s.position;
    const box = p.getBoundingClientRect();
    for (const horizontal of [true, false]) {
      const overflow = horizontal ? s.overflowX : s.overflowY;
      if (overflow === "visible") continue;
      const a = horizontal ? left : top, b = horizontal ? right : bottom;
      const low = horizontal ? box.left : box.top, high = horizontal ? box.right : box.bottom;
      if (overflow === "auto" || overflow === "scroll") {
        const from = Math.max(a, low), to = Math.max(from, Math.min(b, high));
        if (horizontal) { left = from; right = to; } else { top = from; bottom = to; }
      } else if (a < low - 1 || b > high + 1) return true;
    }
  }
  return right > left && bottom > top && (left < -1 || top < -1 || right > innerWidth + 1 || bottom > innerHeight + 1);
}

function textClipped(root: HTMLElement): boolean {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), range = document.createRange();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const line = node.parentElement;
    if (!line || !node.textContent!.trim() || line.closest("svg,[aria-hidden=true],script,style") || !visible(line)) continue;
    // Screen-reader-only text lives in a 1 px box on purpose.
    const own = line.getBoundingClientRect();
    if (own.width > 0 && own.width <= 1 || own.height > 0 && own.height <= 1) continue;
    range.selectNodeContents(node);
    if ([...range.getClientRects()].some(r => r.width && r.height && clipped(line, r))) return true;
  }
  return false;
}

export function revisarHud(pieces: readonly { id: string; nodo: HTMLElement }[], skip: ReadonlySet<string>, editor: Element): Revision {
  const owners = new Map<Element, string>(pieces.map(p => [p.nodo, p.id]));
  const owner = (n: Element | null) => { for (; n; n = n.parentElement) { const id = owners.get(n); if (id) return id; } return ""; };
  const live = pieces.filter(p => !skip.has(p.id) && p.nodo.isConnected);
  const controls = new Set<HTMLElement>();
  for (const { nodo } of live) for (const n of [nodo, ...nodo.querySelectorAll<HTMLElement>(CONTROL)])
    if (n.matches(CONTROL) && !skip.has(owner(n)) && visible(n) && !n.closest("[inert]")) controls.add(n);
  const numbers = new Map<string, number>(), found = new Map<string, Oculto>();
  const targets = [...controls].map(n => {
    const id = owner(n), control = (numbers.get(id) ?? 0) + 1;
    numbers.set(id, control);
    const r = n.getBoundingClientRect();
    const points = [[.5, .5], [.2, .2], [.8, .2], [.2, .8], [.8, .8]].map(([a, b]) => [r.left + r.width * a, r.top + r.height * b])
      .filter(([x, y]) => x >= 0 && y >= 0 && x < innerWidth && y < innerHeight);
    return { n, id, control, points, clicks: getComputedStyle(n).pointerEvents !== "none" };
  });
  const stack = (x: number, y: number) => document.elementsFromPoint(x, y).filter(e => !editor.contains(e) && visible(e));
  function add(t: typeof targets[number], kind: Oculto["kind"], by: Element) {
    // One finding per control, kind and covering piece; points counts the samples it hides.
    const key = JSON.stringify([t.id, t.control, kind, owner(by)]), old = found.get(key);
    if (old) old.points++;
    else found.set(key, { id: t.id, control: t.control, kind, by: owner(by), points: 1 });
  }
  const blocked = new Set<string>();
  // First with the page's own pointer-events: what really receives the click.
  targets.forEach((t, i) => {
    if (t.clicks) t.points.forEach(([x, y], j) => {
      const hit = stack(x, y)[0];
      if (hit && !t.n.contains(hit)) { add(t, "blocked", hit); blocked.add(i + ":" + j); }
    });
  });
  // Then with every box hit-testable: overlays that let clicks through still hide the control.
  const all = document.createElement("style");
  all.textContent = "*,*::before,*::after{pointer-events:auto!important}";
  document.head.append(all);
  try {
    targets.forEach((t, i) => t.points.forEach(([x, y], j) => {
      if (blocked.has(i + ":" + j)) return;
      for (const hit of stack(x, y)) {
        if (t.n.contains(hit)) break;
        if (!hit.contains(t.n) && paints(hit, x, y)) { add(t, "covered", hit); break; }
      }
    }));
  } finally { all.remove(); }
  return { controls: targets.length, found: [...found.values()], texts: live.filter(p => textClipped(p.nodo)).map(p => p.id) };
}
