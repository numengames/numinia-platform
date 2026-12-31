/**
 * The character sheet island (MISSION-008 → MIS-085 D): your character is a
 * FILE you own. D11 (Oracle-signed) adds this-device autosave: edit →
 * localStorage → export/import — the stored copy IS the portable Markdown,
 * one format everywhere. Nothing ever leaves the device. The v0.6.0 rules
 * engine derives what the manual derives and warns where a file disagrees.
 *
 * Layout (Pablo's walkthrough, 2026-10-14: «le hará falta maquetación»): a
 * blank sheet is one door («create your character»), not a wall of «—»; a
 * written one opens with its head — the portrait Resumen keeps in this same
 * record, the name, Prestigio and Prisma — then the identity in three groups
 * and the characteristics as a compact grid of dots.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import pencil from '../../../../../../packages/ui/src/icons/pencil-simple.svg?raw';
import { SHEET_RECORD_KEY, isBlankCitizen } from '../../../lib/citizen-profile';
import {
  emptySheet,
  isBlankSheet,
  sheetFromMarkdown,
  sheetToMarkdown,
  type LapSheet,
} from '../../../lib/lap/sheet';
import { sheetRules } from '../../../lib/lap/rules';
import { rollD6Pool } from '../../../lib/lap/dice';
import type { SheetLabels, SheetLayoutLabels, SheetOptions } from './sheet-props';
import {
  characterCards,
  drawCards,
  LIST_ID,
  sayHead,
  type CharacterData,
  type Entry,
} from './character-cards';
import { SheetActions } from './SheetActions';
import { SheetAptitudes } from './SheetAptitudes';
import { SheetGears } from './SheetGears';
import { SheetIdentity } from './SheetIdentity';
import { SheetProfile } from './SheetProfile';
import { SheetStats } from './SheetStats';

interface Props {
  options: SheetOptions;
  labels: SheetLabels;
  layout: SheetLayoutLabels;
  data: CharacterData;
}

function storedSheet(): LapSheet {
  try {
    const raw = localStorage.getItem(SHEET_RECORD_KEY);
    if (raw && raw.includes('## ')) return sheetFromMarkdown(raw);
  } catch {
    /* private mode: the sheet just starts empty */
  }
  return emptySheet();
}

