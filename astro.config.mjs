/**
 * Astro 站点构建配置文件，配置站点 URL、Tailwind CSS v4 与 Markdown 渲染管线（数学公式 + Argon 代码块）。
 */

// @ts-check
import { unified } from '@astrojs/markdown-remark';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';
import rehypeKatex from 'rehype-katex';
import remarkMath from 'remark-math';

import { pagefindIntegration } from './integrations/pagefind.ts';
import { siteConfig } from './src/config/index.ts';
import { argonCodeblockTransformer } from './src/content-sources/pipeline/rehype-codeblock.ts';
import {
  rehypeArgonShortcodes,
  remarkArgonShortcodes,
} from './src/content-sources/pipeline/shortcodes/index.ts';

// https://astro.build/config
export default defineConfig({
  site: siteConfig.site.url,
  integrations: [pagefindIntegration()],
  markdown: {
    processor: unified({
      smartypants: false,
      remarkPlugins: [remarkArgonShortcodes, remarkMath],
      rehypePlugins: [rehypeKatex, rehypeArgonShortcodes],
    }),
    shikiConfig: {
      themes: {
        light: 'github-light',
        dark: 'github-dark',
      },
      defaultColor: false,
      transformers: [argonCodeblockTransformer()],
    },
  },
  vite: {
    plugins: [tailwindcss()],
  },
});
