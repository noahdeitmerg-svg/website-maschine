// One Astro project renders every lead's site from sites/<slug>/brief.json.
// BRIEF=<path to brief.json> OUT=<dist dir> astro build --root templates
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import { dirname, resolve } from 'node:path';

const brief = process.env.BRIEF ? resolve(process.env.BRIEF) : resolve('templates/demo/restaurant/brief.json');
const siteDir = dirname(brief);

export default defineConfig({
  outDir: process.env.OUT ? resolve(process.env.OUT) : resolve(siteDir, 'dist'),
  publicDir: resolve(siteDir, 'public'),
  site: process.env.SITE_URL || undefined,
  build: { inlineStylesheets: 'always', format: 'directory' },
  compressHTML: true,
  devToolbar: { enabled: false },
  vite: {
    plugins: [tailwindcss()],
    define: { 'import.meta.env.BRIEF_PATH': JSON.stringify(brief) },
  },
});
