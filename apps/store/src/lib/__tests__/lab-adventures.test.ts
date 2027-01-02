import { describe, expect, it, vi } from 'vitest';
import { readQaCatalog, shapeQaCatalog } from '../lab-adventures';

const QA = 'http://127.0.0.1:8880/';
const item = { id: 'a', titulo: 'Sample', descripcion: 'Text', pasos: 2 };
const answer = (body: unknown, ok = true) =>
  vi.fn(async () => ({ ok, json: async () => body })) as unknown as typeof fetch;

describe('QA world adventures', () => {
  it('lists the adventures of a running world on port 8880', () => {
    expect(
      shapeQaCatalog({
        direccion: 'http://localhost:8880/x',
        vivo: true,
        aventuras: [item, { id: 'b' }, null, { id: 'c', titulo: 'Bare', pasos: -1 }],
      }),
    ).toEqual({
      state: 'ready',
      door: 'http://localhost:8880/',
      adventures: [
        { id: 'a', title: 'Sample', description: 'Text', steps: 2 },
        { id: 'c', title: 'Bare', description: null, steps: 0 },
      ],
    });
  });

  it('refuses any other world', () => {
    for (const direccion of ['http://127.0.0.1:8871/', 'https://evil.test:8880/', 'nope', 7]) {
      expect(shapeQaCatalog({ direccion, vivo: true, aventuras: [item] }).state).toBe(
        'unavailable',
      );
    }
    expect(shapeQaCatalog([]).state).toBe('unavailable');
  });

  it('says a stopped world and a broken list apart', () => {
    expect(shapeQaCatalog({ direccion: QA, vivo: false }).state).toBe('stopped');
    expect(shapeQaCatalog({ direccion: QA, vivo: true }).state).toBe('unavailable');
  });

  it('asks the laboratory and survives its silence', async () => {
    const fetchImpl = answer({ direccion: QA, vivo: true, aventuras: [] });
    expect((await readQaCatalog('http://lab.test', 'es', fetchImpl)).state).toBe('ready');
    expect(fetchImpl).toHaveBeenCalledWith(
      'http://lab.test/qa/api/aventuras?lang=es',
      expect.anything(),
    );
    expect((await readQaCatalog('http://lab.test', 'ja', answer({}, false))).state).toBe(
      'unavailable',
    );
    const broken = vi.fn(async () => Promise.reject(new Error('down'))) as unknown as typeof fetch;
    expect((await readQaCatalog('http://lab.test', 'en', broken)).state).toBe('unavailable');
  });
});
