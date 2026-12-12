interface ImportMetaEnv {
  readonly WORDPRESS: boolean;
}

/** 仅声明此项目使用的 Worker 绑定，避免 Workers 的全局类型覆盖浏览器 DOM。 */
declare module 'cloudflare:workers' {
  export const env: {
    WP_ORIGIN?: string;
    WP_CACHE_TTL?: string;
    WP_MEDIA_SECRET?: string;
    WP_VPC?: Pick<typeof globalThis, 'fetch'>;
    WP_USERNAME?: string;
    WP_APP_PASSWORD?: string;
    CF_ACCESS_CLIENT_ID?: string;
    CF_ACCESS_CLIENT_SECRET?: string;
  };
}
