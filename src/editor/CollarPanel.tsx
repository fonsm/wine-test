// The collar label (neck band): a switch, off by default, so the editor stays as it was for
// shoppers who do not want one. Switched on, it shows the collar's text and background colour,
// already filled in from the label (src/collar/defaults.ts).
import { useId } from 'react';
import { useT } from '../i18n/I18nContext';
import { MAX_COLLAR_TEXT_LENGTH, type Design } from '../model/schema';

interface CollarPanelProps {
  collar: Design['collar'];
  onSwitch: (enabled: boolean) => void;
  /** `merge`: typing (or dragging the colour) in a row becomes one undo step. */
  onChange: (patch: Partial<Omit<Design['collar'], 'enabled'>>, merge: boolean) => void;
}

export function CollarPanel({ collar, onSwitch, onChange }: CollarPanelProps) {
  const t = useT();
  const titleId = useId();
  const hintId = useId();
  const textId = useId();
  const colorId = useId();
  return (
    <section className="editor-section collar-panel" aria-labelledby={titleId}>
      <h2 id={titleId}>{t('editor:collar.title')}</h2>
      <label className="collar-check">
        <input
          type="checkbox"
          checked={collar.enabled}
          aria-describedby={hintId}
          onChange={(event) => {
            onSwitch(event.target.checked);
          }}
        />
        <span>{t('editor:collar.enable')}</span>
      </label>
      <p id={hintId} className="editor-hint">
        {t('editor:collar.hint')}
      </p>
      {collar.enabled && (
        <>
          <div className="editor-field">
            <label htmlFor={textId}>{t('editor:collar.text')}</label>
            <input
              id={textId}
              type="text"
              value={collar.text}
              maxLength={MAX_COLLAR_TEXT_LENGTH}
              onChange={(event) => {
                onChange({ text: event.target.value }, true);
              }}
            />
          </div>
          <div className="editor-field">
            <label htmlFor={colorId}>{t('editor:collar.background')}</label>
            <input
              id={colorId}
              type="color"
              value={collar.background}
              onChange={(event) => {
                onChange({ background: event.target.value }, true);
              }}
            />
          </div>
        </>
      )}
    </section>
  );
}
