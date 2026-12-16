/**
 * AdminAssetFicha — The Oracle's asset ficha (level 3 detail view).
 *
 * Renders a third-level data sheet for any asset in the Lab's asset room,
 * following the universal Ficha structure. Family is derived from the asset's
 * format: GLB/VRM → Objects, audio/video/image → Media & Documents,
 * HYP → Places. Preview uses lazy ModelViewer for 3D, native players for media.
 *
 * Data shown: licence, format, bytes, storage layers, created date, and when
 * available: holder, permission status (verified/pending based on .license file).
 */

import { lazy, Suspense, useCallback, useEffect } from 'react';
import { LunaEspera } from '../../chrome/LunaEspera';
import type { ViewerMessages } from '../../../i18n/viewer';

const ModelViewer = lazy(() =>
  import('../../viewer/ModelViewer').then((module) => ({ default: module.ModelViewer })),
);

/** The asset shape from the admin endpoint. */
interface AdminAsset {
  readonly id: string;
  readonly name: string;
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
}

/** Labels for the ficha UI. */
export interface AssetFichaLabels {
  readonly back: string;
  readonly escHint: string;
  readonly identifier: string;
  readonly format: string;
  readonly family: string;
  readonly category: string;
  readonly storage: string;
  readonly created: string;
  readonly size: string;
  readonly fingerprint: string;
  readonly licence: string;
  readonly holder: string;
  readonly permission: string;
  readonly permissionVerified: string;
  readonly permissionPending: string;
  readonly data: string;
  readonly download: string;
  readonly copyLink: string;
  readonly linkCopied: string;
  readonly previewLabel: string;
  readonly noPreview: string;
  readonly worldFileNote: string;
}

/** Family labels per locale. */
export interface AssetFamilyLabels {
  readonly objects: string;
  readonly mediaDocuments: string;
  readonly places: string;
}

interface AdminAssetFichaProps {
  readonly asset: AdminAsset;
  readonly labels: AssetFichaLabels;
  readonly families: AssetFamilyLabels;
  readonly viewerLabels: ViewerMessages;
  readonly onClose: () => void;
  /** URL base for downloads. */
  readonly downloadUrlBase?: string;
}

/** Derive family from format. */
function familyOf(format: string): 'objects' | 'media-documents' | 'places' {
  const f = format.toLowerCase();
  if (f === 'glb' || f === 'vrm') return 'objects';
  if (f === 'hyp') return 'places';
  return 'media-documents';
}

