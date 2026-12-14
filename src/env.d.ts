/** 站点环境变量与 Cloudflare Workers 运行时绑定类型声明。 */
declare const __ARGON_THEME_INIT__: string;
declare const __ARGON_BING_INIT__: string;

interface ImportMetaEnv {
  readonly DEV_SERVER: boolean;
  readonly WORDPRESS: boolean;
  readonly BING_BANNER: boolean;
  readonly WORDPRESS_DEV_SOURCE?: 'vite' | 'wrangler';
  readonly SITE_TIME_ZONE: string;
  readonly THEME_I18N: ReturnType<typeof import('./utils/i18n-messages.ts').themeMessages>;
}

/** 仅声明此项目使用的 Worker 绑定，避免 Workers 的全局类型覆盖浏览器 DOM。 */
declare module 'cloudflare:workers' {
  export const env: import('./config/wordpress-env').WordPressEnv;
}
