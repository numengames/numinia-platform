/**
 * numinia.org's stylesheets scoped under the platform's container: no rule may
 * reach outside it, and the page-level ones (html, body, :root, palettes keyed
 * on html[data-modo]) land on the container.
 */

import { describe, expect, it } from 'vitest';
import { scopeCss } from '../archive-css';

const OPTIONS = { scope: '.suma', main: 'suma-main', assetBase: '/archivo-assets/numen-games' };
const scope = (css: string): string => scopeCss(css, OPTIONS);

describe('scopeCss', () => {
  it('prefixes an ordinary rule with the container', () => {
    expect(scope('.a>b{x:y}')).toBe('.suma .a > b{x:y}');
  });

  it('prefixes every selector of a list, and the universal reset', () => {
    expect(scope('*,:before,:after{x:y}')).toBe('.suma *,.suma :before,.suma :after{x:y}');
  });

  it('binds :root, :host and a bare html to the container', () => {
    expect(scope(':root,:host{--a:1}')).toBe('.suma,.suma{--a:1}');
    expect(scope('html{--a:1}')).toBe('.suma{--a:1}');
    expect(scope('html .x{a:b}')).toBe('.suma .x{a:b}');
    expect(scope('html>.x{a:b}')).toBe('.suma > .x{a:b}');
  });

  it('binds body to the container, with what rides on it', () => {
    expect(scope('body{a:b}')).toBe('.suma{a:b}');
    expect(scope('body.x .y{a:b}')).toBe('.suma.x .y{a:b}');
    expect(scope('body>.y{a:b}')).toBe('.suma > .y{a:b}');
    expect(scope('html body .y{a:b}')).toBe('.suma .y{a:b}');
    expect(scope('html body{a:b}')).toBe('.suma{a:b}');
    expect(scope('html.dark body .y{a:b}')).toBe('html.dark .suma .y{a:b}');
  });

  it('keeps the page state on <html> and reaches the container below it', () => {
    expect(scope('html[data-modo=diurno]{--a:1}')).toBe('html[data-modo=diurno] .suma{--a:1}');
    expect(scope('[data-modo=diurno]{--b:2}')).toBe('[data-modo=diurno] .suma{--b:2}');
    expect(scope('html[data-narrative=plain] .x{a:b}')).toBe(
      'html[data-narrative=plain] .suma .x{a:b}',
    );
    expect(scope('html[data-modo=diurno]>.x{a:b}')).toBe('html[data-modo=diurno] .suma > .x{a:b}');
  });

  it('turns the archive page area into a class and an id of its own', () => {
    expect(scope('main#main{a:b}')).toBe('.suma .suma-main#suma-main{a:b}');
    expect(scope('html.nd-out main#main{o:0}')).toBe('html.nd-out .suma .suma-main#suma-main{o:0}');
    expect(scope('html[data-narrative=plain] main .x{a:b}')).toBe(
      'html[data-narrative=plain] .suma .suma-main .x{a:b}',
    );
  });

  it('opens @layer blocks and drops layer statements', () => {
    const css = '@layer base,utilities;@layer base{a{x:y}}@layer utilities{.u{x:z}}';
    expect(scope(css)).toBe('.suma a{x:y}.suma .u{x:z}');
  });

  it('opens layers nested in layers', () => {
    expect(scope('@layer a{@layer b{p{x:y}}}')).toBe('.suma p{x:y}');
  });

  it('keeps keyframes untouched and scopes rules inside media and supports', () => {
    const out = scope(
      '@keyframes k{from{a:b}to{a:c}}@media (min-width:40rem){.x{a:b}}@supports (a:b){.y{a:b}}',
    );
    expect(out).toContain('@keyframes k{from{a:b}to{a:c}}');
    expect(out).toContain('@media (min-width:40rem){.suma .x{a:b}}');
    expect(out).toContain('@supports (a:b){.suma .y{a:b}}');
  });

  it('leaves what is nested in a rule to its parent', () => {
    expect(scope('.x{a:b;.y{c:d}}')).toBe('.suma .x{a:b;.y{c:d}}');
  });

  it('drops what is global by nature', () => {
    expect(scope('@view-transition{navigation:auto}')).toBe('');
    expect(scope('@page{margin:0}')).toBe('');
    expect(scope('::view-transition-old(root){a:b}')).toBe('');
    expect(scope('::view-transition-old(root),.x{a:b}')).toBe('.suma .x{a:b}');
  });

  it("drops the archive's cookie notice: the platform has its own", () => {
    expect(scope('#cc-main .x{a:b}')).toBe('');
    expect(scope('html.disable--interaction.show--consent{a:b}')).toBe('');
  });

  it("pins the archive's veil to the container instead of the viewport", () => {
    expect(scope('body:before{position:fixed;transform:none;inset:0}')).toBe(
      '.suma:before{position:absolute;inset:0}',
    );
    expect(scope('body::after{position:absolute;top:0}')).toBe(
      '.suma::after{position:absolute;top:0}',
    );
    expect(scope('body:before{position:relative}')).toBe('.suma:before{position:relative}');
    expect(scope('.x{position:fixed}')).toBe('.suma .x{position:fixed}');
  });

  it("points url() at the archive's own files", () => {
    expect(scope('@font-face{src:url(/_astro/g.woff2)}')).toBe(
      '@font-face{src:url(/archivo-assets/numen-games/_astro/g.woff2)}',
    );
    expect(scope(`.x{background:url("/i.svg")}`)).toBe(
      '.suma .x{background:url(/archivo-assets/numen-games/i.svg)}',
    );
    expect(scope('.x{background:url(//cdn.example/i.svg)}')).toBe(
      '.suma .x{background:url(//cdn.example/i.svg)}',
    );
    expect(scope('.x{background:url(data:image/png;base64,AA==)}')).toContain('url(data:');
  });
});
