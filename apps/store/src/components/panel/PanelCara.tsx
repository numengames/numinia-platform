/**
 * «La portada de la comunidad» (Ajustes › General, 2026-12-04): whoever runs
 * a community writes here what its cover says — its name, its cities, what it
 * does, its kind, its summary, its links — and uploads its logo, with a small
 * preview of how the sphere will look. It is drawn only for someone who may
 * (the server says so: GET /api/community-face answers `may`); for everybody
 * else it is not there, and the till judges every save again. The same fields,
 * in the same order, can be edited on the cover itself
 * (components/communities/face-edit-client.ts); their list, their limits and
 * what a save sends are one definition (lib/community-face-fields.ts).
 */

import { useEffect, useId, useRef, useState, type ChangeEvent } from 'react';
import type { SupportedLocale } from '@numinia/domain';
import type { CommunityFaceWords } from '../../i18n/community-face';
import { fill } from '../../lib/accounts';
import {
  PLACE_IDS,
  PLACES,
  monogram,
  pick as localized,
  placeShort,
  type PlaceId,
} from '../../lib/communities';
import {
  FACE_FIELDS,
  FACE_LANGS,
  LINK_START,
  changed,
  draftOf,
  oneLine,
  problemWords,
  problemsOf,
  saveOf,
  shownLogo as logoShown,
  type FaceDraft,
  type FaceFieldSpec,
  type FaceProblems,
  type Lang,
} from '../../lib/community-face-fields';
import {
  loadFace,
  refreshCards,
  refusalOf,
  saveFace,
  uploadLogo,
  type FaceView,
} from '../../lib/community-face-client';
import { COMMUNITY_LIMITS } from '../../lib/community-limits';
import { CharCounter } from '../CharCounter';
import { renameMenu } from '../communities/menu-name';
import '../face-form.css';
import { PanelGlyph } from './PanelGlyph';

type Status =
  'idle' | 'saving' | 'saved' | 'failed' | 'refused' | 'owner' | 'type' | 'size' | 'logo';

type Pairs = 'does' | 'kind' | 'summary';

