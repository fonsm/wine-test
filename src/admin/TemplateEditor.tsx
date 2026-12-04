// Editing one label template in the admin: the designer at the bottle's label size and with its
// shape (no bottle or size choice, no print download), the template's name, and "Save in the
// shop", which writes it to the shop's "Label template" entry (a new one is created and linked).
import { useId, useState } from 'react';
import { Editor } from '../editor/Editor';
import { resizeLabel } from '../editor/operations';
import { useEditorState } from '../editor/useEditorState';
import { useT } from '../i18n/I18nContext';
import { createEmptyDesign, type Design } from '../model/schema';
import { LABEL_HEIGHT_MM, LABEL_WIDTH_MM } from '../print/geometry';
import { LazyBottlePreview } from '../preview/LazyBottlePreview';
import {
  MAX_TEMPLATE_BYTES,
  TemplateTooLargeError,
  createTemplate,
  saveTemplate,
  type AdminBottle,
  type AdminTemplate,
} from './api';
import { storedDesign } from './TemplateList';

interface TemplateEditorProps {
  bottle: AdminBottle;
  /** The template to edit, or null for a new one. */
  template: AdminTemplate | null;
  onBack: () => void;
  /** A new template was created and linked: the bottle's new list. */
  onTemplateIds: (ids: string[]) => void;
}

type Status =
  | { kind: 'idle' }
  | { kind: 'saving' }
  | { kind: 'saved'; design: Design }
  | { kind: 'failed'; message: string };

/** The design to start with, at the bottle's label size and with its shape. */
function startDesign(bottle: AdminBottle, template: AdminTemplate | null): Design | null {
  const size = bottle.labelSize ?? { widthMm: LABEL_WIDTH_MM, heightMm: LABEL_HEIGHT_MM };
  const stored = template ? storedDesign(template) : createEmptyDesign();
  if (!stored) return null;
  return { ...resizeLabel(stored, size), bottleId: bottle.shape };
}

export function TemplateEditor(props: TemplateEditorProps) {
  const t = useT();
  const start = startDesign(props.bottle, props.template);
  if (!start) {
    return (
      <section className="admin-panel">
        <button type="button" className="admin-back" onClick={props.onBack}>
          ← {props.bottle.name}
        </button>
        <p role="alert" className="admin-error">
          {t('admin:brokenDesign')}
        </p>
      </section>
    );
  }
  return <TemplateDesigner {...props} start={start} />;
}

function TemplateDesigner({
  bottle,
  template,
  onBack,
  onTemplateIds,
  start,
}: TemplateEditorProps & { start: Design }) {
  const t = useT();
  const nameId = useId();
  const [state, dispatch] = useEditorState(start);
  const [name, setName] = useState(template?.name ?? t('admin:defaultName'));
  const [savedId, setSavedId] = useState<string | null>(template?.id ?? null);
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const design = state.history.present;

  // "Saved" only while the design is still the one that was saved.
  const shown: Status =
    status.kind === 'saved' && status.design !== design ? { kind: 'idle' } : status;

  async function save() {
    if (status.kind === 'saving') return;
    setStatus({ kind: 'saving' });
    const label = name.trim() || t('admin:defaultName');
    try {
      if (savedId) {
        await saveTemplate(savedId, label, design);
      } else {
        const id = await createTemplate(bottle, label, design);
        setSavedId(id);
        onTemplateIds([...bottle.templateIds, id]);
      }
      setStatus({ kind: 'saved', design });
    } catch (error) {
      setStatus({
        kind: 'failed',
        message:
          error instanceof TemplateTooLargeError
            ? t('admin:tooLarge', {
                size: Math.ceil(error.bytes / 1000),
                max: MAX_TEMPLATE_BYTES / 1000,
              })
            : t('admin:saveFailed', {
                details: error instanceof Error ? error.message : String(error),
              }),
      });
    }
  }

  return (
    <section className="admin-panel">
      <div className="admin-editor-bar">
        <button type="button" className="admin-back" onClick={onBack}>
          ← {bottle.name}
        </button>
        <div className="editor-field admin-name">
          <label htmlFor={nameId}>{t('admin:templateName')}</label>
          <input
            id={nameId}
            type="text"
            value={name}
            maxLength={80}
            onChange={(event) => {
              setName(event.target.value);
              setStatus({ kind: 'idle' });
            }}
          />
        </div>
        <button
          type="button"
          className="export-primary"
          aria-disabled={status.kind === 'saving'}
          onClick={() => void save()}
        >
          {t('admin:save')}
        </button>
        {shown.kind !== 'idle' && (
          <p
            role={shown.kind === 'failed' ? 'alert' : 'status'}
            className={shown.kind === 'failed' ? 'admin-error' : 'admin-saved'}
          >
            {shown.kind === 'saving'
              ? t('admin:saving')
              : shown.kind === 'saved'
                ? t('admin:saved')
                : shown.message}
          </p>
        )}
      </div>
      <Editor
        state={state}
        dispatch={dispatch}
        fixedBottle
        fixedLabelSize={design.labelSize}
        collarAllowed={false}
        printDownload={false}
        preview={<LazyBottlePreview design={design} />}
      />
    </section>
  );
}
