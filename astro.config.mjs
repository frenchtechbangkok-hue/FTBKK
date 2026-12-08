// @ts-check
import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

/**
 * sanitize-html (lib/markdown.ts) imports postcss for style="" attributes, which the site never
 * allows: in the Worker build it gets a tiny stand-in instead, so a cold Worker loads ~185 KB less.
 */
/** @type {import('vite').Plugin} */
const noPostcssInSanitizer = {
  name: 'no-postcss-in-sanitizer',
  enforce: 'pre',
  /** @param {string} id @param {string | undefined} importer */
  resolveId(id, importer) {
    if (id === 'postcss' && importer && /[\\/]sanitize-html[\\/]/.test(importer)) {
      return fileURLToPath(new URL('./src/lib/stubs/postcss.js', import.meta.url));
    }
  },
};

export default defineConfig({
  site: 'https://www.french-tech-bangkok.com',
  output: 'server',
  // No Astro sessions: admin auth is Cloudflare Access, owners use magic links.
  session: false,
  adapter: cloudflare({
    // Images are served from R2 at /media/*, no on-the-fly transforms.
    imageService: 'passthrough',
  }),
  vite: {
    plugins: [tailwindcss(), noPostcssInSanitizer],
  },
});
