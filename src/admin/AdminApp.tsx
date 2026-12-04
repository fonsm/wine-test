// The template editor in the Shopify admin: the shop's bottles; a bottle's label templates;
// one template in the designer. Everything is read from and written to the shop's metaobjects.
import { useEffect, useId, useState } from 'react';
import { useT } from '../i18n/I18nContext';
import { setShopGraphics } from '../graphics/library';
import {
  listBottles,
  listShopGraphics,
  shopSeesGraphics,
  type AdminBottle,
  type AdminShopGraphic,
  type AdminTemplate,
} from './api';
import { ShopGraphics, type ShopGraphicsState } from './ShopGraphics';
import { TemplateEditor } from './TemplateEditor';
import { TemplateList } from './TemplateList';
import './admin.css';

type State =
  | { kind: 'loading' }
  | { kind: 'ready'; bottles: AdminBottle[] }
  | { kind: 'failed'; details: string };

/** Where the shop owner is: the bottles, a bottle's templates, or a template in the designer. */
type View =
  | { kind: 'bottles' }
  | { kind: 'templates'; bottleId: string }
  | { kind: 'editor'; bottleId: string; template: AdminTemplate | null }
  | { kind: 'graphics' };

/** Makes the shop's graphics available to the designer (the template editor's gallery). */
function registerShopGraphics(graphics: readonly AdminShopGraphic[]) {
  setShopGraphics(
    graphics.map(({ handle, name, url, oneColour }) => ({ handle, name, url, oneColour })),
  );
}

export function AdminApp() {
  const t = useT();
  const listId = useId();
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [view, setView] = useState<View>({ kind: 'bottles' });
  const [graphics, setGraphics] = useState<ShopGraphicsState>({ kind: 'loading' });

  // The shop's graphics: optional, so the bottles work without them.
  useEffect(() => {
    let active = true;
    Promise.all([listShopGraphics(), shopSeesGraphics()])
      .then(([list, shopSees]) => {
        registerShopGraphics(list);
        if (active) setGraphics({ kind: 'ready', graphics: list, shopSees });
      })
      .catch((error: unknown) => {
        if (active) {
          setGraphics({
            kind: 'failed',
            details: error instanceof Error ? error.message : String(error),
          });
        }
      });
    return () => {
      active = false;
    };
  }, []);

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

  /** Keeps a bottle's template list in step with the shop after a change. */
  function updateTemplateIds(bottleId: string, templateIds: string[]) {
    setState((current) =>
      current.kind === 'ready'
        ? {
            ...current,
            bottles: current.bottles.map((bottle) =>
              bottle.id === bottleId ? { ...bottle, templateIds } : bottle,
            ),
          }
        : current,
    );
  }

  const bottle =
    state.kind === 'ready' && 'bottleId' in view
      ? state.bottles.find((each) => each.id === view.bottleId)
      : undefined;

  return (
    <main className="admin">
      <h1>{t('admin:title')}</h1>
      {state.kind === 'loading' && <p role="status">{t('admin:loading')}</p>}
      {state.kind === 'failed' && (
        <div role="alert" className="admin-error">
          <p>{t('admin:failed')}</p>
          {/* Shopify's message is plain text. */}
          <p>{t('admin:failedHint', { details: state.details })}</p>
        </div>
      )}
      {bottle && view.kind === 'templates' && (
        <TemplateList
          bottle={bottle}
          onBack={() => {
            setView({ kind: 'bottles' });
          }}
          onEdit={(template) => {
            setView({ kind: 'editor', bottleId: bottle.id, template });
          }}
          onTemplateIds={(ids) => {
            updateTemplateIds(bottle.id, ids);
          }}
        />
      )}
      {bottle && view.kind === 'editor' && (
        <TemplateEditor
          bottle={bottle}
          template={view.template}
          onBack={() => {
            setView({ kind: 'templates', bottleId: bottle.id });
          }}
          onTemplateIds={(ids) => {
            updateTemplateIds(bottle.id, ids);
          }}
        />
      )}
      {view.kind === 'graphics' && (
        <ShopGraphics
          state={graphics}
          onBack={() => {
            setView({ kind: 'bottles' });
          }}
          onUploaded={(graphic) => {
            setGraphics((current) => {
              const list = [...(current.kind === 'ready' ? current.graphics : []), graphic];
              registerShopGraphics(list);
              return {
                kind: 'ready',
                graphics: list,
                shopSees: current.kind !== 'ready' || current.shopSees,
              };
            });
          }}
          onPublished={(id) => {
            setGraphics((current) =>
              current.kind === 'ready'
                ? {
                    ...current,
                    graphics: current.graphics.map((graphic) =>
                      graphic.id === id ? { ...graphic, active: true } : graphic,
                    ),
                  }
                : current,
            );
          }}
        />
      )}
      {state.kind === 'ready' && view.kind === 'bottles' && (
        <section aria-labelledby={listId}>
          <p className="admin-intro">{t('admin:intro')}</p>
          <h2 id={listId}>{t('admin:bottles')}</h2>
          {state.bottles.length === 0 && <p>{t('admin:noBottles')}</p>}
          <ul className="admin-bottles" aria-labelledby={listId}>
            {state.bottles.map((each) => (
              <li key={each.id}>
                <button
                  type="button"
                  onClick={() => {
                    setView({ kind: 'templates', bottleId: each.id });
                  }}
                >
                  <strong>{each.name}</strong>
                  <span>
                    {t('admin:shape')}: <code>{each.shape}</code>
                  </span>
                  <span>
                    {t('admin:labelSize')}:{' '}
                    {each.labelSize
                      ? `${String(each.labelSize.widthMm)} × ${String(each.labelSize.heightMm)} mm`
                      : t('admin:sizeMissing')}
                  </span>
                  <span>
                    {t('admin:templates')}: {each.templateIds.length}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <h2>{t('admin:graphics')}</h2>
          <p>{t('admin:graphicsIntro')}</p>
          <button
            type="button"
            onClick={() => {
              setView({ kind: 'graphics' });
            }}
          >
            {t('admin:manageGraphics')}
          </button>
        </section>
      )}
    </main>
  );
}
