/**
 * AdminAssetFicha — The Oracle's asset ficha (level 3 detail view).
 *
 * Renders a third-level data sheet for any asset in the Lab's asset room,
 * following the universal Ficha structure. Family is derived from the asset's
 * format: GLB/VRM → Objects, audio/video/image → Media & Documents,
 * HYP → Places. Preview uses lazy ModelViewer for 3D, native players for video,
 * the common listening bar for audio.
 *
 * Data shown: licence, format, bytes, storage layers, created date, and when
 * available: holder, permission status (verified/pending based on .license file).
 */

import { lazy, Suspense, useState, type ReactNode } from 'react';
import { LunaEspera } from '../../chrome/LunaEspera';
import { ListenButton } from '../../speech/ListenButton';
import type { SupportedLocale } from '@numinia/domain';
import type { AssetFichaMessages, AssetFamilyMessages } from '../../../i18n/admin-assets';
import { FICHA_UI, fillFicha } from '../../../i18n/ficha';
import music from '../../../../../../packages/ui/src/icons/music-notes.svg?raw';
import cube from '../../../../../../packages/ui/src/icons/cube.svg?raw';
import image from '../../../../../../packages/ui/src/icons/image-square.svg?raw';
import file from '../../../../../../packages/ui/src/icons/file-text.svg?raw';
import type { ViewerMessages } from '../../../i18n/viewer';
import { fetchUrlFor } from '../../../lib/bazaar-view';
import { safeHref } from '../../../lib/safe-href';

const ModelViewer = lazy(() =>
  import('../../viewer/ModelViewer').then((module) => ({ default: module.ModelViewer })),
);

/** The asset shape from the admin endpoint. */
export interface AdminAsset {
  readonly id: string;
  readonly name: string;
  readonly description?: string;
  readonly format: string;
  readonly category: string;
  readonly license: string;
  readonly createdAt: string;
  readonly layers: Readonly<Record<'r2' | 'github' | 'ipfs' | 'arweave', boolean>>;
  /** Size in bytes, when known. */
  readonly sizeBytes?: number;
  /** URL to download/view the asset. */
  readonly url?: string;
  /** SHA-256 fingerprint, when measured. */
  readonly sha256?: string;
  /** Rights holder from .license file. */
  readonly holder?: string;
  /** Permission verified from Summa or .license. */
  readonly permissionVerified?: boolean;
  /** Version from catalog. */
  readonly version?: string;
  /** Project/collection ID. */
  readonly projectId?: string;
}

interface AdminAssetFichaProps {
  readonly asset: AdminAsset;
  readonly labels: AssetFichaMessages;
  readonly families: AssetFamilyMessages;
  readonly viewerLabels: ViewerMessages;
  readonly onClose: () => void;
  readonly locale: SupportedLocale;
  readonly category: string;
  readonly management: ReactNode;
  readonly repository: ReactNode;
  readonly related: ReactNode;
}

/** Derive family from format. */
function familyOf(format: string): 'objects' | 'media-documents' | 'places' {
  const f = format.toLowerCase();
  if (f === 'glb' || f === 'vrm') return 'objects';
  if (f === 'hyp') return 'places';
  return 'media-documents';
}

