/** 只为公开内容中引用的源站资源签发代理地址，路径和原始查询参数共同参与签名。 */
import { Buffer } from 'node:buffer';
import { createHmac, timingSafeEqual } from 'node:crypto';

import { wordpressMediaRoute } from '@/routes';
import { parseHttpUrl, routeHref } from '@/utils/url';

import { fetchOrigin } from './client';
import { isPublicPath } from './links';
import { getRuntime } from './runtime';

const day = 86_400_000;
const prefix = routeHref(wordpressMediaRoute + '/');

let key: Buffer | undefined;
function mediaKey() {
  const { origin, mediaSecret } = getRuntime();
  if (!mediaSecret) return;
  return key ??= createHmac('sha256', mediaSecret).update('argon:media:v1:' + origin.origin).digest();
}

function tokenFor(signingKey: Buffer, path: string, expires: number) {
  const mac = createHmac('sha256', signingKey).update(expires + ':' + path).digest('base64url');
  return expires + '.' + mac;
}

/** 同一天内同一文件使用稳定地址，次日仍可打开缓存页面上的图片。 */
export const mediaProxy = {
  get origin() {
    return getRuntime().origin;
  },
  get revision() {
    const signingKey = mediaKey();
    return signingKey ? tokenFor(signingKey, 'metadata', Math.floor(Date.now() / day)) : 'direct';
  },
  href(url: URL) {
    const path = url.pathname + url.search;
    const signingKey = mediaKey();
    if (!signingKey) return url.href;
    const token = tokenFor(signingKey, path, Math.floor(Date.now() / day) + 2);
    return prefix + token + path + url.hash;
  },
};

export function mediaTarget(request: URL, token?: string) {
  const signingKey = mediaKey();
  if (!signingKey || !token) return;
  const expires = Number(token.split('.')[0]);
  if (!Number.isSafeInteger(expires) || expires * day <= Date.now()) return;

  // 直接使用 URL 的编码路径，避免路由参数解码破坏中文文件名和源站签名。
  const target = new URL(getRuntime().origin);
  target.pathname = request.pathname.slice(prefix.length + token.length);
  target.search = request.search;
  const expected = Buffer.from(tokenFor(signingKey, target.pathname + target.search, expires));
  const actual = Buffer.from(token);
  if (actual.length === expected.length && timingSafeEqual(actual, expected)) return target;
}

/** WordPress 可能将旧附件地址重定向到新路径。逐次检查目标，凭据只发送给配置的源站。 */
export async function fetchMedia(target: URL, headers: Headers) {
  const { origin } = getRuntime();
  let response = await fetchOrigin(target, headers);
  for (let redirects = 0; redirects < 3 && response.status >= 300 && response.status < 400; redirects++) {
    const next = parseHttpUrl(response.headers.get('Location') ?? '', target);
    if (!next || next.origin !== origin.origin || next.username || next.password || !isPublicPath(next)) break;
    await response.body?.cancel();
    target = next;
    response = await fetchOrigin(target, headers);
  }
  return response;
}
