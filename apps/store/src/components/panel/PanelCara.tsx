/**
 * «La portada de la comunidad» (Ajustes › General, 2026-12-04): whoever runs
 * a community writes here what its cover says — its name, its cities, what it
 * does, its kind, its summary, its links — and uploads its logo, with a small
 * preview of how the
 * sphere will look. It is drawn only for someone who may (the server says so:
 * GET /api/community-face answers `may`); for everybody else it is not there,
 * and the till judges every save again. The same fields can be edited on the
 * cover itself (components/communities/face-edit-client.ts).
 */

import { useEffect, useRef, useState, type ChangeEvent } from 'react';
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
  DOES_MAX,
  faceSave,
  loadFace,
  refreshCards,
  saveFace,
  uploadLogo,
  type FaceView,
} from '../../lib/community-face-client';
import { COMMUNITY_LIMITS } from '../../lib/community-limits';
import { CharCounter } from '../CharCounter';
import { renameMenu } from '../communities/menu-name';
import { PanelGlyph } from './PanelGlyph';

type Status = 'idle' | 'saving' | 'saved' | 'failed' | 'refused' | 'type' | 'size' | 'logo';

interface Draft {
  readonly name: string;
  readonly places: readonly string[];
  readonly doesEs: string;
  readonly doesEn: string;
  readonly kindEs: string;
  readonly kindEn: string;
  readonly summaryEs: string;
  readonly summaryEn: string;
  readonly links: readonly { readonly label: string; readonly href: string }[];
  /** The key of the uploaded logo the cover will wear, or null. */
  readonly logoKey: string | null;
  /** Where that picture is served from (a preview before it is saved). */
  readonly logoSrc: string | null;
}

const { kind: KIND_MAX, summary: SUMMARY_MAX, links: LINKS_MAX } = COMMUNITY_LIMITS;

function draftOf(face: FaceView): Draft {
  return {
    name: face.name,
    places: face.places,
    doesEs: face.does.es,
    doesEn: face.does.en,
    kindEs: face.kind.es,
    kindEn: face.kind.en,
    summaryEs: face.summary.es,
    summaryEn: face.summary.en,
    links: face.links,
    logoKey: face.logoKey,
    logoSrc: face.uploaded ? face.logo : null,
  };
}

/** What a save sends of a draft: half-empty link rows go, the rest as written. */
function saveOf(face: FaceView, draft: Draft) {
  return faceSave(face, {
    name: draft.name.trim(),
    places: draft.places,
    does: { es: draft.doesEs.trim() || null, en: draft.doesEn.trim() || null },
    kind: { es: draft.kindEs.trim(), en: draft.kindEn.trim() },
    summary: { es: draft.summaryEs.trim(), en: draft.summaryEn.trim() },
    links: draft.links
      .map(({ label, href }) => ({ label: label.trim(), href: href.trim() }))
      .filter(({ label, href }) => label !== '' || href !== ''),
    logo: draft.logoKey,
  });
}