/** Format bytes for display. */
export function formatBytes(bytes: number | undefined): string {
  if (bytes === undefined) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function assetMedia(asset: AdminAsset) {
  const format = asset.format.toLowerCase();
  if (['glb', 'vrm'].includes(format)) return 'model';
  if (['mp3', 'wav', 'm4a', 'ogg', 'flac'].includes(format)) return 'audio';
  if (['mp4', 'webm'].includes(format)) return 'video';
  if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif'].includes(format)) return 'image';
  return 'file';
}

export function AssetIcon({ media }: { media: ReturnType<typeof assetMedia> }) {
  // Only bundled Phosphor artwork, never markup from the asset endpoint.
  const svg = { model: cube, audio: music, image, video: file, file }[media];
  return (
    <span aria-hidden="true" className="asset-icon" dangerouslySetInnerHTML={{ __html: svg }} />
  );
}

export function storageOf(asset: AdminAsset) {
  return Object.entries(asset.layers)
    .filter(([, on]) => on)
    .map(([key]) => key.toUpperCase())
    .join(' · ');
}

/** The file's address, only when it is a web one. */
const webUrl = (raw: string | undefined): string | null => safeHref(raw, 'https://numinia.com');

function Preview({
  asset,
  labels,
  viewerLabels,
  locale,
}: Pick<AdminAssetFichaProps, 'asset' | 'labels' | 'viewerLabels' | 'locale'>) {
  const [requested, setRequested] = useState(false);
  const [failed, setFailed] = useState(false);
  const media = assetMedia(asset);
  const url = webUrl(asset.url);
  if (!url || media === 'file' || failed)
    return (
      <div className="asset-placeholder">
        <AssetIcon media={media} />
        <p>
          {asset.format === 'hyp'
            ? labels.worldFileNote
            : !url
              ? labels.noBinaryLocal
              : labels.noPreview}
        </p>
      </div>
    );
  const fail = () => setFailed(true);
  if (media === 'model')
    return (
      <div className="asset-model">
        <button
          type="button"
          className="btn"
          data-metric="admin-asset-preview"
          aria-expanded={requested}
          onClick={() => setRequested(!requested)}
        >
          {labels.previewLabel} 3D{asset.sizeBytes != null && ` · ${formatBytes(asset.sizeBytes)}`}
        </button>
        {requested && (
          <Suspense fallback={<LunaEspera />}>
            <ModelViewer
              url={url}
              kind={asset.format.toLowerCase() === 'vrm' ? 'vrm' : 'glb'}
              labels={viewerLabels}
              bytes={asset.sizeBytes ?? null}
            />
          </Suspense>
        )}
      </div>
    );
  if (media === 'image') return <img src={fetchUrlFor(url)} alt={asset.name} onError={fail} />;
  if (media === 'audio')
    return (
      <div className="asset-placeholder">
        <AssetIcon media={media} />
        <ListenButton
          src={url}
          title={asset.name}
          locale={locale}
          metric="admin-asset-audio"
          onError={fail}
        />
      </div>
    );
  return (
    <video
      aria-label={asset.name}
      controls
      preload="none"
      src={url}
      onError={fail}
      data-metric="admin-asset-video"
    />
  );
}

function Fields({ rows }: { rows: readonly [string, string | undefined][] }) {
  return (
    <dl>
      {rows.map(
        ([label, value]) =>
          value && (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ),
      )}
    </dl>
  );
}

const guidance = {
  es: 'Comprueba que la licencia cubre el uso previsto antes de publicar el recurso.',
  en: 'Check that the licence covers your intended use before publishing this asset.',
  'pt-br': 'Confira se a licença cobre o uso pretendido antes de publicar o recurso.',
  ja: '公開前に、目的の利用方法がライセンスで認められていることを確認してください。',
  ko: '게시하기 전에 라이선스가 사용 목적을 허용하는지 확인하세요.',
};

export function AdminAssetFicha(props: AdminAssetFichaProps) {
  const { asset, labels, families, locale, onClose, category, management, repository, related } =
    props;
  const ui = FICHA_UI[locale];
  const [raw, setRaw] = useState(false);
  const [copy, setCopy] = useState('');
  const downloadUrl = webUrl(asset.url);
  const family = familyOf(asset.format);
  const familyLabel =
    family === 'objects'
      ? families.objects
      : family === 'places'
        ? families.places
        : families.mediaDocuments;
  const permission = asset.permissionVerified
    ? labels.permissionVerified
    : labels.permissionPending;
  const format = asset.format.toUpperCase();
  const storage = storageOf(asset);
  async function copyLink() {
    const url = location.origin + location.pathname;
    try {
      await navigator.clipboard.writeText(url);
      setCopy(labels.linkCopied);
    } catch {
      setCopy(url);
    }
  }
  return (
    <article className="ficha ficha-asset" data-metric="admin-asset-ficha-view">
      <nav className="ficha-crumbs" aria-label={ui.fichaTab}>
        <button
          className="btn btn-silencioso"
          type="button"
          onClick={onClose}
          data-metric="admin-asset-ficha-back"
        >
          <span aria-hidden="true">←</span> {labels.back}
        </button>
        <span className="esc-hint">{labels.escHint}</span>
        <div className="ficha-tabs">
          {[ui.fichaTab, ui.ficheroTab].map((tab, i) => (
            <button
              type="button"
              key={tab}
              aria-pressed={raw === (i === 1)}
              onClick={() => setRaw(i === 1)}
              data-metric={i ? 'admin-asset-file' : 'admin-asset-sheet'}
            >
              {tab}
            </button>
          ))}
        </div>
      </nav>
      {raw ? (
        <section className="ficha-fichero">
          <h1 className="ficha-section-title">{asset.name}</h1>
          <pre>{JSON.stringify(asset, null, 2)}</pre>
        </section>
      ) : (
        <div className="ficha-content">
          <header className="ficha-header">
            <div className="ficha-preview" role="group" aria-label={labels.previewLabel}>
              <Preview {...props} />
            </div>
            <div className="ficha-chips">
              <span className="ficha-chip">{familyLabel}</span>
              <span className="ficha-chip ficha-chip--type">{category}</span>
              <span className="ficha-chip">
                {labels.permission}: {permission}
              </span>
            </div>
            <h1 className="ficha-title">{asset.name}</h1>
            {asset.description?.trim() && <p className="ficha-phrase">{asset.description}</p>}
            <div className="ficha-actions">
              {downloadUrl && (
                <a
                  href={downloadUrl}
                  download
                  target="_blank"
                  rel="noopener noreferrer"
                  data-metric="admin-asset-ficha-download"
                >
                  {labels.download}
                </a>
              )}
              {repository}
              <button
                type="button"
                onClick={() => void copyLink()}
                data-metric="admin-asset-ficha-copy-link"
              >
                {labels.copyLink}
              </button>
              <span role="status">{copy}</span>
            </div>
          </header>
          <div className="ficha-main">
            <div className="ficha-details">
              <section className="ficha-section">
                <h2 className="ficha-section-title">{ui.epistemicTitle}</h2>
                <p className="ficha-text">
                  <span className="ficha-chip">{ui.declared}</span> {labels.licence}:{' '}
                  {asset.license}
                </p>
                {storage && (
                  <p className="ficha-text">
                    <span className="ficha-chip">{ui.declared}</span> {labels.storage}: {storage}
                  </p>
                )}
              </section>
              <section className="ficha-section">
                <h2 className="ficha-section-title">{ui.pragmaticTitle}</h2>
                <p className="ficha-text">{guidance[locale]}</p>
                {management}
              </section>
            </div>
            <aside className="ficha-section ficha-data ficha-data-section">
              <h2 className="ficha-section-title">{labels.data}</h2>
              <div>
                <h3>{ui.dataCommon}</h3>
                <Fields
                  rows={[
                    [labels.identifier, asset.id],
                    [ui.version, asset.version],
                    [labels.created, asset.createdAt.slice(0, 10)],
                    [labels.licence, asset.license],
                    [labels.holder, asset.holder],
                  ]}
                />
              </div>
              <div>
                <h3>{fillFicha(ui.dataOwn, { type: category })}</h3>
                <Fields
                  rows={[
                    [labels.format, format],
                    [labels.category, category],
                    [labels.collection, asset.projectId],
                    [labels.storage, storage],
                    [
                      labels.size,
                      asset.sizeBytes === undefined ? undefined : formatBytes(asset.sizeBytes),
                    ],
                  ]}
                />
              </div>
            </aside>
            {related}
            <details className="ficha-tech">
              <summary className="ficha-tech-toggle" data-metric="admin-asset-tech">
                {ui.techTitle}
              </summary>
              <div className="ficha-tech-content">
                <Fields
                  rows={[
                    [labels.file, asset.url],
                    [labels.fingerprint, asset.sha256],
                    [labels.created, asset.createdAt],
                    [
                      labels.size,
                      asset.sizeBytes === undefined ? undefined : `${asset.sizeBytes} B`,
                    ],
                  ]}
                />
              </div>
            </details>
          </div>
        </div>
      )}
    </article>
  );
}
