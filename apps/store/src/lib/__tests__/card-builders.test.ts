/**
 * The platform's one card is built three ways — a page (chrome/Card.astro),
 * a script (scripts/card-dom.ts) and an island (chrome/Card.tsx) — and they
 * must draw the same parts in the same order, or the one stylesheet
 * (styles/card.css) would fit only one of them. The Astro builder is covered
 * by the e2e suites; here the script's and the island's markup are put side
 * by side. The script builder runs on a minimal stand-in for the DOM, as the
 * unit tests run in Node.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Card, CardCover } from '../../components/chrome/Card';
import { buildCard, cardCover, cardIcon, cardLink } from '../../scripts/card-dom';

class FakeText {
  constructor(readonly data: string) {}
  html(): string {
    return this.data;
  }
}

class FakeElement {
  readonly children: (FakeElement | FakeText | FakeFragment)[] = [];
  readonly dataset: Record<string, string> = {};
  className = '';
  src = '';
  alt = '';
  loading = '';
  decoding = '';
  href = '';
  private attributes: Record<string, string> = {};
  constructor(readonly tag: string) {}
  set textContent(text: string) {
    this.children.length = 0;
    this.children.push(new FakeText(text));
  }
  append(...nodes: (FakeElement | FakeText | FakeFragment | string)[]): void {
    for (const node of nodes)
      this.children.push(typeof node === 'string' ? new FakeText(node) : node);
  }
  setAttribute(name: string, value: string): void {
    this.attributes[name] = value;
  }
  html(): string {
    const own = [
      this.className ? ` class="${this.className}"` : '',
      this.href ? ` href="${this.href}"` : '',
      this.src ? ` src="${this.src}"` : '',
    ].join('');
    return `<${this.tag}${own}>${this.children.map((child) => child.html()).join('')}</${this.tag}>`;
  }
}

class FakeFragment {
  constructor(readonly name: string) {}
  html(): string {
    return `<svg data-icon="${this.name}"></svg>`;
  }
}

function install(): void {
  const mould = (name: string) => ({ content: { cloneNode: () => new FakeFragment(name) } });
  vi.stubGlobal('document', {
    createElement: (tag: string) => new FakeElement(tag),
    createTextNode: (text: string) => new FakeText(text),
    querySelector: (selector: string) => {
      const match = /data-card-icon="([^"]+)"/.exec(selector);
      return match && match[1] !== 'missing' ? mould(match[1] ?? '') : null;
    },
  });
}

/** The class of every element, in document order: the skeleton the stylesheet hangs on. */
function skeleton(html: string): string[] {
  return [...html.matchAll(/class="([^"]*)"/g)].map((match) => match[1] ?? '');
}

beforeEach(install);
afterEach(() => vi.unstubAllGlobals());

describe('the script builder', () => {
  it('builds the parts in the card’s order: picture, state, kind, name, fact, text, foot', () => {
    const card = buildCard({
      classes: 'srv',
      cover: cardCover('/a.png', 'Alpha'),
      marks: [new FakeElement('span') as unknown as Node],
      kind: ['World'],
      name: 'Alpha',
      factIcon: cardIcon('map-pin'),
      fact: 'Somewhere',
      text: 'About it',
      foot: ['live'],
      act: new FakeElement('a') as unknown as Node,
    }) as unknown as FakeElement;
    expect(skeleton(card.html())).toEqual([
      'tarjeta pieza srv',
      'pieza-portada',
      'fila marcas',
      'cuerpo',
      'tipo',
      'nombre',
      'dato',
      'desc',
      'pie',
      'pie-vivo',
    ]);
  });

  it('draws the short size without text, and no state or picture when there is none', () => {
    const card = buildCard({
      size: 'short',
      kind: ['World'],
      name: 'Alpha',
      factIcon: cardIcon('missing'),
      fact: 'Somewhere',
    }) as unknown as FakeElement;
    expect(card.html()).toContain('class="tarjeta pieza corta"');
    expect(card.html()).not.toContain('class="desc"');
    expect(card.html()).not.toContain('marcas');
    expect(card.html()).not.toContain('pieza-portada');
  });

  it('puts the initials in a picture without an image, and the image in one with it', () => {
    expect((cardCover(null, 'Alpha Beta') as unknown as FakeElement).html()).toContain(
      'class="pieza-portada sin-foto"><b>AB</b>',
    );
    const withImage = cardCover('/a.png', 'Alpha') as unknown as FakeElement;
    expect(withImage.html()).toContain('src="/a.png"');
  });

  it('makes the name a link that carries its metric', () => {
    const link = cardLink('Alpha', '/worlds/alpha/', 'world-card') as unknown as FakeElement;
    expect(link.html()).toBe('<a class="pieza-enlace" href="/worlds/alpha/">Alpha</a>');
    expect(link.dataset.metric).toBe('world-card');
  });
});

describe('the script and the island draw the same skeleton', () => {
  it('with a picture, a state, a text and a foot', () => {
    const island = renderToStaticMarkup(
      createElement(Card, {
        className: 'srv',
        cover: createElement(CardCover, { src: '/a.png', name: 'Alpha' }),
        marks: createElement('span', null, 'on'),
        kind: 'World',
        name: 'Alpha',
        factIcon: createElement('svg'),
        fact: 'Somewhere',
        text: 'About it',
        foot: 'live',
        act: createElement('a', null, 'Go'),
      }),
    );
    const script = buildCard({
      classes: 'srv',
      cover: cardCover('/a.png', 'Alpha'),
      marks: [new FakeElement('span') as unknown as Node],
      kind: ['World'],
      name: 'Alpha',
      factIcon: cardIcon('map-pin'),
      fact: 'Somewhere',
      text: 'About it',
      foot: ['live'],
      act: new FakeElement('a') as unknown as Node,
    }) as unknown as FakeElement;
    expect(skeleton(island)).toEqual(skeleton(script.html()));
  });

  it('the island draws its picture’s initials as the script does', () => {
    const island = renderToStaticMarkup(
      createElement(CardCover, { src: null, name: 'Alpha Beta' }),
    );
    expect(island).toContain('class="pieza-portada sin-foto"');
    expect(island).toContain('AB');
  });

  it('the island marks a photo or square picture with one word, and the wide one with none', () => {
    const draw = (shape: 'wide' | 'photo' | 'square') =>
      renderToStaticMarkup(
        createElement(Card, {
          shape,
          kind: 'k',
          name: 'n',
          factIcon: createElement('i'),
          fact: 'f',
        }),
      );
    expect(draw('wide')).not.toContain('data-cover');
    expect(draw('photo')).toContain('data-cover="photo"');
    expect(draw('square')).toContain('data-cover="square"');
  });

  it('the island draws a short card as the script does', () => {
    const island = renderToStaticMarkup(
      createElement(Card, {
        size: 'short',
        kind: 'k',
        name: 'n',
        factIcon: createElement('i'),
        fact: 'f',
      }),
    );
    expect(island).toContain('class="tarjeta pieza corta"');
  });
});
