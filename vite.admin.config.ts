// The template editor's admin page (AGENTS.md, "Template editor in the Shopify admin"):
// dist-admin/ is a static site for Cloudflare Pages, with its _headers file. It is kept apart
// from the standalone app (dist/), which is not deployed. Paths are relative to admin/.
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { thirdPartyNotices } from './scripts/notices.mjs';

export default defineConfig({
  plugins: [react(), thirdPartyNotices()],
  root: 'admin',
  base: '/',
  publicDir: 'public',
  build: {
    outDir: '../dist-admin',
    emptyOutDir: true,
  },
});
