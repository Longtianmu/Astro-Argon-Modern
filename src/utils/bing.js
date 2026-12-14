// @ts-check
/** 只有横幅背景图使用此占位符。 */
export const bingPlaceholder = '--bing--';
export const bingRoute = '/_argon/bing.json';
const wallpaper = 'https://bingwallpaper.microsoft.com/api/BWC/getHPImages';
const archive = 'https://www.bing.com/HPImageArchive.aspx?format=js&idx=0&n=1&mkt=';
const origin = 'https://www.bing.com';

/** 必应主页返回相对路径，微软壁纸目录返回带分辨率的完整 URL。只提取壁纸 ID。
 * @param {unknown} value
 */
function imageId(value) {
  if (typeof value !== 'string') return '';
  try {
    const url = new URL(value, origin);
    if (url.origin !== origin || url.pathname !== '/th') return '';
    return (url.searchParams.get('id') || '').replace(/_(?:UHD|\d+x\d+)\.jpg$/i, '');
  } catch {
    return '';
  }
}

/** @param {unknown} id */
export function bingUrl(id) {
  return typeof id === 'string' && /^OHR\.[\w.-]+$/.test(id)
    ? origin + '/th?id=' + id + '_1920x1080.jpg' : '';
}

/** 动态站由服务端读取对应语言的必应主页。纯静态站使用支持浏览器跨域的微软壁纸接口。
 * @param {string} [market]
 */
export async function requestBingImage(market) {
  const endpoint = market ? archive + encodeURIComponent(market) : wallpaper;
  try {
    const response = await fetch(endpoint, {
      credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) return '';
    const data = await response.json();
    const id = imageId(data?.images?.[0]?.urlbase);
    return bingUrl(id) ? id : '';
  } catch {
    return '';
  }
}

/** 整页刷新重新核对，站内导航只复用同一站点日历小时内的结果。旧图只参与显示。
 * @param {string} timeZone
 * @param {string} [endpoint]
 */
export function createBingSource(timeZone, endpoint) {
  const clock = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', hourCycle: 'h23',
  });
  let slot = '';
  /** @type {Promise<string> | undefined} */
  let pending;
  async function load() {
    if (!endpoint) return requestBingImage();
    const response = await fetch(endpoint, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (!response.ok) return '';
    const { id } = await response.json();
    return bingUrl(id) ? id : '';
  }
  return () => {
    const hour = clock.format(Date.now());
    if (!pending || slot !== hour) {
      slot = hour;
      const current = load().catch(() => '').then((id) => {
        if (!id && current === pending) pending = undefined;
        return id;
      });
      pending = current;
    }
    return pending;
  };
}
