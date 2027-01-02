// Install before the world's capture shortcuts, not when the lazy editor finally loads.
let owner: {key(event: KeyboardEvent): void; close(): void} | undefined;
export const editingLayout = () => !!owner;
export const leaveLayout = () => owner?.close();
export function ownLayoutInput(key: (event: KeyboardEvent) => void, close: () => void, signal: AbortSignal) {
  owner = {key, close};
  signal.addEventListener("abort", () => { owner = undefined; }, {once: true});
}
if (typeof window !== "undefined") {
  // Escape can close the dialog before keyup. Consume the matching release, not the next press.
  const held = new Set<string>();
  // Keep the guard across blur: a repeated Enter must not activate the restored
  // launcher. A fresh keydown also resets it if the release happened off-page.
  window.addEventListener("keydown", event => {
    if (!event.repeat) held.delete(event.code);
    if (held.has(event.code) && !owner) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
    if (!owner) return;
    held.add(event.code);
    event.stopImmediatePropagation();
    owner.key(event);
  }, true);
  // Native selection, typing and button activation still use the browser's default action.
  window.addEventListener("keypress", event => {
    if (owner) event.stopImmediatePropagation();
  }, true);
  window.addEventListener("keyup", event => {
    if (held.delete(event.code)) {
      if (!owner) event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);
}
