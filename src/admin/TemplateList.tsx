// One bottle's label templates in the admin: a drawn preview each, edit, remove from the bottle
// (after a confirmation; the template itself stays), and a new template.
import { useEffect, useId, useState } from 'react';
import { useT } from '../i18n/I18nContext';
import type { Design } from '../model/schema';
import { parseDesignJson } from '../model/serialize';
import { useLiveThumbnail } from '../templates/liveThumbnail';
import { AddTemplate } from './AddTemplate';
import { loadTemplates, setBottleTemplates, type AdminBottle, type AdminTemplate } from './api';

interface TemplateListProps {
  bottle: AdminBottle;
  onBack: () => void;
  /** A template to edit, or null for a new one. */
  onEdit: (template: AdminTemplate | null) => void;
  /** The bottle's template list changed in the shop. */
  onTemplateIds: (ids: string[]) => void;
}

/** The stored design, checked; null if it is broken. */
export function storedDesign(template: AdminTemplate): Design | null {
  const loaded = parseDesignJson(JSON.stringify(template.design));
  return loaded.ok ? loaded.design : null;
}

export function TemplatePreview({ template }: { template: AdminTemplate }) {
  const design = storedDesign(template);
  return design ? <DrawnPreview design={design} /> : <span className="admin-preview" />;
}

function DrawnPreview({ design }: { design: Design }) {
  const src = useLiveThumbnail(design, true);
  const { widthMm, heightMm } = design.labelSize;
  return (
    <span
      className="admin-preview"
      style={{ aspectRatio: `${String(widthMm)} / ${String(heightMm)}` }}
    >
      {src && <img src={src} alt="" />}
    </span>
  );
}

export function TemplateList({ bottle, onBack, onEdit, onTemplateIds }: TemplateListProps) {
  const t = useT();
  const listId = useId();
  const [templates, setTemplates] = useState<AdminTemplate[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    let active = true;
    loadTemplates(bottle.templateIds)
      .then((loaded) => {
        if (active) setTemplates(loaded);
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : String(reason));
      });
    return () => {
      active = false;
    };
  }, [bottle.templateIds]);

  async function unlink(id: string) {
    const remaining = bottle.templateIds.filter((each) => each !== id);
    try {
      await setBottleTemplates(bottle.id, remaining);
      setConfirming(null);
      setTemplates((current) => current?.filter((each) => each.id !== id) ?? null);
      onTemplateIds(remaining);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  }

  /** Links an existing template after the bottle's others. */
  async function addExisting(template: AdminTemplate) {
    const ids = [...bottle.templateIds, template.id];
    await setBottleTemplates(bottle.id, ids);
    setTemplates((current) => [...(current ?? []), template]);
    onTemplateIds(ids);
    setAdding(false);
  }

  return (
    <section className="admin-panel">
      <button type="button" className="admin-back" onClick={onBack}>
        ← {t('admin:back')}
      </button>
      <h2>{bottle.name}</h2>
      {!bottle.labelSize && <p className="editor-hint">{t('admin:sizeDefault')}</p>}
      {error && (
        <p role="alert" className="admin-error">
          {t('admin:saveFailed', { details: error })}
        </p>
      )}
      <h3 id={listId}>{t('admin:templates')}</h3>
      {templates === null && !error && <p role="status">{t('admin:loadingTemplates')}</p>}
      {templates?.length === 0 && <p>{t('admin:noTemplates')}</p>}
      {templates && templates.length > 0 && (
        <ul className="admin-templates" aria-labelledby={listId}>
          {templates.map((template) => (
            <li key={template.id}>
              <TemplatePreview template={template} />
              {/* The name is the shop's own text. */}
              <strong>{template.name}</strong>
              <span className="admin-actions">
                <button
                  type="button"
                  aria-label={`${t('admin:edit')}: ${template.name}`}
                  onClick={() => {
                    onEdit(template);
                  }}
                >
                  {t('admin:edit')}
                </button>
                {confirming === template.id ? (
                  <>
                    <button type="button" onClick={() => void unlink(template.id)}>
                      {t('admin:confirmUnlink')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirming(null);
                      }}
                    >
                      {t('admin:cancel')}
                    </button>
                    <span className="editor-hint">{t('admin:unlinkHint')}</span>
                  </>
                ) : (
                  <button
                    type="button"
                    aria-label={`${t('admin:unlink')}: ${template.name}`}
                    onClick={() => {
                      setConfirming(template.id);
                    }}
                  >
                    {t('admin:unlink')}
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className="admin-actions">
        <button
          type="button"
          className="export-primary"
          onClick={() => {
            onEdit(null);
          }}
        >
          {t('admin:newTemplate')}
        </button>
        <button
          type="button"
          aria-expanded={adding}
          onClick={() => {
            setAdding(!adding);
          }}
        >
          {t('admin:addExisting')}
        </button>
      </div>
      {adding && (
        <AddTemplate
          bottle={bottle}
          onAdd={addExisting}
          onClose={() => {
            setAdding(false);
          }}
        />
      )}
    </section>
  );
}
