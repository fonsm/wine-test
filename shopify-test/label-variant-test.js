// Label variant test (SHOPIFY-VARIANT-TEST.md): selects a value of the product option
// "Label" in the theme's own variant picker, the way the popup would do it after "Save
// label", and checks that the theme's product form then holds the matching variant.
// It also adds an empty, required PDF field to the product forms, to test whether the
// browser then refuses "Add to cart" (the guard against "Personalised label" without a
// label).
//
// Paste the whole file into the browser console on a product page of the development
// store. It only reads the product's own data from the shop (`/products/<handle>.js`)
// and sends nothing else. It is a manual test tool, not part of the app.
(async () => {
  const OPTION = 'Label';
  // The value to select: 'Personalised label' or 'Original label'.
  const VALUE = 'Personalised label';
  // true: also add the empty, required PDF field (the guard).
  const GUARD = true;
  const PROPERTY = 'Label PDF';

  const productPath = location.pathname.replace(/\/$/, '');
  if (!productPath.includes('/products/')) {
    console.error('Open a product page first (an address with /products/ in it).');
    return;
  }
  const product = await (await fetch(`${productPath}.js`)).json();
  const optionIndex = product.options.findIndex((o) => o.name === OPTION);
  if (optionIndex < 0) {
    console.error(
      `The product has no option "${OPTION}". Its options:`,
      product.options.map((o) => o.name),
    );
    return;
  }
  if (!product.options[optionIndex].values.includes(VALUE)) {
    console.error(
      `The option "${OPTION}" has no value "${VALUE}". Its values:`,
      product.options[optionIndex].values,
    );
    return;
  }

  const forms = [...document.querySelectorAll('form')].filter(
    (form) =>
      /\/cart\/add\/?$/.test(new URL(form.action, location.href).pathname) &&
      form.querySelector('[name="id"]') !== null,
  );
  if (forms.length === 0) {
    console.error('No product form found (a form with action …/cart/add and a field "id").');
    return;
  }
  const variantOf = (form) =>
    product.variants.find((v) => String(v.id) === form.querySelector('[name="id"]').value);

  const before = variantOf(forms[0]);
  console.log(`Before: variant "${before?.title ?? '?'}" (${String(before?.id ?? '?')}).`);
  const expected = product.variants.find((v) =>
    v.options.every((value, i) =>
      i === optionIndex ? value === VALUE : value === before?.options[i],
    ),
  );
  if (expected === undefined) {
    console.error(`No variant has "${VALUE}" together with the other options of the current one.`);
    return;
  }

  // The theme's picker: radio buttons or a <select> with this value, anywhere on the page.
  const radios = [...document.querySelectorAll('input[type="radio"]')].filter(
    (input) => input.value === VALUE,
  );
  const selects = [...document.querySelectorAll('select')].filter((select) =>
    [...select.options].some((option) => option.value === VALUE),
  );
  console.log(
    `Picker: ${String(radios.length)} radio button(s) and ${String(selects.length)} list(s) with "${VALUE}".`,
    [...radios, ...selects],
  );
  // Only the first picker: a page with two forms often has a second, hidden picker.
  if (radios.length > 0) {
    radios[0].click();
  } else if (selects.length > 0) {
    selects[0].value = VALUE;
    selects[0].dispatchEvent(new Event('change', { bubbles: true }));
  } else {
    console.error('No picker found for this value. Write down how the theme shows the option.');
    return;
  }

  // Themes update the form after the change event, some after loading the new variant.
  await new Promise((resolve) => {
    setTimeout(resolve, 2000);
  });
  forms.forEach((form, i) => {
    const now = variantOf(form);
    console.log(
      `Form ${String(i + 1)} of ${String(forms.length)}: variant "${now?.title ?? '?'}" ` +
        `(${String(now?.id ?? '?')}), ${now?.id === expected.id ? 'as expected' : `EXPECTED "${expected.title}" (${String(expected.id)})`}.`,
    );
  });
  console.log(
    `Expected price: ${(expected.price / 100).toFixed(2)}. Compare it with the price on the page.`,
  );

  if (!GUARD) return;
  forms.forEach((form, i) => {
    form.querySelectorAll('[data-wlw-variant-test]').forEach((old) => {
      old.remove();
    });
    const input = document.createElement('input');
    input.type = 'file';
    input.name = `properties[${PROPERTY}]`;
    input.required = true;
    input.dataset.wlwVariantTest = String(i);
    // Visually hidden but not `hidden`, so the browser can show its message next to it.
    Object.assign(input.style, {
      position: 'absolute',
      width: '1px',
      height: '1px',
      opacity: '0',
      pointerEvents: 'none',
    });
    input.addEventListener('invalid', () => {
      console.log(
        `Form ${String(i + 1)}: the browser refused to send it (the PDF field is empty).`,
      );
    });
    form.append(input);
  });
  console.log(
    'Guard added: an empty, required PDF field. Now click "Add to cart", then check the cart. ' +
      'Expected: nothing is added. Then reload and try "Buy it now".',
  );
})();
