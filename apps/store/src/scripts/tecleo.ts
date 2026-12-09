/**
 * Tecleo (Sistema §13.1, animation 01): a text types itself at 22 ms a
 * letter behind a block cursor. A screen reader reads it whole from the
 * start (aria-label while it types); under prefers-reduced-motion the text
 * is simply there. Plain text only: an element with children keeps them.
 */
export function tecleo(element: HTMLElement, ms = 22): void {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (element.children.length > 0) return;
  const text = element.textContent ?? '';
  element.setAttribute('aria-label', text);
  element.textContent = '';
  const typed = document.createTextNode('');
  const cursor = document.createElement('span');
  cursor.className = 'cursor-tecleo';
  cursor.setAttribute('aria-hidden', 'true');
  element.append(typed, cursor);
  let index = 0;
  const timer = window.setInterval(() => {
    // One letter appended to a text node per tick: the text is never parsed as markup.
    typed.appendData(text.charAt(index));
    index += 1;
    if (index < text.length) return;
    window.clearInterval(timer);
    window.setTimeout(() => {
      cursor.remove();
      element.removeAttribute('aria-label');
    }, 900);
  }, ms);
}
