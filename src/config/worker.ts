/** Astro 开发服务读取当前模式的环境变量，构建后的 Worker 使用运行时绑定。 */
import { env } from 'cloudflare:workers';

import { readWordPressEnv } from './wordpress-env';

const devSource = import.meta.env.WORDPRESS_DEV_SOURCE;
const variables = devSource === 'vite'
  ? { ...import.meta.env, VPC_SERVICE: env.VPC_SERVICE, WP_VPC: env.WP_VPC }
  : env;
export const { origin, vpc, access, restAuth, cacheTtl, publicWindow, mediaSecret } =
  readWordPressEnv(variables, { development: Boolean(devSource) });
