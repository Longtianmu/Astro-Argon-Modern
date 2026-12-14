/** 站点环境变量与 Cloudflare Workers 运行时绑定类型声明。 */
declare const __ARGON_THEME_INIT__: string;

interface ImportMetaEnv {
  readonly DEV_SERVER: boolean;
  readonly WORDPRESS: boolean;
  readonly WORDPRESS_DEV_SOURCE?: 'vite' | 'wrangler';
  readonly SITE_TIME_ZONE: string;
  readonly THEME_I18N: ReturnType<typeof import('./utils/i18n-messages.ts').themeMessages>;
}

/** 仅声明此项目使用的 Worker 绑定，避免 Workers 的全局类型覆盖浏览器 DOM。 */
declare module 'cloudflare:workers' {
  export const env: {
    WP_ORIGIN?: string;
    /** 部署脚本生成，区分本次配置与 Cloudflare 保留的旧机密。 */
    WP_ACTIVE_SECRETS?: string;
    WP_CACHE_TTL?: string;
    WP_PUBLIC_WINDOW?: string;
    WP_MEDIA_SECRET?: string;
    VPC_SERVICE?: Pick<typeof globalThis, 'fetch'>;
    WP_VPC?: Pick<typeof globalThis, 'fetch'>;
    WP_USER?: string;
    WP_USERNAME?: string;
    WP_APP_PASSWORD?: string;
    WP_PASSWORD?: string;
    CF_ACCESS_CLIENT_ID?: string;
    CF_ACCESS_CLIENT_SECRET?: string;
  };
}
