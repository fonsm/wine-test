// User-facing texts of the template editor in the Shopify admin, German and English.
// Loaded into i18next as the "admin" namespace (see src/i18n/index.ts).

export interface AdminMessages {
  title: string;
  intro: string;
  loading: string;
  bottles: string;
  noBottles: string;
  shape: string;
  labelSize: string;
  sizeMissing: string;
  failed: string;
  failedHint: string;
  back: string;
  templates: string;
  loadingTemplates: string;
  noTemplates: string;
  sizeDefault: string;
  newTemplate: string;
  defaultName: string;
  edit: string;
  unlink: string;
  confirmUnlink: string;
  unlinkHint: string;
  cancel: string;
  templateName: string;
  save: string;
  saving: string;
  saved: string;
  saveFailed: string;
  tooLarge: string;
  brokenDesign: string;
  addExisting: string;
  otherTemplates: string;
  loadingOther: string;
  noOtherTemplates: string;
  search: string;
  add: string;
  otherSize: string;
  close: string;
  graphics: string;
  graphicsIntro: string;
  manageGraphics: string;
  loadingGraphics: string;
  noGraphics: string;
  graphicsMissing: string;
  uploadGraphic: string;
  graphicFile: string;
  graphicFileHint: string;
  graphicName: string;
  oneColour: string;
  oneColourShort: string;
  ownColours: string;
  upload: string;
  uploading: string;
  uploaded: string;
  refused: string;
  uploadFailed: string;
  draft: string;
  publish: string;
  storefrontOff: string;
}

const en: AdminMessages = {
  title: 'Label templates',
  intro: "Your shop's bottles. Choose one to see and edit its label templates.",
  loading: "Loading your shop's bottles…",
  bottles: 'Bottles',
  noBottles: 'No bottles yet. Create entries of the "Bottle" metaobject first.',
  shape: 'Shape',
  labelSize: 'Label size',
  sizeMissing: 'not set',
  failed: "Your shop's bottles could not be loaded.",
  failedHint: 'Open this page from the app in the Shopify admin. Details: {{details}}',
  back: 'Back to the bottles',
  templates: 'Label templates',
  loadingTemplates: 'Loading the templates…',
  noTemplates: 'This bottle has no templates yet. Shoppers see only "Empty label".',
  sizeDefault:
    'This bottle has no label size (label_width_mm, label_height_mm); new templates use 90 × 120 mm.',
  newTemplate: 'New template',
  defaultName: 'New template',
  edit: 'Edit',
  unlink: 'Remove from this bottle',
  confirmUnlink: 'Yes, remove it',
  unlinkHint: 'The template stays in your shop and on other bottles.',
  cancel: 'Cancel',
  templateName: 'Template name',
  save: 'Save in the shop',
  saving: 'Saving…',
  saved: 'Saved in your shop.',
  saveFailed: 'The template could not be saved: {{details}}',
  tooLarge:
    'The template is too large for Shopify ({{size}} kB, at most {{max}} kB). Remove photos or make them smaller.',
  brokenDesign:
    'This template could not be opened: it is not a valid design. You can start it again from an empty label.',
  addExisting: 'Add existing template',
  otherTemplates: 'Templates in your shop',
  loadingOther: "Loading your shop's templates…",
  noOtherTemplates: 'Every template of your shop is already on this bottle.',
  search: 'Search by name',
  add: 'Add',
  otherSize: 'Made for {{size}}; it is fitted to this bottle.',
  close: 'Close',
  graphics: 'Shop graphics',
  graphicsIntro:
    'Your own drawings for labels (SVG). Shoppers and the template editor find them in the designer under "From the shop".',
  manageGraphics: 'Manage graphics',
  loadingGraphics: 'Loading the graphics…',
  noGraphics: 'No graphics yet.',
  graphicsMissing:
    'This shop has no "Graphic" definition yet. In Settings → Custom data → Metaobjects, add one named "Graphic" with the fields name (single line text), file (file) and one_colour (true or false), and turn on storefront access.',
  uploadGraphic: 'Upload a graphic',
  graphicFile: 'SVG file',
  graphicFileHint:
    'Plain drawings only: no text, embedded images, scripts or styles. Convert text to outlines in your drawing program.',
  graphicName: 'Name of the graphic',
  oneColour: 'One colour (shoppers can choose the colour)',
  oneColourShort: 'One colour',
  ownColours: 'Own colours',
  upload: 'Upload to the shop',
  uploading: 'Uploading…',
  uploaded: 'Uploaded: {{name}}',
  refused: 'This file cannot be used: {{details}}',
  uploadFailed: 'The upload failed: {{details}}',
  draft: 'Draft: not shown in the shop',
  publish: 'Show in the shop',
  storefrontOff:
    'The shop page cannot read these graphics yet: in Settings → Custom data → Metaobjects → Graphic, turn on storefront access.',
};

