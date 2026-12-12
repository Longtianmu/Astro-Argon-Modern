/** Astro 开发服务读取当前模式的服务端变量，构建后的 Worker 使用运行时绑定。 */
import { env } from 'cloudflare:workers';

import { readWordPressEnv } from './wordpress-env';

const devSource = import.meta.env.WORDPRESS_DEV_SOURCE;
export const vpc = env.WP_VPC;
const variables = devSource === 'vite' ? { ...import.meta.env, WP_VPC: vpc } : env;
export const { origin, access, restAuth, cacheTtl, publicWindow, mediaSecret } =
  readWordPressEnv(variables, { development: Boolean(devSource) });
