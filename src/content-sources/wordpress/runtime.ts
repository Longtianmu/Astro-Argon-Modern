/** Astro 开发服务读取当前模式的环境变量，构建后的 Worker 使用运行时绑定。 */
import { env } from 'cloudflare:workers';

import siteConfig from '@/config';
import { readWordPressEnv } from '@/config/wordpress-env';

function readRuntime() {
  const devSource = import.meta.env.WORDPRESS_DEV_SOURCE;
  const variables = devSource === 'vite'
    ? { ...import.meta.env, VPC_SERVICE: env.VPC_SERVICE, WP_VPC: env.WP_VPC }
    : env;
  const { media, cacheTtl: defaultTtl } = siteConfig.wordpress;
  const config = readWordPressEnv(variables, { media, cacheTtl: defaultTtl, development: Boolean(devSource) });
  const { cacheTtl, publicWindow } = config;
  const cacheEnabled = cacheTtl > 0 && typeof caches !== 'undefined';
  const reuseBodies = cacheEnabled && publicWindow > 0;
  const indexTtl = reuseBodies ? Math.min(cacheTtl, publicWindow) : cacheTtl;
  return { ...config, cacheEnabled, reuseBodies, indexTtl };
}

// 首次访问内容或媒体时才校验绑定。只复用成功的结果，缺配由请求中间件处理。
let runtime: ReturnType<typeof readRuntime> | undefined;
export function getRuntime() {
  return runtime ??= readRuntime();
}
