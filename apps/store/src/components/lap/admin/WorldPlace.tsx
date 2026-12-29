/**
 * «Asignar a una organización» (cut 4): the house puts a world — or, from the
 * rows it chose, several at once — in exactly one organization. The dialog
 * reads the organizations the way the Census list's dialog does (one source,
 * org-teams.ts) and asks the house's endpoint to place them (lib/mundos.ts).
 * The server decides: only an Oracle's session places a world, and the
 * organization that pays for a world is the one that administers it.
 */

import { useEffect, useState } from 'react';
import type { PlacementMessages } from '../../../i18n/mundos';
import { fill, type Citizen } from '../../../lib/accounts';
import { counted, placeWorlds } from '../../../lib/mundos';
import { personLines, suggestCitizens } from '../../../lib/census-list';
import { accountOf } from '../../../lib/org-choices';
import { LunaEspera } from '../../chrome/LunaEspera';
import { OrgOptions } from './OrgOptions';
import { readTeams, type Teams } from './org-teams';
import { Modal } from './WorldDialogs';
// Typing settles as long as in «Add member».
import { PAUSE_MS } from '../../panel/WalletSuggest';

/** The worlds to place: their ids, and what to call them in the dialog. */
export interface PlaceAsk {
  readonly worlds: readonly { readonly id: string; readonly title: string }[];
}