/** Format bytes for display. */
function formatBytes(bytes: number | undefined): string {
  if (bytes === undefined) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/** Truncate id for display. */
function truncateId(id: string, maxLength = 32): string {
  if (id.length <= maxLength) return id;
  const prefix = id.slice(0, 14);
  const suffix = id.slice(-10);
  return `${prefix}…${suffix}`;
}

export function AdminAssetFicha({
  asset,
  labels,
  families,
  viewerLabels,
  onClose,
}: AdminAssetFichaProps) {
  // Esc closes the ficha
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const family = familyOf(asset.format);
  const familyLabel =
    family === 'objects'
      ? families.objects
      : family === 'places'
        ? families.places
        : families.mediaDocuments;

  const downloadUrl = asset.url ?? null;
  const is3D = asset.format === 'glb' || asset.format === 'vrm';
  const isAudio = asset.format === 'mp3' || asset.format === 'wav' || asset.format === 'm4a';
  const isVideo = asset.format === 'mp4' || asset.format === 'webm';
  const isImage =
    asset.format === 'png' ||
    asset.format === 'jpg' ||
    asset.format === 'jpeg' ||
    asset.format === 'webp' ||
    asset.format === 'gif';
  const isWorld = asset.format === 'hyp';

  const handleCopyLink = useCallback(() => {
    const url = `${window.location.origin}/archive/${asset.id}`;
    void navigator.clipboard.writeText(url);
  }, [asset.id]);

  const storageText = (['r2', 'github', 'ipfs', 'arweave'] as const)
    .filter((layer) => asset.layers[layer])
    .map((layer) => layer.toUpperCase())
    .join(' · ');

  return (
    <article className="ficha-asset" data-metric="admin-asset-ficha-view">
      {/* Crumbs */}
      <nav className="ficha-crumbs">
        <button
          type="button"
          className="btn btn-silencioso"
          onClick={onClose}
          data-metric="admin-asset-ficha-back"
        >
          <span aria-hidden="true">←</span> {labels.back}
        </button>
        <span className="ficha-esc-hint">{labels.escHint}</span>
      </nav>

      {/* Header */}
      <header className="ficha-header">
        <div className="ficha-preview" aria-label={labels.previewLabel}>
          {is3D && downloadUrl && (
            <Suspense
              fallback={
                <div className="ficha-preview-loading">
                  <LunaEspera />
                </div>
              }
            >
              <ModelViewer
                url={downloadUrl}
                kind={asset.format === 'vrm' ? 'vrm' : 'glb'}
                labels={viewerLabels}
                bytes={asset.sizeBytes ?? null}
              />
            </Suspense>
          )}
          {isImage && downloadUrl && (
            <img
              src={downloadUrl}
              alt={asset.name}
              loading="lazy"
              className="ficha-preview-image"
            />
          )}
          {isAudio && downloadUrl && (
            <div className="ficha-preview-audio">
              <audio controls src={downloadUrl} />
            </div>
          )}
          {isVideo && downloadUrl && (
            <video controls src={downloadUrl} className="ficha-preview-video" />
          )}
          {isWorld && <p className="ficha-preview-note">{labels.worldFileNote}</p>}
          {!is3D && !isImage && !isAudio && !isVideo && !isWorld && (
            <p className="ficha-preview-empty">{labels.noPreview}</p>
          )}
        </div>

        <div className="ficha-header-content">
          <div className="ficha-chips">
            <span className="pildora ficha-chip-family" data-family={family}>
              {familyLabel}
            </span>
            <span className="pildora formato">{asset.format.toUpperCase()}</span>
          </div>
          <h1 className="ficha-name">{asset.name}</h1>
          <p className="ficha-id mono">{truncateId(asset.id)}</p>
          <div className="ficha-actions">
            {downloadUrl && (
              <a
                href={downloadUrl}
                download
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-primario"
                data-metric="admin-asset-ficha-download"
              >
                {labels.download}
              </a>
            )}
            <button
              type="button"
              className="btn btn-silencioso"
              onClick={handleCopyLink}
              data-metric="admin-asset-ficha-copy-link"
            >
              {labels.copyLink}
            </button>
          </div>
        </div>
      </header>

      {/* Data section */}
      <section className="ficha-data">
        <h2>{labels.data}</h2>
        <dl>
          <dt>{labels.identifier}</dt>
          <dd className="mono">{asset.id}</dd>

          <dt>{labels.format}</dt>
          <dd className="mono">{asset.format.toUpperCase()}</dd>

          <dt>{labels.family}</dt>
          <dd>{familyLabel}</dd>

          <dt>{labels.category}</dt>
          <dd>{asset.category}</dd>

          <dt>{labels.licence}</dt>
          <dd>{asset.license}</dd>

          {asset.holder && (
            <>
              <dt>{labels.holder}</dt>
              <dd>{asset.holder}</dd>
            </>
          )}

          <dt>{labels.permission}</dt>
          <dd>
            <span
              className="pildora"
              data-permission={asset.permissionVerified ? 'verified' : 'pending'}
            >
              {asset.permissionVerified ? labels.permissionVerified : labels.permissionPending}
            </span>
          </dd>

          {asset.sizeBytes !== undefined && (
            <>
              <dt>{labels.size}</dt>
              <dd className="mono">{formatBytes(asset.sizeBytes)}</dd>
            </>
          )}

          {asset.sha256 && (
            <>
              <dt>{labels.fingerprint}</dt>
              <dd className="mono">{asset.sha256.slice(0, 12)}</dd>
            </>
          )}

          <dt>{labels.storage}</dt>
          <dd className="mono">{storageText || '—'}</dd>

          <dt>{labels.created}</dt>
          <dd className="mono">{asset.createdAt.slice(0, 10)}</dd>
        </dl>
      </section>
    </article>
  );
}
