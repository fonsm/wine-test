// Order flow test (SHOPIFY-ORDER-TEST.md): adds a generated test PDF to the cart as a
// line item property, the way the designer would do it later.
//
// Paste the whole file into the browser console on a product page of the development
// store. It sends only this generated test PDF to the shop's own domain, never user data.
// It is a manual test tool, not part of the app.
(async () => {
  // Name of the line item property. A name starting with "_" is hidden in most carts.
  const PROPERTY = 'Label PDF';
  // Extra size in MB, to find the upload limit (for example 5, 10, 20). 0 = tiny PDF.
  const PAD_MB = 0;

  // A one-page PDF of 90 × 120 mm (255 × 340 pt) with one line of text.
  function makePdf(text, padBytes) {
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
    // Padding goes after the end marker as a comment, so the PDF stays readable.
    if (padBytes > 0) pdf += `%${'x'.repeat(padBytes)}\n`;
    return new Blob([pdf], { type: 'application/pdf' });
  }

  const productPath = location.pathname.replace(/\/$/, '');
  if (!productPath.includes('/products/')) {
    console.error('Open a product page first (an address with /products/ in it).');
    return;
  }

  const product = await (await fetch(`${productPath}.js`)).json();
  const variant = product.variants.find((v) => v.available) ?? product.variants[0];
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const file = new File(
    [makePdf(`Wine Label Wizard upload test ${stamp}`, PAD_MB * 1024 * 1024)],
    `label-test-${stamp}.pdf`,
    { type: 'application/pdf' },
  );

  const form = new FormData();
  form.append('id', String(variant.id));
  form.append('quantity', '1');
  form.append(`properties[${PROPERTY}]`, file);

  const root = window.Shopify?.routes?.root ?? '/';
  console.log(
    `Adding "${product.title}" (${variant.title}) with ${file.name}, ` +
      `${(file.size / 1024 / 1024).toFixed(2)} MB …`,
  );
  const response = await fetch(`${root}cart/add.js`, { method: 'POST', body: form });
  const text = await response.text();
  if (!response.ok) {
    console.error(`Upload failed: HTTP ${String(response.status)}`, text);
    return;
  }

  const item = JSON.parse(text);
  const url = item.properties?.[PROPERTY];
  console.log('Cart item properties:', item.properties);
  if (typeof url !== 'string' || url === '') {
    console.error(`The cart item has no "${PROPERTY}" property: the file was not stored.`);
    return;
  }
  const fullUrl = url.startsWith('//') ? `https:${url}` : url;
  console.log(`File URL (write it down for the test table):\n${fullUrl}`);
  console.log('Next: open the cart, go to checkout and place the test order.');
})();
