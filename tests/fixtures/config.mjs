import { resolve } from 'node:path';

// 仅供离线测试使用。站点和凭据都是模拟值，不读取本机环境或部署设置。
export const testAliases = {
  '@': resolve('src'),
  '#argon/site-input': resolve('src/config/site.defaults.json'),
};

export const wordpressOrigin = 'https://wordpress.invalid';
export const mediaSecret = 'test-only';
export const appPassword = 'example-secret';

export const cloudflareAccountId = '0'.repeat(32);
export const cloudflareToken = 'test-token';
export const pagesUrl = 'https://d1.blog.invalid';
