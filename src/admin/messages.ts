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
};

export const adminMessages = { en, de } as const;
