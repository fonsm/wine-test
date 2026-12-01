// "Save label" in the popup of a shop page (AGENTS.md, "Order upload"): creates the label's
// print PDF and hands it to the page (LabelOption), which attaches it to the theme's product
// form. Nothing is sent here. A notice before the button says what happens with the PDF.
import { useId, useState } from 'react';
import { useT } from '../i18n/I18nContext';
import type { Design } from '../model/schema';
import type { ExportOptions } from '../export/plan';

/**
 * The PDF the shop prints from: the page is the label size, with bleed (as for a print shop).
 * An assumption in README.md.
 */
export const ORDER_PDF_OPTIONS: ExportOptions = { layout: 'shop', bleed: true };

/** pdf-lib and the export code are loaded on the first use only. */
const loadExport = () => import('../export/exportPdf');

export interface LabelSave {
  /**
   * Called when "Save label" is clicked. Returns what to call with the PDF and the design it was
   * made from (for the small preview), once the PDF is ready; the page drops it if the popup was
   * closed in the meantime.
   */
  start: () => (pdf: Uint8Array, design: Design) => void;
}

export function SaveLabelPanel({ design, save }: { design: Design; save: LabelSave }) {
  const t = useT();
  const headingId = useId();
  const noticeId = useId();
  const [status, setStatus] = useState<'idle' | 'working' | 'error'>('idle');

  async function run() {
    if (status === 'working') return;
    setStatus('working');
    const done = save.start();
    try {
      const { createLabelPdf } = await loadExport();
      const pdf = await createLabelPdf(design, ORDER_PDF_OPTIONS, t('export:labelTitle'));
      setStatus('idle');
      done(pdf.bytes, design);
    } catch {
      setStatus('error');
    }
  }

  return (
    <section className="editor-section export-panel save-label-panel" aria-labelledby={headingId}>
      <h2 id={headingId}>{t('export:label.saveTitle')}</h2>
      <p id={noticeId} className="export-instructions">
        {t('export:label.saveNotice')}
      </p>
      <div className="export-buttons">
        <button
          type="button"
          className="export-primary"
          aria-describedby={noticeId}
          // Not `disabled`: a disabled button loses the focus, and keyboard and screen reader
          // users would be thrown out of the popup while the PDF is made.
          aria-disabled={status === 'working'}
          onClick={() => void run()}
        >
          {t('export:label.save')}
        </button>
      </div>
      {status !== 'idle' && (
        <p role={status === 'error' ? 'alert' : 'status'} data-testid="save-label-status">
          {status === 'working' ? t('export:label.saving') : t('export:label.failed')}
        </p>
      )}
    </section>
  );
}
