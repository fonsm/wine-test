# Wine Label Designer

A free, browser-based wine label designer (MVP) by DL-School, with a German and English UI.

Everything runs in your browser. There is no backend, no account, no analytics and no cookies. Your photos, text and designs never leave your device (see [PRIVACY-NOTES.md](PRIVACY-NOTES.md)).

**Where it runs:** the designer is used in a Shopify shop, embedded on the product page (see "Embedding in a shop page"). The standalone app (`npm run dev`, `dist/`) is the workshop for development, the browser tests and, later, designing label templates; it is not deployed for shoppers (decided by the project owner on 2026-12-03).

- Project rules and fixed decisions: [AGENTS.md](AGENTS.md)
- Fonts, assets and shipped libraries: [LICENSES.md](LICENSES.md)
- What data is processed: [PRIVACY-NOTES.md](PRIVACY-NOTES.md)
- Tests on real printers, bottles and devices: [MANUAL-TEST.md](MANUAL-TEST.md)

## What it does

1. **Design a label** on a canvas at true size (default 90 × 120 mm, with 3 mm bleed and safe margin): text with 14 bundled fonts (serif, sans-serif, script), letter spacing and curved text, graphics from the built-in library (frames, ornaments, emblems, emoji), photos (PNG, JPEG, WebP; metadata removed), and shapes from the templates. Drag, resize, rotate, snap, layers, undo/redo; mouse, touch and keyboard.
2. **Start from a template** (Classic, Elegant, Modern, or empty) and **pick a bottle** (Bordeaux, Burgundy, Champagne, Schlegel, Sparkling).
3. **Add a collar label** (optional, off by default): a band around the neck with one short text on a background colour. Switched on, it starts with the label's first text and background colour, in the label's font; text and colour can be changed. See "Collar label".
4. **See it on the bottle** in a live 3D preview, or a flat preview if 3D is not available.
5. **Save and open designs** as `.json` files on your device.
6. **Print**: a PDF at true size, for your own printer (A4 with crop marks) or for a print shop (label size with bleed), with the collar label on page 2 if it is switched on, plus a calibration page to check the printer's scale.
7. **German or English**, following the browser language, with a switch.

## Requirements

- Node.js 24 (see `.nvmrc`)
- npm

## Run

```sh
npm ci          # install exact dependencies from package-lock.json
npm run dev     # start the dev server at http://localhost:5173
```

## Test

```sh
npm run lint        # ESLint + Prettier check
npm run format      # apply Prettier formatting
npm run typecheck   # TypeScript strict type check
npm test            # unit tests (Vitest)
npm run test:watch  # unit tests in watch mode

npx playwright install chromium   # once, to download the test browser
npm run test:e2e                  # end-to-end tests (Playwright, against the production build)
npm run test:e2e:chrome           # the same in installed Google Chrome (macOS 13, see below)

npm run audit       # npm audit, fails on moderate or higher
npm run licenses    # fails on unknown or copyleft dependency licenses

npm run thumbnails  # render the template thumbnails again after changing a template
```

## Build

```sh
npm run build     # type check, build to dist/, check dist/ holds static files only, check file sizes
npm run preview   # serve dist/ locally at http://localhost:4173
```

`dist/` can be hosted on any static web server. No server-side code is needed.

`npm run build` also builds the **embedded version** into `dist-embed/` (see the next section). `npm run build:embed` builds only that.

## Embedding in a shop page (Shopify test)

For the Shopify test (a theme app extension on a product page), the app can run inside another page. `dist-embed/` is one flat folder, as a theme extension's `assets/` folder needs: `wine-label-designer.js`, `wine-label-designer.css`, and the chunks, fonts and thumbnails (`wld-*`). It contains only file types a theme app extension accepts (`.js`, `.css`, `.png` and a few more; checked on every build), so the fonts are built as scripts, see below. The script finds all other files next to itself, so they can be served from Shopify's CDN.

The shop's product page needs one element, directly below the theme's variant picker, and the script:

```html
<div
  data-wine-label-designer
  data-language="de"
  data-label-option="Label"
  data-label-value="Personalised label"
  data-original-value="Original label"
  data-bottle="schlegel-750"
  data-glass-color="#3d4019"
  data-capsule-color="#ecebe7"
  data-collar="true"
  data-collar-height="22"
  data-label-width="90"
  data-label-height="120"
>
  <script type="application/json" data-product>
    { "options": ["Label"], "variants": [{ "id": 101, "options": ["Original label"] }, …] }
  </script>
</div>
<script type="module" src="…/wine-label-designer.js"></script>
```

- `data-language`: the shop's language (`de`, `de-DE`, `en`, …). Other languages fall back to the browser language, then English.
- `data-label-option`, `data-label-value`, `data-original-value` and the `data-product` script: the product option for the label, its values with and without a personalised label, and the product's options and variants (see "Orders" below). Required: without them, or if they do not fit the product (no such option, or no variant with one of the values), the block shows nothing and logs a console warning.
- `data-bottle`: **the product's bottle**, one of the app's built-in bottles by its id: `bordeaux-750`, `burgundy-750`, `champagne-750`, `schlegel-750` or `sparkling-750` (the files in `src/templates/data/bottles/`). It comes from the shop's **Bottle** entry that the product's metafield `custom.bottle` links to: its field `shape`, a single line text with one of these ids, typed exactly (Shopify offers no preset choices in a metaobject; the app checks the id). So the shop shows exactly the bottle of the standalone app, including measured outlines (decided by the project owner on 2026-12-01; until then the shop typed its bottles into a `bottle` metaobject). A new bottle is added to the app, ideally from the glass maker's technical drawing. The bottle is chosen on the product in the shop admin, so the popup offers **no bottle choice** (decided by the project owner on 2026-11-30; the standalone app keeps it). Without a bottle, or with an unknown id, the app uses the standard bottle and logs a console warning that lists the valid ids.
- `data-glass-color`, `data-capsule-color` (optional): the bottle's colours as `#rrggbb`, from the same Bottle entry, so one shape serves products in several colours (decided by the project owner on 2026-12-01). The shape always stays the built-in one. An empty colour keeps the built-in colour; an invalid one too, with a console warning.
- `data-collar` (optional): `true` offers the shopper a collar label for this product (the Bottle entry's yes/no field `collar`, decided by the project owner on 2026-12-02). Anything else, or a missing or unknown bottle, offers none.
- `data-label-width`, `data-label-height`: **the label's size** in mm, from the Bottle entry (`label_width_mm`, `label_height_mm`), because it depends on the bottle (decided by the project owner on 2026-12-02). The popup has no "Label size" section: the label starts in this size, and a template or an opened design file is fitted to it (elements keep their place relative to the centre). Without both, or outside 30 to 300 mm: 90 × 120 mm and a console warning. The standalone app keeps its size choice.
- The `data-templates` script (optional): **the bottle's label templates**, a JSON list of `{ "id", "name", "design" }` from the Bottle entry's `templates` (metaobject "Label template", decided by the project owner on 2026-12-04). In the shop the gallery offers "Empty label" and these templates instead of the built-in ones; each is checked like a design file (older versions are upgraded), fitted to the label size and given its id as `templateId`; a broken one is left out with a console warning. Their previews are drawn by the designer. Without any: only "Empty label". The standalone app keeps its built-in templates.
- `data-collar-height` (optional): the collar's height in mm (the Bottle entry's field `collar_height`, decided by the project owner on 2026-12-02). Its position stays the bottle's (right below the capsule). It must lie flat: 8 to 50 mm, and within the part of the neck that is straight or an even cone (`maxCollarHeightMm`: Bordeaux 10.6, Burgundy 15.9, Schlegel 34.2, Champagne 40.5, Sekt 50 mm). Empty: the built-in height; not a number, or too high: the built-in height and a console warning naming the most that fits.

