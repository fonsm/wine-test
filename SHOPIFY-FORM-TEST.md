# Shopify theme form test

The project owner wants to keep the theme's own "Add to cart" button (2026-11-29). Below it, a checkbox **"Add personalised label"** opens the designer in a popup, which replaces today's inline designer and its own cart button. **"Save label"** in the popup attaches the label's print PDF to the theme's product form as a hidden file field, `properties[Label PDF]`. The theme's "Add to cart" then sends the product, the selected variant and the PDF together, and the Flow workflow from [SHOPIFY-ORDER-TEST.md](SHOPIFY-ORDER-TEST.md) keeps working unchanged.

That only works if the theme sends **its whole form, file fields included**. Some themes build their own request from a few fields and would drop the file silently. This test checks it before any app code is written:

1. Does the theme's "Add to cart" send a file field that a script added to its form?
2. Does that also work when the field sits outside the form and points to it with `form="<id>"` (where an app block may have to put it)?
3. Is the variant the shopper selected the one in the cart?
4. What does the theme's **"Buy it now"** button do with the file?
5. The same for the themes Horizon, Atelier and Dwell.

**Price (owner, 2026-11-29):** a product with a personalised label costs more. A line item property cannot change the price, so the surcharge needs its own solution, chosen after this test (for example a "with label" variant that the checkbox selects, or a separate label product in the cart). This test does not cover it.

The test only sends a generated test PDF. It has no user data. AGENTS.md ("Order upload") is changed only after this test.

## You need

- The development store `wine-label-wizard-store` with its storefront password.
- A product page, ideally a product with **more than one variant**.
- Chrome or another desktop browser with developer tools.
- The script `shopify-test/theme-form-test.js` from this repository.
- Test payments from SHOPIFY-ORDER-TEST.md, Part 1 (only for Part 4).

## Part 1: the file field inside the form (Horizon)

1. Open the store, enter the storefront password and **empty the cart**.
2. Open a **product page** (the address contains `/products/`).
3. Open the developer tools: **View** → **Developer** → **JavaScript Console** (Mac: `⌥ ⌘ J`). Type `allow pasting` first if Chrome asks for it.
4. In the console, click the **gear icon** and tick **Preserve log**, so the messages stay if the page moves to the cart.
5. Select a variant that is **not** the first one (if the product has variants). Write it down.
6. Copy the whole file `shopify-test/theme-form-test.js`, paste it into the console and press Enter.
7. The console shows one line per product form found, for example **"Form 1 of 2 … the form's own data includes the PDF."** Write down how many forms it found. If it says "No product form found", write that down: it is a result, and the steps below are skipped.
8. Click the theme's own **"Add to cart"** button.
9. The console should show **"The theme sent … the PDF is included / NOT included"** and **"Shop's answer: HTTP …"**. Write down both. If neither appears, the theme sent the form without a script (the page usually moves to the cart): write that down.
10. Paste the **Check** line the script printed into the console and press Enter. It lists the cart items with their variant and the **pdf** column. Then open the cart page as well.
11. Write down: is the item in the cart, is it the variant from step 5, and does it have **Label PDF** with a `https://cdn.shopify.com/…/uploads/….pdf` link? Open the link: it should show "Wine Label Wizard theme form test …".

## Part 2: the file field outside the form

1. Empty the cart and **reload** the product page (that removes the field from Part 1).
2. Open `shopify-test/theme-form-test.js`, change `const MODE = 'inside';` to `const MODE = 'attribute';`, paste the changed script into the console and press Enter. Don't save the change in the repository.
3. If the console says **"Form … has no id"**, write that down and go on with Part 3.
4. Otherwise repeat Part 1, steps 8 to 11.

## Part 3: "Buy it now"

Only if the product page shows a **"Buy it now"** (dynamic checkout) button.

1. Reload the page, paste the script (with `MODE = 'inside'`) and press Enter.
2. Click **"Buy it now"**. Write down whether checkout opens, and whether the order summary there shows **Label PDF**. Don't pay.

## Part 4: an order (Horizon only)

If Part 1 put the PDF into the cart:

1. Go to checkout with that cart and pay with the test card (**1**).
2. Admin → **Orders**: is **Label PDF** at the line item, with a link?
3. Flow → the workflow → **Recent runs**: did it succeed? Admin → **Content** → **Files**: is `order-<number>-label.pdf` there?

## Part 5: the other themes

1. Admin → **Online Store** → **Themes**. For **Atelier** and then **Dwell**: **⋯** → **Preview**.
2. In the preview, repeat Part 1 (and Part 2 if Part 1 worked). Part 4 is not needed.

## Results

Fill in during the test.

| #   | Question                                                    | Horizon                                                    | Atelier                                   | Dwell                                     |
| --- | ----------------------------------------------------------- | ---------------------------------------------------------- | ----------------------------------------- | ----------------------------------------- |
| 1   | Product forms found by the script                           | 2                                                          | 2                                         | 2                                         |
| 2   | Inside: the theme's request includes the PDF (or no script) | Not written down; row 4 shows the PDF was sent             | Not written down; row 4 shows it was sent | Not written down; row 4 shows it was sent |
| 3   | Inside: the shop's answer (HTTP status)                     | Not written down                                           | Not written down                          | Not written down                          |
| 4   | Inside: cart item has **Label PDF** and the link opens      | Yes (2026-11-29): in the cart, the link opens the test PDF | Yes (2026-11-29)                          | Yes (2026-11-29)                          |
| 5   | Inside: the cart has the selected variant                   | Yes                                                        | Yes                                       | Yes                                       |
| 6   | Outside (`form="<id>"`): the form has an id                 | Yes                                                        | Not tested                                | Not tested                                |
| 7   | Outside: cart item has **Label PDF**                        | Yes (2026-11-29)                                           | Not tested                                | Not tested                                |
| 8   | "Buy it now": checkout shows **Label PDF**                  | Yes (2026-11-29)                                           | –                                         | –                                         |
| 9   | Order shows **Label PDF**; Flow copied it into Files        | Yes (2026-11-29), Bogus Gateway test order                 | –                                         | –                                         |

**Summary (2026-11-29):** the approach works in all three themes. Their own "Add to cart" sends a file field added to the product form, with the selected variant. In Horizon this also works for a field outside the form (`form="<id>"`) and for "Buy it now", and the order with the Flow copy in Files worked unchanged. Each theme has two product forms on the product page, so the popup attaches the PDF to every one.

## After the test

- If the PDF reaches the cart in all three themes: the popup is built that way, and AGENTS.md ("Order upload") gets the new wording, with the owner's approval.
- If a theme drops the file: the alternatives are explained to the owner before any code is written.
- Remove the test items from the cart. Delete or archive the test order from Part 4 only after the erasure test (SHOPIFY-ORDER-TEST.md, Part 5) is finished.
