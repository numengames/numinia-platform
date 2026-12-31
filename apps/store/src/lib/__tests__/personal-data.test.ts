import { expect, it, vi } from 'vitest';
import * as privacy from '../personal-data';

const origin = 'https://test.invalid';
const wallet = `0x${'a'.repeat(40)}`;
const other = `0x${'b'.repeat(40)}`;
const request = (body?: string, site = origin, path = '', type = 'application/json') =>
  new Request(`${origin}/api/personal-data${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { origin: site, 'content-type': type },
    body: body ?? null,
  });
const confirm = JSON.stringify({ confirm: 'DELETE' });
const desk = () => ({
  personalData: vi.fn().mockResolvedValue({ ok: true, wallet, tables: {} }),
  erasureOpen: vi.fn().mockResolvedValue(true),
  requestErasure: vi.fn().mockResolvedValue({ ok: true, status: 'pending' }),
});

it('never accepts a caller-selected target, anonymous session, foreign origin or implicit confirmation', async () => {
  const api = desk();
  for (const req of [
    request(undefined, origin, `?wallet=${other}`),
    request(JSON.stringify({ wallet: other, confirm: 'DELETE' })),
    request(confirm, 'https://foreign.invalid'),
    request('null'),
    request('{}'),
    request('bad'),
    request(confirm, origin, '', 'text/plain'),
  ]) {
    expect((await privacy.personalResponse(req, wallet, api)).ok).toBe(false);
  }
  expect((await privacy.personalResponse(request(), null, api)).status).toBe(401);
  expect((await privacy.personalResponse(request(confirm), null, api)).status).toBe(401);
  expect(api.personalData).not.toHaveBeenCalled();
  expect(api.requestErasure).not.toHaveBeenCalled();
});

it('uses only the session, sets no-store, and never reports completion', async () => {
  const api = desk();
  const response = await privacy.personalResponse(request(), wallet, api);
  expect(await response.json()).toEqual({ ok: true, wallet, tables: {} });
  expect(response.headers.get('cache-control')).toContain('no-store');
  expect(api.personalData).toHaveBeenCalledWith(wallet);
  const receipt = await privacy.personalResponse(request(confirm), wallet, api);
  expect(receipt.status).toBe(202);
  expect(await receipt.json()).toEqual({ ok: true, status: 'pending' });
  expect(api.requestErasure).toHaveBeenCalledWith(wallet);
});

it('fails closed on missing, mismatched, refused or failing service', async () => {
  const api = desk();
  expect((await privacy.personalResponse(request(), wallet, undefined)).status).toBe(503);
  api.personalData
    .mockResolvedValueOnce({ ok: true, wallet: other })
    .mockResolvedValueOnce({ ok: false })
    .mockRejectedValueOnce(new Error('offline'));
  for (let i = 0; i < 3; i++)
    expect((await privacy.personalResponse(request(), wallet, api)).status).toBe(502);
  api.requestErasure
    .mockResolvedValueOnce({ ok: false })
    .mockResolvedValueOnce({ ok: true, status: 'unknown' });
  for (let i = 0; i < 2; i++)
    expect((await privacy.personalResponse(request(confirm), wallet, api)).status).toBe(502);
});

it('keeps the deletion closed, and asks for nothing, while the till has no closure log', async () => {
  const said = async (binding: unknown) =>
    ((await (await privacy.erasureDoor(binding)).json()) as { open: boolean }).open;
  const api = desk();
  expect(await said(api)).toBe(true);
  expect(await said(undefined)).toBe(false);
  // An older till does not know the question.
  const { erasureOpen: _unknown, ...older } = desk();
  api.erasureOpen.mockResolvedValue(false);
  for (const closed of [api, older]) {
    expect(await said(closed)).toBe(false);
    const response = await privacy.personalResponse(request(confirm), wallet, closed);
    expect(response.status).toBe(503);
    expect(closed.requestErasure).not.toHaveBeenCalled();
  }
});
