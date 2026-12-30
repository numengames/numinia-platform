/**
 * The community's connected AIs inside its members: the panel's own list, with its connect button in
 * sight. Loaded only when somebody opens it, with the words it needs.
 */
import { useState } from 'react';
import type { SupportedLocale } from '@numinia/domain';
import { MUNDOS_UI } from '../../i18n/mundos';
import { PANEL_UI } from '../../i18n/panel';
import { localeHref } from '../../lib/app-nav';
import { AGENTES_UI } from '../../i18n/panel-agentes';
import type { PeopleMessages } from '../../i18n/panel-people';
import type { SaldoMessages } from '../../i18n/saldo';
import { Agentes } from '../panel/PanelAgentes';
import '../mundos/mundo.css';

export function MiembrosIA({
  org,
  community,
  locale,
  ui,
  people,
}: {
  readonly org: string;
  readonly community: string;
  readonly locale: SupportedLocale;
  readonly ui: SaldoMessages;
  readonly people: PeopleMessages;
}) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  return (
    <section aria-label={AGENTES_UI[locale].region} data-members-ai>
      <div ref={setSlot} />
      <Agentes
        org={org}
        locale={locale}
        words={PANEL_UI[locale]}
        ui={ui}
        people={people}
        agentes={AGENTES_UI[locale]}
        world={MUNDOS_UI[locale].page.ai.dialog}
        titleSlot={slot}
        sheets={localeHref(locale, `/communities/${community}/agentes/`)}
      />
    </section>
  );
}
