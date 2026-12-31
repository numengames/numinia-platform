/** Only the gated overview supplies records, including on direct entry. */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { SupportedLocale } from '@numinia/domain';
import { LIST_HEAD_UI } from '../../../i18n/list-head';
import { FICHA_UI } from '../../../i18n/ficha';
import type { AssetFichaMessages, AssetFamilyMessages } from '../../../i18n/admin-assets';
import { ListToolbar, SortHeads, useListToolbar } from '../../chrome/ListToolbar';
import { ARTE } from './baraja-arte';
import { fetchUrlFor } from '../../../lib/bazaar-view';
import {
  AdminAssetFicha,
  assetMedia,
  formatBytes,
  storageOf,
  type AdminAsset,
} from './AdminAssetFicha';
import type { AdminAssetsMessages } from '../../../i18n/admin-assets';
import {
  addAssetHref,
  CONTENT_DIRS,
  editAssetHref,
  isEditableCategory,
} from '../../../lib/asset-edit';

import type { AssetCategory } from '../../../lib/data';
import { ListLoad } from '../../chrome/ListLoad';
import { bindListLoad } from '../../chrome/list-load';
interface AdminLabels {
  readonly forbidden: string;
  readonly assets: string;
  readonly loading: string;
  readonly search: string;
  readonly all: string;
  readonly name: string;
  readonly format: string;
  readonly category: string;
  readonly storage: string;
  readonly created: string;
  readonly count: string;
}

interface AdminAssetsProps {
  locale: SupportedLocale;
  labels: AdminLabels;
  edit: AdminAssetsMessages;
  /** Each kind's name, in the page's language (the Bazaar's words). */
  kinds: Readonly<Record<AssetCategory, string>>;
  /** Labels for the ficha view. */
  ficha: AssetFichaMessages;
  /** Family labels. */
  families: AssetFamilyMessages;
  /** Labels for the 3D viewer. */
  viewer: import('../../../i18n/viewer').ViewerMessages;
}

/** The kinds «Añadir» offers: every kind the repo keeps a folder for. */
const KINDS = Object.keys(CONTENT_DIRS) as AssetCategory[];

function fill(template: string, name: string, id: string): string {
  return template.replace('{name}', name).replace('{id}', id);
}

interface GithubLinkProps {
  href: string;
  className: string;
  title?: string;
  metric: string;
  /** Read after the words: the link opens GitHub in a new tab. */
  opens: string;
  children: string;
}

/** A link to GitHub: a new tab, and a screen reader is told so. */
function GithubLink({ href, className, title, metric, opens, children }: GithubLinkProps) {
  return (
    <a
      className={className}
      href={href}
      title={title}
      target="_blank"
      rel="noopener noreferrer"
      data-metric={metric}
    >
      {children}
      <span className="ficha-sr-only"> {opens}</span>
      <span aria-hidden="true" className="fuera">
        ↗
      </span>
    </a>
  );
}

const flips = {
  es: ['Girar', 'Volver al anverso'],
  en: ['Flip', 'Show front'],
  'pt-br': ['Virar', 'Mostrar frente'],
  ja: ['裏面を見る', '表面を見る'],
  ko: ['뒷면 보기', '앞면 보기'],
} as const;