const de: AdminMessages = {
  title: 'Etikettenvorlagen',
  intro:
    'Die Flaschen Ihres Shops. Wählen Sie eine, um ihre Etikettenvorlagen zu sehen und zu bearbeiten.',
  loading: 'Die Flaschen Ihres Shops werden geladen …',
  bottles: 'Flaschen',
  noBottles: 'Noch keine Flaschen. Legen Sie zuerst Einträge des Metaobjekts „Bottle“ an.',
  shape: 'Form',
  labelSize: 'Etikettengröße',
  sizeMissing: 'nicht festgelegt',
  failed: 'Die Flaschen Ihres Shops konnten nicht geladen werden.',
  failedHint: 'Öffnen Sie diese Seite über die App im Shopify-Adminbereich. Details: {{details}}',
  back: 'Zurück zu den Flaschen',
  templates: 'Etikettenvorlagen',
  loadingTemplates: 'Die Vorlagen werden geladen …',
  noTemplates: 'Diese Flasche hat noch keine Vorlagen. Kunden sehen nur „Leeres Etikett“.',
  sizeDefault:
    'Diese Flasche hat keine Etikettengröße (label_width_mm, label_height_mm); neue Vorlagen haben 90 × 120 mm.',
  newTemplate: 'Neue Vorlage',
  defaultName: 'Neue Vorlage',
  edit: 'Bearbeiten',
  unlink: 'Von dieser Flasche entfernen',
  confirmUnlink: 'Ja, entfernen',
  unlinkHint: 'Die Vorlage bleibt in Ihrem Shop und an anderen Flaschen.',
  cancel: 'Abbrechen',
  templateName: 'Name der Vorlage',
  save: 'Im Shop speichern',
  saving: 'Wird gespeichert …',
  saved: 'In Ihrem Shop gespeichert.',
  saveFailed: 'Die Vorlage konnte nicht gespeichert werden: {{details}}',
  tooLarge:
    'Die Vorlage ist zu groß für Shopify ({{size}} kB, höchstens {{max}} kB). Entfernen Sie Fotos oder machen Sie sie kleiner.',
  brokenDesign:
    'Diese Vorlage konnte nicht geöffnet werden: Sie ist kein gültiges Design. Sie können sie mit einem leeren Etikett neu beginnen.',
  addExisting: 'Vorhandene Vorlage hinzufügen',
  otherTemplates: 'Vorlagen in Ihrem Shop',
  loadingOther: 'Die Vorlagen Ihres Shops werden geladen …',
  noOtherTemplates: 'Alle Vorlagen Ihres Shops sind bereits an dieser Flasche.',
  search: 'Nach Name suchen',
  add: 'Hinzufügen',
  otherSize: 'Erstellt für {{size}}; wird an diese Flasche angepasst.',
  close: 'Schließen',
  graphics: 'Shop-Grafiken',
  graphicsIntro:
    'Ihre eigenen Zeichnungen für Etiketten (SVG). Kunden und der Vorlagen-Editor finden sie im Designer unter „Aus dem Shop“.',
  manageGraphics: 'Grafiken verwalten',
  loadingGraphics: 'Die Grafiken werden geladen …',
  noGraphics: 'Noch keine Grafiken.',
  graphicsMissing:
    'Dieser Shop hat noch keine Definition „Graphic“. Legen Sie unter Einstellungen → Benutzerdefinierte Daten → Metaobjekte eine mit dem Namen „Graphic“ an, mit den Feldern name (einzeiliger Text), file (Datei) und one_colour (wahr oder falsch), und schalten Sie den Storefront-Zugriff ein.',
  uploadGraphic: 'Grafik hochladen',
  graphicFile: 'SVG-Datei',
  graphicFileHint:
    'Nur reine Zeichnungen: kein Text, keine eingebetteten Bilder, Skripte oder Stile. Wandeln Sie Text in Ihrem Zeichenprogramm in Pfade um.',
  graphicName: 'Name der Grafik',
  oneColour: 'Einfarbig (Kunden können die Farbe wählen)',
  oneColourShort: 'Einfarbig',
  ownColours: 'Eigene Farben',
  upload: 'In den Shop hochladen',
  uploading: 'Wird hochgeladen …',
  uploaded: 'Hochgeladen: {{name}}',
  refused: 'Diese Datei kann nicht verwendet werden: {{details}}',
  uploadFailed: 'Das Hochladen ist fehlgeschlagen: {{details}}',
  draft: 'Entwurf: im Shop nicht sichtbar',
  publish: 'Im Shop zeigen',
  storefrontOff:
    'Die Shop-Seite kann diese Grafiken noch nicht lesen: Schalten Sie unter Einstellungen → Benutzerdefinierte Daten → Metaobjekte → Graphic den Storefront-Zugriff ein.',
};

export const adminMessages = { en, de } as const;
