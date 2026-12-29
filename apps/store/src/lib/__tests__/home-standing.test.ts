/**
 * Who is of a community now: the accounts say it, never the home's data file. Each
 * case here is a leak or a lock-out the pages had while the file was asked.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AccountDesk, Asker, DeskAccount } from '../accounts';
import { communityAccountId } from '../communities';

const ALEX = `0x${'ab'.repeat(20)}`;
const HOME = { id: 'zz-home', team: 'acc_t_card' };

// A home whose file still names Alex, whatever the accounts say.
vi.mock('../house-data', async (original) => {
  const house = { equipo: { team: { id: 'acc_t_file', members: [{ wallet: ALEX }] } } };
  return {
    ...(await original<typeof import('../house-data')>()),
    HOUSE_ACCOUNTS: { acc_t_file: 'zz-home', acc_t_other: 'zz-other' },
    houseOf: (id: string) =>
      id !== 'zz-home'
        ? null
        : {
            ...house,
            meta: {},
            valores: [{ n: 'PRIVATE value', d: '-' }],
            principios: [],
            panteon: [],
            compras: [],
            mascotas: [],
            inventario: [],
            misiones: [{ id: 'm', t: 'PRIVATE mission', est: 'todo' }],
            decisiones: [{ id: 'd', t: 'PRIVATE decision', estado: 'activa', fecha: '2026-12-01' }],
            lecturas: { libro: { titulo: 'PRIVATE book', entrada: '', html: '<p>x</p>' } },
            documentos: {
              guia: { t: 'PRIVATE guide', titulo: '', que: '', entrada: '', html: '' },
            },
            papeles: [{ id: 'p', tipo: 'factura', t: 'PRIVATE paper', objeto: '' }],
            calendario: {
              cumpleanos: [],
              encuentros: [{ fecha: '2026-12-29', titulo: 'PRIVATE dinner' }],
            },
          },
  };
});

const { homeStanding, mayEnterHome, OUTSIDE } = await import('../home-standing');
const { houseDates } = await import('../../components/encuentros/house-dates');

const account = (id: string, extra: Partial<DeskAccount> = {}): DeskAccount => ({
  id,
  kind: 'team',
  name: id,
  role: 'member',
  balanceCents: 0,
  ...extra,
});
const deskOf = (...accounts: DeskAccount[]) => {
  const overview = vi.fn<AccountDesk['overview']>(async () => ({ accounts }));
  return { overview };
};
const alex: Asker = { wallet: ALEX, house: false };

beforeEach(() => vi.clearAllMocks());

describe('who is of a community now', () => {
  it('whoever left is a stranger though the home file still names them', async () => {
    expect(await homeStanding(deskOf(account('acc_t_other')), ALEX, HOME)).toEqual(OUTSIDE);
    expect(await mayEnterHome(deskOf(), alex, HOME)).toBe(false);
  });

  it('whoever has just come in is of it, by any of its accounts', async () => {
    const derived = await communityAccountId('zz-home');
    for (const id of ['acc_t_card', 'acc_t_file', derived]) {
      const desk = deskOf(account('acc_p_me', { kind: 'personal', role: 'owner' }), account(id));
      expect(await homeStanding(desk, ALEX.toUpperCase(), HOME)).toEqual({
        member: true,
        manages: false,
      });
      expect(desk.overview).toHaveBeenCalledWith(ALEX);
    }
    const desk = deskOf(account(derived));
    expect(await mayEnterHome(desk, alex, { id: 'zz-home', team: undefined })).toBe(true);
  });

  it('an owner and an administrator manage it', async () => {
    for (const role of ['owner', 'admin'] as const) {
      const desk = deskOf(account('acc_t_card', { role }));
      expect((await homeStanding(desk, ALEX, HOME)).manages).toBe(true);
    }
  });

  it('negative: an Oracle looking in is not a member, but passes the door of its things', async () => {
    const desk = deskOf(account('acc_t_card', { role: 'admin', as: 'house' }));
    expect(await homeStanding(desk, ALEX, HOME)).toEqual(OUTSIDE);
    expect(await mayEnterHome(desk, { wallet: ALEX, house: true }, HOME)).toBe(true);
  });

  it('negative: when it cannot be known, nobody is', async () => {
    const refusing = { overview: async () => ({ ok: false as const, problems: ['no'] }) };
    const failing = {
      overview: async () => {
        throw new Error('down');
      },
    };
    for (const desk of [null, refusing, failing]) {
      expect(await homeStanding(desk, ALEX, HOME)).toEqual(OUTSIDE);
      expect(await mayEnterHome(desk, alex, HOME)).toBe(false);
    }
    expect(await homeStanding(deskOf(account('acc_t_card')), null, HOME)).toEqual(OUTSIDE);
    expect(await mayEnterHome(deskOf(account('acc_t_card')), null, HOME)).toBe(false);
  });
});

describe('what a stranger gets of a home', () => {
  it('its days are only for its people', () => {
    const now = new Date('2026-12-24T12:00:00Z');
    expect(houseDates('zz-home', false, 'es', now)).toEqual([]);
    expect(houseDates('zz-home', true, 'es', now)).toHaveLength(1);
  });
});
