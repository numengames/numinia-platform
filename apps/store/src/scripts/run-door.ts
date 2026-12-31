/**
 * A create door marked `data-runs="<organization> …"` shows only to whoever
 * administers one of them. The page stays the same for everyone; the answer
 * comes from the chrome's session and its one read of GET /api/saldo. Signed
 * out nothing is asked and the door stays unseen (`visibility: hidden`, so it
 * is neither focusable nor announced, and the row never jumps).
 */
import { runsOneOf } from '../lib/crear-encuentro';
import { pageSessionClient } from '../lib/island-session';
import { readSaldoOnce, saldoBody } from '../lib/saldo-once';

export function watchRunDoors(): void {
  const doors = [...document.querySelectorAll<HTMLElement>('[data-runs]')];
  if (doors.length === 0) return;
  // An answer that arrives after the session changed again is dropped.
  let turn = 0;
  void pageSessionClient(window).then((client) =>
    client.subscribe(async (session) => {
      const mine = ++turn;
      doors.forEach((door) => delete door.dataset['run']);
      if (session.status !== 'in') return;
      const overview = saldoBody(await readSaldoOnce((input, init) => fetch(input, init)));
      if (mine !== turn) return;
      doors.forEach((door) => {
        door.toggleAttribute(
          'data-run',
          runsOneOf(overview, (door.dataset['runs'] ?? '').split(' ')),
        );
      });
    }),
  );
}