function AssetCard({
  asset,
  category,
  labels,
  locale,
  open,
}: {
  asset: AdminAsset;
  category: string;
  labels: AssetFichaMessages;
  locale: SupportedLocale;
  open: (asset: AdminAsset) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const root = host.current;
    const template = document.querySelector<HTMLTemplateElement>('template[data-asset-card]');
    if (!template || !root) return;
    const fragment = document.importNode(template.content, true);
    const card = fragment.querySelector<HTMLElement>('[data-bj-carta]')!;
    card.dataset.bjCarta = `asset-${asset.id}`;
    for (const shape of card.querySelectorAll('[id^="bj-q-"]')) {
      const old = shape.id;
      shape.id += `-${asset.id}`;
      for (const use of card.querySelectorAll('use')) {
        if (use.getAttribute('href') === `#${old}`) use.setAttribute('href', `#${shape.id}`);
      }
    }
    const text = (selector: string, value: string) => {
      card.querySelector(selector)!.textContent = value;
    };
    const hint = (el: Element, value: string) => {
      el.setAttribute('aria-label', value);
      el.setAttribute('data-bj-ayuda', value);
    };
    for (const face of card.querySelectorAll('.bj-cara')) {
      const back = face.classList.contains('bj-reverso');
      face.setAttribute('aria-label', asset.name);
      const button = face.querySelector('button')!;
      if (!back) button.id = `asset-${asset.id}`;
      button.removeAttribute('data-cat-abrir');
      button.dataset.metric = 'admin-asset-row-click';
      button.setAttribute('aria-label', `${asset.name} · ${FICHA_UI[locale].fichaTab}`);
      button.querySelector('span')!.textContent = asset.name;
      for (const flip of face.querySelectorAll<HTMLButtonElement>('[data-bj-girar]')) {
        flip.title = flips[locale][back ? 1 : 0];
        flip.setAttribute('aria-label', flip.title);
        flip.dataset.metric = 'admin-asset-flip';
      }
    }
    const media = assetMedia(asset);
    const art = card.querySelector('.bj-anverso .bj-arte')!;
    // Only the bundled deck artwork is markup. The catalogue supplies text and image URLs.
    const drawing = {
      audio: 'onda',
      video: 'carrete',
      image: 'plano',
      file: 'diario',
      model: asset.format === 'vrm' ? 'retrato' : 'plano',
    }[media];
    art.innerHTML = ARTE[drawing] ?? '';
    if (media === 'image' && asset.url) {
      const image = new Image();
      image.alt = '';
      image.loading = 'lazy';
      image.referrerPolicy = 'no-referrer';
      image.onerror = () => image.remove();
      image.src = fetchUrlFor(asset.url);
      art.append(image);
    }
    for (const svg of card.querySelectorAll('.bj-dibujo')) svg.setAttribute('aria-hidden', 'true');
    hint(card.querySelector('.bj-tipo')!, category);
    const format = asset.format.toUpperCase();
    const facts = [
      format,
      asset.sizeBytes == null ? '' : formatBytes(asset.sizeBytes),
      asset.license,
      asset.createdAt.slice(0, 10),
    ];
    card.querySelectorAll('.bj-dato').forEach((el, i) => {
      const value = facts[i];
      if (!value) return el.remove();
      hint(el, `${el.getAttribute('aria-label')}: ${value}`);
      const bold = document.createElement('b');
      bold.textContent = i === 3 ? value.slice(0, 4) : value;
      el.append(bold);
    });
    text('.bj-texto .bj-clamp', asset.description?.trim() || category);
    text('.bj-frase .bj-clamp', category);
    const dl = card.querySelector('dl')!;
    for (const [label, value] of [
      [labels.storage, storageOf(asset)],
      [labels.version, asset.version],
      [labels.collection, asset.projectId],
    ] as const) {
      if (!value) continue;
      const row = document.createElement('div');
      const dt = document.createElement('dt');
      const dd = document.createElement('dd');
      dt.textContent = label;
      dd.textContent = value;
      row.append(dt, dd);
      dl.append(row);
    }
    root.replaceChildren(fragment);
    return () => root.replaceChildren();
  }, [asset, category, labels, locale]);
  return (
    <div
      ref={host}
      onClick={(event) => {
        if (event.target instanceof Element && event.target.closest('.bj-nombre')) open(asset);
      }}
    />
  );
}

