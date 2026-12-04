// The template editor's first screen: the shop's bottles, with their shape and label size.
// (The proof of the admin page; editing templates follows.)
import { useEffect, useId, useState } from 'react';
import { useT } from '../i18n/I18nContext';
import { listBottles, type AdminBottle } from './api';
import './admin.css';

type State =
  | { kind: 'loading' }
  | { kind: 'ready'; bottles: AdminBottle[] }
  | { kind: 'failed'; details: string };

export function AdminApp() {
  const t = useT();
  const listId = useId();
  const [state, setState] = useState<State>({ kind: 'loading' });

  useEffect(() => {
    let active = true;
    listBottles()
      .then((bottles) => {
        if (active) setState({ kind: 'ready', bottles });
      })
      .catch((error: unknown) => {
        if (active) {
          setState({
            kind: 'failed',
            details: error instanceof Error ? error.message : String(error),
          });
        }
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="admin">
      <h1>{t('admin:title')}</h1>
      <p className="admin-intro">{t('admin:intro')}</p>
      {state.kind === 'loading' && <p role="status">{t('admin:loading')}</p>}
      {state.kind === 'failed' && (
        <div role="alert" className="admin-error">
          <p>{t('admin:failed')}</p>
          {/* Shopify's message is plain text. */}
          <p>{t('admin:failedHint', { details: state.details })}</p>
        </div>
      )}
      {state.kind === 'ready' && (
        <section aria-labelledby={listId}>
          <h2 id={listId}>{t('admin:bottles')}</h2>
          {state.bottles.length === 0 && <p>{t('admin:noBottles')}</p>}
          <ul className="admin-bottles" aria-labelledby={listId}>
            {state.bottles.map((bottle) => (
              <li key={bottle.id}>
                <strong>{bottle.name}</strong>
                <span>
                  {t('admin:shape')}: <code>{bottle.shape}</code>
                </span>
                <span>
                  {t('admin:labelSize')}:{' '}
                  {bottle.labelSize
                    ? `${String(bottle.labelSize.widthMm)} × ${String(bottle.labelSize.heightMm)} mm`
                    : t('admin:sizeMissing')}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
