// "Add existing template": the shop's templates this bottle does not have yet, those for the
// bottle's label size first, searchable by name. Adding links one after the bottle's others, so
// the shop owner never has to edit the Bottle entry itself.
import { useEffect, useId, useState } from 'react';
import { useT } from '../i18n/I18nContext';
import { listAllTemplates, type AdminBottle, type AdminTemplate } from './api';
import { TemplatePreview, storedDesign } from './TemplateList';

interface AddTemplateProps {
  bottle: AdminBottle;
  onAdd: (template: AdminTemplate) => Promise<void>;
  onClose: () => void;
}

const sizeText = (size: { widthMm: number; heightMm: number }) =>
  `${String(size.widthMm)} × ${String(size.heightMm)} mm`;

export function AddTemplate({ bottle, onAdd, onClose }: AddTemplateProps) {
  const t = useT();
  const listId = useId();
  const searchId = useId();
  const [all, setAll] = useState<AdminTemplate[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [adding, setAdding] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    listAllTemplates()
      .then((templates) => {
        if (active) setAll(templates);
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : String(reason));
      });
    return () => {
      active = false;
    };
  }, []);

  /** The size a template was made for, if it differs from the bottle's. */
  function otherSize(template: AdminTemplate): string | null {
    const size = storedDesign(template)?.labelSize;
    if (!size || !bottle.labelSize) return null;
    const same =
      size.widthMm === bottle.labelSize.widthMm && size.heightMm === bottle.labelSize.heightMm;
    return same ? null : sizeText(size);
  }

  const query = search.trim().toLowerCase();
  const choices = (all ?? [])
    .filter((template) => !bottle.templateIds.includes(template.id))
    .filter((template) => template.name.toLowerCase().includes(query))
    // Those for this bottle's size first.
    .sort((a, b) => Number(otherSize(a) !== null) - Number(otherSize(b) !== null));

  async function add(template: AdminTemplate) {
    if (adding) return;
    setAdding(template.id);
    try {
      await onAdd(template);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setAdding(null);
    }
  }

  return (
    <section className="admin-add" aria-labelledby={listId}>
      <div className="admin-add-head">
        <h3 id={listId}>{t('admin:otherTemplates')}</h3>
        <button type="button" onClick={onClose}>
          {t('admin:close')}
        </button>
      </div>
      {error && (
        <p role="alert" className="admin-error">
          {t('admin:saveFailed', { details: error })}
        </p>
      )}
      {all === null && !error && <p role="status">{t('admin:loadingOther')}</p>}
      {all !== null && (
        <div className="editor-field">
          <label htmlFor={searchId}>{t('admin:search')}</label>
          <input
            id={searchId}
            type="search"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
            }}
          />
        </div>
      )}
      {all !== null && choices.length === 0 && !query && <p>{t('admin:noOtherTemplates')}</p>}
      {choices.length > 0 && (
        <ul className="admin-templates" aria-labelledby={listId}>
          {choices.map((template) => {
            const size = otherSize(template);
            return (
              <li key={template.id}>
                <TemplatePreview template={template} />
                {/* The name is the shop's own text. */}
                <strong>{template.name}</strong>
                <span className="admin-actions">
                  <button
                    type="button"
                    aria-label={`${t('admin:add')}: ${template.name}`}
                    aria-disabled={adding !== null}
                    onClick={() => void add(template)}
                  >
                    {t('admin:add')}
                  </button>
                  {size && <span className="editor-hint">{t('admin:otherSize', { size })}</span>}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
