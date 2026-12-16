/**
 * Asset name and description utilities — pure functions for cleaning and
 * validating asset metadata before display.
 *
 * These functions are used by both server-side code (bazaar.ts, archive-ficha.ts)
 * and test code, so they must not import anything that requires environment
 * validation.
 */

/**
 * The catalogue's own line about a good — but not the upload tool's stamp
 * («GLB asset uploaded via Numinia Admin»), which says nothing about it.
 */
export function lineOf(description: string): string | null {
  const text = description.trim();
  if (text === '' || /uploaded via numinia admin/i.test(text)) return null;
  return text;
}

/**
 * Some goods reached the catalogue with the name of the file they came in
 * («med 1», «med (2)», «cover.png»): the uploader's file name, not a title
 * anybody wrote. These are the three marks of one — a known asset
 * extension, the duplicate marker a download folder adds, and an
 * uncapitalised stub with at most a trailing counter.
 */
const FILE_EXTENSION = /\.(glb|gltf|vrm|hyp|png|jpe?g|webp|mp3|mp4|zip|fbx)$/i;
const COPY_MARKER = /\(\d+\)$/;
const UNCAPITALISED_STUB = /^[a-z][a-z0-9_-]*(?: ?\d+)?$/;

/**
 * A good's title as a page says it, or null when the catalogue holds only
 * the file's own name: nothing beats a file name on a public page.
 */
export function goodTitle(name: string): string | null {
  const title = name.trim().replace(/\s+/g, ' ');
  if (title === '') return null;
  if (FILE_EXTENSION.test(title) || COPY_MARKER.test(title)) return null;
  return UNCAPITALISED_STUB.test(title) ? null : title;
}
