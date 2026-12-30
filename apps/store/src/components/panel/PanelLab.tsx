/**
 * «Laboratorio» inside the panel: the community's own laboratory, a test copy kept apart
 * from the real community (first cut, 2026-12-15). Nothing is created, started or paid for
 * from here: the screen says honestly that no copy is open yet and offers no action, no
 * AI and no world that is not ready. It reads the same session and till as the other
 * screens, through the shared frame, and draws with the balance's own card.
 */

import type { SupportedLocale } from '@numinia/domain';
import type { PanelMessages } from '../../i18n/panel';
import { runsCommunity } from '../../lib/panel';
import { PanelFrame } from './PanelFrame';
import { PanelGlyph } from './PanelGlyph';

export function PanelLab({
  locale,
  words,
  signIn,
  saldoHref,
}: {
  readonly locale: SupportedLocale;
  readonly words: PanelMessages;
  readonly signIn: string;
  readonly saldoHref: string;
}) {
  const lab = words.labRoom;
  return (
    <PanelFrame locale={locale} face="lab" words={words} signIn={signIn} saldoHref={saldoHref}>
      {(team) =>
        !runsCommunity(team.role) ? (
          // A member does not run the community: said plainly, and nothing of the lab is drawn.
          <section className="saldo-marco" key={team.id} data-panel-lab-denied>
            <p className="saldo-nota" role="status">
              {lab.denied}
            </p>
          </section>
        ) : (
          <section className="saldo-marco" key={team.id} data-panel-lab>
            <p className="saldo-nota" data-panel-lab-state>
              <strong>{lab.state}</strong>
            </p>
            <h2>
              <PanelGlyph name="flask" /> {lab.title}
            </h2>
            <p>{lab.text}</p>
            <p className="saldo-nota">{lab.note}</p>
          </section>
        )
      }
    </PanelFrame>
  );
}
