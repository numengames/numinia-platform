import { describe, expect, it } from 'vitest';
import { jsonOf } from '../json-body';

describe('jsonOf', () => {
  it('gives the JSON of a good answer', async () => {
    expect(await jsonOf(new Response('{"a":1}'))).toEqual({ a: 1 });
  });

  it('reads a refusal to its end and gives null', async () => {
    const refused = new Response('{"error":"no-team"}', { status: 404 });
    expect(await jsonOf(refused)).toBeNull();
    expect(refused.bodyUsed).toBe(true);
  });

  it('gives null for a good answer that is not JSON', async () => {
    expect(await jsonOf(new Response('<html>'))).toBeNull();
  });
});