/** One text of a pair, one language: its label with the counter at the right, its box, what is wrong with it. */
function Text({
  field,
  label,
  lang,
  value,
  problem,
  onChange,
}: {
  readonly field: FaceFieldSpec;
  readonly label: string;
  readonly lang: Lang | null;
  readonly value: string;
  readonly problem: string | undefined;
  readonly onChange: (value: string) => void;
}) {
  const id = useId();
  const sentence = field.id === 'does';
  const common = {
    id,
    lang: lang ?? undefined,
    value,
    maxLength: field.max,
    required: field.required,
    'aria-invalid': problem !== undefined,
    'aria-describedby': problem === undefined ? undefined : `${id}-p`,
  };
  return (
    <div className="gente-campo cara-campo">
      <label htmlFor={id} className="cara-etiqueta">
        <span>{label}</span>
        <CharCounter length={value.length} max={field.max} />
      </label>
      {field.rows > 1 ? (
        <textarea
          {...common}
          rows={field.rows}
          data-face-control={lang === null ? field.id : `${field.id}-${lang}`}
          // A sentence is one line: Enter does nothing, a paste folds to spaces.
          onKeyDown={(event) => {
            if (sentence && event.key === 'Enter') event.preventDefault();
          }}
          onChange={(event) =>
            onChange(sentence ? oneLine(event.target.value) : event.target.value)
          }
        />
      ) : (
        <input
          {...common}
          autoComplete="off"
          data-face-control={lang === null ? field.id : `${field.id}-${lang}`}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
      {problem !== undefined && (
        <p className="cara-error" id={`${id}-p`}>
          {problem}
        </p>
      )}
    </div>
  );
}

export function PanelCara({
  community,
  ui,
  locale,
}: {
  readonly community: string;
  readonly ui: CommunityFaceWords;
  readonly locale: SupportedLocale;
}) {
  const [face, setFace] = useState<FaceView | null>(null);
  const [draft, setDraft] = useState<FaceDraft | null>(null);
  /** Where the logo just picked is served from (a preview before it is saved). */
  const [picked, setPicked] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>('idle');
  const picker = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let alive = true;
    void loadFace(fetch, community).then((loaded) => {
      if (!alive || loaded === null) return;
      setFace(loaded);
      setDraft(draftOf(loaded));
    });
    return () => {
      alive = false;
    };
  }, [community]);

  // The menu's heading says the name the till has, as it is read and as it is saved.
  useEffect(() => {
    if (face !== null) renameMenu(community, face.name);
  }, [community, face]);

  // Someone who may not edit never sees it: nothing is drawn.
  if (face === null || draft === null) return null;

  const set = (change: Partial<FaceDraft>): void => {
    setDraft({ ...draft, ...change });
    setStatus('idle');
  };
  const dirty = changed(face, draft);
  // What is wrong shows once something was touched, next to the field it is about.
  const problems: FaceProblems = dirty ? problemsOf(draft) : {};
  const complete = Object.keys(problemsOf(draft)).length === 0;
  const busy = status === 'saving';
  const say = (key: string): string | undefined => {
    const problem = problems[key];
    return problem === undefined ? undefined : problemWords(ui, problem);
  };

  const pick = async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file === undefined) return;
    setStatus('saving');
    const up = await uploadLogo(fetch, community, file);
    if (up.ok) {
      setDraft({ ...draft, logoKey: up.key });
      setPicked(up.src);
      setStatus('idle');
    } else {
      setStatus(up.why === 'type' ? 'type' : up.why === 'size' ? 'size' : 'logo');
    }
  };

  const save = async (): Promise<void> => {
    setStatus('saving');
    const saved = await saveFace(fetch, saveOf(face, draft));
    if (!saved.ok) {
      setStatus(refusalOf(saved.problem));
      return;
    }
    setFace(saved.face);
    setDraft(draftOf(saved.face));
    setPicked(null);
    setStatus('saved');
    void refreshCards(fetch);
  };

  const lang: Lang = locale === 'es' ? 'es' : 'en';
  const shownLogo = logoShown(face, draft.logoKey, picked);
  const spoken = draft.does[lang];
  const shownName = draft.name.trim() === '' ? face.name : draft.name.trim();
  const togglePlace = (id: string): void =>
    set({
      places: draft.places.includes(id)
        ? draft.places.filter((own) => own !== id)
        : [...draft.places, id],
    });
  const message: Readonly<Record<Status, string>> = {
    idle: '',
    saving: ui.saving,
    saved: ui.saved,
    failed: ui.failed,
    refused: ui.refused,
    owner: ui.needsOwner,
    type: ui.logoType,
    size: ui.logoSize,
    logo: ui.logoFailed,
  };
  const labelOf: Readonly<Record<Pairs | 'name', string>> = {
    name: ui.name,
    does: ui.does,
    kind: ui.kind,
    summary: ui.summary,
  };
  const langName: Readonly<Record<Lang, string>> = { es: ui.spanish, en: ui.english };
  const setPair = (field: Pairs, at: Lang, value: string): void =>
    set({ [field]: { ...draft[field], [at]: value } } as Partial<FaceDraft>);
  const setLink = (index: number, change: Partial<{ label: string; href: string }>): void =>
    set({
      links: draft.links.map((own, at) => (at === index ? { ...own, ...change } : own)),
    });
  const linksProblem = Object.keys(problems).find((key) => key.startsWith('link-'));

  const drawField = (field: FaceFieldSpec) => {
    switch (field.shape) {
      case 'one':
        return (
          <div className="cara-nombre" key={field.id}>
            <Text
              field={field}
              label={labelOf.name}
              lang={null}
              value={draft.name}
              problem={say('name')}
              onChange={(name) => set({ name })}
            />
          </div>
        );
      case 'cities':
        return (
          <fieldset
            className="cara-ciudades saldo-fieldset"
            data-face-places
            key={field.id}
            aria-describedby={problems['places'] === undefined ? undefined : 'cara-ciudades-p'}
          >
            <legend className="cara-etiqueta">
              <span>{ui.places}</span>
              <CharCounter length={draft.places.length} max={field.max} />
            </legend>
            <div className="cara-ciudades-lista">
              {PLACE_IDS.map((id: PlaceId) => {
                const on = draft.places.includes(id);
                return (
                  <label
                    className={`cara-ciudad${on ? ' on' : ''}`}
                    key={id}
                    title={localized(PLACES[id], locale)}
                  >
                    <input
                      type="checkbox"
                      checked={on}
                      disabled={!on && draft.places.length >= field.max}
                      onChange={() => togglePlace(id)}
                      data-metric="community-face-place-toggle"
                    />
                    <span>{placeShort(id, locale)}</span>
                  </label>
                );
              })}
            </div>
            {say('places') !== undefined && (
              <p className="cara-error" id="cara-ciudades-p">
                {say('places')}
              </p>
            )}
          </fieldset>
        );
      case 'pair': {
        const id = field.id as Pairs;
        return (
          <div className="cara-par" key={field.id}>
            {FACE_LANGS.map((at) => (
              <Text
                key={at}
                field={field}
                label={`${labelOf[id]} · ${langName[at]}`}
                lang={at}
                value={draft[id][at]}
                problem={say(`${id}-${at}`)}
                onChange={(value) => setPair(id, at, value)}
              />
            ))}
          </div>
        );
      }
      case 'links':
        return (
          <fieldset className="cara-enlaces saldo-fieldset" key={field.id}>
            <legend className="cara-etiqueta">
              <span>{ui.links}</span>
              <CharCounter length={draft.links.length} max={field.max} />
            </legend>
            {draft.links.map((link, index) => {
              const wrong = problems[`link-${index}`] !== undefined;
              return (
                <div className="cara-enlace" key={index}>
                  <div className="cara-enlace-campos">
                    <span className="cara-con-cuenta">
                      <input
                        aria-label={ui.linkLabel}
                        placeholder={ui.linkLabel}
                        value={link.label}
                        maxLength={COMMUNITY_LIMITS.linkLabel}
                        aria-invalid={wrong}
                        autoComplete="off"
                        onChange={(event) => setLink(index, { label: event.target.value })}
                      />
                      <CharCounter length={link.label.length} max={COMMUNITY_LIMITS.linkLabel} />
                    </span>
                    <span className="cara-con-cuenta">
                      <input
                        aria-label={ui.linkHref}
                        placeholder={ui.linkHref}
                        type="url"
                        value={link.href}
                        maxLength={COMMUNITY_LIMITS.linkHref}
                        aria-invalid={wrong}
                        autoComplete="off"
                        onChange={(event) => setLink(index, { href: event.target.value })}
                      />
                      <CharCounter length={link.href.length} max={COMMUNITY_LIMITS.linkHref} />
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-fantasma cara-quitar"
                    aria-label={fill(ui.removeLink, { label: link.label })}
                    onClick={() => set({ links: draft.links.filter((_, at) => at !== index) })}
                    data-metric="community-face-link-remove"
                  >
                    <PanelGlyph name="trash" size={16} />
                  </button>
                </div>
              );
            })}
            {linksProblem !== undefined && <p className="cara-error">{say(linksProblem)}</p>}
            {draft.links.length < field.max && (
              <button
                type="button"
                className="btn btn-fantasma"
                onClick={() => set({ links: [...draft.links, { label: '', href: LINK_START }] })}
                data-metric="community-face-link-add"
              >
                <PanelGlyph name="plus" size={16} />
                {ui.addLink}
              </button>
            )}
          </fieldset>
        );
      case 'logo':
        return (
          <div key={field.id} className="cara-logo-bloque">
            <div className="cara-vista" aria-label={ui.preview}>
              <span
                className={`cara-bola${shownLogo === null ? '' : ' con-logo'}`}
                data-face-preview
              >
                {shownLogo === null ? (
                  <b aria-hidden="true">{monogram(shownName)}</b>
                ) : (
                  <img src={shownLogo} alt="" width={256} height={256} />
                )}
              </span>
              <span className="cara-vista-texto">
                <b>{shownName}</b>
                <span>{draft.kind[lang]}</span>
                {spoken !== '' && <span className="cara-hace">{spoken}</span>}
              </span>
            </div>
            <div className="cara-logo">
              <input
                ref={picker}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                hidden
                aria-label={ui.logo}
                data-face-file
                onChange={(event) => void pick(event)}
              />
              <button
                type="button"
                className="btn btn-fantasma"
                disabled={busy}
                onClick={() => picker.current?.click()}
                data-metric="community-face-logo-upload"
              >
                {shownLogo === null ? ui.uploadLogo : ui.changeLogo}
              </button>
              {draft.logoKey !== null && (
                <button
                  type="button"
                  className="btn btn-fantasma"
                  disabled={busy}
                  onClick={() => {
                    set({ logoKey: null });
                    setPicked(null);
                  }}
                  data-metric="community-face-logo-remove"
                >
                  {ui.removeLogo}
                </button>
              )}
            </div>
          </div>
        );
    }
  };

  return (
    <section
      className="tarjeta ajustes-tarjeta cara"
      aria-labelledby="settings-face-t"
      data-settings-face={community}
    >
      <h2 className="ajustes-h2" id="settings-face-t">
        <PanelGlyph name="planet" size={18} />
        {ui.title}
      </h2>

      {FACE_FIELDS.map(drawField)}

      <div className="cara-acciones">
        <button
          type="button"
          className="btn btn-primario"
          disabled={!dirty || !complete || busy}
          onClick={() => void save()}
          data-metric="community-face-save"
        >
          {ui.save}
        </button>
        <button
          type="button"
          className="btn btn-fantasma"
          disabled={!dirty || busy}
          onClick={() => {
            setDraft(draftOf(face));
            setPicked(null);
            setStatus('idle');
          }}
          data-metric="community-face-cancel"
        >
          {ui.cancel}
        </button>
        <span className="cara-estado" role="status" data-face-status={status}>
          {message[status]}
        </span>
      </div>
    </section>
  );
}
