/** Runs `task` once the page has finished loading: for what the first screen can do without. */
export function afterLoad(task: () => void): void {
  if (document.readyState === 'complete') task();
  else window.addEventListener('load', task, { once: true });
}
