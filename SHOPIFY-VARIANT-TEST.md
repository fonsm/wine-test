# Shopify label variant test

The project owner decided on 2026-11-29 that a personalised label costs extra, through a variant (per bottle). Each wine gets the product option **Label** with the values **Original label** and **Personalised label** (owner, 2026-11-30). The second value has the higher price.

After "Save label", the popup selects **Personalised label** in the theme's own variant picker. A shopper could also pick it there without a label, so the popup adds an empty, **required** PDF field as a guard. The browser then refuses to send the form until the label is saved. This test checks both before any app code is written:

1. Can a script select the value in the theme's own picker, so that the product form holds the matching variant and the price on the page changes?
2. Does the empty, required PDF field stop "Add to cart"? And "Buy it now"?
3. The same for the themes Horizon, Atelier and Dwell.

The script only reads the product's own data from the shop (`/products/<handle>.js`). It sends nothing else and no user data.

## You need

- A product in the development store with the option **Label** (values **Original label** and **Personalised label**), the personalised variants with a higher price.
- Chrome with developer tools, **Preserve log** ticked in the console settings.
- The script `shopify-test/label-variant-test.js`.

## Part 1: Horizon

1. Empty the cart and open the product page. Select **Original label**.
2. Paste the script into the console and press Enter.
3. The console shows:
   - **"Picker: … radio button(s) and … list(s)"**: write down the numbers.
   - **"Form 1 of …: variant … as expected"**, or **EXPECTED …** if the form holds another variant. Write down each form's line.
   - **"Expected price: …"**. Does the page show this price, and **Personalised label** as selected?
4. Click the theme's **"Add to cart"**. Does the console say **"the browser refused to send it"**? Is the cart still empty? Does the page show a message?
5. Reload the page, select **Original label**, paste the script again and click **"Buy it now"**. Does checkout open? If it does, does it show the personalised variant? Don't pay.

## Part 2: Atelier and Dwell

Online Store → Themes → **⋯** → **Preview**, then Part 1, steps 1 to 4 (step 5 only if the theme shows "Buy it now").

## Results

| #   | Question                                               | Horizon                                                               | Atelier                                 | Dwell                                   |
| --- | ------------------------------------------------------ | --------------------------------------------------------------------- | --------------------------------------- | --------------------------------------- |
| 1   | Picker found (radio buttons / lists)                   | Yes (2026-11-30)                                                      | Yes (2026-11-30)                        | Yes (2026-11-30)                        |
| 2   | Every form holds the expected variant                  | Yes ("works", owner)                                                  | Yes                                     | Yes                                     |
| 3   | Page shows the higher price and **Personalised label** | Yes                                                                   | Yes                                     | Yes                                     |
| 4   | Guard: "Add to cart" refused, cart empty               | Yes, cart stays empty                                                 | Yes                                     | Yes                                     |
| 5   | Guard: what the page shows (message, nothing)          | Browser tooltip "Please select file"                                  | Not written down                        | Not written down                        |
| 6   | Guard: "Buy it now" refused, or checkout opens         | No: checkout opens with the Personalised label variant, without a PDF | Not tested ("Buy it now" is turned off) | Not tested ("Buy it now" is turned off) |

## After the test

- If the picker and the guard work: the popup is built that way.
- **Decided by the project owner on 2026-11-30:** "Buy it now" gets past the guard in Horizon, so the shop turns off "Buy it now" (dynamic checkout buttons) on products with a personalised label, in the theme settings. The app does not hide it, because the future theme is still open. The app's setup notes must say so.
- If "Buy it now" gets past the guard: the options (for example hiding "Buy it now" on label products, or a check in the Flow workflow) go to the owner first.
