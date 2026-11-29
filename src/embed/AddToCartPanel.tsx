// "Add to cart" in a shop page (AGENTS.md, "Order upload"): creates the label's print PDF and
// adds the product with it to the shop's cart. A notice before the button says what is sent.
import { useId, useState } from 'react';
import { useT } from '../i18n/I18nContext';
import type { Design } from '../model/schema';
import type { ExportOptions } from '../export/plan';
import { addLabelToCart } from './cart';
import type { CartConfig } from './config';

/**
 * The PDF the shop prints from: the page is the label size, with bleed (as for a print shop).
 * An assumption in README.md.
 */
export const ORDER_PDF_OPTIONS: ExportOptions = { layout: 'shop', bleed: true };

type Status = 'idle' | 'working' | 'done' | 'error';

/** pdf-lib and the export code are loaded on the first use only. */
const loadExport = () => import('../export/exportPdf');

export function AddToCartPanel({ design, cart }: { design: Design; cart: CartConfig }) {
  const t = useT();
  const headingId = useId();
  const noticeId = useId();
  const [status, setStatus] = useState<Status>('idle');

  async function add() {
    setStatus('working');
    try {
      const { createLabelPdf } = await loadExport();
      const pdf = await createLabelPdf(design, ORDER_PDF_OPTIONS, t('export:labelTitle'));
      const result = await addLabelToCart(cart, pdf.bytes);
      setStatus(result.ok ? 'done' : 'error');
    } catch {
      setStatus('error');
    }
  }

  return (
    <section className="editor-section export-panel cart-panel" aria-labelledby={headingId}>
      <h2 id={headingId}>{t('export:cart.title')}</h2>
      <p id={noticeId} className="export-instructions">
        {t('export:cart.notice')}
      </p>
      <div className="export-buttons">
        <button
          type="button"
          className="export-primary"
          aria-describedby={noticeId}
          disabled={status === 'working'}
          onClick={() => void add()}
        >
          {t('export:cart.add')}
        </button>
      </div>
      {status !== 'idle' && (
        <p role={status === 'error' ? 'alert' : 'status'} data-testid="cart-status">
          {status === 'working' && t('export:cart.working')}
          {status === 'error' && t('export:cart.failed')}
          {status === 'done' && (
            <>
              {t('export:cart.done')} <a href={cart.cartUrl}>{t('export:cart.viewCart')}</a>
            </>
          )}
        </p>
      )}
    </section>
  );
}