export function PlaceDialog({
  ask,
  words,
  onClose,
  onPlaced,
}: {
  /** The worlds to place; null keeps the dialog closed. */
  readonly ask: PlaceAsk | null;
  readonly words: PlacementMessages;
  readonly onClose: () => void;
  /** Placed: the room reads the placements again and says what happened. */
  readonly onPlaced: (message: string) => void;
}) {
  const [teams, setTeams] = useState<Teams>({ at: 'loading' });
  const [chosen, setChosen] = useState('');
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // The owner may be a person instead: searched as «Add member» searches them.
  const [toPerson, setToPerson] = useState(false);
  const [typed, setTyped] = useState('');
  const [found, setFound] = useState<readonly Citizen[] | null>(null);
  const [person, setPerson] = useState<Citizen | null>(null);

  useEffect(() => {
    if (!toPerson || person !== null) return undefined;
    let live = true;
    const wait = setTimeout(() => {
      // The dialog only opens for the house.
      void suggestCitizens(true, typed, fetch).then((people) => {
        if (live) setFound(typed.trim().length < 2 ? null : people);
      });
    }, PAUSE_MS);
    return () => {
      live = false;
      clearTimeout(wait);
    };
  }, [toPerson, typed, person]);

  // Each opening reads the organizations again: one may have been created since.
  useEffect(() => {
    if (ask === null) return undefined;
    let live = true;
    setTeams({ at: 'loading' });
    setProblem(null);
    setToPerson(false);
    setPerson(null);
    setTyped('');
    void readTeams().then((read) => {
      if (live) setTeams(read);
    });
    return () => {
      live = false;
    };
  }, [ask]);

  const list = teams.at === 'ready' ? teams.choices : [];
  // The organization picked, or the first of the list until one is.
  const choice = list.find((team) => team.key === chosen) ?? list[0] ?? null;
  const count = ask?.worlds.length ?? 0;
  const title = toPerson
    ? fill(words.titlePerson, {
        w: count === 1 ? (ask?.worlds[0]?.title ?? '') : String(count),
      })
    : count === 1
      ? fill(words.titleOne, { w: ask?.worlds[0]?.title ?? '' })
      : fill(words.titleMany, { n: count });

  const save = async (): Promise<void> => {
    if (ask === null || (toPerson ? person === null : choice === null)) return;
    setSaving(true);
    setProblem(null);
    // A community the house has not used yet gets its account now, then the worlds go there.
    // A person is named by their wallet; the till opens their personal account.
    const account =
      toPerson && person !== null
        ? { ok: true as const, accountId: person.wallet.toLowerCase() }
        : await accountOf(fetch, choice!);
    const result = account.ok
      ? await placeWorlds(
          fetch,
          ask.worlds.map((world) => world.id),
          account.accountId,
        )
      : account;
    setSaving(false);
    if (!result.ok) {
      setProblem(
        result.why === 'forbidden'
          ? words.forbidden
          : result.why === 'unknown-org'
            ? words.unknownOrg
            : words.failed,
      );
      return;
    }
    onPlaced(
      fill(counted(words.placed, result.placed), {
        n: result.placed,
        org: toPerson && person !== null ? personLines(person).title : choice!.label,
      }),
    );
  };

  return (
    <Modal open={ask !== null} label={title} onClose={onClose} dismissable={!saving}>
      <header className="cabeza-dialogo">
        <h2>{title}</h2>
      </header>
      <div className="contenido" data-request="PlaceWorlds">
        <div className="campo" role="group" aria-label={words.toLabel}>
          <span>{words.toLabel}</span>
          <div className="mundo-dueno">
            {[false, true].map((value) => (
              <button
                key={String(value)}
                type="button"
                className={toPerson === value ? 'btn btn-fantasma' : 'btn btn-silencioso'}
                aria-pressed={toPerson === value}
                onClick={() => setToPerson(value)}
                disabled={saving}
                data-metric={value ? 'worlds-assign-person' : 'worlds-assign-community'}
              >
                {value ? words.toPerson : words.toCommunity}
              </button>
            ))}
          </div>
        </div>
        {toPerson && (
          <div className="campo" data-assign-person>
            <label htmlFor="mundos-persona">{words.personSearch}</label>
            <input
              id="mundos-persona"
              type="search"
              value={person === null ? typed : personLines(person).title}
              onChange={(event) => {
                setPerson(null);
                setTyped(event.target.value);
              }}
              autoComplete="off"
              spellCheck={false}
              data-metric="worlds-assign-person-search"
            />
            {person === null && found !== null && found.length === 0 && (
              <p className="nota">{words.personNone}</p>
            )}
            {person === null &&
              found?.map((one) => (
                <button
                  key={one.wallet}
                  type="button"
                  className="btn btn-silencioso"
                  onClick={() => setPerson(one)}
                  data-metric="worlds-assign-person-pick"
                >
                  {[personLines(one).title, personLines(one).sub].filter(Boolean).join(' · ')}
                </button>
              ))}
          </div>
        )}
        {toPerson && <p className="nota">{words.personNote}</p>}
        {!toPerson && teams.at === 'loading' && (
          <p className="estado">
            <LunaEspera /> {words.loading}
          </p>
        )}
        {!toPerson && teams.at === 'failed' && (
          <p className="estado fallo" role="alert">
            {words.failed}
          </p>
        )}
        {!toPerson && teams.at === 'ready' && list.length === 0 && (
          <p className="estado">{words.noOrgs}</p>
        )}
        {!toPerson && list.length > 0 && (
          <div className="campo">
            <label htmlFor="mundos-org">{words.orgLabel}</label>
            <select
              id="mundos-org"
              value={choice?.key ?? ''}
              onChange={(event) => setChosen(event.target.value)}
              data-metric="worlds-assign-org"
            >
              <OrgOptions list={list} words={words} />
            </select>
          </div>
        )}
        {!toPerson && choice !== null && choice.community !== null && choice.accountId === null && (
          <p className="nota" data-opens-home>
            {words.opensHome}
          </p>
        )}
        {!toPerson && <p className="nota">{words.moves}</p>}
        {problem !== null && (
          <p className="estado fallo" role="alert" data-place-problem>
            {problem}
          </p>
        )}
        <div className="pie">
          <button
            type="button"
            className="btn btn-silencioso"
            onClick={onClose}
            disabled={saving}
            data-metric="worlds-assign-cancel"
          >
            {words.cancel}
          </button>
          <button
            type="button"
            className="btn btn-primario"
            onClick={() => void save()}
            disabled={saving || (toPerson ? person === null : choice === null)}
            data-espera={saving ? '' : undefined}
            data-metric="worlds-assign-save"
          >
            {words.save}
          </button>
        </div>
      </div>
    </Modal>
  );
}
