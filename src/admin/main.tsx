// Entry of the admin page (admin/index.html), shown by Shopify in the shop's admin.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { detectLanguage } from '../i18n';
import { I18nProvider } from '../i18n/I18nContext';
import '../fonts/fonts.css';
import '../styles.css';
import { AdminApp } from './AdminApp';

const root = document.getElementById('admin');
if (root) {
  const language = detectLanguage(navigator.languages);
  document.documentElement.lang = language;
  createRoot(root).render(
    <StrictMode>
      <I18nProvider language={language}>
        <AdminApp />
      </I18nProvider>
    </StrictMode>,
  );
}
