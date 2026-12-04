# Licenses of fonts and assets

Every font and asset bundled with the app is listed here (see AGENTS.md). npm dependencies are checked separately by `npm run licenses`.

## Fonts

Playfair Display is used unmodified (only the file names were shortened); all other fonts are converted (see the note below the table). All are served from the app's own origin. In the embedded build for Shopify (`dist-embed/`), each font file is carried byte for byte, base64-encoded, inside its own JavaScript file, because a Shopify theme app extension accepts no font files; the font itself is not changed. They were downloaded from the official Google Fonts repository at commit [`06bfe0d`](https://github.com/google/fonts/tree/06bfe0d62a98375cb09c942fa18e68bd32cff057/ofl). The full license text of each font is next to the files in `src/assets/fonts/`.

| Font             | Files                                                                 | Source                                                                                                                                  | License | Copyright / attribution                                                                                                                           |
| ---------------- | --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Playfair Display | `PlayfairDisplay-Variable.ttf`, `PlayfairDisplay-Italic-Variable.ttf` | [google/fonts `ofl/playfairdisplay`](https://github.com/google/fonts/tree/06bfe0d62a98375cb09c942fa18e68bd32cff057/ofl/playfairdisplay) | OFL-1.1 | Copyright 2017 The Playfair Display Project Authors (https://github.com/clauseggers/Playfair-Display), with Reserved Font Name "Playfair Display" |
| EB Garamond      | `EBGaramond-Variable.woff2`, `EBGaramond-Italic-Variable.woff2`       | [google/fonts `ofl/ebgaramond`](https://github.com/google/fonts/tree/06bfe0d62a98375cb09c942fa18e68bd32cff057/ofl/ebgaramond)           | OFL-1.1 | Copyright 2017 The EB Garamond Project Authors (https://github.com/octaviopardo/EBGaramond12)                                                     |
| Inter            | `Inter-Variable.woff2`, `Inter-Italic-Variable.woff2`                 | [google/fonts `ofl/inter`](https://github.com/google/fonts/tree/06bfe0d62a98375cb09c942fa18e68bd32cff057/ofl/inter)                     | OFL-1.1 | Copyright 2020 The Inter Project Authors (https://github.com/rsms/inter)                                                                          |
| Great Vibes      | `GreatVibes-Regular.woff2`                                            | [google/fonts `ofl/greatvibes`](https://github.com/google/fonts/tree/06bfe0d62a98375cb09c942fa18e68bd32cff057/ofl/greatvibes)           | OFL-1.1 | Copyright 2015 The Great Vibes Pro Project Authors (https://github.com/googlefonts/great-vibes)                                                   |

| Cormorant Garamond | `CormorantGaramond-Variable.woff2`, `CormorantGaramond-Italic-Variable.woff2` | [google/fonts `ofl/cormorantgaramond`](https://github.com/google/fonts/tree/ea38d571f5afd617cab890d5e86377c75ced3e99/ofl/cormorantgaramond) | OFL-1.1 | Copyright 2015 the Cormorant Project Authors (github.com/CatharsisFonts/Cormorant) |
| Cinzel | `Cinzel-Variable.woff2` | [google/fonts `ofl/cinzel`](https://github.com/google/fonts/tree/ea38d571f5afd617cab890d5e86377c75ced3e99/ofl/cinzel) | OFL-1.1 | Copyright 2020 The Cinzel Project Authors (https://github.com/NDISCOVER/Cinzel) |
| Bodoni Moda | `BodoniModa-Variable.woff2`, `BodoniModa-Italic-Variable.woff2` | [google/fonts `ofl/bodonimoda`](https://github.com/google/fonts/tree/ea38d571f5afd617cab890d5e86377c75ced3e99/ofl/bodonimoda) | OFL-1.1 | Copyright 2020 The Bodoni Moda Project Authors (https://github.com/indestructible-type/Bodoni) |
| Fraunces | `Fraunces-Variable.woff2`, `Fraunces-Italic-Variable.woff2` | [google/fonts `ofl/fraunces`](https://github.com/google/fonts/tree/ea38d571f5afd617cab890d5e86377c75ced3e99/ofl/fraunces) | OFL-1.1 | Copyright 2018 The Fraunces Project Authors (https://github.com/undercasetype/Fraunces) |
| Montserrat | `Montserrat-Variable.woff2`, `Montserrat-Italic-Variable.woff2` | [google/fonts `ofl/montserrat`](https://github.com/google/fonts/tree/ea38d571f5afd617cab890d5e86377c75ced3e99/ofl/montserrat) | OFL-1.1 | Copyright 2024 The Montserrat.Git Project Authors (https://github.com/JulietaUla/Montserrat.git) |
| Jost | `Jost-Variable.woff2`, `Jost-Italic-Variable.woff2` | [google/fonts `ofl/jost`](https://github.com/google/fonts/tree/ea38d571f5afd617cab890d5e86377c75ced3e99/ofl/jost) | OFL-1.1 | Copyright 2020 The Jost Project Authors (https://github.com/indestructible-type) |
| Bebas Neue | `BebasNeue-Regular.woff2` | [google/fonts `ofl/bebasneue`](https://github.com/google/fonts/tree/ea38d571f5afd617cab890d5e86377c75ced3e99/ofl/bebasneue) | OFL-1.1 | Copyright © 2010 by Dharma Type. |
| Pinyon Script | `PinyonScript-Regular.woff2` | [google/fonts `ofl/pinyonscript`](https://github.com/google/fonts/tree/ea38d571f5afd617cab890d5e86377c75ced3e99/ofl/pinyonscript) | OFL-1.1 | Copyright 2024 The Pinyon Project Authors (https://github.com/SorkinType/Pinyon) |
| Pacifico | `Pacifico-Regular.woff2` | [google/fonts `ofl/pacifico`](https://github.com/google/fonts/tree/ea38d571f5afd617cab890d5e86377c75ced3e99/ofl/pacifico) | OFL-1.1 | Copyright 2018 The Pacifico Project Authors (https://github.com/googlefonts/Pacifico) |
| Caveat | `Caveat-Variable.woff2` | [google/fonts `ofl/caveat`](https://github.com/google/fonts/tree/ea38d571f5afd617cab890d5e86377c75ced3e99/ofl/caveat) | OFL-1.1 | Copyright 2014 The Caveat Project Authors (https://github.com/googlefonts/caveat) |

**The WOFF2 fonts** (every font except Playfair Display; EB Garamond, Inter and Great Vibes from the commit named above, converted on 2026-12-04; the other ten from the Google Fonts repository at commit [`ea38d57`](https://github.com/google/fonts/tree/ea38d571f5afd617cab890d5e86377c75ced3e99/ofl)) are converted, which the OFL counts as a modified version: reduced to Latin characters (U+0000–017F and common punctuation, €, ẞ) and compressed as WOFF2 with fontTools; Bodoni Moda is fixed at optical size 28 and Fraunces at optical size 72 (SOFT 0, WONK 1). None of them has a Reserved Font Name, so they keep their names. Playfair Display has one ("Playfair Display") and therefore stays unchanged. Copyright and licence stay in the files' name tables.
SIL Open Font License 1.1: https://openfontlicense.org. The license allows bundling and redistributing the fonts with software. The fonts may not be sold on their own, and modified versions must not use a Reserved Font Name.

License texts: `src/assets/fonts/OFL-<Font name without spaces>.txt`, one per font.

## Templates and bottle shapes

| Asset               | Files                                                                                    | Source                                                            | License                                                                                      | Attribution  |
| ------------------- | ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ------------ |
| Label templates     | `src/templates/data/templates/*.json` (blank, classic, elegant, modern)                  | Created for this project by DL-School (no third-party content)    | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) (decided by the project owner) | Not required |
| Bottle shapes       | `src/templates/data/bottles/*.json` (bordeaux, burgundy, champagne, schlegel, sparkling) | Created for this project by DL-School (no third-party content)    | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) (decided by the project owner) | Not required |
| Template thumbnails | `src/templates/thumbnails/*.png`                                                         | Rendered from the label templates above with `npm run thumbnails` | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)                                | Not required |

The templates contain only text and shapes, no images (decided by the project owner). They use only the fonts listed above. The winery name "Weingut Sonnenhang" and all other sample texts are made up. The Bordeaux and Burgundy shapes are drawn from typical outer dimensions of standard 750 ml bottles. The Schlegel and Sparkling outlines are measured from glass makers' technical drawings supplied by the project owner (the Sparkling from Sangina's "750ml Sparkling Wine S-2"), the Champagne outline from Saverglass's public data sheet "Champenoise Standard 75 cl", with the foil above the glass shaped after a product photo supplied by the project owner: only the dimensions (radius and height points) are taken, written by us as numbers; no drawing, image or text from them is included in the app. The cork, foil and screw cap shapes above the glass are modelled by us after product photos; nothing from the photos is included.

## Textures

| Asset                    | Files                                 | Source                                                                                                                                      | License                                                       | Attribution                                |
| ------------------------ | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------ |
| Crumpled foil normal map | `src/assets/textures/foil-normal.jpg` | [ambientCG "Foil 002"](https://ambientcg.com/view?id=Foil002), file `Foil002_1K-JPG_NormalGL.jpg`, scaled to 256 × 256 px (JPEG quality 65) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | Not required; credited here: ambientCG.com |

Used on the crumpled part of a sparkling wine's foil in the 3D preview (`src/preview/scene.ts`). ambientCG's licence page (https://docs.ambientcg.com/license/) states that all its assets are CC0 1.0, also for commercial use.

## Other

- **PDF standard font**: the calibration page uses Helvetica, one of the 14 standard PDF fonts. It is referenced by name and **not embedded**; the PDF viewer or printer supplies it. No font file is shipped for it.
- **Page icon**: an empty `data:` URL (no icon file), so the browser does not request `/favicon.ico`.
- There are **no other images, icons, sounds, 3D models or fonts** in the app (besides the texture above). The 3D bottles are drawn from the bottle shape data above; the bottle silhouettes in the gallery are drawn as SVG from the same data.

## Code libraries shipped in the app

These npm packages end up in the built JavaScript (`dist/assets/*.js`). All dependency licences, including development tools, are checked by `npm run licenses` (see `scripts/policy.mjs`).

| Package                                         | Version (first package) | Used for                     | License      |
| ----------------------------------------------- | ----------------------- | ---------------------------- | ------------ |
| react, react-dom, scheduler                     | 19.3.1                  | User interface               | MIT          |
| react-konva, react-reconciler, its-fine         | 19.3.2                  | Label canvas (React binding) | MIT          |
| konva                                           | 10.9.1                  | Label canvas                 | MIT          |
| three                                           | 0.187.0                 | 3D bottle preview            | MIT          |
| zod                                             | 4.6.7                   | Validation of files and data | MIT          |
| i18next                                         | 26.7.2                  | German and English texts     | MIT          |
| pdf-lib, @pdf-lib/standard-fonts, @pdf-lib/upng | 1.17.1                  | PDF export                   | MIT          |
| pako (used by pdf-lib)                          | 1.0.11                  | Compression in PDFs          | MIT and Zlib |
| tslib (used by pdf-lib)                         | 1.14.1                  | TypeScript helpers           | 0BSD         |

The MIT, Zlib and BSD-style licences ask that their copyright and licence notices are included with copies of the software. The build does not ship these notices yet; see "Open issues" in README.md.
