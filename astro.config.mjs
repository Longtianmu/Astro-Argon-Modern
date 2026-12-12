/**
 * Astro 站点构建配置文件，配置站点 URL、Tailwind CSS v4 与 Markdown 渲染管线（数学公式 + Argon 代码块）。
 */

// @ts-check
import cloudflare from '@astrojs/cloudflare';
import { unified } from '@astrojs/markdown-remark';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';
import rehypeKatex from 'rehype-katex';
import rehypeRaw from 'rehype-raw';
import remarkMath from 'remark-math';

import { pagefindIntegration } from './integrations/pagefind.ts';
import { siteConfig } from './src/config/index.ts';
import { argonCodeblockTransformer, codeThemes } from './src/content-sources/pipeline/rehype-codeblock.ts';
import {
  rehypeArgonShortcodes,
  remarkArgonShortcodes,
} from './src/content-sources/pipeline/shortcodes/index.ts';

const wordpress = siteConfig.contentSource === 'wordpress';
export default defineConfig({
  site: siteConfig.site.url,
  session: false,
  output: wordpress ? 'server' : 'static',
  adapter: wordpress ? cloudflare({ imageService: 'passthrough' }) : undefined,
  integrations: wordpress ? [{
    name: 'wordpress',
    hooks: {
      'astro:config:setup': ({ injectRoute, injectScript }) => {
        injectScript('page-ssr', 'import "@/styles/components/wordpress.css";');
        injectRoute({
          pattern: '/wp-media/[token]/[...path]',
          entrypoint: './src/endpoints/wordpress-media.ts',
        });
      },
    },
  }] : [pagefindIntegration()],
  markdown: {
    processor: unified({
      smartypants: false,
      remarkPlugins: [remarkArgonShortcodes, remarkMath],
      rehypePlugins: [rehypeKatex, rehypeRaw, rehypeArgonShortcodes],
    }),
    shikiConfig: {
      themes: codeThemes,
      defaultColor: false,
      transformers: [argonCodeblockTransformer()],
    },
  },
  vite: {
    plugins: [tailwindcss()],
    define: {
      'process.env.CONTENT_SOURCE': JSON.stringify(siteConfig.contentSource),
      'import.meta.env.WORDPRESS': wordpress,
    },
  },
});
