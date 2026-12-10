/**
 * numinia.org's stylesheets, scoped so they can live inside the platform.
 *
 * The archive's CSS is a whole Tailwind build: a reset on `*`, rules on
 * `html`/`body`/`:root`, palettes keyed on `html[data-modo]`, a `@view-transition`.
 * Linked as it is, it would restyle the platform's own chrome. `scopeCss`
 * rewrites it, once, at build:
 *
 *  - every rule is prefixed by the container (`.suma`);
 *  - `:root`, `:host`, `html` and `body` become the container; a rule on
 *    `html[data-modo=diurno]` keeps its state on `<html>` and reaches the
 *    container below it, so day and night follow the platform's own switch;
 *  - `main` / `#main` (the archive's page area, a `div` here: the platform
 *    already has its `<main>`) become `.suma-main` / `#suma-main`;
 *  - `@layer` wrappers are opened: the platform's CSS is unlayered, and an
 *    unlayered rule beats any layered one whatever its specificity, so the
 *    archive's utilities would lose to `a{}` or `h1{}` of the platform;
 *  - what is global by nature stays out: `@view-transition`, `::view-transition-*`
 *    (they would turn page transitions on for the platform), `@page`;
 *  - `url(/x)` points at the archive's static files.
 *
 * Node only: it runs in the build's integration (scripts/archive-statics.mjs),
 * never in the Worker.
 */
import postcss, { type AtRule, type Container, type Root, type Rule } from 'postcss';
import parser from 'postcss-selector-parser';
import type { Node as SelectorNode, Selector } from 'postcss-selector-parser';

export interface ScopeOptions {
  /** The container's selector, e.g. `.suma`. */
  readonly scope: string;
  /** The class and id that stand for the archive's `<main id="main">`. */
  readonly main: string;
  /** Where the archive's static files are served, no trailing slash. */
  readonly assetBase: string;
}

/** Attributes the archive keeps on `<html>`: a compound made only of them is the page's, not an element's. */
const HTML_STATE: ReadonlySet<string> = new Set(['data-modo', 'data-narrative']);

interface Compound {
  nodes: SelectorNode[];
  /** The combinator that follows it, as written, or undefined for the last one. */
  combinator: string | undefined;
}

function compoundsOf(selector: Selector): Compound[] {
  const out: Compound[] = [{ nodes: [], combinator: undefined }];
  selector.each((node) => {
    const last = out[out.length - 1] as Compound;
    if (node.type === 'combinator') {
      last.combinator = node.value === ' ' ? ' ' : ` ${node.value.trim()} `;
      out.push({ nodes: [], combinator: undefined });
    } else {
      last.nodes.push(node);
    }
  });
  return out;
}

const textOf = (nodes: readonly SelectorNode[]): string => nodes.map(String).join('').trim();

function isHtmlNode(node: SelectorNode): boolean {
  return (
    (node.type === 'tag' && node.value === 'html') ||
    (node.type === 'pseudo' && (node.value === ':root' || node.value === ':host'))
  );
}

function isHtmlCompound(nodes: readonly SelectorNode[]): boolean {
  if (nodes.some(isHtmlNode)) return true;
  return (
    nodes.length > 0 &&
    nodes.every((node) => node.type === 'attribute' && HTML_STATE.has(node.attribute))
  );
}

const isBodyNode = (node: SelectorNode): boolean => node.type === 'tag' && node.value === 'body';

/**
 * `main#main` → `.suma-main#suma-main`: the archive's page area, a div here.
 * A tag cannot print as a class, so the tag node's value is the class's text.
 */
function renameMain(nodes: readonly SelectorNode[], main: string): void {
  for (const node of nodes) {
    if (node.type === 'tag' && node.value === 'main') node.value = `.${main}`;
    else if (node.type === 'id' && node.value === 'main') node.value = main;
  }
}