export function AdminAssets({
  locale,
  labels,
  edit,
  kinds,
  ficha,
  families,
  viewer,
}: AdminAssetsProps) {
  const [state, setState] = useState<'loading' | 'forbidden' | 'ready'>('loading');
  const [assets, setAssets] = useState<readonly AdminAsset[]>([]);
  const configure = useListToolbar();
  const list = LIST_HEAD_UI[locale];
  const ui = FICHA_UI[locale];
  const [loadingRows, setRows] = useState(false);
  const [selection, setSelection] = useState<string | null>(null);
  const opener = useRef<string | null>(null);
  const [index, setIndex] = useState(0);
  const selectedAsset = assets.find((asset) => asset.id === selection);
  useEffect(() => {
    const sync = () => {
      setRows(new URLSearchParams(location.search).get('view') === 'list');
      const part = location.pathname.split('/assets/')[1]?.split('/')[0] ?? '';
      try {
        setSelection(decodeURIComponent(part) || null);
      } catch {
        setSelection(part);
      }
    };
    sync();
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);
  function selectAsset(asset: AdminAsset, source = `asset-${asset.id}`) {
    if (!selection) opener.current = source;
    const root = location.pathname.split('/assets/')[0];
    history.pushState(
      { fromAssets: true },
      '',
      `${root}/assets/${encodeURIComponent(asset.id)}/${location.search}`,
    );
    setSelection(asset.id);
  }
  function close() {
    if (history.state?.fromAssets) {
      history.back();
      return;
    }
    history.replaceState(
      null,
      '',
      `${location.pathname.split('/assets/')[0]}/assets/${location.search}`,
    );
    setSelection(null);
  }
  useEffect(() => {
    if (state !== 'ready') return;
    if (!selection) {
      if (opener.current) {
        const target =
          document.getElementById(opener.current) ?? document.getElementById('asset-search');
        target?.focus();
        target?.scrollIntoView({ block: 'center' });
      }
      return;
    }
    opener.current ??= `asset-${selection}`;
    const back = document.querySelector<HTMLElement>(
      '[data-admin-assets] [data-asset-back], [data-metric="admin-asset-ficha-back"]',
    );
    back?.focus({ preventScroll: true });
    back?.closest('[data-admin-assets]')?.scrollIntoView({ block: 'start' });
    const escape = (event: KeyboardEvent) => {
      if (
        event.key === 'Escape' &&
        !event.defaultPrevented &&
        !document.fullscreenElement &&
        !document.querySelector('dialog[open]')
      ) {
        event.preventDefault();
        close();
      }
    };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [state, selection]);
  const wait = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const root = wait.current?.querySelector<HTMLElement>('[data-list-load]');
    if (!root) return;
    return bindListLoad(
      root,
      async (request) => {
        const response = await request('/api/admin/overview');
        const data = (await response.json()) as { assets: AdminAsset[] };
        return data.assets.sort((a, b) => a.name.localeCompare(b.name));
      },
      (items) => {
        setAssets(items);
        setState('ready');
      },
      () => setState('forbidden'),
    );
  }, [state]);
  if (state === 'loading')
    return (
      <div ref={wait} data-admin-assets data-state="loading">
        <ListLoad
          locale={locale}
          loading={labels.loading}
          metric="admin-assets"
          focus="asset-search"
          rows={loadingRows}
        />
      </div>
    );
  if (state === 'forbidden') {
    return (
      <div data-admin-assets data-state="forbidden">
        <div className="tarjeta refuso" role="note">
          <p>
            <strong>{labels.forbidden}</strong>
          </p>
          <p>
            <a href={locale === 'en' ? '/' : `/${locale}/`} data-metric="admin-assets-exit">
              Numinia
            </a>
          </p>
        </div>
      </div>
    );
  }

  if (selection !== null && !selectedAsset) {
    return (
      <div data-admin-assets data-state="missing">
        <p role="status">{list.noneFound}</p>
        <button
          type="button"
          className="btn"
          data-asset-back
          data-metric="assets-back"
          onClick={close}
        >
          {ficha.back}
        </button>
      </div>
    );
  }

  const category = (a: AdminAsset) =>
    isEditableCategory(a.category) ? kinds[a.category] : a.category;
  function openButton(asset: AdminAsset) {
    return (
      <button
        type="button"
        className="asset-row"
        id={`asset-${asset.id}`}
        onClick={() => selectAsset(asset)}
        data-metric="admin-asset-row-click"
      >
        {asset.name}
      </button>
    );
  }
  function renderCard(asset: AdminAsset) {
    return (
      <AssetCard
        key={asset.id}
        asset={asset}
        category={category(asset)}
        labels={ficha}
        locale={locale}
        open={selectAsset}
      />
    );
  }
  if (selectedAsset) {
    const asset = selectedAsset;
    const editUrl = isEditableCategory(asset.category) ? editAssetHref(asset.category) : null;
    const peers = asset.projectId
      ? assets
          .filter((other) => other.id !== asset.id && other.projectId === asset.projectId)
          .slice(0, 2)
      : [];
    return (
      <div data-admin-assets data-state="ficha">
        <AdminAssetFicha
          key={asset.id}
          asset={asset}
          labels={ficha}
          families={families}
          locale={locale}
          category={category(asset)}
          viewerLabels={viewer}
          onClose={close}
          repository={
            editUrl && (
              <GithubLink
                className="asset-repo"
                href={editUrl.replace('/edit/', '/blob/')}
                metric="admin-asset-repo"
                opens={edit.opensGithub}
              >
                {ui.viewInRepo}
              </GithubLink>
            )
          }
          related={
            peers.length > 0 ? (
              <section className="ficha-section ficha-relations-section">
                <h2 className="ficha-section-title">
                  {ui.relationsTitle} · {asset.projectId}
                </h2>
                <div className="asset-grid">{peers.map(renderCard)}</div>
              </section>
            ) : null
          }
          management={
            editUrl && (
              <>
                <div className="ficha-actions">
                  {(['edit', 'remove'] as const).map((action) => (
                    <GithubLink
                      key={action}
                      href={editUrl}
                      className="btn btn-silencioso"
                      title={fill(edit[`${action}Title`], asset.name, asset.id)}
                      metric={`admin-asset-${action}`}
                      opens={edit.opensGithub}
                    >
                      {edit[action]}
                    </GithubLink>
                  ))}
                </div>
                <p className="ficha-text">{edit.rowsHint}</p>
              </>
            )
          }
        />
      </div>
    );
  }
  const model = configure({
    items: assets,
    describe: (a) => ({
      text: [a.name, a.id, a.description].join(' '),
      filters: [
        a.format,
        `kind-${a.category}`,
        ...Object.keys(a.layers).filter((key) => a.layers[key as keyof AdminAsset['layers']]),
      ],
    }),
    groups: [
      {
        label: labels.format,
        options: [...new Set(assets.map((a) => a.format))]
          .sort()
          .map((id) => ({ id, label: id.toUpperCase() })),
      },
      {
        label: labels.category,
        options: [...new Map(assets.map((a) => [a.category, category(a)]))].map(([key, label]) => ({
          id: `kind-${key}`,
          label,
        })),
      },
      {
        label: labels.storage,
        options: [...new Set(assets.flatMap((a) => storageOf(a).split(' · ').filter(Boolean)))].map(
          (label) => ({ id: label.toLowerCase(), label }),
        ),
      },
    ],
    columns: [
      { key: 'name', label: labels.name, alphabetical: true, value: (a) => a.name },
      { key: 'format', label: labels.format, value: (a) => a.format },
      { key: 'category', label: labels.category, value: category },
      { key: 'storage', label: labels.storage, value: storageOf },
      { key: 'created', label: labels.created, value: (a) => a.createdAt },
    ],
  });
  const rows = model.shown;
  const pick = rows[index % rows.length];
  // The ready state is client-only. Keep the picker inside the shared, rank-gated head.
  const target = document.querySelector('[data-house-header="house-assets"] [data-cab-orb]');
  const chosen = KINDS.filter((kind) => model.filters.includes(`kind-${kind}`));
  return (
    <div data-admin-assets data-state="ready">
      {pick &&
        target &&
        createPortal(
          <div className="asset-discover">
            {rows.length > 1 && (
              <button
                type="button"
                data-metric="asset-prev"
                data-ayuda={rows[(index + rows.length - 1) % rows.length]?.name}
                aria-label={rows[(index + rows.length - 1) % rows.length]?.name}
                onClick={() => setIndex((index + rows.length - 1) % rows.length)}
              >
                ‹
              </button>
            )}
            <button
              id="asset-pick"
              type="button"
              aria-label={pick.name}
              data-ayuda={pick.name}
              data-metric="asset-pick"
              onClick={() => selectAsset(pick, 'asset-pick')}
            >
              <span>{pick.name}</span>
            </button>
            {rows.length > 1 && (
              <button
                type="button"
                data-metric="asset-next"
                data-ayuda={rows[(index + 1) % rows.length]?.name}
                aria-label={rows[(index + 1) % rows.length]?.name}
                onClick={() => setIndex((index + 1) % rows.length)}
              >
                ›
              </button>
            )}
          </div>,
          target,
        )}
      <ListToolbar
        model={model.sort ? model : { ...model, sort: 'name' }}
        locale={locale}
        list={list}
        listId="assets"
        metric="admin"
        search={{ id: 'asset-search', label: labels.search }}
        create={{
          label: edit.add,
          allowed: true,
          actions: (chosen.length === 1 ? chosen : KINDS).map((kind) => ({
            label: kinds[kind],
            metric: `admin-asset-add-${kind}`,
            run: () => window.open(addAssetHref(kind), '_blank', 'noopener,noreferrer'),
          })),
        }}
      />
      {!rows.length ? (
        <p role="status">{list.noneFound}</p>
      ) : model.view === 'grid' ? (
        <section>
          <h2 className="ficha-sr-only">{labels.assets}</h2>
          <div className="asset-grid">{rows.map(renderCard)}</div>
        </section>
      ) : (
        <table>
          <thead>
            <tr>
              <SortHeads
                model={model.sort ? model : { ...model, sort: 'name' }}
                list={list}
                metric="admin"
              />
            </tr>
          </thead>
          <tbody>
            {rows.map((asset) => (
              <tr
                key={asset.id}
                onClick={(event) => {
                  if (!(event.target as Element).closest('button')) {
                    selectAsset(asset);
                  }
                }}
              >
                <td>
                  {openButton(asset)}
                  <small>{asset.id}</small>
                </td>
                <td>{asset.format.toUpperCase()}</td>
                <td>{category(asset)}</td>
                <td>{storageOf(asset)}</td>
                <td>{asset.createdAt.slice(0, 10)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="ficha-text">{edit.publishNote}</p>
    </div>
  );
}