export function SheetIsland({ options, labels, layout, data }: Props) {
  const [sheet, setSheet] = useState<LapSheet>(storedSheet);
  const [editing, setEditing] = useState(false);
  const [status, setStatus] = useState('');
  const rules = useMemo(() => sheetRules(sheet), [sheet]);
  const blank = isBlankSheet(sheet);
  const words = data.words;
  const [creating, setCreating] = useState(false);
  const [won, setWon] = useState<readonly Entry[]>([]);
  const [avatar, setAvatar] = useState('');
  const [noneWon, setNoneWon] = useState(false);
  // The old loot address lands on the earned filter, with or without a character.
  const [onlyWon] = useState(() => new URLSearchParams(location.search).get('filter') === 'won');
  const stage = editing ? 'edit' : creating ? 'species' : blank && !onlyWon ? 'blank' : 'view';

  // Only what today's APIs answer to this visitor.
  useEffect(() => {
    const read = async (url: string): Promise<unknown> => {
      const answer = await fetch(url, { credentials: 'same-origin' });
      return answer.ok ? answer.json() : null;
    };
    void Promise.all(data.seasons.map((id) => read(`/api/seasons/progress?season=${id}`)))
      .then(async (answers) => {
        const list = answers as ({ signedIn?: boolean; held?: string[] } | null)[];
        const held = new Set(list.flatMap((answer) => answer?.held ?? []));
        setWon(data.rewards.filter((reward) => held.has(reward.id)));
        if (!list.some((answer) => answer?.signedIn)) return;
        const mine = (await read('/api/profile')) as { profile?: { avatar?: string } } | null;
        setAvatar(mine?.profile?.avatar ?? '');
      })
      .catch(() => {
        /* offline: nothing earned is said, the sheet still works */
      });
  }, [data]);

  useEffect(() => {
    document.querySelector('[data-character]')?.setAttribute('data-stage', stage);
  }, [stage]);

  useEffect(() => {
    sayHead(sheet.identity.name.trim() || words.title, blank ? words.blank : words.phrase);
  }, [sheet.identity.name, blank, words]);

  useEffect(() => {
    const list = document.getElementById(LIST_ID);
    const check = (): void => {
      const asked = document.querySelector('input[value="won"]:checked') !== null;
      setNoneWon(asked && won.length === 0);
    };
    list?.addEventListener('list:render', check);
    drawCards(characterCards(sheet, options, labels, data, won));
    check();
    return () => list?.removeEventListener('list:render', check);
  }, [sheet, options, labels, data, won]);

  useEffect(() => {
    document.querySelector('[data-character]')?.toggleAttribute('data-none-won', noneWon);
  }, [noneWon]);

  useEffect(() => {
    try {
      // A record with nothing in it is not kept (Resumen does the same).
      if (blank && isBlankCitizen(sheet.citizen)) localStorage.removeItem(SHEET_RECORD_KEY);
      else localStorage.setItem(SHEET_RECORD_KEY, sheetToMarkdown(sheet));
    } catch {
      /* storage denied: exports still work */
    }
  }, [sheet, blank]);

  const onIdentity = useCallback((key: keyof LapSheet['identity'], value: string) => {
    setSheet((current) => {
      const identity = { ...current.identity, [key]: value };
      // The cascade holds: a new guild resets branch and house; a new branch
      // resets house — a sheet never carries a house from another guild.
      if (key === 'guild') Object.assign(identity, { branch: '', house: '' });
      if (key === 'branch') identity.house = '';
      return { ...current, identity };
    });
  }, []);

  const onNumber = useCallback(
    (group: 'attributes' | 'values' | 'competences', key: string, value: number) => {
      setSheet((current) => {
        const next = { ...current, [group]: { ...current[group], [key]: value } };
        // Aliento del Velo = Percepción (manual 6517): keep the file truthful.
        if (group === 'attributes')
          next.values = { ...next.values, veilBreath: next.attributes.perception };
        return next;
      });
    },
    [],
  );

  const onAptitude = useCallback((index: 0 | 1, patch: Partial<LapSheet['aptitudes'][0]>) => {
    setSheet((current) => {
      const aptitudes: LapSheet['aptitudes'] = [
        { ...current.aptitudes[0] },
        { ...current.aptitudes[1] },
      ];
      Object.assign(aptitudes[index], patch);
      return { ...current, aptitudes };
    });
  }, []);

  const onRoll = useCallback(
    (label: string, pool: number) => {
      const { rolls, total } = rollD6Pool(pool);
      setStatus(`${label} · ${pool}d6 → ${rolls.join(' ')} · ${labels.total} ${total}`);
    },
    [labels.total],
  );

  const onExport = useCallback(() => {
    const blob = new Blob([sheetToMarkdown(sheet)], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'numinia-character-sheet.md';
    anchor.click();
    URL.revokeObjectURL(url);
  }, [sheet]);

  const onImport = useCallback(
    (file: File | undefined) => {
      if (!file) return;
      void file.text().then((text) => {
        if (!text.includes('## ')) {
          setStatus(labels.importError);
          return;
        }
        // A file without a card keeps the portrait and profile Resumen holds.
        setSheet((current) => {
          const imported = sheetFromMarkdown(text);
          return isBlankCitizen(imported.citizen)
            ? { ...imported, citizen: current.citizen }
            : imported;
        });
        setStatus('');
      });
    },
    [labels.importError],
  );

  // Wiping the sheet wipes the game, not the face: the portrait and the
  // profile are Resumen's, and stay (they are removed there).
  const onWipe = useCallback(() => {
    setSheet((current) => ({ ...emptySheet(), citizen: current.citizen }));
    setEditing(false);
    setStatus('');
  }, []);

  const statusLine = status && (
    <p className="resultado mono" role="status">
      {status}
    </p>
  );

  const attributeRows = (
    [
      'strength',
      'movement',
      'size',
      'constitution',
      'intelligence',
      'wisdom',
      'perception',
      'charisma',
    ] as const
  ).map((key) => ({
    key,
    label: labels.fields[key] ?? key,
    value: sheet.attributes[key],
    chip: rules.position?.bonusAttribute === key ? labels.positionBonus : undefined,
  }));
  const competenceRows = options.competences.map((option) => ({
    key: option.id,
    label: option.label,
    value: sheet.competences[option.id] ?? 0,
    disabled: !rules.enabled.has(option.id as never),
  }));
  const strayPoints = rules.disabledWithPoints
    .map((id) => options.competences.find((option) => option.id === id)?.label ?? id)
    .join(' · ');
  const name = sheet.identity.name.trim();
  const photo = sheet.citizen.photo;

  const picked = avatar ? data.faces[avatar] : undefined;
  const face = photo || picked?.face;
  const slot = document.querySelector('[data-character-actions]');
  const actions = (
    <SheetActions
      labels={labels}
      editing={editing}
      dirty={!blank}
      noEdit={!editing}
      onToggleEdit={() => setEditing((value) => !value)}
      onExport={onExport}
      onImport={onImport}
      onWipe={onWipe}
    />
  );
  const sections = (
    <>
      <SheetIdentity
        sheet={sheet}
        options={options}
        labels={labels}
        layout={layout}
        editing={editing}
        onIdentity={onIdentity}
      />
      <SheetGears
        title={labels.attributes}
        rows={attributeRows}
        budget={{
          spent: rules.attributes.spent,
          pool: rules.attributes.pool,
          hint: labels.attributeBounds,
        }}
        disabledTitle=""
        labels={labels}
        editing={editing}
        group="attributes"
        onNumber={onNumber}
        onRoll={onRoll}
      />
      <SheetAptitudes
        sheet={sheet}
        position={rules.position}
        labels={labels}
        editing={editing}
        onAptitude={onAptitude}
      />
      <SheetGears
        title={labels.competences}
        rows={competenceRows}
        budget={{
          spent: rules.competences.spent,
          pool: rules.competences.pool,
          hint: labels.competenceHint,
        }}
        warning={strayPoints ? `${labels.strayPoints} ${strayPoints}` : undefined}
        disabledTitle={labels.disabledCompetence}
        labels={labels}
        editing={editing}
        group="competences"
        onNumber={onNumber}
        onRoll={onRoll}
      />
      <SheetStats
        sheet={sheet}
        rules={rules}
        labels={labels}
        editing={editing}
        onNumber={onNumber}
      />
      <SheetProfile
        sheet={sheet}
        labels={labels}
        editing={editing}
        onText={(key, value) =>
          setSheet((current) => ({ ...current, text: { ...current.text, [key]: value } }))
        }
        onNotes={(value) => setSheet((current) => ({ ...current, notes: value }))}
      />
    </>
  );

  if (stage === 'blank')
    return (
      <div data-lap-sheet className="personaje-ninguno">
        <button
          type="button"
          className="btn btn-primario"
          onClick={() => setCreating(true)}
          data-metric="lap-sheet-edit"
        >
          {words.create}
        </button>
        <label className="btn btn-fantasma traer">
          {words.load}
          <input
            type="file"
            accept=".md,text/markdown"
            className="sr-solo"
            data-metric="lap-sheet-import"
            onChange={(event) => {
              onImport(event.target.files?.[0]);
              event.target.value = '';
            }}
          />
        </label>
        <a
          className="btn btn-fantasma"
          href={data.blankSheetHref}
          data-metric="character-blank-sheet"
        >
          {words.blankSheet}
        </a>
        {statusLine}
      </div>
    );

  if (stage === 'species')
    return (
      <div data-lap-sheet>
        <button
          type="button"
          className="btn btn-fantasma"
          onClick={() => setCreating(false)}
          data-metric="character-species-back"
        >
          ‹ {words.back}
        </button>
        <fieldset className="especies">
          <legend>{words.speciesAsk}</legend>
          {data.species.map((kind) => (
            <label key={kind.id}>
              <input
                type="radio"
                name="species"
                checked={sheet.identity.species === kind.id}
                onChange={() => onIdentity('species', kind.id)}
                data-metric="character-species"
              />
              <strong>{kind.name}</strong>
              <p>{kind.about}</p>
              <em>{sheet.identity.species === kind.id ? words.chosen : words.choose}</em>
            </label>
          ))}
        </fieldset>
        <div className="acciones">
          <button
            type="button"
            className="btn btn-primario"
            onClick={() => {
              setCreating(false);
              setEditing(true);
            }}
            data-metric="character-species-next"
          >
            {words.next}
          </button>
          <button
            type="button"
            className="btn btn-fantasma"
            onClick={() => {
              const at = Math.floor(Math.random() * data.species.length);
              onIdentity('species', data.species[at]?.id ?? '');
            }}
            data-metric="character-species-random"
          >
            {words.random}
          </button>
        </div>
      </div>
    );

  if (stage === 'edit')
    return (
      <div data-lap-sheet>
        {actions}
        {statusLine}
        <p className="nota">{labels.fileNote}</p>
        {sections}
      </div>
    );

  return (
    <div data-lap-sheet>
      {slot &&
        createPortal(
          <>
            <button
              type="button"
              className="btn btn-fantasma lapiz"
              aria-label={words.edit}
              title={words.edit}
              onClick={() => setEditing(true)}
              data-metric="lap-sheet-edit"
            >
              <span aria-hidden="true" dangerouslySetInnerHTML={{ __html: pencil }} />
            </button>
            <button
              type="button"
              className="btn btn-fantasma"
              onClick={() => onRoll(words.roll, 1)}
              data-metric="character-roll"
            >
              {words.roll}
            </button>
          </>,
          slot,
        )}
      {noneWon && (
        <div className="nada-ganado">
          <p>{words.noWon}</p>
          <a
            className="btn btn-fantasma"
            href={data.adventuresHref}
            data-metric="character-adventures"
          >
            {words.seeAdventures}
          </a>
        </div>
      )}
      {face && (
        <p className="retrato">
          <img src={face} alt={words.portrait} width={88} height={88} />
          {picked && (
            <a className="btn btn-fantasma" href={picked.href} data-metric="character-avatar-3d">
              {words.see3d}
            </a>
          )}
        </p>
      )}
      {statusLine}
      {!blank && actions}
      {/* Paper keeps the whole sheet. */}
      <div className="solo-papel">
        <h2>{name || layout.unnamed}</h2>
        {sections}
      </div>
    </div>
  );
}
