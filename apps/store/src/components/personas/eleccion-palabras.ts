/** What the browser's side of a record page is told: whom an act is about, and how to say what happened. */
import type { SupportedLocale } from '@numinia/domain';
import { AGENTES_UI, type AgentesMessages } from '../../i18n/panel-agentes';
import { SHEET_UI } from '../../i18n/persona-agente';
import { SALDO_UI, type SaldoMessages } from '../../i18n/saldo';

export interface ActWords {
  readonly holds: string;
  readonly give: string;
  readonly gives: string;
  readonly takes: string;
  readonly sign: string;
  readonly failed: string;
  readonly tillFailed: string;
  readonly noWallet: string;
  readonly otherWallet: string;
  readonly declined: string;
  readonly problems: SaldoMessages['problems'];
  readonly agents: AgentesMessages['failures'];
}

/** A member of an organization, one of its connected agents, or a citizen of the census. */
export type ActTarget =
  | {
      readonly kind: 'member';
      readonly org: string;
      readonly wallet: string;
      readonly you: string;
    }
  | { readonly kind: 'agent'; readonly org: string; readonly agent: string }
  | { readonly kind: 'rank'; readonly wallet: string };

/** `data-record-act` on an element: what a press, or its confirmation, does and where it leads. */
export interface RecordAct {
  readonly target: ActTarget;
  readonly words: ActWords;
  readonly locale: SupportedLocale;
  /** An agent's switch. */
  readonly enabled?: boolean;
  /** Where to go once done; the record again without it. */
  readonly next?: string;
}

export function actWords(locale: SupportedLocale): ActWords {
  const { holds, give, gives, takes, sign, failed } = SHEET_UI[locale];
  const { problems, failed: tillFailed, panel } = SALDO_UI[locale];
  const { noWallet, otherWallet, declined } = panel;
  const agents = AGENTES_UI[locale].failures;
  return {
    ...{ holds, give, gives, takes, sign, failed, tillFailed },
    ...{ noWallet, otherWallet, declined, problems, agents },
  };
}
