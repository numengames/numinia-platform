import { expect, vi } from 'vitest';
import type { AccountDesk, DeskCommunityCardInput } from '../accounts';

/** Exercise the reader's independent owner check against a stale published row. */
export async function staleCommunityCard(
  desk: AccountDesk,
  editor: string,
  input: DeskCommunityCardInput,
) {
  expect(input.published).toBe(true);
  expect(await desk.putCommunityCard(editor, true, input)).toEqual({
    ok: false,
    problems: ['owner'],
  });
  const stale = { ...input, editedBy: editor, editedAt: '2026-01-01T00:00:00.000Z' };
  const list = desk.communityCards.bind(desk);
  const stored = await list(true);
  if (!stored.ok) throw new Error(stored.problems.join());
  expect(stored.cards.some((row) => row.communityId === input.communityId)).toBe(false);
  return vi.spyOn(desk, 'communityCards').mockImplementation(async (house) => {
    const result = await list(house);
    if (!result.ok) return result;
    return { ok: true, cards: [...result.cards, stale] };
  });
}
