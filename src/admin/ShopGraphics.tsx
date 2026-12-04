// The shop's own graphics (AGENTS.md, "Shop graphics"): the "Graphic" entries with a preview,
// and uploading a new SVG drawing. The file is checked here first (src/graphics/check.ts);
// only a plain drawing is uploaded, through Shopify's staged upload, into the shop's Files.
import { useEffect, useId, useState } from 'react';
import { useT } from '../i18n/I18nContext';
import { SHOP_GRAPHIC_PREFIX } from '../graphics/library';
import { cachedGraphicSvg, graphicDataUrl, loadGraphicSvg } from '../graphics/load';
import { SvgRefusedError, publishEntry, uploadShopGraphic, type AdminShopGraphic } from './api';

export type ShopGraphicsState =
  | { kind: 'loading' }
  | {
      kind: 'ready';
      graphics: AdminShopGraphic[];
      /** The shop page can read the Graphic entries (storefront access). */
      shopSees: boolean;
    }
  | { kind: 'failed'; details: string };

interface ShopGraphicsProps {
  state: ShopGraphicsState;
  onUploaded: (graphic: AdminShopGraphic) => void;
  /** A draft graphic was made active. */
  onPublished: (id: string) => void;
  onBack: () => void;
}

type Upload =
  | { kind: 'idle' }
  | { kind: 'uploading' }
  | { kind: 'uploaded'; name: string }
  | { kind: 'failed'; message: string };

function Preview({ graphic }: { graphic: AdminShopGraphic }) {
  const id = `${SHOP_GRAPHIC_PREFIX}${graphic.handle}`;
  const [, setLoaded] = useState(0);
  useEffect(() => {
    let active = true;
    void loadGraphicSvg(id).then(() => {
      if (active) setLoaded((count) => count + 1);
    });
    return () => {
      active = false;
    };
  }, [id]);
  const svg = cachedGraphicSvg(id);
  return (
    <span className="admin-preview admin-graphic-preview">
      {svg && (
        <img src={graphicDataUrl(svg, graphic.oneColour ? 'one' : 'multi', '#1a1a1a')} alt="" />
      )}
    </span>
  );
}

export function ShopGraphics({ state, onUploaded, onPublished, onBack }: ShopGraphicsProps) {
  const t = useT();
  const listId = useId();
  const fileId = useId();
  const fileHintId = useId();
  const nameId = useId();
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState('');
  const [oneColour, setOneColour] = useState(true);
  const [upload, setUpload] = useState<Upload>({ kind: 'idle' });
  const [publishError, setPublishError] = useState<string | null>(null);

  async function publish(id: string) {
    setPublishError(null);
    try {
      await publishEntry(id);
      onPublished(id);
    } catch (error) {
      setPublishError(error instanceof Error ? error.message : String(error));
    }
  }

  async function submit() {
    if (!file || upload.kind === 'uploading') return;
    const label = name.trim() || file.name.replace(/\.svg$/i, '');
    setUpload({ kind: 'uploading' });
    try {
      const graphic = await uploadShopGraphic({ file, name: label, oneColour });
      setUpload({ kind: 'uploaded', name: label });
      onUploaded(graphic);
    } catch (error) {
      setUpload({
        kind: 'failed',
        message:
          error instanceof SvgRefusedError
            ? t('admin:refused', { details: error.problems.join(', ') })
            : t('admin:uploadFailed', {
                details: error instanceof Error ? error.message : String(error),
              }),
      });
    }
  }

  const missing = state.kind === 'failed' && state.details.includes('definition named "Graphic"');

  return (
    <section className="admin-panel">
      <button type="button" className="admin-back" onClick={onBack}>
        ← {t('admin:back')}
      </button>
      <h2 id={listId}>{t('admin:graphics')}</h2>
      <p className="admin-intro">{t('admin:graphicsIntro')}</p>
      {state.kind === 'loading' && <p role="status">{t('admin:loadingGraphics')}</p>}
      {missing && <p className="admin-error">{t('admin:graphicsMissing')}</p>}
      {state.kind === 'failed' && !missing && (
        <p role="alert" className="admin-error">
          {t('admin:uploadFailed', { details: state.details })}
        </p>
      )}
      {state.kind === 'ready' && !state.shopSees && (
        <p className="admin-error">{t('admin:storefrontOff')}</p>
      )}
      {publishError && (
        <p role="alert" className="admin-error">
          {t('admin:uploadFailed', { details: publishError })}
        </p>
      )}
      {state.kind === 'ready' && state.graphics.length === 0 && <p>{t('admin:noGraphics')}</p>}
      {state.kind === 'ready' && state.graphics.length > 0 && (
        <ul className="admin-templates" aria-labelledby={listId}>
          {state.graphics.map((graphic) => (
            <li key={graphic.id}>
              <Preview graphic={graphic} />
              {/* The name is the shop's own text. */}
              <strong>{graphic.name}</strong>
              <span className="admin-actions">
                <span className="editor-hint">
                  {graphic.oneColour ? t('admin:oneColourShort') : t('admin:ownColours')}
                </span>
                {!graphic.active && (
                  <>
                    <span className="admin-error">{t('admin:draft')}</span>
                    <button
                      type="button"
                      aria-label={`${t('admin:publish')}: ${graphic.name}`}
                      onClick={() => void publish(graphic.id)}
                    >
                      {t('admin:publish')}
                    </button>
                  </>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      {state.kind === 'ready' && (
        <form
          className="admin-add"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
          noValidate
        >
          <h3>{t('admin:uploadGraphic')}</h3>
          <div className="editor-field">
            <label htmlFor={fileId}>{t('admin:graphicFile')}</label>
            <input
              id={fileId}
              type="file"
              accept=".svg,image/svg+xml"
              aria-describedby={fileHintId}
              onChange={(event) => {
                const chosen = event.target.files?.[0] ?? null;
                setFile(chosen);
                if (chosen && !name) setName(chosen.name.replace(/\.svg$/i, ''));
                setUpload({ kind: 'idle' });
              }}
            />
            <p id={fileHintId} className="editor-hint">
              {t('admin:graphicFileHint')}
            </p>
          </div>
          <div className="editor-field">
            <label htmlFor={nameId}>{t('admin:graphicName')}</label>
            <input
              id={nameId}
              type="text"
              maxLength={80}
              value={name}
              onChange={(event) => {
                setName(event.target.value);
              }}
            />
          </div>
          <label className="admin-check">
            <input
              type="checkbox"
              checked={oneColour}
              onChange={(event) => {
                setOneColour(event.target.checked);
              }}
            />
            {t('admin:oneColour')}
          </label>
          <button
            type="submit"
            className="export-primary"
            aria-disabled={!file || upload.kind === 'uploading'}
          >
            {t('admin:upload')}
          </button>
          {upload.kind === 'uploading' && <p role="status">{t('admin:uploading')}</p>}
          {upload.kind === 'uploaded' && (
            <p role="status">{t('admin:uploaded', { name: upload.name })}</p>
          )}
          {upload.kind === 'failed' && (
            <p role="alert" className="admin-error">
              {upload.message}
            </p>
          )}
        </form>
      )}
    </section>
  );
}
