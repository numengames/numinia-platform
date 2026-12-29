/**
 * «Copiar para IA» (IA-6): the short text a visitor pastes into their own AI so
 * it knows what a world, an encounter or a community is, when and where it
 * happens, where to find it, and how to bring that AI in. A pure function: the
 * page hands over only what it already shows to this visitor, and nothing else
 * is read here, so a page that hides something never leaks it through the copy.
 */

/** The relay an organization's own AI connects to. */
export const MCP_URL = 'https://mcp.numinia.com/mcp';

const SUMMARY_LIMIT = 300;

export type CopyKind = 'world' | 'encounter' | 'community';

/** The words of the text, in one locale. `bring` holds `{mcp}` and `{guide}`. */
export interface CopyForAiWords {
  readonly kinds: Readonly<Record<CopyKind, string>>;
  readonly when: string;
  readonly where: string;
  readonly link: string;
  readonly bring: string;
}

export interface CopyForAiInput {
  readonly kind: CopyKind;
  readonly name: string;
  readonly summary?: string | undefined;
  readonly when?: string | undefined;
  readonly where?: string | undefined;
  /** This page's own absolute address. */
  readonly url: string;
  /** The absolute address of the «Conecta tu IA» page, in the page's language. */
  readonly guideUrl: string;
}

const clean = (value: string | undefined): string => (value ?? '').replace(/\s+/g, ' ').trim();

const cut = (value: string): string =>
  value.length > SUMMARY_LIMIT ? `${value.slice(0, SUMMARY_LIMIT - 1)}…` : value;

/** The text to copy: plain lines, no markup, only the fields given. */
export function copyForAiText(input: CopyForAiInput, words: CopyForAiWords): string {
  const summary = cut(clean(input.summary));
  const when = clean(input.when);
  const where = clean(input.where);
  const lines = [
    `${words.kinds[input.kind]}: ${clean(input.name)}`,
    ...(summary ? [summary] : []),
    ...(when ? [`${words.when}: ${when}`] : []),
    ...(where ? [`${words.where}: ${where}`] : []),
    `${words.link}: ${input.url}`,
    '',
    words.bring.replace('{mcp}', MCP_URL).replace('{guide}', input.guideUrl),
  ];
  return lines.join('\n');
}
