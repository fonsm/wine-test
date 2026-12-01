// The personalised label on a shop's product page (AGENTS.md, "Order upload"). Picking
// "Personalised label" in the theme's own variant picker opens the designer in a popup, as
// does "Design label" in this block; "Save label" there attaches the PDF to the theme's product
// form (themeForm.ts). Closing the popup without a saved label goes back to the original label.
// The shop places the block directly below the variant picker, so "Edit label" is next to it.
// The design and the saved label stay in memory until the page is reloaded.
import { useEffect, useId, useRef, useState } from 'react';
import { App } from '../App';
import type { Language } from '../i18n';
import type { Design } from '../model/schema';
import { LazyBottlePreview } from '../preview/LazyBottlePreview';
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
  // The saved label, for the small preview next to "Edit label".
  const [saved, setSaved] = useState<Design | null>(null);
  // Counts the popup's openings and closings. A save that finishes after the popup was closed
  // (the PDF takes a moment) belongs to an earlier opening and is dropped: closing cancels it.
  const currentOpening = useRef(0);
  const editButton = useRef<HTMLButtonElement>(null);
  // Set by a save: "Design label", which had the focus, is gone once the label is saved.
  const focusEdit = useRef(false);

  function open() {
    setOpened(true);
    if (dialog.current && !dialog.current.open) {
      currentOpening.current += 1;
      dialog.current.showModal();
    }
  }

  useEffect(() => {
    const stops = [
      themeForm.subscribe((next) => {
        setState(next);
        if (next.saved || !next.personalised) setRefused(false);
      }),
      themeForm.onRefused(() => {
        setRefused(true);
      }),
      themeForm.onPicked((choice) => {
        if (choice === 'personalised' && !themeForm.state().saved) open();
      }),
      themeForm.start(),
    ];
    return () => {
      for (const stop of stops) stop();
    };
  }, [themeForm]);

  const labelReady = state.personalised && state.saved;

  // The sticky header's and "Save label" bar's heights, for the popup's scroll padding.
  useEffect(() => {
    const popup = dialog.current;
    if (!opened || !popup) return;
    const measure = () => {
      for (const [selector, property] of [
        ['.label-dialog-header', '--label-dialog-header-height'],
        ['.save-label-panel', '--label-dialog-save-height'],
      ] as const) {
        const height = popup.querySelector(selector)?.getBoundingClientRect().height ?? 0;
        popup.style.setProperty(property, `${String(Math.ceil(height))}px`);
      }
    };
    const resized = new ResizeObserver(measure);
    const watch = () => {
      resized.disconnect();
      for (const part of popup.querySelectorAll('.label-dialog-header, .save-label-panel')) {
        resized.observe(part);
      }
      measure();
    };
    // The "Save label" bar appears once the app's lazy parts have loaded.
    const added = new MutationObserver(watch);
    added.observe(popup, { childList: true, subtree: true });
    watch();
    return () => {
      added.disconnect();
      resized.disconnect();
    };
  }, [opened]);

  useEffect(() => {
    if (labelReady && focusEdit.current) editButton.current?.focus();
    focusEdit.current = false;
  }, [labelReady]);

  function design() {
    open();
    themeForm.choose('personalised');
  }

  /** Called when "Save label" is clicked: the save counts only for this opening of the popup. */
  function startSave() {
    const forOpening = currentOpening.current;
    return (pdf: Uint8Array, design: Design) => {
      if (forOpening !== currentOpening.current || !dialog.current?.open) return;
      save(pdf, design);
    };
  }

  function save(pdf: Uint8Array, design: Design) {
    // Only the first save: later, "Edit label" opened the popup and gets the focus back.
    focusEdit.current = !themeForm.state().saved;
    setSaved(design);
    themeForm.setPdf(pdf);
    themeForm.choose('personalised');
    dialog.current?.close();
  }

  /** Closed without a saved label: back to the original label, so the price is right again. */
  function closed() {
    // Any save still running belongs to this opening, which has now ended.
    currentOpening.current += 1;
    if (!themeForm.state().saved) themeForm.choose('original');
  }

  return (
    <div className="label-option">
      {labelReady ? (
        <div className="label-option-ready">
          {saved && <LazyBottlePreview design={saved} small />}
          <div className="label-option-actions">
            <p className="label-option-saved" role="status">
              {t('export:label.saved')}
            </p>
            <button ref={editButton} type="button" className="label-option-button" onClick={open}>
              {t('export:label.edit')}
            </button>
          </div>
        </div>
      ) : (
        <>
          <p id={noticeId} className="label-option-notice">
            {t('export:label.notice')}
          </p>
          <button
            type="button"
            className="label-option-button"
            aria-describedby={noticeId}
            onClick={design}
          >
            {t('export:label.design')}
          </button>
        </>
      )}
      {refused && (
        <p role="alert" className="label-option-alert">
          {t('export:label.required')}
        </p>
      )}
      <dialog ref={dialog} className="label-dialog" aria-labelledby={titleId} onClose={closed}>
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
                labelSave={{ start: startSave }}
              />
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
