/**
 * Astro 站点构建配置文件：配置站点 URL、适配器、Tailwind CSS v4 与 Markdown 渲染流程（短代码、数学公式与 Argon 代码块）。
 */

// @ts-check
import { parseArgs } from 'node:util';
import { basename } from 'node:path';

import { check as checkTypes } from '@astrojs/check';
import cloudflare from '@astrojs/cloudflare';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';
import { loadEnv } from 'vite';

import { buildOutputIntegration } from './integrations/build-output.ts';
import { markdownConfig } from './integrations/markdown.ts';
import { resolveSiteConfig, siteConfigPlugin } from './integrations/site-config.ts';
import { postChecks } from './integrations/check-posts.ts';
import { pagefindIntegration } from './integrations/pagefind.ts';
import { bingInitScript, themeInitScript } from './integrations/theme-init.ts';
import { siteConfig as fileConfig } from './src/config/index.ts';
import { devVarsFile, projectRoot, settingsFile } from './src/config/site-files.ts';
import { codeThemes } from '#argon/code-themes';
import { placeholders } from './src/config/placeholders.ts';
import { bingRoute } from './src/routes.ts';
import { themeI18n } from './src/utils/i18n.ts';

// 选择适配器早于 Vite 加载环境文件。Astro 的默认模式由命令决定，与 NODE_ENV 无关。
const { values: { mode }, positionals: [cliCommand] } = parseArgs({
  options: { mode: { type: 'string' } }, strict: false,
});
const defaultMode = cliCommand === 'dev' ? 'development' : 'production';
const envMode = typeof mode === 'string' ? mode : defaultMode;
const env = loadEnv(envMode, projectRoot, ['CONTENT_SOURCE', 'CLOUDFLARE_ENV', 'SITE_URL']);
const siteConfig = resolveSiteConfig(fileConfig, env);
// 唯一的公开地址同时决定域名与部署目录，GitHub Pages 可直接传入完整 base_url。
const publicUrl = new URL(siteConfig.site.url);
const wordpress = siteConfig.contentSource === 'wordpress';
const themeInit = await themeInitScript(cliCommand === 'dev');
const { coverImage, size, transparent } = siteConfig.banner;
const bingEnabled = coverImage === placeholders.bing && size !== 'hide' && !transparent;
const bingInit = bingEnabled ? await bingInitScript() : { code: '', watchFiles: [] };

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
      'astro:config:setup': ({ addWatchFile, command, updateConfig }) => {
        addWatchFile(settingsFile);
        if (command === 'dev') {
          for (const file of [...themeInit.watchFiles, ...bingInit.watchFiles]) addWatchFile(file);
        }
        // 草稿和测试面板仅供开发服务器使用，构建时不受外部 NODE_ENV 影响。
        updateConfig({ vite: { define: { 'import.meta.env.DEV_SERVER': command === 'dev' } } });
      },
    },
  }, !wordpress && postChecks(siteConfig.markdown.postsDir), wordpress ? {
    name: 'wordpress',
    hooks: {
      'astro:config:setup': ({ command, updateConfig, injectRoute, injectScript, addMiddleware, logger }) => {
        // 避免 Wrangler 再读默认 .env 覆盖 Vite 的模式选择，或在构建时复制预览变量。
        if (command === 'dev' || command === 'build') process.env.CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV = 'false';
        if (command === 'dev') {
          // .dev.vars 由 Wrangler 独占读取，只向 Vite 传递来源标记。
          const file = devVarsFile(projectRoot, env.CLOUDFLARE_ENV);
          const source = file ? 'wrangler' : 'vite';
          if (file) logger.info(`WordPress 开发环境使用 ${basename(file)}，覆盖 .env 中的回源设置。`);
          updateConfig({ vite: { define: { 'import.meta.env.WORDPRESS_DEV_SOURCE': JSON.stringify(source) } } });
        }
        injectScript('page-ssr', 'import "@/styles/components/wordpress.css";');
        addMiddleware({ order: 'pre', entrypoint: new URL('./src/content-sources/wordpress/unavailable.ts', import.meta.url) });
        if (bingEnabled) {
          injectRoute({ pattern: bingRoute, entrypoint: './src/endpoints/bing-banner.ts' });
        }
        injectRoute({
          pattern: '/wp-media/[expires].[signature]/[...path]',
          entrypoint: './src/endpoints/wordpress-media.ts',
        });
      },
    },
  } : pagefindIntegration(), buildOutputIntegration(checkTypes)],
  markdown: markdownConfig(siteConfig),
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
      'import.meta.env.BING_BANNER': bingEnabled,
      __ARGON_BING_INIT__: JSON.stringify(bingInit.code),
      __ARGON_THEME_INIT__: JSON.stringify(themeInit.code),
      'import.meta.env.SITE_TIME_ZONE': JSON.stringify(siteConfig.site.timeZone),
      'import.meta.env.THEME_I18N': JSON.stringify(themeI18n),
    },
  },
});
