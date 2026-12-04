// "Licences": the notices of the open-source libraries and fonts the app ships (their licences
// ask for them to go with every copy). The text is made by the build (scripts/notices.mjs) and
// loaded only when the dialog is opened.
import { useId, useRef, useState } from 'react';
import { useT } from '../i18n/I18nContext';

type Notices =
  { kind: 'closed' } | { kind: 'loading' } | { kind: 'ready'; text: string } | { kind: 'failed' };

export function LicencesButton() {
  const t = useT();
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [notices, setNotices] = useState<Notices>({ kind: 'closed' });

  function open() {
    dialog.current?.showModal();
    if (notices.kind === 'ready') return;
    setNotices({ kind: 'loading' });
    import('virtual:third-party-notices')
      .then((module) => {
        setNotices({ kind: 'ready', text: module.default });
      })
      .catch(() => {
        setNotices({ kind: 'failed' });
      });
  }

  return (
    <div className="licences">
      <button type="button" className="licences-button" onClick={open}>
        {t('editor:licences')}
      </button>
      <dialog
        ref={dialog}
        className="licences-dialog"
        aria-labelledby={titleId}
        // Escape closes only this dialog, not a popup around the app.
        onKeyDown={(event) => {
          if (event.key === 'Escape') event.stopPropagation();
        }}
      >
        <div className="licences-header">
          <h2 id={titleId}>{t('editor:licencesTitle')}</h2>
          <button type="button" onClick={() => dialog.current?.close()}>
            {t('editor:licencesClose')}
          </button>
        </div>
        <p>{t('editor:licencesIntro')}</p>
        {notices.kind === 'loading' && <p role="status">{t('editor:licencesLoading')}</p>}
        {notices.kind === 'failed' && <p role="alert">{t('editor:licencesFailed')}</p>}
        {notices.kind === 'ready' && (
          <pre className="licences-text" data-testid="licence-notices" tabIndex={0}>
            {notices.text}
          </pre>
        )}
      </dialog>
    </div>
  );
}
