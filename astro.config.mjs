// @ts-check
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import { rawSiteConfig } from './src/config/site.config.ts';

// https://astro.build/config
export default defineConfig({
  site: rawSiteConfig.site.url,
  vite: {
    plugins: [tailwindcss()],
  },
});
