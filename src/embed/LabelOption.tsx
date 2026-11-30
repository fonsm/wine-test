// The personalised label on a shop's product page (AGENTS.md, "Order upload"): a checkbox
// below the theme's own "Add to cart". Ticking it opens the designer in a popup; "Save label"
// there attaches the PDF to the theme's product form and selects the personalised variant
// (themeForm.ts). Unticking selects the original label and removes the PDF. The design stays
// in memory until the page is reloaded, so "Edit label" opens it again.
import { useEffect, useId, useRef, useState } from 'react';
import { App } from '../App';
import type { Language } from '../i18n';
import { useT } from '../i18n/I18nContext';
import './label.css';
import { ROOT_CLASS } from './shadowCss';
import type { ThemeForm, ThemeFormState } from './themeForm';

interface LabelOptionProps {
  themeForm: ThemeForm;
  language: Language;
  initialBottleId?: string;
}

export function LabelOption({ themeForm, language, initialBottleId }: LabelOptionProps) {
  const t = useT();
  const noticeId = useId();
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [state, setState] = useState<ThemeFormState>(() => themeForm.state());
  const [refused, setRefused] = useState(false);
  // The designer is created on the first opening, then kept (with the design) while closed.
  const [opened, setOpened] = useState(false);

  useEffect(() => {
    const stopState = themeForm.subscribe((next) => {
      setState(next);
      if (next.saved || !next.personalised) setRefused(false);
    });
    const stopRefused = themeForm.onRefused(() => {
      setRefused(true);
    });
    const stop = themeForm.start();
    return () => {
      stopState();
      stopRefused();
      stop();
    };
  }, [themeForm]);

  const checked = state.personalised && state.saved;

  function open() {
    setOpened(true);
    dialog.current?.showModal();
  }

  function toggle() {
    if (checked) {
      themeForm.setPdf(null);
      themeForm.choose('original');
    } else {
      open();
    }
  }

  function save(pdf: Uint8Array) {
    themeForm.setPdf(pdf);
    themeForm.choose('personalised');
    dialog.current?.close();
  }

  return (
    <div className="label-option">
      <label className="label-option-check">
        <input type="checkbox" checked={checked} aria-describedby={noticeId} onChange={toggle} />{' '}
        {t('export:label.checkbox')}
      </label>
      <p id={noticeId} className="label-option-notice">
        {t('export:label.notice')}
      </p>
      {state.saved && (
        <button type="button" className="label-option-edit" onClick={open}>
          {t('export:label.edit')}
        </button>
      )}
      {refused && (
        <p role="alert" className="label-option-alert">
          {t('export:label.required')}
        </p>
      )}
      <dialog ref={dialog} className="label-dialog" aria-labelledby={titleId}>
        <div className="label-dialog-header">
          <h2 id={titleId}>{t('export:label.dialogTitle')}</h2>
          <button
            type="button"
            className="label-dialog-close"
            onClick={() => dialog.current?.close()}
          >
            {t('export:label.close')}
          </button>
        </div>
        {opened && (
          // Its own root: the app's layout follows the popup's width, not the product column's.
          <div className="label-dialog-body">
            <div className={ROOT_CLASS}>
              <App
                embedded
                language={language}
                initialBottleId={initialBottleId}
                labelSave={{ onSave: save }}
              />
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
