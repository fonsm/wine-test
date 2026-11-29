# Shopify test: findings and decisions

A first test of the Wine Label Designer inside a Shopify shop, in a development store (wine-label-wizard-store, plan agreed on 2026-11-25). The goal was to learn the integration's limits (files, CSS, network, orders) before working further on the app. How to embed the designer: README, "Embedding in a shop page". The Shopify app: [`wine-label-wizard-shopify`](https://github.com/fonsm/wine-label-wizard-shopify).

## The plan and what was done

| Step | What                                                         | Result                                                                                       |
| ---- | ------------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| 1    | Partner account and development store                        | Done by the project owner (Horizon theme)                                                    |
| 2    | `bottle` metaobject with the bottle's shape                  | Done by the project owner                                                                    |
| 3    | Product metafield `custom.bottle` that links a bottle        | Done by the project owner                                                                    |
| 4    | Embeddable build (`dist-embed/`, Shadow DOM, shop's bottles) | PR #11                                                                                       |
| 5    | Shopify app, extension-only, no access scopes                | `wine-label-wizard-shopify`                                                                  |
| 6    | Run it in the store (2026-11-26)                             | Works: shop's bottles, product's bottle, language, fonts, 3D, PDF. Fonts as scripts (PR #12) |
| 7    | Other themes and devices (2026-11-28)                        | Horizon, Atelier, Dwell; iPhones, iPads, Pixel 7 and 8. Fixed the width in Dwell (PR #15)    |
| 8    | Findings and decisions                                       | This file                                                                                    |

## Findings

**It works without a server.** One theme app extension with one app block is enough. The app needs no server, no database and no access scopes: the block's Liquid reads the bottles (metaobject `bottle`) and the product's bottle (metafield `custom.bottle`) and writes them into the page. Merchants edit bottles in the Shopify admin, without a new app version.

**Files.**

- All files, the main script included, load from `https://cdn.shopify.com/extensions/<app id>/<version>/assets/…`, without query strings. The script finds its other files next to itself.
- An extension's `assets/` folder accepts only `.jpg`, `.jpeg`, `.js`, `.css`, `.png`, `.svg`, `.json` and `.wasm`, and no subfolders. So each font ships as a script holding the unchanged font file (about a third larger; 7.4 MB for the whole folder, which Shopify accepted). The build checks the file types.
- The designer's files are copied into the app (`npm run sync-designer`). Every designer change needs a new app version to reach the shop.

**Themes and CSS.**

- The Shadow DOM keeps the theme's CSS out and the app's CSS in. Themes change the root font size, so the app uses `px` instead of `rem`.
- Themes lay out app blocks very differently. Dwell sizes blocks by their content, and the designer first shrank to about 30 px. The theme's CSS on the block's element beats the app's `:host` rule, so the block repeats the layout inline. Every new theme can bring a new layout surprise, so each theme the shop uses should be checked once.
- Layout breakpoints follow the app's own width (container queries), because product columns are narrow even on large screens.

**Devices.** Several iPhones and iPads, and Android on a Google Pixel 7 and 8: layout, editing, photo upload, 3D preview and PDF worked. The interface will be redesigned from the owner's mockups, after which these tests are repeated.

**Privacy.**

- The app itself keeps its guarantees: files only by `GET` from the shop and Shopify's CDN, no user data sent, nothing stored. This is tested in a fake shop page with a separate CDN origin (`e2e/embed.spec.ts`).
- **Not yet checked against the real store:** a recording of the network requests on the real product page, to confirm that the designer causes no request other than its own files from `cdn.shopify.com`. Until then this is only proven in the fake shop.
- The shop page itself is not under the app's control: Shopify and the theme set cookies, run analytics and log visits. The shop's privacy notice must cover that (PRIVACY-NOTES.md, "Embedded in a shop").

**Development.**

- While the app is in development, the block is offered only in the theme editor opened through the Shopify CLI's "host theme" link, and only while `shopify app dev` runs. A shop that shows the designer permanently needs a released app version (`shopify app deploy`) installed in that shop.
- The metaobject's field keys come from the field names (for example `capsule_from_mm`). The block depends on these keys, so they must not be changed in the admin.

**Known limits** (README, "Open issues"): one designer per page, no size check for `dist-embed/`, cart uploads the shop cannot delete.

## Decisions for the project owner

Decision 1 was made on 2026-11-29; the others are open. They are listed by how much later work depends on them.

1. **How a design reaches the shop (orders). Decided on 2026-11-29: order with the PDF, through the cart and Shopify Flow** (AGENTS.md, "Order upload"; README, "Orders"). The embedded app adds the product to the cart with the print PDF as a line item property, and a Flow workflow copies it into the Files library. Tested in the development store first: [SHOPIFY-ORDER-TEST.md](SHOPIFY-ORDER-TEST.md). Known gap: the original cart upload stays online and the shop cannot delete it; the erasure test there (Part 5) is still open. The options considered before the decision:

   Before, the shopper could only download the PDF; the shop never saw the design. Any way of sending it to the shop was a new data flow that broke the rule "no user data leaves the browser" and needed a change to AGENTS.md and new privacy notes. The directions considered:
   - **No order flow:** the designer stays a free tool; the shopper prints the PDF or takes it to a print shop. No change to the rules.
   - **Order with a reference only:** the cart gets the chosen bottle, label size and template as line item properties, and the shopper sends the PDF separately (for example by email after the order). Little data, but a manual step for shopper and shop.
   - **Order with the design file:** the design or PDF is uploaded with the order. (This file first said that Shopify's storefront has no simple file upload for this. That was wrong: the cart accepts a file as a line item property, see SHOPIFY-ORDER-TEST.md.) Without a server the upload cannot be deleted by the shop; with an app backend it could go straight into the Files library, with a backend, retention rules and a data processing agreement.

2. **Real-store privacy check.** Whether to record the network requests on the real product page now (about 15 minutes in the browser's developer tools, with the shop's password) or after the new interface design.
3. **Distribution of the Shopify app.** A custom app for DL-School's own shop only, or a public app in the Shopify App Store (with Shopify's review and listing requirements). This decides how releases and versions are handled.
4. **Licences before any release.** A licence for the app's own code and a notices file for the bundled libraries (README, open issues 1 and 2). Needed before the designer is shipped in a real shop.
5. **Which themes to support.** The shop's real theme (and any later one) should be tested like Horizon, Atelier and Dwell.

## Next steps

- The project owner decides the open points above (2 to 5).
- The interface gets its new design from the owner's mockups; then the device tests from step 7 are repeated.
