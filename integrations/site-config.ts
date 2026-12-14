/** Node 已用完整目录校验配置。Vite 只传递生效配置和选中的亮暗主题。 */
import type { Plugin } from 'vite';
import { siteConfigSchema, type SiteConfig } from '../src/config/schema.ts';
import type { codeThemes } from '../src/config/selected-code-themes.ts';

const settingsId = '\0virtual:argon-site-config';
const themesId = '\0virtual:argon-code-themes';

/** 构建与 SSR 使用同一份生效配置，配置器仍读写文件值。 */
export function resolveSiteConfig(config: SiteConfig, env: { SITE_URL?: string; CONTENT_SOURCE?: string }): SiteConfig {
  const { site, contentSource } = siteConfigSchema.shape;
  return {
    ...config,
    site: { ...config.site, url: site.shape.url.parse(env.SITE_URL ?? config.site.url) },
    contentSource: contentSource.parse(env.CONTENT_SOURCE ?? config.contentSource),
  };
}

function data(value: unknown) {
  return `/* @__PURE__ */ JSON.parse(${JSON.stringify(JSON.stringify(value))})`;
}

export function siteConfigPlugin(config: SiteConfig, themes: typeof codeThemes): Plugin {
  return {
    name: 'argon-site-config',
    enforce: 'pre',
    resolveId(source) {
      if (source === '#argon/site-config') return settingsId;
      if (source === '#argon/code-themes') return themesId;
    },
    load(id, options) {
      if (id === settingsId) {
        // 浏览器只需要区域设置，开发模式也不向客户端发送整份配置。
        const locale = `export const siteTimeZone = ${JSON.stringify(config.site.timeZone)};
          export const siteLanguage = ${JSON.stringify(config.site.lang)};`;
        return options?.ssr === false ? locale : locale + `export const siteConfig = ${data(config)};`;
      }
      if (id === themesId) return `export const codeThemes = ${data(themes)};`;
    },
  };
}
