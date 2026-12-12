/** 只在 Cloudflare Worker 中读取运行时绑定。 */
import { env } from 'cloudflare:workers';

import { readWordPressEnv } from './wordpress-env';

export const { origin, access, restAuth, cacheTtl, publicWindow, mediaSecret } =
  readWordPressEnv(env, { development: import.meta.env.DEV });
export const vpc = env.WP_VPC;