function Pair({
  id,
  label,
  ui,
  es,
  en,
  max,
  rows,
  onEs,
  onEn,
  required,
}: {
  readonly id: string;
  readonly label: string;
  readonly ui: CommunityFaceWords;
  readonly es: string;
  readonly en: string;
  readonly max: number;
  readonly rows?: number;
  readonly onEs: (value: string) => void;
  readonly onEn: (value: string) => void;
  readonly required: boolean;
}) {
  const one = (
    lang: 'es' | 'en',
    name: string,
    value: string,
    onChange: (value: string) => void,
  ) => (
    <div className="gente-campo cara-campo">
      <label htmlFor={`${id}-${lang}`} className="cara-etiqueta">
        <span>
          {label} · {name}
        </span>
        <CharCounter length={value.length} max={max} />
      </label>
      {rows === undefined ? (
        <input
          id={`${id}-${lang}`}
          lang={lang}
          value={value}
          maxLength={max}
          required={required}
          autoComplete="off"
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <textarea
          id={`${id}-${lang}`}
          lang={lang}
          rows={rows}
          value={value}
          maxLength={max}
          required={required}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </div>
  );
  return (
    <div className="cara-par">
      {one('es', ui.spanish, es, onEs)}
      {one('en', ui.english, en, onEn)}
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
  const [draft, setDraft] = useState<Draft | null>(null);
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

  const set = (change: Partial<Draft>): void => {
    setDraft({ ...draft, ...change });
    setStatus('idle');
  };
  const initial = draftOf(face);
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);
  const complete =
    draft.name.trim() !== '' &&
    draft.places.length >= 1 &&
    [draft.kindEs, draft.kindEn, draft.summaryEs, draft.summaryEn].every(
      (text) => text.trim() !== '',
    );
  const busy = status === 'saving';

  const pick = async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file === undefined) return;
    setStatus('saving');
    const up = await uploadLogo(fetch, community, file);
    if (up.ok) {
      setDraft({ ...draft, logoKey: up.key, logoSrc: up.src });
      setStatus('idle');
    } else {
      setStatus(up.why === 'type' ? 'type' : up.why === 'size' ? 'size' : 'logo');
    }
  };

  const save = async (): Promise<void> => {
    setStatus('saving');
    const saved = await saveFace(fetch, saveOf(face, draft));
    if (!saved.ok) {
      setStatus(saved.problem === 'failed' ? 'failed' : 'refused');
      return;
    }
    setFace(saved.face);
    setDraft(draftOf(saved.face));
    setStatus('saved');
    void refreshCards(fetch);
  };

  const lang = locale === 'es' ? 'es' : 'en';
  const shownLogo = draft.logoKey !== null ? draft.logoSrc : face.uploaded ? null : face.logo;
  const spoken = lang === 'es' ? draft.doesEs : draft.doesEn;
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
    type: ui.logoType,
    size: ui.logoSize,
    logo: ui.logoFailed,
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

      <div className="gente-campo cara-campo cara-nombre">
        <label htmlFor="cara-nombre" className="cara-etiqueta">
          <span>{ui.name}</span>
          <CharCounter length={draft.name.length} max={COMMUNITY_LIMITS.name} />
        </label>
        <input
          id="cara-nombre"
          value={draft.name}
          maxLength={COMMUNITY_LIMITS.name}
          required
          autoComplete="off"
          data-face-name
          onChange={(event) => set({ name: event.target.value })}
        />
      </div>

      <fieldset className="cara-ciudades saldo-fieldset" data-face-places>
        <legend>
          {ui.places} <CharCounter length={draft.places.length} max={COMMUNITY_LIMITS.places} />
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
                  disabled={!on && draft.places.length >= COMMUNITY_LIMITS.places}
                  onChange={() => togglePlace(id)}
                  data-metric="community-face-place-toggle"
                />
                <span>{placeShort(id, locale)}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="cara-vista" aria-label={ui.preview}>
        <span className={`cara-bola${shownLogo === null ? '' : ' con-logo'}`} data-face-preview>
          {shownLogo === null ? (
            <b aria-hidden="true">{monogram(shownName)}</b>
          ) : (
            <img src={shownLogo} alt="" width={256} height={256} />
          )}
        </span>
        <span className="cara-vista-texto">
          <b>{shownName}</b>
          <span>{lang === 'es' ? draft.kindEs : draft.kindEn}</span>
          {spoken !== '' && <span className="cara-hace">{spoken}</span>}
        </span>
      </div>

      <div className="cara-logo">
        <input
          ref={picker}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          hidden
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
            onClick={() => set({ logoKey: null, logoSrc: null })}
            data-metric="community-face-logo-remove"
          >
            {ui.removeLogo}
          </button>
        )}
      </div>

      <Pair
        id="cara-hace"
        label={ui.does}
        ui={ui}
        es={draft.doesEs}
        en={draft.doesEn}
        max={DOES_MAX}
        required={false}
        onEs={(doesEs) => set({ doesEs })}
        onEn={(doesEn) => set({ doesEn })}
      />
      <Pair
        id="cara-tipo"
        label={ui.kind}
        ui={ui}
        es={draft.kindEs}
        en={draft.kindEn}
        max={KIND_MAX}
        required
        onEs={(kindEs) => set({ kindEs })}
        onEn={(kindEn) => set({ kindEn })}
      />
      <Pair
        id="cara-resumen"
        label={ui.summary}
        ui={ui}
        es={draft.summaryEs}
        en={draft.summaryEn}
        max={SUMMARY_MAX}
        rows={4}
        required
        onEs={(summaryEs) => set({ summaryEs })}
        onEn={(summaryEn) => set({ summaryEn })}
      />

      <fieldset className="cara-enlaces saldo-fieldset">
        <legend>{ui.links}</legend>
        {draft.links.map((link, index) => (
          <div className="cara-enlace" key={index}>
            <span className="cara-con-cuenta">
              <input
                aria-label={ui.linkLabel}
                placeholder={ui.linkLabel}
                value={link.label}
                maxLength={COMMUNITY_LIMITS.linkLabel}
                autoComplete="off"
                onChange={(event) =>
                  set({
                    links: draft.links.map((own, at) =>
                      at === index ? { ...own, label: event.target.value } : own,
                    ),
                  })
                }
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
                autoComplete="off"
                onChange={(event) =>
                  set({
                    links: draft.links.map((own, at) =>
                      at === index ? { ...own, href: event.target.value } : own,
                    ),
                  })
                }
              />
              <CharCounter length={link.href.length} max={COMMUNITY_LIMITS.linkHref} />
            </span>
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
        ))}
        {draft.links.length < LINKS_MAX && (
          <button
            type="button"
            className="btn btn-fantasma"
            onClick={() => set({ links: [...draft.links, { label: '', href: 'https://' }] })}
            data-metric="community-face-link-add"
          >
            <PanelGlyph name="plus" size={16} />
            {ui.addLink}
          </button>
        )}
      </fieldset>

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
        {dirty && (
          <button
            type="button"
            className="btn btn-fantasma"
            disabled={busy}
            onClick={() => {
              setDraft(initial);
              setStatus('idle');
            }}
            data-metric="community-face-cancel"
          >
            {ui.cancel}
          </button>
        )}
        <span className="saldo-nota" role="status" data-face-status={status}>
          {message[status]}
        </span>
      </div>
    </section>
  );
}
