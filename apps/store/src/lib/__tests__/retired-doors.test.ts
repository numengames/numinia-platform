/** The doors of the screens folded into another: temporary, never remembered, always under the reader's language. */

import { describe, expect, it } from 'vitest';
import { goTo, keepQuery, panelDoor, roomDoor } from '../retired-doors';

const to = (response: Response | null): string | null => response?.headers.get('location') ?? null;

describe('the doors of the folded screens', () => {
  it('send away for now, and no shared copy keeps the answer', () => {
    const out = goTo('/es/calendar/');
    expect(out.status).toBe(302);
    expect(to(out)).toBe('/es/calendar/');
    expect(out.headers.get('cache-control')).toBe('private, no-store');
  });

  it('a room of a community opens in the screen that took it in', () => {
    expect(to(roomDoor('en', 'example-community', 'miembros/?filter=agent'))).toBe(
      '/communities/example-community/miembros/?filter=agent',
    );
    expect(to(roomDoor('ja', 'example-community', 'bazar/'))).toBe(
      '/ja/communities/example-community/bazar/',
    );
  });

  it('an id out of shape stays inside the path of the communities', () => {
    expect(to(roomDoor('es', '../x?y', ''))).toBe('/es/communities/..%2Fx%3Fy/');
    expect(to(roomDoor('es', undefined, ''))).toBe('/es/communities//');
  });

  it('a page of the panel goes to its community, to the list, or answers itself', () => {
    expect(to(panelDoor('es', 'acc_t_1', 'example-community', 'encuentros/', '/calendar/'))).toBe(
      '/es/communities/example-community/encuentros/',
    );
    expect(to(panelDoor('ko', null, null, 'encuentros/', '/calendar/?tuyas=1'))).toBe(
      '/ko/calendar/?tuyas=1',
    );
    // An organization whose community has no public page: the panel's own page still answers.
    expect(panelDoor('es', 'acc_t_1', null, 'encuentros/', '/calendar/')).toBeNull();
  });
});

const after = (href: string, search: string) =>
  keepQuery(goTo(href), search).headers.get('location');

describe('the query of a retired address', () => {
  it('goes along, ahead of the anchor', () => {
    expect(after('/es/calendar/', '?q=zz9')).toBe('/es/calendar/?q=zz9');
    expect(after('/back/#returned', '?q=1')).toBe('/back/?q=1#returned');
  });
  it('never overwrites what the destination says', () => {
    expect(after('/x/?filter=doc', '?filter=otro&q=1')).toBe('/x/?filter=doc&q=1');
    expect(after('/x/?filter=doc', '?filter=otro')).toBe('/x/?filter=doc');
  });
  it('cannot lead anywhere else', () => {
    expect(after('/x/', '?to=https://evil.example')).toMatch(/^\/x\/\?to=/);
    expect(after('//evil.example/', '?q=1')).toBe('//evil.example/');
  });
  it('leaves no mark, and touches no answer that is not a door’s', () => {
    expect(keepQuery(goTo('/x/'), '').headers.get('x-numinia-door')).toBeNull();
    const other = new Response(null, { status: 302, headers: { location: '/y/' } });
    expect(keepQuery(other, '?q=1').headers.get('location')).toBe('/y/');
  });
});
