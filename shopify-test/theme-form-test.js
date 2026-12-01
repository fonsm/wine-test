// Theme form test (SHOPIFY-FORM-TEST.md): attaches a generated test PDF to the theme's
// own product form as a hidden file field, the way the "Add personalised label" popup
// would do it later. Then the shopper clicks the theme's own "Add to cart".
//
// Paste the whole file into the browser console on a product page of the development
// store. It sends nothing by itself: the PDF only goes to the shop's own cart when you
// click the theme's button. It sends only this generated test PDF, never user data.
// It is a manual test tool, not part of the app. Reloading the page removes the field.
(() => {
  // Name of the line item property, the same as the Flow workflow looks for.
  const PROPERTY = 'Label PDF';
  // 'inside': the file field goes inside the form.
  // 'attribute': the field stays outside the form and points to it with form="<id>",
  // as an app block placed outside the theme's form would have to do it.
  const MODE = 'inside';

  // A one-page PDF of 90 × 120 mm (255 × 340 pt) with one line of text.
  function makePdf(text) {
    const stream = `BT /F1 12 Tf 20 300 Td (${text}) Tj ET`;
    const objects = [
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 255 340] ' +
        '/Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
      `<< /Length ${String(stream.length)} >>\nstream\n${stream}\nendstream`,
    ];
    let pdf = '%PDF-1.4\n';
    const offsets = [];
    objects.forEach((body, i) => {
      offsets.push(pdf.length);
      pdf += `${String(i + 1)} 0 obj\n${body}\nendobj\n`;
    });
    const xref = pdf.length;
    pdf += `xref\n0 ${String(objects.length + 1)}\n0000000000 65535 f \n`;
    for (const offset of offsets) pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
    pdf += `trailer\n<< /Size ${String(objects.length + 1)} /Root 1 0 R >>\n`;
    pdf += `startxref\n${String(xref)}\n%%EOF\n`;
    return new Blob([pdf], { type: 'application/pdf' });
  }

  if (!location.pathname.includes('/products/')) {
    console.error('Open a product page first (an address with /products/ in it).');
    return;
  }

  // The theme's product forms: every form that posts to /cart/add and has a variant id.
  // A page can have more than one (for example a sticky bar or quick add).
  const forms = [...document.querySelectorAll('form')].filter(
    (form) =>
      /\/cart\/add\/?$/.test(new URL(form.action, location.href).pathname) &&
      form.querySelector('[name="id"]') !== null,
  );
  if (forms.length === 0) {
    console.error('No product form found (a form with action …/cart/add and a field "id").');
    return;
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const file = new File(
    [makePdf(`Wine Label Wizard theme form test ${stamp}`)],
    `label-test-${stamp}.pdf`,
    { type: 'application/pdf' },
  );

  forms.forEach((form, i) => {
    // Not form.id: a product form has a field named "id" (the variant), and form.id
    // returns that field instead of the form's own id.
    const formId = form.getAttribute('id') ?? '';
    form.querySelectorAll('[data-wlw-form-test]').forEach((old) => {
      old.remove();
    });
    document.querySelectorAll(`[data-wlw-form-test="${String(i)}"]`).forEach((old) => {
      old.remove();
    });
    const input = document.createElement('input');
    input.type = 'file';
    input.name = `properties[${PROPERTY}]`;
    input.hidden = true;
    input.dataset.wlwFormTest = String(i);
    const transfer = new DataTransfer();
    transfer.items.add(file);
    input.files = transfer.files;
    if (MODE === 'attribute') {
      if (formId === '') {
        console.error(`Form ${String(i + 1)} has no id, so form="<id>" cannot point to it.`);
        return;
      }
      input.setAttribute('form', formId);
      document.body.append(input);
    } else {
      form.append(input);
    }
    const sent = new FormData(form).get(input.name);
    console.log(
      `Form ${String(i + 1)} of ${String(forms.length)} (id "${formId}"): file field added, ` +
        `the form's own data ${sent instanceof File ? 'includes' : 'does NOT include'} the PDF.`,
      form,
    );
  });

  // Watch the theme's request, to see what it sends. This only reads, it changes nothing.
  if (!window.__wlwFormTestFetch) {
    const original = window.fetch.bind(window);
    window.__wlwFormTestFetch = original;
    window.fetch = async (resource, options) => {
      const url = resource instanceof Request ? resource.url : String(resource);
      const response = await original(resource, options);
      if (/\/cart\/add/.test(url)) {
        const body = options?.body;
        const kind = body instanceof FormData ? 'FormData' : typeof body;
        const hasFile =
          body instanceof FormData && body.get(`properties[${PROPERTY}]`) instanceof File;
        console.log(
          `The theme sent ${url} as ${kind}; the PDF is ${hasFile ? 'included' : 'NOT included'}.`,
        );
        response
          .clone()
          .text()
          .then((text) => {
            console.log(`Shop's answer: HTTP ${String(response.status)}`, text.slice(0, 2000));
          })
          .catch(() => undefined);
      }
      return response;
    };
  }

  console.log(
    `Ready (${file.name}). Now click the theme's own "Add to cart" button. ` +
      'Then run the check below, or open the cart.',
  );
  console.log(
    "Check: fetch('/cart.js').then((r) => r.json()).then((c) => " +
      "console.table(c.items.map((i) => ({ title: i.title, variant: i.variant_title, pdf: i.properties?.['Label PDF'] }))))",
  );
})();
