# Privacy notes

What the Wine Label Designer does with data, for the project owner, for whoever hosts the app, and as a basis for a privacy notice. These are technical facts about the app, not legal advice.

## Summary

- The app runs **entirely in the browser**. There is no backend, no database and no user account.
- **Nothing the user enters or uploads leaves the device.** Photos, texts, designs and PDFs are processed in the browser's memory. Downloads are saved on the device. The one exception: embedded in a shop, a saved personalised label is sent to the shop with the theme's "Add to cart" (see "Embedded in a shop").
- The browser loads **only the app's own static files** (HTML, JavaScript, CSS, fonts, small images) from the same server. There are no requests to other servers: no CDN, no Google Fonts, no analytics, no error reporting.
- **No cookies.** The only thing ever stored is the UI language (`de` or `en`) in `localStorage`, and only after the user uses the language switch.

An automated test checks this on every change: `e2e/privacy.spec.ts`. It runs the full flow and fails on any request to another origin, any request that sends data (method other than GET, a request body, or a query string), and any request whose URL or headers contain the user's text or file names. It also checks for cookies, WebSockets, service workers, IndexedDB, and anything in `localStorage` or `sessionStorage` other than the language.

## Data the app processes

| Data                                                                 | Where it comes from           | What the app does with it                                                                                                                                                                | Where it is kept                                                           | How long                                                       | Leaves the device?                                                              |
| -------------------------------------------------------------------- | ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| **Photos and images** (PNG, JPEG, WebP)                              | The user picks a file         | Checks the file type by its content, decodes it, and re-encodes it on a canvas. This **removes EXIF data, including GPS location, camera and date**. The file name is shown in messages. | Browser memory, as part of the design                                      | Until the tab is closed, reloaded, or the image is deleted     | No                                                                              |
| **Label texts**                                                      | Typed by the user             | Shown on the label, in the 3D preview and in the PDF                                                                                                                                     | Browser memory                                                             | Until the tab is closed or reloaded                            | No                                                                              |
| **The design** (layout, texts, images, label size, template, bottle) | Made in the editor            | Edited, with undo history                                                                                                                                                                | Browser memory                                                             | Until the tab is closed or reloaded (there is **no autosave**) | No                                                                              |
| **Design files** (`.json`)                                           | "Save design" / "Open design" | Saving creates a file download; opening reads a file the user picks and checks it                                                                                                        | On the device, where the user saves it                                     | As long as the user keeps the file                             | No (it may contain the user's photos and texts; the user decides where it goes) |
| **PDF files** (label, calibration page)                              | "Download PDF"                | Created in the browser with pdf-lib. Metadata contains only a title and the app name: no author, no user name.                                                                           | On the device                                                              | As long as the user keeps the file                             | No                                                                              |
| **UI language** (`de` or `en`)                                       | The language switch           | Shows the interface in that language. Stored only after the user uses the switch.                                                                                                        | `localStorage`, key `wine-label.language`, on this device and browser only | Until the user clears site data                                | No                                                                              |
| **Browser language list** (`navigator.languages`)                    | The browser                   | Picks German or English on the first visit                                                                                                                                               | Not stored                                                                 | —                                                              | No                                                                              |
| **Browser capabilities** (WebGL, rendering speed)                    | The browser                   | Decides between the 3D and the flat preview                                                                                                                                              | Not stored                                                                 | —                                                              | No                                                                              |

## What the app does not use

- Cookies, `sessionStorage`, IndexedDB, Cache Storage, service workers
- Analytics, tracking, telemetry, error reporting, A/B testing
- Third-party fonts, scripts, styles, images or embeds (everything is self-hosted)
- Camera, microphone, location, clipboard or notification permissions
- `fetch`/XHR calls to any API, `sendBeacon`, WebSockets

## Network requests

The browser requests only these files from the server that hosts the app, always with `GET` and without any user data:

- `/` (`index.html`)
- `/assets/index-*.js` and `/assets/index-*.css` (the app)
- `/assets/BottlePreview-*.js` and `/assets/renderLabel-*.js` (3D preview, loaded right after the editor appears)
- `/assets/exportPdf-*.js` (PDF export, loaded on the first download)
- `/assets/*.ttf` (each font only when a label uses it)
- `/assets/*.png` (template thumbnails)

Images the user adds and files the user downloads use `data:` and `blob:` URLs. They exist only in the browser's memory and are never sent anywhere.

## Embedded in a shop (Shopify)

When the app is embedded in a shop page (see README, "Embedding in a shop page"), the same guarantees hold, with one difference decided by the project owner (AGENTS.md): the app's own files may come from the **shop's domain** and from **Shopify's CDN**, which hosts the files of the app's theme extension. Still only `GET` requests for the app's files, and never any user data. `e2e/embed.spec.ts` checks this with a fake shop and CDN.

- The app reads its settings (language, bottles, the product's bottle) from the page itself. It sends nothing back.
- It does not change the shop page's title or language, and it **stores nothing**, not even the language (it follows the shop's language).
- **The shop is a separate data controller for its own page.** Shopify and the theme can set cookies, run analytics and log visits on the product page. That is outside the app and must be covered by the shop's own privacy notice. The app's statements here cover only what the app does.
- **Order upload** (decided by the project owner on 2026-11-29, changed to the theme's own form on 2026-11-30, AGENTS.md): see below.

### Order upload (personalised label)

Only in the embedded app: "Save label" in the popup attaches the label's print PDF to the theme's product form, and the theme's own "Add to cart" sends it. This is the **only** time user data leaves the browser, and only after the shopper saved a label and clicked the theme's button. The app itself sends no request. These are technical facts for the shop's privacy notice, not legal advice.

| What is sent                                                                                                                                                                                        | To where                                                                                                                                                     | When                                                                   | What is not sent                                                                      |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| The label's **print PDF**, with everything on the label: texts and **photos** (as pictures, photos without EXIF/GPS data). With it, what the theme's form sends anyway (the variant, the quantity). | The theme's product form sends it to the shop's own cart, on the shop's domain (Shopify), as the line item property `Label PDF`. File name `wine-label.pdf`. | When the shopper clicks the theme's "Add to cart" after saving a label | The design file, file names of photos, the UI language, anything about device or user |

- **Notice first:** a short notice below the checkbox, and the full notice in the popup before "Save label" (linked to the button), say that the print PDF including any photos is sent to the shop and stored there.
- **Only with the personalised variant:** with any other variant, the app's field is disabled, so the PDF is not sent. Unticking the checkbox removes it.
- **What Shopify does with it:** Shopify stores the PDF on its CDN (`cdn.shopify.com/s/files/…/uploads/<random>.pdf`) and puts the link on the cart item. The link reaches the order. A Flow workflow in the shop copies the PDF into the shop's Files library as `order-<number>-label.pdf`.
- **Who can open it:** anyone who has the link, without signing in. The link is long and random, so it cannot be guessed, but it is not protected. Files in the Files library work the same way.
- **Deletion:** the shop can delete the Files copy. It **cannot delete the original cart upload** (tested on 2026-11-29: the link still works after removing the property from the order and after deleting the Files copy). Whether Shopify's "Erase personal data" deletes it is being tested (SHOPIFY-ORDER-TEST.md, Part 5). Until that is clear, the shop cannot fully meet a deletion request (GDPR Art. 17) for the PDF, and its privacy notice should not promise it.
- **Abandoned carts:** the PDF is uploaded when the label is added to the cart, not when the order is placed. If the shopper never orders, the upload still stays on Shopify's CDN.
- **Roles:** the shop is the controller for the order and the uploaded PDF; Shopify processes it for the shop under Shopify's terms (including its data processing addendum). Legal basis, retention period and the wording of the shop's privacy notice are for the shop and its data protection advisor to decide.
- **Tested:** `e2e/embed.spec.ts` checks in a fake product page that nothing leaves the browser when the label is saved; that the theme's "Add to cart" then sends one `POST` to the shop's own `/cart/add.js` with the personalised variant and the PDF, without photo file names; that another product's form gets nothing; that the original label is sent without the PDF; and that every other request still follows the rules above.

## Hosting

The app is static files only, so it can run on any web server or static host. **The host itself can see what any web server sees**: the visitor's IP address, the time, the requested file names and the browser's User-Agent, usually in access logs. The app cannot control this. Whoever operates the site should:

- choose a host and log retention that fits their privacy notice,
- not add analytics, tag managers, CDNs for fonts or other third-party scripts to `index.html`. That would break the guarantees above, and the privacy test would fail.

## For a privacy notice

Points the operator can rely on when writing the site's privacy notice (to be reviewed by whoever is responsible for data protection):

- No personal data is collected, transmitted to the operator or shared with third parties by the app.
- Photos are processed locally, and their metadata (including location) is removed.
- One functional setting (the UI language) is stored in the browser's local storage, on the user's request, and never transmitted.
- Server access logs, if any, are kept by the host.