/** One selector of a rule → its scoped form. */
function scopeSelector(selector: Selector, options: ScopeOptions): string {
  const { scope, main } = options;
  const compounds = compoundsOf(selector);
  for (const compound of compounds) renameMain(compound.nodes, main);
  const first = compounds[0] as Compound;
  const second = compounds[1];
  const bodyHead = (compound: Compound): string =>
    `${scope}${textOf(compound.nodes.filter((node) => !isBodyNode(node)))}`;
  const tail = (from: number): string =>
    compounds
      .slice(from)
      .map((compound) => `${textOf(compound.nodes)}${compound.combinator ?? ''}`)
      .join('');

  if (first.nodes.some(isBodyNode)) {
    return `${bodyHead(first)}${first.combinator ?? ''}${tail(1)}`;
  }
  if (isHtmlCompound(first.nodes)) {
    const bare = first.nodes.length === 1 && first.nodes.every(isHtmlNode);
    const body = second !== undefined && second.nodes.some(isBodyNode);
    if (bare && body) return `${bodyHead(second)}${second.combinator ?? ''}${tail(2)}`;
    if (bare) return `${scope}${first.combinator ?? ''}${tail(1)}`;
    if (body)
      return `${textOf(first.nodes)} ${bodyHead(second)}${second.combinator ?? ''}${tail(2)}`;
    // The state stays on <html>; the rule reaches the container under it.
    return `${textOf(first.nodes)} ${scope}${first.combinator ?? ''}${tail(1)}`;
  }
  return `${scope} ${tail(0)}`;
}

/** True when a rule or at-rule sits inside another rule (CSS nesting): it is relative to its parent. */
function insideRule(node: Rule | AtRule): boolean {
  for (let parent: Container | undefined = node.parent; parent !== undefined;) {
    if (parent.type === 'rule') return true;
    parent = (parent as { parent?: Container }).parent;
  }
  return false;
}

function insideKeyframes(node: Rule): boolean {
  for (let parent: Container | undefined = node.parent; parent !== undefined;) {
    if (parent.type === 'atrule' && /keyframes$/i.test((parent as AtRule).name)) return true;
    parent = (parent as { parent?: Container }).parent;
  }
  return false;
}

/** Opens every `@layer` block and drops the `@layer a, b;` statements. */
function openLayers(root: Root): void {
  let layer: AtRule | undefined;
  const find = (): AtRule | undefined => {
    let found: AtRule | undefined;
    root.walkAtRules('layer', (at) => {
      found ??= at;
      return false;
    });
    return found;
  };
  while ((layer = find()) !== undefined) {
    if (layer.nodes === undefined) layer.remove();
    else layer.replaceWith(layer.nodes);
  }
}

const URL_ABSOLUTE = /url\(\s*(["']?)\/(?!\/)([^)"']*)\1\s*\)/g;

/** The archive's cookie notice: the platform has its own consent, so these rules have nothing to style. */
const COOKIE_NOTICE = /#cc-main|\.disable--interaction|\.show--consent/;

/** The veil and the grain the archive paints on `body:before` / `body:after`, fixed to the viewport there. */
const VEIL = /(?:^|,)\s*(?:html[^,]*\s)?body\s*::?(?:before|after)\b/;

export function scopeCss(css: string, options: ScopeOptions): string {
  const root = postcss.parse(css);
  root.walkAtRules(/^(view-transition|page)$/, (at) => {
    at.remove();
  });
  openLayers(root);
  root.walkRules((rule) => {
    if (insideKeyframes(rule) || insideRule(rule)) return;
    const kept: string[] = [];
    parser((selectors) => {
      selectors.each((selector) => {
        const written = selector.toString().trim();
        if (written.startsWith('::view-transition') || COOKIE_NOTICE.test(written)) return;
        kept.push(scopeSelector(selector, options));
      });
    }).processSync(rule.selector);
    if (VEIL.test(rule.selector)) {
      // Fixed to the viewport it would paint over the platform's menus: pin it to the container instead.
      rule.walkDecls((decl) => {
        if (decl.prop === 'position' && decl.value === 'fixed') decl.value = 'absolute';
        if (decl.prop === 'transform') decl.remove();
      });
    }
    if (kept.length === 0) rule.remove();
    else rule.selector = kept.join(',');
  });
  root.walkDecls((decl) => {
    if (decl.value.includes('url(')) {
      decl.value = decl.value.replace(URL_ABSOLUTE, `url(${options.assetBase}/$2)`);
    }
  });
  return root.toString();
}