In a theme app extension, the block's Liquid writes this from the product and its metafields. A short sketch below; the working block, with the field keys of the test store, is `extensions/wine-label-designer/blocks/wine_label_designer.liquid` in the Shopify app repository [`wine-label-wizard-shopify`](https://github.com/fonsm/wine-label-wizard-shopify):

```liquid
{%- assign bottle = product.metafields.custom.bottle.value -%}
<div data-wine-label-designer
     data-language="{{ request.locale.iso_code }}"
     data-label-option="{{ block.settings.label_option }}"
     data-label-value="{{ block.settings.label_value }}"
     data-original-value="{{ block.settings.original_value }}"
     data-bottle="{{ bottle.shape.value | escape }}"
     data-glass-color="{{ bottle.glass_color.value | escape }}"
     data-capsule-color="{{ bottle.capsule_color.value | escape }}"
     data-collar="{{ bottle.collar.value | escape }}"
     data-collar-height="{{ bottle.collar_height.value | escape }}"
     data-label-width="{{ bottle.label_width_mm.value | escape }}"
     data-label-height="{{ bottle.label_height_mm.value | escape }}">
  <script type="application/json" data-product>
    {"options": {{ product.options | json }}, "variants": [{%- for v in product.variants -%}
      {"id": {{ v.id }}, "options": {{ v.options | json }}}{%- unless forloop.last -%},{%- endunless -%}
    {%- endfor -%}]}
  </script>
</div>
<script type="module" src="{{ 'wine-label-designer.js' | asset_url }}"></script>
```

How the embedded app behaves:

- The element shows a short notice and **"Design label"** (after saving: **"Edit label"**); the designer opens in a **popup** (a modal `<dialog>`, the full window on phones, at most 1200 px wide on large screens). See "Orders" below.
- It lives in a **shadow root** on that element, so the theme's CSS does not reach it and its CSS does not reach the theme. Inherited styles are reset (including the text direction, so a right-to-left shop page does not mirror the app), and `rem` sizes are turned into `px`, because themes change the page's root font size. The layout breakpoints follow the app's own width (container queries), not the window's (`src/embed/shadowCss.ts`); in the popup, the app has its own root, so they follow the popup's width.
- **Width of the block:** it takes the full width the theme gives the block. Where a theme sizes blocks by their content (an inline-block, a grid `auto` column), it is 320 px wide at most and shrinks to a narrower, padded phone section instead of sticking out. The theme's CSS on the element itself beats the app's `:host` rule, so the shop's block repeats the layout inline: `style="display: grid; grid-template-columns: minmax(0, 1fr); width: 100%; min-width: 0; max-width: 100%"` (`e2e/embed.spec.ts` checks the block in five theme layouts at 1280 px and on a padded 320 px phone).
- It has **no "Print PDF" section** (download for one's own printer or a print shop, calibration page): in the shop, "Save label" makes the PDF for the order (decided by the project owner on 2026-12-03). The standalone app keeps it.
- It has **no page title, no `<main>` and no language switch**, follows the shop's language, and never changes the shop's document (title, `lang`) or stores anything, not even the language. Outside its element, it only adds its PDF field to the theme's product forms and selects the label in the theme's variant picker (`src/embed/themeForm.ts`).
- The label fonts are added to the page with the FontFace API (font rules inside a shadow root are ignored), from the same rules as `src/fonts/fonts.css`, under **the app's own names** (for example "WLD Playfair Display"). A theme can have a font with the same name, hosted elsewhere; the app must never make the browser load it. For the same reason, a font name the app does not know (for example from a design file) is shown in a generic font instead of being looked up on the page, and the interface itself uses only generic fonts (`system-ui, sans-serif`), in the standalone app too. Shopify accepts no font files in an extension, so each font is built into its own script that holds the unchanged font as a `data:` URL. The app loads that script the first time a label uses the font, then adds the font to the page (`src/embed/fontFaces.ts`). So, like before, a font loads only when a label uses it; it is about a third larger (about 7.4 MB for the whole folder instead of 6 MB), and less after compression.
- **Network rule** (decided by the project owner, see AGENTS.md): embedded, the app's files may come from the shop's domain and Shopify's CDN, still only `GET` and never with user data. The app itself sends nothing; the theme's "Add to cart" sends the label (the order upload below).
- `e2e/embed.spec.ts` checks all this, and the order upload, in a fake product page (`e2e/shop/product.html`) with deliberately hostile theme CSS, a variant picker, two product forms and another product's form, like the themes tested in the development store, with the page and the app's files on two different origins, like a shop and its CDN.

## Template editor in the Shopify admin

The shop owner manages the label templates in an admin page of the Shopify app (decided by the project owner on 2026-12-04; rules in AGENTS.md, "Template editor in the Shopify admin"). Shopify shows it in an iframe in the shop's admin (App Home).

- **Build:** `npm run build:admin` makes `dist-admin/`, a static site (part of `npm run build`). It is separate from the standalone app (`dist/`), which is not deployed.
- **Hosting:** Cloudflare Pages, project `wine-label-admin` (`https://wine-label-admin.pages.dev`). `admin/public/_headers` sends `Content-Security-Policy: frame-ancestors https://*.myshopify.com https://admin.shopify.com`, so only Shopify's admin can show the page.
- **Shopify's data:** `src/admin/api.ts` calls the Admin GraphQL API with `fetch('shopify:admin/api/graphql.json')`. App Bridge (loaded first, from `cdn.shopify.com`, with the app's client id in `<meta name="shopify-api-key">`) signs these requests for the shop owner, so there is no token and no server of our own. The Shopify app enables it with `embedded_app_direct_api_access`.
- **Editing templates:** the page lists the shop's bottles (shape, label size, number of templates). A bottle shows its linked templates with a drawn preview: **Edit** opens one in the designer, at the bottle's label size and with its shape (no bottle or size choice, no collar, no print download; the built-in templates and design files can be used as a start); **Save in the shop** writes its name and design to the "Label template" entry (`metaobjectUpdate`). **New template** creates an entry and links it after the bottle's others (`metaobjectCreate`, then the bottle's `templates`). **Remove from this bottle**, after a confirmation, only changes the bottle's list; the template stays. **Add existing template** lists the shop's templates the bottle does not have yet (those for its label size first, others marked with the size they were made for, searchable by name); **Add** links one after the others, so the shop owner never edits the Bottle entry itself. A design over 128,000 bytes (Shopify's JSON field limit) is refused with a message before it is sent.
- The app asks for `read_metaobjects`, `write_metaobjects` and `read_metaobject_definitions`.
- `e2e/admin.spec.ts` checks the built page with a stand-in for App Bridge and a shop that records what is saved: the bottles, a bottle's templates, editing and saving, a new template, removing one from a bottle, the message outside the admin, and that it loads only its own files and App Bridge.

## CI

GitHub Actions (`.github/workflows/ci.yml`) runs on every push to `main` and on every pull request. It runs lint, the type check, unit tests, the dependency audit, the license scan, the build with the static-output check, and the Playwright tests.

## Project structure

```text
src/
  app/        header and language switch
  editor/     label editor: canvas (Konva), panels, state with undo/redo
  embed/      the embedded version for a shop page: settings from the page, shadow root, fonts,
              the label block and popup, the bridge to the theme's product form
  export/     PDF export (pdf-lib): layout plan, writer, calibration page
  fonts/      bundled fonts (files in src/assets/fonts/)
  i18n/       i18next setup, language detection and storage, translation checks
  model/      design data model (Zod schema), save/open, migrations
  preview/    3D bottle preview (Three.js, loaded lazily) and flat fallback
  print/      print geometry: label size, DPI, bleed, margins, PDF units
  render/     drawing a label without editor overlays (shared by preview, export, thumbnails)
  templates/  template and bottle data files, loader, gallery, thumbnails
  upload/     image upload: type check by content, limits, metadata removal
e2e/          Playwright tests (e2e/shop/: a fake shop page for the embedded version)
scripts/      licence, static-output and bundle-size checks; thumbnail rendering
```

## Success criteria and how they are checked

Built from the fixed decisions in AGENTS.md and the "Done when" of each feature prompt. "CI" means the check runs in GitHub Actions on every pull request. Manual checks are in MANUAL-TEST.md.

| #   | Criterion                                                                                         | Automated check                                                                                                                                                    | Manual check                                                                                         |
| --- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| 1   | Fully client-side; the build is static files only                                                 | `scripts/check-static-output.mjs` (in `npm run build`, CI)                                                                                                         | —                                                                                                    |
| 2   | No analytics, tracking or cookies                                                                 | `e2e/privacy.spec.ts` (cookies, storage, service workers, requests)                                                                                                | —                                                                                                    |
| 3   | No user data leaves the browser; no third-party requests                                          | `e2e/privacy.spec.ts` (full flow; fails on another origin or user data in any request); origin checks in the `upload`, `design-file`, `preview` and `export` specs | Part C step 2 (real network)                                                                         |
| 4   | Only the listed stack; dependency licences permissive                                             | `npm run licenses`, `npm run audit` (CI); reviewed exceptions in `scripts/policy.mjs`                                                                              | Review of `package.json` in each pull request                                                        |
| 5   | Images: PNG, JPEG, WebP only, checked by content; SVG blocked                                     | `src/upload/*.test.ts`, `e2e/upload.spec.ts`                                                                                                                       | Part C steps 8–9                                                                                     |
| 6   | Print geometry as named constants in one module                                                   | `src/print/geometry.test.ts`; lengths in the PDF from that module                                                                                                  | Code review                                                                                          |
| 7   | Open-licensed fonts and assets, each in LICENSES.md                                               | `src/templates/templates.test.ts` (templates use bundled fonts only, no images); thumbnail tests                                                                   | Review of LICENSES.md (every file in `src/assets`, `src/templates/data`, `src/templates/thumbnails`) |
| 8   | Every UI string in German and English; no hard-coded text                                         | `src/i18n/coverage.test.ts`, `messages.test.ts` per area                                                                                                           | Part C steps 1, 3                                                                                    |
| 9   | Tests first; no weakened tests; small commits; lint and strict types                              | ESLint, Prettier, `tsc` (CI)                                                                                                                                       | Pull request review                                                                                  |
| 10  | CI passes on a clean clone                                                                        | GitHub Actions (`npm ci`, all checks)                                                                                                                              | —                                                                                                    |
| 11  | Upload: size and pixel limits, decode check, EXIF removed, typed errors in DE/EN                  | `src/upload/*.test.ts`, `e2e/upload.spec.ts`                                                                                                                       | Part C step 8 (camera photo upright, HEIC)                                                           |
| 12  | Design files: schema version, migration, save and open                                            | `src/model/*.test.ts`, `e2e/design-file.spec.ts`, `e2e/privacy.spec.ts` (round trip)                                                                               | Part C step 12                                                                                       |
| 13  | Editor works on desktop and phone (drag, resize, rotate, layers, snapping, undo, keyboard, touch) | `src/editor/*.test.ts`, `e2e/editor.spec.ts`, `e2e/keyboard.spec.ts`                                                                                               | Part C steps 4–6, 15                                                                                 |
| 14  | Edits appear on the 3D bottle within about 300 ms; orbit by dragging                              | `e2e/preview.spec.ts` (median of 3 edits, 4× slower CPU), `src/preview/*.test.ts`                                                                                  | Part C steps 6–7 (mid-range phone)                                                                   |
| 15  | 2D fallback when WebGL is off or too slow; resources disposed                                     | `e2e/preview-fallback.spec.ts`, `src/preview/scene.test.ts`, `performance.test.ts`                                                                                 | Part C step 16                                                                                       |
| 16  | PDF at true size; images at the right DPI; instructions before download                           | `src/export/*.test.ts` (sizes within 0.01 mm), `e2e/export.spec.ts`                                                                                                | Part A, sections 4–6 on 3 printers                                                                   |
| 17  | Calibration page: known square and ruler                                                          | `src/export/pdf.test.ts`                                                                                                                                           | Part A, sections 1–3                                                                                 |
| 18  | Templates and bottles: validated data files, at least 3 each; picking updates editor and preview  | `src/templates/*.test.ts`, `e2e/gallery.spec.ts`                                                                                                                   | Part B (real bottle)                                                                                 |
| 19  | Keyboard access, focus order, visible focus, labels, contrast; small phone                        | `e2e/a11y.spec.ts` (axe, WCAG 2.2 AA), `e2e/keyboard.spec.ts`, `src/contrast.test.ts`, `e2e/flow.spec.ts` (320 px)                                                 | Part C step 15, Part D (screen reader)                                                               |
| 20  | Full flow works in both languages                                                                 | `e2e/flow.spec.ts`, `e2e/language.spec.ts`                                                                                                                         | Part C                                                                                               |
| 21  | No console errors                                                                                 | `e2e/fixtures.ts`: every Playwright test fails on a console error                                                                                                  | —                                                                                                    |
| 22  | Bundle size and first load                                                                        | `scripts/check-bundle-size.mjs` (in the build, CI), `e2e/first-load.spec.ts`                                                                                       | Part C step 2                                                                                        |
| 23  | Prints and looks right on real hardware                                                           | —                                                                                                                                                                  | MANUAL-TEST.md Parts A–D                                                                             |

### Collar label

- **Where:** every bottle has a collar position just below the capsule (`collar.heightMm` in its data file); the band covers the capsule's lower edge by 1.5 mm and stands 0.7 mm off the glass.
- **In the editor:** the section "Collar label" below the label size, a switch that is **off by default** (decided by the project owner on 2026-12-02), so the flow is unchanged for everyone else. Switched on with no text yet, it starts with the label's first text (its first line) and the label's background colour (the topmost unrotated, opaque rectangle covering the whole label, otherwise white); switched off and on again, it keeps what was typed. Its font is the label's first text's; its text colour is that text's colour if readable on the background (WCAG 4.5:1), otherwise black or white. Embedded, the shop decides per Bottle entry whether the collar is offered (`data-collar`, see "Embedding in a shop page").
- **Design file:** schema version 2 adds `collar { enabled, text, background }`; version 1 files open with the collar off.
- **Letter spacing** (schema version 3): a text's `style.letterSpacingEm`, extra space after each letter as a share of the font size, from −0.2 to 1 (the editor shows it in per cent, "Letter spacing (%)"). Older files and the shop's stored templates open with 0. Centred and right-aligned lines are moved back by the spacing Konva adds after the last letter.
- **Curved text** (schema version 4): a text's `style.curveDeg`, from −360 to 360 ("Curve (°)"). 0 is straight; a positive angle arches the text upward with the letters outside (like a seal), a negative one bends it down like a smile; 360° is a full circle. Up to a half circle the arc runs from one side of the text box to the other; beyond that the circle is as wide as the box. The curved line is centred in the box. A curved text is **one line** (line breaks become spaces), and letters that do not fit on the arc are left out: make the box wider, the angle larger or the text smaller. Drawn with Konva's `TextPath`, the same in the editor, the PDF and the 3D preview (`src/render/curve.ts`). Older files open with straight texts.
- **3D preview:** the band shows the collar's colour and its text centred on the front (the text stays within the front 110° of the neck). The flat fallback preview does not show the collar.
- **Print (page 2 of the label PDF):** the flat shape is calculated from the bottle (`src/collar/geometry.ts`): on a cylindrical neck (Bordeaux, Burgundy) a **straight strip**, on a cone (Champagne, Sekt, Schlegel) a **curved band**, the cone rolled out flat, so it lies flat without creases. It wraps once around the neck plus a 5 mm overlap at the back. On a curved band the text follows the arc. Print-shop layout: the page is the shape plus bleed, with the **die line** along the cut: a 0.25 mm vector line in the spot colour **`CutContour`** (shown as magenta), set to overprint, which cutting plotters and print workflows recognise as "cut, do not print" (decided by the project owner on 2026-12-02). Printer layout: on A4 with a thin black cut line, to cut by hand. The order upload sends this same PDF, so the collar reaches the shop without any change to the cart or the Flow workflow (decided by the project owner on 2026-12-02; the collar is included in the personalised label's price).

### Orders: the personalised label

Decided by the project owner on 2026-11-29 and changed to the theme's own form on 2026-11-30 (AGENTS.md, "Order upload"; the tests that led to it: [SHOPIFY-ORDER-TEST.md](SHOPIFY-ORDER-TEST.md), [SHOPIFY-FORM-TEST.md](SHOPIFY-FORM-TEST.md) and [SHOPIFY-VARIANT-TEST.md](SHOPIFY-VARIANT-TEST.md)). The theme's own variant picker and "Add to cart" stay; the app adds a small block directly below the picker (decided by the owner on 2026-11-30, in place of a checkbox).

- **The label is a variant.** Each wine with a personalised label has the product option **Label** with the values **Original label** and **Personalised label**; the personalised variants have the higher price, so the surcharge is **per bottle** (decided by the owner). The block settings name the option and both values.
- **Picking "Personalised label"** in the theme's own picker opens the designer in the popup, as long as no label is saved. Only a real click or key counts; a page opened with that variant does not open the popup by itself.
- **The block** shows a short notice that the label, including any photos, is sent to the shop with the order, and **"Design label"** (linked to the notice with `aria-describedby`), which selects "Personalised label" and opens the popup. Once a label is saved and the personalised variant is selected: a **small 3D preview** of the saved label on the product's bottle (120 px wide; the flat picture where 3D is not possible), with "Your personalised label is saved." and **"Edit label"** beside it, which opens the popup again with the design.
- **"Save label"** in the popup, with the full notice before the button: creates the print PDF (page in label size, with bleed), attaches it as the hidden file field `properties[Label PDF]` (file name `wine-label.pdf`) to **every product form of this product** on the page (themes have a second one, for example a sticky bar; other products' forms are left alone), and keeps **Personalised label** selected, so the theme shows its price. The popup closes.
- **Size limit of the order PDF: 20 MB** (Shopify's limit for a file in the cart; counted as 20,000,000 bytes, decided by the project owner on 2026-12-03). A larger PDF is not attached; the shopper sees its size, the limit and what helps (fewer photos, or large photos smaller on the label). Measured: each very detailed full-size photo adds about 2.6 MB, because photos are scaled to 300 dpi at their printed size, so a label needs about eight of them to reach 20 MB. An order that still arrives without its PDF is caught by a Flow alert (see the Shopify app's README).
- **Closing the popup without a saved label** (the close button or Escape, also while "Save label" is still making the PDF, which cancels that save) selects **Original label** again, so the shopper is not left with the higher price and a refused "Add to cart".
- **The theme's "Add to cart"** sends the product, the selected variant and the PDF to the shop's own cart. The app itself sends nothing.
- **"Original label"** in the theme's picker: with any variant other than a personalised one, the field is disabled, so the PDF is never sent with it. The saved label stays in memory: picking "Personalised label" again attaches it again, without the popup.
- **Guard:** while a personalised variant is selected without a saved label, the field is required and empty: the browser refuses the form with "Please design your personalised label first." and the block shows the same message.
- **"Buy it now" must be turned off** on products with a personalised label (theme editor → product template → **Buy buttons** → **Show dynamic checkout buttons**). It carries a saved label, but it gets past the guard (SHOPIFY-VARIANT-TEST.md, decided by the owner on 2026-11-30).

The property name `Label PDF` is the same in every language, because the shop's Flow workflow looks for it. **Do not rename it** without changing the workflow.

**Copy into the Files library (Shopify Flow).** Shopify keeps the cart upload outside the Files library. A Flow workflow copies each order's PDF into Content → Files as `order-<number>-label.pdf`: trigger **Order created**, action **Send Admin API request** with the mutation **`fileCreate`**, and the Liquid input from [SHOPIFY-ORDER-TEST.md](SHOPIFY-ORDER-TEST.md), Part 4, step 6. Delete Flow's example input completely; it can hide below the visible part of the field.

**Known gap:** the original cart upload stays online behind its (unguessable) link and the shop cannot delete it; deleting the Files copy removes only the copy (see "Open issues").

## Graphics library

Built-in drawings for labels (decided by the project owner on 2026-12-04): frames, ornaments, seals, nature and animals, occasions, backgrounds. They ship with the app as SVG files in `src/graphics/svg/`, listed in `src/graphics/library.ts`. **There is no SVG upload** (AGENTS.md); shoppers and shop owners choose from this library only.

- **Using them:** the "Graphics" panel shows them by kind. Drag one onto the label (it lands where it is dropped), or choose it (click, Enter) to place it in the middle. Frames fit inside the safe margin, backgrounds cover the label with bleed and go behind everything. "Use as background" does the same for any graphic or photo.
- **Colour:** one-colour graphics are drawn in `currentColor`; the app puts the chosen colour in its place ("Colour" in the properties). Multi-colour graphics (emoji) keep their own colours.
- **In designs:** a graphic element stores only the graphic's id, its colour and how it fits (`graphicId`, `style.color`, `style.fit`; design schema version 5). Templates stay tiny. Ids are never renamed or removed.
- **Drawing:** each file is its own small script, loaded when a label or the gallery needs it, and drawn as an image (`data:` URL). Browsers show SVG images without running scripts or loading anything. In the PDF a graphic is a 600 dpi picture, like text.
- **Rules for every file** (`src/graphics/library.test.ts`): plain shapes only (no scripts, text, images, links, styles or event attributes; `url()` only for its own patterns), a size and a `viewBox`, at most 40 kB, a name in English and German, and an entry in LICENSES.md. Sources so far: drawn for the app (CC0), Lucide icons (ISC), Twemoji (CC BY 4.0).
- **Adding a graphic:** put the cleaned file into `src/graphics/svg/` (one colour: `currentColor` only), add it to `GRAPHICS` in `library.ts`, give it a name in `src/graphics/messages.ts`, and an entry in LICENSES.md; the tests check the rest.

## Shop graphics

Each shop can add its own label graphics (decided by the project owner on 2026-12-04, AGENTS.md "Shop graphics"): SVG drawings stored as "Graphic" metaobject entries with the file in the shop's Files. The designer offers them first in the "Graphics" panel, under **From the shop**, in the shop popup and in the template editor.

- **Upload (admin page only):** "Manage graphics" → SVG file, name, "One colour". `src/graphics/check.ts` checks the file first (plain shapes only: no scripts, text, embedded images, links, styles or event attributes, no DOCTYPE, `url()` only to its own parts, at most 200 kB; an XML header, comments, titles and ids from design programs are fine). The checked drawing is uploaded through Shopify's staged upload (`stagedUploadsCreate`, then the file to Shopify's upload target, `fileCreate`), and a Graphic entry is created (`uploadShopGraphic` in `src/admin/api.ts`).
- **In the shop:** the block writes the entries into a `data-graphics` JSON script. `setShopGraphics` keeps only https files on Shopify's CDN or the shop's own domain, and only Shopify's file version (`?v=<number>`) in their address. Each file is fetched without credentials and checked again every time it is loaded (it can be replaced in the shop's admin); a file that fails is not used, with a console warning. Shopify's CDN allows this (`access-control-allow-origin: *`, checked on 2026-12-04).
- **One colour:** `toOneColour` draws every painted part in `currentColor`, so shoppers can choose the colour; otherwise the graphic keeps its own colours.
- **In designs:** a shop graphic is stored like a built-in one, by its id (`shop-<handle>`). Outside that shop (the workshop, another shop) it is not drawn.

## Third-party notices

The licences of the shipped libraries (MIT, 0BSD) and fonts (SIL OFL) ask for their notices to go with every copy. Each build (workshop, shop, admin page) puts them together from what it actually ships: the Vite plugin in `scripts/notices.mjs` reads the licence file of every bundled package and the fonts' `OFL-*.txt`, and **Licences** at the end of the side panel shows them (loaded only when opened, about 4 kB compressed). A package without a licence file is listed with the licence its `package.json` names. The graphics library's licensed sources (Lucide icons, ISC; Twemoji, CC BY 4.0, with its credit) are listed too, from `src/graphics/licenses/`.

## Assumptions

These were decided without confirmed requirements and can be changed:

- **First load** (`BUNDLE_BUDGETS` in `scripts/policy.mjs`): the JavaScript loaded before the editor works stays under 250 kB compressed (raised from 240 kB by the project owner on 2026-12-04, for now; a three-step wizard is planned that spreads the loading). To keep it there, the admin page's texts are added only by the admin page (`addMessages` in `src/i18n`), and the graphics gallery, the print download, the label size panel, the design file controls and "Licences" are loaded when shown (right after the editor). It is now about 240 kB.

- **Fonts** (`src/fonts/fonts.ts`): 14 fonts in three groups, all but Playfair Display reduced to Latin characters as WOFF2 (EB Garamond, Inter and Great Vibes converted on 2026-12-04, saving about 4 MB). The ten added on 2026-12-04 (Cormorant Garamond, Cinzel, Bodoni Moda, Fraunces, Montserrat, Jost, Bebas Neue, Pinyon Script, Pacifico, Caveat) were chosen as popular, freely licensed (SIL OFL) and without a Reserved Font Name. They are **reduced to Latin characters** (Western, Central and Eastern European languages, €, quotes, dashes) and compressed as WOFF2, so the shop bundle stays under Shopify's 10 MB limit for an app extension (now about 8.4 MB). Letters outside that range (for example Greek or Cyrillic) are drawn in a fallback font. Bodoni Moda and Fraunces have one fixed optical size. The conversion is described in LICENSES.md.

- **Label geometry:** 90 × 120 mm (default size), 300 DPI, 3 mm bleed, 3 mm safe margin.
  The values live in one module, `src/print/geometry.ts`.
- **Label size setting** (decided by the project owner): the editor offers the presets from `LABEL_SIZE_PRESETS` (for now only 90 × 120 mm) and a custom size. Custom sizes are limited to **30–300 mm** per side; design files with a size outside this range are refused. When the size changes, elements keep their size and their position relative to the label centre, and may stick out of a smaller label. Typing a size is one undo step. The low-resolution warning for uploads uses the current label size.
- **Node.js 24** is the supported runtime.
- **Order upload** (embedded only, see "Orders"): the PDF is the print-shop layout (page in label size) **with bleed**, whatever is chosen for the download; the quantity is the theme's (one label design for all bottles of that cart item); the design stays in memory until the page is reloaded, and is not stored; the option name and its values are written in the shop's main language (a translated storefront would need its own values); the app selects the value in the first radio button or list on the page that offers it (all three tested themes have one picker per product page).
- **Image upload** (`src/upload`, limits in `src/upload/limits.ts`):
  - Maximum file size: **10 MB**.
  - Maximum image size: **8000 px per side and 40 megapixels**. Larger images are refused before decoding.
  - **Low-resolution warning** below the full label with bleed at 300 DPI (currently 1134 × 1489 px). The image is still accepted.
  - The file type is detected from the content (magic bytes). If the file extension or the browser-reported type contradicts the content (for example a JPEG named `.png`, or a file without an extension), the file is refused with `TYPE_MISMATCH`. An empty browser-reported type is accepted.
  - The error code list from the requirements was extended by **`DIMENSIONS_TOO_LARGE`** for the maximum pixel size.
  - EXIF, GPS and all other metadata are removed by decoding and re-encoding the image on a canvas. The EXIF orientation is applied first, so photos stay upright. **JPEG stays JPEG** (quality 0.95). **PNG and WebP become PNG**, because pdf-lib can only embed PNG and JPEG.
  - Requires `OffscreenCanvas` and `createImageBitmap` (all current browsers; Safari 16.4 or later).
- **Design files** (`src/model`, now schema version 5; see the collar label, letter spacing, curved text and the graphics library). The first three points were decided by the project owner:
  - All lengths are **millimetres**.
  - `x`/`y` is the **top-left corner of the unrotated element box**, measured from the label's trim corner (bleed lies at negative values). `rotation` is in degrees, clockwise, **around the box centre**, in the range 0 to under 360.
  - Images are stored **once in an `assets` list** as PNG or JPEG data URLs, and image elements refer to them by id. The data URL content must match its declared type (magic bytes).
  - Every file starts with `"format": "dl-school-wine-label"` and `"schemaVersion"`. Files from a newer version are refused. Older versions are upgraded step by step by `src/model/migrate.ts`.
  - Unknown fields are refused, so changing the format always needs a new schema version.
  - Elements are stored back to front (later elements are drawn on top).
  - Maximum design file size: **50 MB**. Further limits: 500 elements, 100 images, 5000 characters per text, coordinates within ±1000 mm.
  - New designs use the template id `blank` and the bottle id `bordeaux-750`.
  - The saved file is called `wine-label-design.json`.
- **Editor** (`src/editor`):
  - **Fonts** (decided by the project owner): four bundled OFL fonts, Playfair Display (default), EB Garamond, Inter and Great Vibes. They are TTF files from the Google Fonts repository (upstream publishes no WOFF2). They add about 4.4 MB to the build, but the browser only downloads a font when a label uses it (tested in `e2e/first-load.spec.ts`). Designs that name another font (for example `serif`) still open and use a generic fallback.
  - The design is the editor's only document state. Selection is view state and is not saved or undone.
  - **Layers panel** (decided by the project owner on 2026-12-02): left of the label (above it on phones), **collapsed by default** to one line ("Layers" and the number of elements). Opened, it lists the elements front first in small type, each with a coloured indicator (a text's colour, a shape's fill or outline, a tiny picture of a photo); the selected one has a subtle tint. Reorder by **dragging a row by its grip**, or with **Alt + arrow up/down** on a row (a way without dragging, WCAG 2.5.7; "Forward/Backward" in Properties too). It is also how keyboard and screen reader users select an element, so it stays in the shop's popup.
  - **Undo/redo**: up to 100 steps. Each drag, resize, rotation, add, delete and layer change is one step. Typing into one field (text, number) and consecutive arrow-key nudges are merged into one step. Opening a design file starts a fresh history.
  - **New text**: 18 pt, centred, 80 % of the label width. **New images** are fitted into 80 % of the label, centred, keeping their aspect ratio. An image added twice is stored once.
  - **Snapping**: to bleed, trim edges, safe margin, label centre and to edges and centres of other unrotated elements, within 6 screen pixels. Rotated elements snap only their centre. Rotation snaps to 0°, 90°, 180° and 270°.
  - **Keyboard**: arrow keys move the selected element by 1 mm (Shift: 10 mm), Delete/Backspace removes it, Escape deselects (on the label canvas; elsewhere in the shop's popup, Escape closes the popup), Ctrl/Cmd+Z undoes, Ctrl/Cmd+Shift+Z or Ctrl+Y redoes. Every property can also be edited with form fields, and elements are selected through the layer list.
  - **Touch**: drag, resize and rotate with the finger. Handles are larger on touch screens. Touching an empty label area still scrolls and zooms the page.
  - **Layout**: one column below 900 px width (bottle preview at the end), canvas with a side panel from 900 px (preview at the top of the panel), canvas, preview and panel side by side from 1200 px.
  - Shapes from design files are shown, but there is no tool to add shapes yet.
- **Bottle preview** (`src/preview`):
  - **Loading** (decided by the project owner): shown next to the editor automatically. Three.js is in its own file (about 570 kB, 140 kB gzipped) that the browser downloads right after the editor appears, so it does not delay the first page load. Everything comes from the app's own origin.
  - **Bottles** are drawn from code (`LatheGeometry`) from the bottle data in `src/templates` (see below), with a capsule over the cork. No 3D model files. The design's `bottleId` picks the shape; unknown ids show the default Bordeaux.
  - **Label on the glass**: the label is drawn without editor overlays (no handles, guides or bleed tint, trim area only) at 1024 px on its longer side, and wrapped as a cylinder segment 0.3 mm outside the glass. Its width becomes the arc length around the bottle, so the print is not stretched. It is centred on the front, and vertically in the straight part of the body (12–196 mm above the base). A label wider than the circumference (about 241 mm) or taller than that part shows its middle.
  - **Updates**: edits are collected for 30 ms and then drawn. The target is 300 ms from an edit to the drawn frame with the CPU slowed down 4× (like a mid-range phone). The test times each edit from a settled preview (the previous frame drawn); measured about 60 ms even with software rendering (no GPU, as in CI).
  - **Turning**: drag sideways to turn the bottle all the way around, up and down only a little (about 30° from above to 15° from below). No zoom or pan. On touch screens, vertical swipes keep scrolling the page. There are no turn buttons (decided by the project owner): the 3D view is a visual extra, and everything on the label can be edited with the keyboard in the editor.
  - **Flat fallback**: without WebGL 2 (needed by Three.js), or when 3D is too slow, a flat front view of the bottle is shown instead, with a message explaining why. It also updates live. If the browser takes WebGL away later, the preview switches to the flat view. "Too slow" means the first frames take longer than 150 ms each (median of five). Before giving up, sharp screens first try 1 canvas pixel per CSS pixel (instead of up to 2), and a slow result is measured once more after 0.5 s, so a busy moment while the page loads does not count. The reason is in the preview's `data-fallback` attribute (`webgl` or `slow`).
  - Geometries, materials, textures, the WebGL renderer and its context are released when the preview is removed (for example when the bottle changes).
- **Templates and bottles** (`src/templates`):
  - **Templates** are design files in the saved-file format (`src/templates/data/templates/*.json`): Empty label, Classic, Elegant and Modern. Text and shapes only, with the bundled fonts (decided by the project owner); sample texts are German and made up. They are CC0 (see LICENSES.md).
  - **Bottles** are shape parameters (`src/templates/data/bottles/*.json`): Bordeaux, Burgundy, Champagne, Schlegel and Sparkling (Sekt), all 750 ml (decided by the project owner). The outline is built from height, body and neck diameter, shoulder start and curve, neck start, label zone and capsule start; the lip and the rounded base are fixed. Bordeaux keeps its previous shape. A bottle file may instead carry a measured `outline` (radius and height points from the base to the top), which then replaces the built outline. The Schlegel uses one, traced from the glass maker's technical drawing (Schlegel 0.75 l, 327.5 mm high, Ø 75.5 mm, label area 14.5 to 129.2 mm above the base), with a screw cap from the neck ring up shaped like the one in the photo (a Ø 30 mm skirt, a slightly wider band and a narrower top with a rounded edge); olive green glass and a white cap as in a Mosel Riesling photo (assumption: colours chosen by eye). The Sparkling uses a measured outline too, traced from the glass maker's technical drawing (Sangina "750ml Sparkling Wine S-2": 297.6 mm glass, Ø 83.05 mm, straight body 18.6 to 127.2 mm, which is its label area, neck Ø 29.8 mm from 250.9 mm), standing on Ø 77.6 mm; above the glass, the cork and its foil are shaped like a sparkling wine photo (a ring over the rim, the wire's waist, a rounded top; 18 mm above the glass, the foil down to 221 mm). The Champagne outline is traced from the glass maker's technical drawing (Saverglass "Champenoise Standard 75 cl" data sheet: 300 mm, Ø 88.4 mm, standing on Ø 73 mm, neck Ø 29 mm; label area 12 to 114 mm on the straight body), a long cone without a straight neck; above the glass, the foil's ring, cork part and rounded top are shaped after a champagne product photo (20.7 mm above the glass, 320.7 mm in all), the foil down to 226.9 mm, where the bottle is 43 % of its body wide as in the photo; dark green glass that glows green (`glassGlow: "deep"`; the default `pale` suits light glass and white wine). Every bottle has a collar position (`collar.heightMm`, just below the capsule: Bordeaux 10 mm, Burgundy 12 mm, Schlegel and Sekt 18 mm, Champagne 22 mm), where the shopper can add a collar label (see "Collar label"). Optional `capsuleFinish`: `foil` makes the capsule shiny metal (the Sparkling), crumpled over the cork and the rim (the top 34 mm) with the normal map of real crumpled foil (ambientCG Foil002, CC0, 256 px, 27 kB; see LICENSES.md), the sleeve below smooth; the default `satin` suits a painted screw cap.
  - **Lighting in the 3D preview** (assumption, tuned by eye against a studio photo): the bottle reflects a small photo studio built in code (`src/preview/studio.ts`: a dark room, two tall softboxes and a soft top light), which gives dark glass edges and long highlight stripes. The glass also glows in its own colour where it faces the viewer, as light through glass and wine does in a photo. No image files, no extra render pass.
  - **Validation**: every file is checked with Zod when the app (or a test) loads; a broken file stops with its file name, and the file name must match the id. Unit tests check every template against the design schema, the bleed and safe margins, the fonts and the names in both languages.
  - **Applying a template** replaces the label (content and size) in one undo step and keeps the chosen bottle (decided by the project owner). Picking a bottle is also one undo step. The gallery marks the template a design is based on and its bottle.
  - **Thumbnails** in the gallery are pre-rendered PNGs (`src/templates/thumbnails/`, made by `npm run thumbnails`), so the first visit does not load every font (decided by the project owner). A test fails if a template changed but its thumbnail was not rendered again.
  - **Adding a template or bottle**: add the JSON file, its name in `src/templates/messages.ts` (German and English), and the file in `e2e/catalogData.ts`; for a template, run `npm run thumbnails` (on macOS 13: `PW_CHANNEL=chrome npm run thumbnails`).
- **PDF export** (`src/export`, all lengths in `src/print/geometry.ts`):
  - **True size**: everything is placed in millimetres converted to PDF points (1 pt = 1/72 inch); unit tests check page and element sizes within 0.01 mm.
  - **Layouts** (decided by the project owner, the user chooses before downloading): **For my printer** (default): the label centred on A4 portrait with crop marks; A4 landscape if the label only fits that way; a larger page if it fits neither (needs a print shop or larger paper). **For a print shop**: the page is exactly the label, plus bleed if turned on.
  - **Bleed**: 3 mm on every side, on by default, can be turned off. Elements are cut at the bleed edge (or at the trim without bleed).
  - **Crop marks** (printer layout only): 5 mm long, 0.25 mm thick, starting 2 mm outside the bleed (or the trim), on the trim lines.
  - **Text** (decided by the project owner): each text box is placed as a 600 DPI picture with a transparent background, drawn by the same code as the editor, so the line breaks are identical. Text in the PDF cannot be selected or searched. No extra package is needed.
  - **Images**: placed at their exact size and crop (cover/contain/stretch as in the editor). Images with more than 300 DPI at their printed size are resampled to 300 DPI (JPEG photos stay JPEG, quality 0.92); smaller images are never enlarged and keep their pixels. If one ends up below 300 DPI, the export says so. An image used whole at its own size goes in unchanged.
  - **Shapes** (rectangles, ellipses, lines) are vector drawings.
  - **Colours**: RGB (sRGB), as pdf-lib cannot write CMYK. Print shops that need CMYK or PDF/X convert themselves.
  - **Calibration page**: A4 (decided by the project owner), with a 50 × 50 mm square, a 150 mm ruler with a tick every millimetre, and the instructions. Its text uses the PDF standard font Helvetica, which is not embedded (the PDF viewer provides it), so no font file or licence is added.
  - **Instructions** "Print at 100%, no scaling" are shown next to the download buttons, which refer to them for screen readers.
  - **Metadata**: title and the app name only; no author or other personal data.
  - pdf-lib (about 430 kB, 180 kB gzipped) is loaded on the first download only. pdf-lib has had no release since 2022 (version 1.17.1); it is stable and widely used.
  - File names: `wine-label.pdf` and `wine-label-calibration-page.pdf`.
- **UI language**: a **DE | EN** switch in the header. The first visit follows the browser language (German for any `de` locale, otherwise English). The choice is remembered in this browser's `localStorage` under `wine-label.language` (value `de` or `en`, nothing else; decided by the project owner). No cookie is set and nothing is sent anywhere. If storage is blocked, the switch still works until the page is reloaded. Switching keeps the design and its undo history. The page language (`<html lang>`) and the tab title follow the switch.
- **Translations are checked**: `src/i18n/coverage.test.ts` scans the code; every key used must exist in German and English, and components must not contain visible text, `aria-label`, `alt`, `title` or `placeholder` text directly. Template sample texts (label content) are not UI text and stay as written.
- **German texts use the formal "Sie".**
- **Accessibility** (target: WCAG 2.2 AA):
  - `e2e/a11y.spec.ts` runs axe-core (WCAG 2.2 A/AA rules) in German and English, on a desktop and a 320 px phone, in the main states of the app.
  - **Reviewed exception** (decided by the project owner): the language buttons show "DE"/"EN" but are named "Deutsch (DE)"/"English (EN)". axe's "label in name" rule (WCAG 2.5.3) wants the name to start with the visible text; it is skipped for the language switch only.
  - Contrast of the colour tokens is unit-tested (`src/contrast.test.ts`): text at least 4.5:1, form field borders and the focus ring at least 3:1.
  - Keyboard: everything is reachable with Tab, in the order of the page, with a 3 px focus ring (`e2e/keyboard.spec.ts`, 320 px phone, both languages). The label canvas has its own keyboard commands (see Editor). The 3D bottle is turned by dragging only; the label and the bottle choice are fully usable without it.
  - The full flow (template, text, bottle, photo, PDF, calibration page) is tested on a 320 × 568 phone in both languages without sideways scrolling (`e2e/flow.spec.ts`).
  - Not automated: screen reader testing by hand (for example VoiceOver, NVDA) and the content of the label canvas, which is a drawing (the layer list and the properties form describe and edit every element).
- **Size and first load** (`scripts/check-bundle-size.mjs`, `e2e/first-load.spec.ts`): the build fails if the first-load JavaScript is over 250 kB gzipped (now about 240 kB), the CSS over 10 kB, a lazily loaded file (3D preview, PDF export) over 200 kB gzipped, an image over 30 kB or a font over 1 MB, or if a font is part of the first load. On "slow 4G" (150 ms, 1.6 Mbit/s) with a 4× slower CPU, the editor must be usable within 5 s (measured 2.5 s) and the first load must stay under 500 kB (measured 395 kB). Vite's general warning about files over 500 kB (before compression) is expected for Konva and Three.js.
- **Console errors**: every Playwright test fails if the page logs a console error or throws (`e2e/fixtures.ts`). A test may allow an error it causes on purpose, with the reason next to it.
- **Playwright runs Chromium only.** Safari and Firefox are covered by the manual tests (MANUAL-TEST.md, Part C).
- **The dependency audit fails on moderate or higher** findings, for both production and dev dependencies.
- **License policy:** dependencies must use a permissive license (MIT, ISC, BSD, Apache-2.0, 0BSD, BlueOak, CC0, CC-BY-4.0, Unlicense, Zlib, Python-2.0). An unknown or missing license fails the scan, and so does any copyleft license (GPL, LGPL, AGPL, MPL, EPL and others). There are two reviewed exceptions, both MPL-2.0, used unmodified and never shipped in `dist/`: `lightningcss`, a required build-time dependency of Vite, and `axe-core` with `@axe-core/playwright`, the accessibility checks in the Playwright tests (approved by the project owner; `axe-core` is pinned to 4.14.0 through `overrides` in package.json). Exceptions are kept in `scripts/policy.mjs`.

## Open issues

Things that are known and not done yet, roughly by importance:

1. **No licence for the app's own code.** The repository has no `LICENSE` file. The templates, bottle data and thumbnails are CC0; the code itself is not licensed for reuse until the project owner decides.
2. **Manual tests not done yet.** MANUAL-TEST.md Parts A–D (3 printers, a real bottle, iOS Safari, Android Chrome, a desktop browser, a screen reader) need to be carried out and recorded. Results may lead to changes.
3. **Offline after loading.** The 3D preview and the PDF export are loaded on demand (by design, for a fast first load; there is no service worker). If the connection drops before the PDF code was loaded, the export shows "The PDF could not be created" until the device is online again.
4. **No autosave.** By design nothing is stored, so closing or reloading the tab loses unsaved work. There is no warning before leaving the page yet.
5. **Text in the PDF is a 600 DPI picture** (decided by the project owner). It prints sharply but cannot be selected or searched, and print shops that check fonts may ask about it.
6. **RGB only.** pdf-lib cannot write CMYK or PDF/X. Print shops that require them must convert the file.
7. **pdf-lib is not maintained** (last release 2022). It works and is widely used; watch for security advisories (`npm run audit` in CI).
8. **Browsers in automated tests.** Playwright runs Chromium only (on macOS 13 in installed Chrome, because Playwright 1.65 has no Chromium build for it: use `npm run test:e2e:chrome`). Safari and Firefox are checked by hand only.
9. **Playfair Display is a large TTF file** (two files, about 0.3 MB each). All other fonts are small WOFF2 files (15–130 kB). Playfair Display has a Reserved Font Name under the OFL, so a converted version would have to be renamed; it stays unchanged.
10. **The 3D bottle turns by dragging only** (decided by the project owner), so keyboard and screen reader users cannot turn it. The label, the bottle choice and everything else work without it.
11. **Language buttons and WCAG 2.5.3**: the buttons show "DE"/"EN" and are named "Deutsch (DE)"/"English (EN)" (decided by the project owner); axe's label-in-name rule is skipped for them.
12. **No tool to add shapes.** Shapes come only from templates (and can then be moved, resized, deleted).
13. **HEIC photos** (iPhone camera format) are not accepted as such; iOS usually converts them to JPEG when uploading. To be confirmed in MANUAL-TEST.md Part C step 8.
14. **Very large labels on the bottle.** A label wider than the bottle's circumference or taller than its straight body shows only its middle in the preview.
15. **Hosting and server logs** are outside the app (see PRIVACY-NOTES.md, "Hosting").
16. **Shopify test: works in a development store and on phones.** Findings and the decisions (order flow decided on 2026-11-29, see "Orders"; distribution and licences open): [SHOPIFY-TEST.md](SHOPIFY-TEST.md). Tested on 2026-11-26 in a Shopify development store with the Horizon theme, through the theme app extension of the Shopify app repository [`wine-label-wizard-shopify`](https://github.com/fonsm/wine-label-wizard-shopify). Working: the shop's bottles from the metaobjects, the product's bottle, the shop language, the label fonts, the 3D preview and the PDF. The files load from `https://cdn.shopify.com/extensions/<app id>/<version>/assets/…`, without any query string, also on the main script `wine-label-designer.js` (so the privacy check needs no new rule); the extension's file-type rule is handled (fonts as scripts) and the 7.4 MB folder was accepted. On 2026-11-28 also checked by the owner: the themes Atelier and Dwell (Dwell first showed the designer only about 30 px wide; fixed, the app now takes the full width), and phones and tablets: several iPhones and iPads, and Android on a Google Pixel 7 and 8. The layout, editing, photo upload, 3D preview and PDF worked, with nothing odd found. The interface will get a new design from the owner's mockups later; then these device tests are repeated. Still open: the full privacy check against the real CDN (only done in the fake shop page so far).
17. **One designer per page.** The embedded version starts only on the first `data-wine-label-designer` element.
18. **No size check for `dist-embed/`.** The bundle-size check covers the standalone build. The embedded main file is about the same size (about 233 kB gzipped).
19. **A flaky editor test with repeated runs.** `e2e/editor.spec.ts`, "build a label: add text, add an image, move it, undo", fails with software graphics when run with `--repeat-each` (also on `main`, 2026-11-27): the label canvas has no `<canvas>` yet when the test checks for it. It passed in every normal full run here. Not investigated yet; it may be a test that does not wait for the canvas, or a real delay in creating it.
20. **Cart uploads cannot be deleted by the shop.** The label PDF sent with the cart item stays on Shopify's CDN behind a public, unguessable link, also after the property or the Files copy is deleted (SHOPIFY-ORDER-TEST.md, rows 6 and 11). Whether Shopify's "Erase personal data" removes it is being tested (Part 5). Until then, a deletion request (GDPR Art. 17) cannot be fully met for the PDF.
21. **Solved on 2026-11-30: the theme's own "Add to cart"** now sends the label: the app attaches the PDF to the theme's form (see "Orders").
22. **Solved on 2026-11-30: the variant picker.** The theme's form sends the variant the shopper picked; the app selects the personalised one.
23. **Order flow tested in the development store on 2026-11-29**, by the project owner: the designer's "Add label to cart" button added the product with the label PDF; the test order (Bogus Gateway) showed **Label PDF** with a link to the PDF, and the Flow workflow put `order-<number>-label.pdf` into Content → Files. Before that, the fake shop page (`e2e/embed.spec.ts`) and a console script (SHOPIFY-ORDER-TEST.md). Still open: a theme other than Horizon, phones, and the items above (21–23). Note for testing: a running `shopify app dev` does not pick up designer changes; run `npm run sync-designer` in the app repository (or restart `npm run dev`), then reload the page. On 2026-11-30 the owner tested the way the popup now works, with console scripts, in Horizon, Atelier and Dwell: the theme's own "Add to cart" sends a file field added to its form with the selected variant, the variant can be selected from a script, and an empty required field stops "Add to cart" but not "Buy it now" (SHOPIFY-FORM-TEST.md, SHOPIFY-VARIANT-TEST.md). The popup itself is still to be tested in the store.
24. **Solved on 2026-12-02: the collar label for a print shop** has its die line (spot colour `CutContour`, see "Collar label").
