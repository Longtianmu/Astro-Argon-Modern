/**
 * Astro 站点构建配置文件：配置站点 URL、适配器、Tailwind CSS v4 与 Markdown 渲染流程（短代码、数学公式与 Argon 代码块）。
 */

// @ts-check
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';

import cloudflare from '@astrojs/cloudflare';
import { rehypeHeadingIds, unified } from '@astrojs/markdown-remark';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';
import rehypeKatex from 'rehype-katex';
import rehypeRaw from 'rehype-raw';
import remarkMath from 'remark-math';
import { loadEnv } from 'vite';

import { buildOutputIntegration } from './integrations/build-output.ts';
import { siteConfigPlugin } from './integrations/site-config.ts';
import { checkPosts } from './integrations/check-posts.ts';
import { pagefindIntegration } from './integrations/pagefind.ts';
import { themeInitScript } from './integrations/theme-init.ts';
import { siteConfig } from './src/config/index.ts';
import { siteConfigSchema } from './src/config/schema.ts';
import { devVarsFile, settingsFile } from './src/config/site-files.ts';
import { renderSettings } from './src/content-sources/pipeline/render-settings.ts';
import { placeholders } from './src/config/placeholders.ts';
import { bingRoute } from './src/routes.ts';
import { footnoteBackLabel, t, themeI18n } from './src/utils/i18n.ts';
import { codeThemes, highlight } from './src/content-sources/pipeline/highlight.ts';
import { wrapTables } from './src/content-sources/pipeline/hast.ts';
import { argonCodeblockTransformer, rehypeArticleMedia } from './src/content-sources/pipeline/rehype-codeblock.ts';
import { rehypeHeadingOutline, rehypeRestoreArticle } from './src/content-sources/pipeline/rehype-headings.ts';
import {
  rehypeArgonShortcodes,
  remarkArgonShortcodes,
} from './src/content-sources/pipeline/shortcodes/index.ts';

// 选择适配器早于 Vite 加载环境文件。Astro 的默认模式由命令决定，与 NODE_ENV 无关。
const { values: { mode }, positionals: [cliCommand] } = parseArgs({
  options: { mode: { type: 'string' } }, strict: false,
});
const defaultMode = cliCommand === 'dev' ? 'development' : 'production';
const envMode = typeof mode === 'string' ? mode : defaultMode;
const { CONTENT_SOURCE, CLOUDFLARE_ENV, SITE_URL } = loadEnv(envMode, process.cwd(), ['CONTENT_SOURCE', 'CLOUDFLARE_ENV', 'SITE_URL']);
// 唯一的公开地址同时决定域名与部署目录，GitHub Pages 可直接传入完整 base_url。
const publicUrl = new URL(siteConfigSchema.shape.site.shape.url.parse(SITE_URL ?? siteConfig.site.url));
const contentSource = siteConfigSchema.shape.contentSource.parse(CONTENT_SOURCE ?? siteConfig.contentSource);
const wordpress = contentSource === 'wordpress';
const render = renderSettings(siteConfig);
const themeInit = await themeInitScript(cliCommand === 'dev');

export default defineConfig({
  site: publicUrl.origin,
  base: publicUrl.pathname.replace(/\/+$/, '') || '/',
  session: false,
  // 动态页在点击时取最新正文，避免仅悬停就触发 Worker 回源。
  prefetch: wordpress ? false : undefined,
  output: wordpress ? 'server' : 'static',
  prerenderConflictBehavior: 'error',
  adapter: wordpress ? cloudflare({
    imageService: 'passthrough',
    // 构建和类型检查不建立远程绑定会话。保留 Wrangler 配置中的 remote 供显式开发使用。
    remoteBindings: cliCommand === 'dev',
  }) : undefined,
  integrations: [{
    name: 'site-settings',
    hooks: {
      // 首次保存也要重新选择配置文件、内容源和适配器。
      'astro:config:setup': ({ addWatchFile, command, config, updateConfig }) => {
        addWatchFile(settingsFile);
        if (command === 'dev') for (const file of themeInit.watchFiles) addWatchFile(file);
        // 草稿和测试面板仅供开发服务器使用，构建时不受外部 NODE_ENV 影响。
        updateConfig({ vite: { define: { 'import.meta.env.DEV_SERVER': command === 'dev' } } });
        // astro check 通过 sync 加载集合。检查和构建都只读，开发时允许先写文章再分配 ID。
        if (!wordpress && (command === 'build' || command === 'sync')) {
          checkPosts(fileURLToPath(new URL(siteConfig.markdown.postsDir, config.root)));
        }
      },
    },
  }, wordpress ? {
    name: 'wordpress',
    hooks: {
      'astro:config:setup': ({ command, updateConfig, injectRoute, injectScript, addMiddleware, logger }) => {
        // 避免 Wrangler 再读默认 .env 覆盖 Vite 的模式选择，或在构建时复制预览变量。
        if (command === 'dev' || command === 'build') process.env.CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV = 'false';
        if (command === 'dev') {
          // .dev.vars 由 Wrangler 独占读取，只向 Vite 传递来源标记。
          const file = devVarsFile(CLOUDFLARE_ENV);
          const source = file ? 'wrangler' : 'vite';
          if (file) logger.info(`WordPress 开发环境使用 ${file}，覆盖 .env 中的回源设置。`);
          updateConfig({ vite: { define: { 'import.meta.env.WORDPRESS_DEV_SOURCE': JSON.stringify(source) } } });
        }
        injectScript('page-ssr', 'import "@/styles/components/wordpress.css";');
        addMiddleware({ order: 'pre', entrypoint: new URL('./src/content-sources/wordpress/unavailable.ts', import.meta.url) });
        const { coverImage, size, transparent } = siteConfig.banner;
        if (coverImage === placeholders.bing && size !== 'hide' && !transparent) {
          injectRoute({ pattern: bingRoute, entrypoint: './src/endpoints/bing-banner.ts' });
        }
        injectRoute({
          pattern: '/wp-media/[expires].[signature]/[...path]',
          entrypoint: './src/endpoints/wordpress-media.ts',
        });
      },
    },
  } : pagefindIntegration(), buildOutputIntegration()],
  markdown: {
    syntaxHighlight: render.codeHighlight ? 'shiki' : false,
    processor: unified({
      smartypants: false,
      remarkRehype: { footnoteLabel: t('脚注'), footnoteBackLabel },
      remarkPlugins: [remarkArgonShortcodes, ...(render.math ? [remarkMath] : [])],
      rehypePlugins: [
        ...(render.math ? [rehypeKatex] : []), rehypeRaw, rehypeArgonShortcodes, () => wrapTables,
        rehypeHeadingOutline, rehypeHeadingIds, rehypeRestoreArticle, () => rehypeArticleMedia(highlight, render),
      ],
    }),
    shikiConfig: {
      themes: codeThemes,
      defaultColor: false,
      transformers: render.codeStyle ? [argonCodeblockTransformer(render)] : [],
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
      siteConfigPlugin(siteConfig, codeThemes),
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
      __ARGON_THEME_INIT__: JSON.stringify(themeInit.code),
      'import.meta.env.SITE_TIME_ZONE': JSON.stringify(siteConfig.site.timeZone),
      'import.meta.env.THEME_I18N': JSON.stringify(themeI18n),
    },
  },
});
