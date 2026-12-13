// @ts-check
/** 博客与本机配置页共用。只在明确使用每日一图时读取微软的壁纸目录。 */
export const bingPlaceholder = '--bing--';
const endpoint = 'https://bingwallpaper.microsoft.com/api/BWC/getHPImages';
const cacheKey = 'argon-bing-wallpaper';
const hour = 60 * 60 * 1000;

// 只保留壁纸 ID，避免把接口响应或浏览器缓存中的任意地址用作图片源。
/** @param {unknown} value */
function imageId(value) {
  if (typeof value !== 'string') return '';
  try {
    const url = new URL(value);
    if (url.origin !== 'https://www.bing.com' || url.pathname !== '/th') return '';
    const id = url.searchParams.get('id');
    return id?.match(/^(OHR\.[\w.-]+)_(?:UHD|\d+x\d+)\.jpg$/i)?.[1] ?? '';
  } catch {
    return '';
  }
}

/** @type {{ time: number, id: string } | undefined} */
let cached;
/** @type {Promise<string> | undefined} */
let pending;

async function loadImage() {
  const response = await fetch(endpoint, {
    credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(6000),
  });
  if (!response.ok) return '';
  const data = await response.json();
  const id = imageId(data?.images?.[0]?.urlbase);
  if (!id) return '';
  cached = { id, time: Date.now() };
  try {
    sessionStorage.setItem(cacheKey, JSON.stringify(cached));
  } catch { /* 禁用存储时仍可在站内切页时复用。 */ }
  return id;
}

/** 沿用原版一小时缓存。静态站也在访问时更新，不依赖每日重新构建。 */
export async function bingImageUrl() {
  if (!cached) {
    try {
      const entry = JSON.parse(sessionStorage.getItem(cacheKey) || 'null');
      if (typeof entry?.id === 'string' && /^OHR\.[\w.-]+$/.test(entry.id) && Number.isFinite(entry.time)) cached = entry;
    } catch { /* 不可读的缓存视为未命中。 */ }
  }
  const now = Date.now();
  let id;
  if (cached && now >= cached.time && now - cached.time < hour) {
    id = cached.id;
  } else {
    pending ??= loadImage().catch(() => '').finally(() => { pending = undefined; });
    id = await pending;
  }
  return id ? 'https://www.bing.com/th?id=' + id + '_1920x1080.jpg' : '';
}
