import { useEffect, useMemo, useState } from 'react';
import { Download, Maximize2, RefreshCw, X } from 'lucide-react';
import { phyzixDb } from '../services/db';
import {
  GeneratedSolutionDiagram,
  QuestionDiagram,
} from '../types/models';
import { sanitizeSvg } from '../utils/sanitizeSvg';

export interface DiagramViewerProps {
  title?: string;
  caption?: string;
  badgeText?: string;
  fallbackNotice?: string;
  questionDiagram?: QuestionDiagram;
  solutionDiagram?: GeneratedSolutionDiagram;
  onRegenerate?: () => void;
  isRegenerating?: boolean;
}

export function DiagramViewer({
  title,
  caption,
  badgeText,
  fallbackNotice,
  questionDiagram,
  solutionDiagram,
  onRegenerate,
  isRegenerating,
}: DiagramViewerProps) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [blobMimeType, setBlobMimeType] = useState<string>('image/png');
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const blobKey =
    questionDiagram?.source === 'indexeddb_blob'
      ? questionDiagram.blobKey
      : solutionDiagram?.renderKind === 'image_blob'
        ? solutionDiagram.blobKey
        : undefined;

  const staticUrl =
    questionDiagram?.source === 'static_url' ? questionDiagram.url : undefined;

  const rawSvg =
    questionDiagram?.source === 'inline_svg'
      ? questionDiagram.svg
      : solutionDiagram?.renderKind === 'inline_svg'
        ? solutionDiagram.svg
        : undefined;

  const safeSvg = useMemo(() => (rawSvg ? sanitizeSvg(rawSvg) : ''), [rawSvg]);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;

    if (!blobKey) {
      setBlobUrl(null);
      return;
    }

    phyzixDb.getMediaBlob(blobKey).then((record) => {
      if (!active || !record) return;
      objectUrl = URL.createObjectURL(record.blob);
      setBlobUrl(objectUrl);
      setBlobMimeType(record.mimeType || 'image/png');
    });

    return () => {
      active = false;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [blobKey]);

  const imageSrc = blobUrl || staticUrl;
  const resolvedTitle =
    title || solutionDiagram?.title || 'Physics Figure';
  const resolvedCaption =
    caption || solutionDiagram?.caption || questionDiagram?.caption;
  const resolvedNotice = fallbackNotice || solutionDiagram?.fallbackNotice;

  const handleDownload = () => {
    const safeFileName = resolvedTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') || 'phyzix-diagram';

    if (imageSrc) {
      const ext = blobMimeType.includes('jpeg') ? 'jpg' : 'png';
      const link = document.createElement('a');
      link.href = imageSrc;
      link.download = `${safeFileName}.${ext}`;
      link.click();
      return;
    }

    if (safeSvg) {
      const svgBlob = new Blob([safeSvg], { type: 'image/svg+xml' });
      const url = URL.createObjectURL(svgBlob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${safeFileName}.svg`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  };

  if (!imageSrc && !safeSvg) {
    return (
      <div className="diagram-card">
        <div className="diagram-header">
          <span>{resolvedTitle}</span>
          {onRegenerate && (
            <button
              type="button"
              className="btn btn-sm btn-secondary"
              disabled={isRegenerating}
              onClick={onRegenerate}
            >
              <RefreshCw size={13} className={isRegenerating ? 'spin' : ''} />
              Draw
            </button>
          )}
        </div>
        <div className="diagram-caption">
          Diagram asset unavailable offline. Tap Draw or Regenerate to create it.
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="diagram-card">
        <div className="diagram-header">
          <div className="row-gap" style={{ minWidth: 0 }}>
            <span
              style={{
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {resolvedTitle}
            </span>
            {badgeText && <span className="badge badge-teal">{badgeText}</span>}
          </div>
          <div className="diagram-actions">
            {onRegenerate && (
              <button
                type="button"
                className="icon-btn"
                title="Regenerate Diagram"
                aria-label="Regenerate Diagram"
                disabled={isRegenerating}
                onClick={onRegenerate}
              >
                <RefreshCw
                  size={15}
                  className={isRegenerating ? 'spin' : ''}
                />
              </button>
            )}
            <button
              type="button"
              className="icon-btn"
              title="Download diagram"
              aria-label="Download diagram"
              onClick={handleDownload}
            >
              <Download size={15} />
            </button>
            <button
              type="button"
              className="icon-btn"
              title="Zoom fullscreen"
              aria-label="Zoom diagram"
              onClick={() => setLightboxOpen(true)}
            >
              <Maximize2 size={15} />
            </button>
          </div>
        </div>

        <button
          type="button"
          className="diagram-stage"
          aria-label={`Zoom ${resolvedTitle}`}
          onClick={() => setLightboxOpen(true)}
        >
          {imageSrc ? (
            <img src={imageSrc} alt={resolvedCaption || resolvedTitle} />
          ) : (
            <div
              style={{ width: '100%' }}
              dangerouslySetInnerHTML={{ __html: safeSvg }}
            />
          )}
        </button>

        {(resolvedCaption || resolvedNotice) && (
          <div className="diagram-caption">
            {resolvedCaption && <div>{resolvedCaption}</div>}
            {resolvedNotice && (
              <div style={{ color: 'var(--accent-amber)', marginTop: 4 }}>
                {resolvedNotice}
              </div>
            )}
          </div>
        )}
      </div>

      {lightboxOpen && (
        <div
          className="lightbox-overlay"
          role="dialog"
          aria-modal="true"
          aria-label={`${resolvedTitle} fullscreen view`}
        >
          <div className="lightbox-toolbar">
            <strong style={{ fontSize: 15 }}>{resolvedTitle}</strong>
            <div className="row-gap">
              <button
                type="button"
                className="btn btn-sm btn-secondary"
                onClick={handleDownload}
              >
                <Download size={14} />
                Download
              </button>
              <button
                type="button"
                className="icon-btn"
                aria-label="Close fullscreen diagram"
                onClick={() => setLightboxOpen(false)}
              >
                <X size={18} />
              </button>
            </div>
          </div>
          <div className="lightbox-body">
            {imageSrc ? (
              <img src={imageSrc} alt={resolvedCaption || resolvedTitle} />
            ) : (
              <div
                style={{ width: '100%', maxWidth: 640 }}
                dangerouslySetInnerHTML={{ __html: safeSvg }}
              />
            )}
          </div>
          {resolvedCaption && (
            <p
              style={{
                textAlign: 'center',
                color: 'var(--text-secondary)',
                fontSize: 13,
                margin: '8px 0 0',
              }}
            >
              {resolvedCaption}
            </p>
          )}
        </div>
      )}
    </>
  );
}
