/**
 * Astro 站点构建配置文件，配置站点 URL、Tailwind CSS v4 与 Markdown 渲染管线（数学公式 + Argon 代码块）。
 */

// @ts-check
import { parseArgs } from 'node:util';

import cloudflare from '@astrojs/cloudflare';
import { unified } from '@astrojs/markdown-remark';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';
import rehypeKatex from 'rehype-katex';
import rehypeRaw from 'rehype-raw';
import remarkMath from 'remark-math';
import { loadEnv } from 'vite';

import { buildOutputIntegration } from './integrations/build-output.ts';
import { pagefindIntegration } from './integrations/pagefind.ts';
import { siteConfig, siteConfigSchema } from './src/config/index.ts';
import { argonCodeblockTransformer, codeThemes } from './src/content-sources/pipeline/rehype-codeblock.ts';
import {
  rehypeArgonShortcodes,
  remarkArgonShortcodes,
} from './src/content-sources/pipeline/shortcodes/index.ts';

// 选择适配器早于 Vite 加载环境文件，显式 --mode 与 NODE_ENV 可以不同。
const { values: { mode } } = parseArgs({ options: { mode: { type: 'string' } }, strict: false });
const envMode = typeof mode === 'string' ? mode : process.env.NODE_ENV ?? 'development';
const { CONTENT_SOURCE } = loadEnv(envMode, process.cwd(), 'CONTENT_SOURCE');
const contentSource = siteConfigSchema.shape.contentSource.parse(CONTENT_SOURCE ?? siteConfig.contentSource);
const wordpress = contentSource === 'wordpress';
export default defineConfig({
  site: siteConfig.site.url,
  session: false,
  // 动态页在点击时取最新正文，避免仅悬停就触发 Worker 回源。
  prefetch: wordpress ? false : undefined,
  output: wordpress ? 'server' : 'static',
  prerenderConflictBehavior: 'error',
  adapter: wordpress ? cloudflare({ imageService: 'passthrough' }) : undefined,
  integrations: [wordpress ? {
    name: 'wordpress',
    hooks: {
      'astro:config:setup': ({ command, injectRoute, injectScript, addMiddleware }) => {
        // 构建不将 .env 转为预览配置，遗留的 .dev.vars 由下方 Vite 钩子处理。
        if (command === 'build') process.env.CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV = 'false';
        injectScript('page-ssr', 'import "@/styles/components/wordpress.css";');
        addMiddleware({ order: 'pre', entrypoint: new URL('./src/content-sources/wordpress/unavailable.ts', import.meta.url) });
        injectRoute({
          pattern: '/wp-media/[token]/[...path]',
          entrypoint: './src/endpoints/wordpress-media.ts',
        });
      },
    },
  } : pagefindIntegration(), buildOutputIntegration()],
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
    build: {
      // 让浏览器按实际字形加载字体，避免将各语种子集内联到公共 CSS。
      assetsInlineLimit(file) {
        if (/\.woff2?$/i.test(file)) return false;
      },
    },
    plugins: [
      tailwindcss(),
      wordpress && {
        name: 'exclude-worker-preview-vars',
        apply: 'build',
        // Cloudflare 仍会从旧 .dev.vars 生成预览文件。预览脚本从项目根目录读取配置。
        generateBundle: {
          order: 'post',
          handler(_, bundle) {
            delete bundle['.dev.vars'];
          },
        },
      },
    ],
    define: {
      'import.meta.env.WORDPRESS': wordpress,
    },
  },
});
