# AGENTS.md

Fixed decisions and working rules for this repository. Every contributor, human or AI agent, must follow them. Changing a decision here needs explicit approval from the project owner.

## Product

- **What:** a free, browser-based **Wine Label Designer** (MVP) by **DL-School**.
- **UI languages:** German (`de`) and English (`en`). Every user-facing string goes through i18next. No hard-coded UI text.

## Privacy and architecture (non-negotiable)

- **Fully client-side.** No backend, no database, no user accounts.
- **No analytics, no tracking, no cookies.** This includes "anonymous" telemetry and error reporting services.
- **No user data leaves the browser.** Photos, text and designs are processed and stored locally only (memory, or browser storage if needed). The only exception is the order upload below.
- **No third-party requests at runtime.** Fonts, scripts, styles, icons and other assets are self-hosted and bundled. No CDNs, Google Fonts, or external embeds.
- Any change that adds a network request must be treated as a bug unless it loads the app's own static assets, or is the order upload below.
- **Shopify embedding** (decided by the project owner, 2026-11-25): when the app is embedded in a Shopify shop, its own static files may come from the **shop's own domain** and from **Shopify's CDN** (where Shopify hosts an app's theme extension files). No other origin. These requests are still only `GET` requests for the app's own files and must never carry user data. The standalone app stays same-origin only.
- **Order upload** (decided by the project owner, 2026-11-29; changed to the theme's product form on 2026-11-30): in the embedded app only, when the shopper saves a personalised label in the popup, the label's print PDF is attached to the shop's own product form as the line item property `Label PDF`. It leaves the browser only when the shopper clicks the theme's "Add to cart" or "Buy it now", which send it to the shop's own cart. A Flow workflow copies it into the shop's Files library. This happens only after a notice that the label, including photos, will be sent to the shop. Nothing else leaves the browser: no design file, no other data. The standalone app stays fully local.
- **Template editor in the Shopify admin** (decided by the project owner, 2026-12-04): the shop owner edits the label templates in an admin page of the app (Shopify App Home, an iframe in the shop's admin). Only there, and only for the shop owner's own shop data: the page loads Shopify's App Bridge script from `cdn.shopify.com`, and reads and writes the shop's metaobjects (bottles, label templates) through Shopify's Admin GraphQL API with direct API access (`shopify:admin/api/…`). No other requests, no server of our own. The page is static and hosted on Cloudflare Pages; it sends the `Content-Security-Policy: frame-ancestors` header so that only Shopify's admin can show it. These exceptions never apply to the shop's storefront or the shopper's browser: the rules above stay unchanged there.
- **Shop graphics** (decided by the project owner, 2026-12-04): each shop can have its own label graphics (SVG drawings), stored as "Graphic" metaobject entries with the file in the shop's Files. Three exceptions, only for these files:
  1. **SVG upload by the shop owner**, only in the admin page (never by shoppers). Every file is checked before it is uploaded: plain shapes only, no scripts, text, embedded images, links, styles or event attributes (`src/graphics/check.ts`).
  2. **The admin page uploads** these files through Shopify's staged upload (`stagedUploadsCreate`, `fileCreate`): the file goes to Shopify's upload target (Google Cloud Storage, as Shopify's upload service) and then into the shop's Files. The app asks for the `write_files` scope for this.
  3. **The storefront and the admin page load the shop's own graphic files** from Shopify's CDN (`cdn.shopify.com`) or the shop's domain: only `GET` requests, without credentials, never carrying user data. Each file is checked again when it is loaded (it can be replaced in the shop's admin) and refused if it breaks the rules; graphics are only ever drawn as images.

## Tech stack

| Purpose            | Tool                  |
| ------------------ | --------------------- |
| Language           | TypeScript (`strict`) |
| Build / dev server | Vite                  |
| UI                 | React                 |
| 2D label canvas    | Konva (`react-konva`) |
| 3D bottle preview  | Three.js              |
| Validation         | Zod                   |
| PDF export         | pdf-lib               |
| i18n               | i18next               |
| Unit tests         | Vitest                |
| End-to-end tests   | Playwright            |
| Linting            | ESLint                |
| Formatting         | Prettier              |

Do not add any dependency not on this list without asking first (see Rules).

## Image uploads

- **Allowed:** PNG, JPEG, WebP.
- **Blocked:** SVG and every other format. (The shop owner's own label graphics are the one exception: SVG, in the admin page only; see "Shop graphics" above.)
- Check the actual file content (magic bytes), not just the extension or the MIME type the browser reports.

## Print geometry

Label size, resolution, margins and bleed are **named constants** in one module. Never use them as magic numbers elsewhere. Calculate pixel sizes from millimetres and DPI. Do not hard-code them.

| Constant     | Value  | Status                            |
| ------------ | ------ | --------------------------------- |
| Label width  | 90 mm  | Assumption                        |
| Label height | 120 mm | Assumption                        |
| Export DPI   | 300    | Assumption                        |
| Bleed        | 3 mm   | Assumption (common print default) |
| Safe margin  | 3 mm   | Assumption (common print default) |

All assumptions must also be listed in `README.md`.

## Fonts and assets

- Only openly licensed fonts and assets (for example SIL OFL, Apache 2.0, MIT, CC0, CC BY).
- Every font and asset must have an entry in `LICENSES.md` with its name, source, license and attribution text, if attribution is required.
- An asset without a `LICENSES.md` entry must not be merged.

## Working rules

1. **Write tests first.** Write a failing test (Vitest or Playwright) before writing the code that makes it pass.
2. **Never delete, skip or weaken a test to make CI pass.** Fix the code instead. If a test itself is wrong, explain why and get approval before changing it.
3. **Ask before adding any dependency** that is not listed in the Tech stack. This includes dev dependencies.
4. **One small commit per feature.** Keep each commit focused, buildable and passing tests.
5. **State assumptions and keep going.** Write each assumption in `README.md` and continue. Stop and ask first only when a decision would be expensive to reverse (for example data formats, architecture, licensing, or anything affecting privacy).
6. Keep ESLint and Prettier clean. TypeScript strict mode stays on, and `any` needs a written reason.
