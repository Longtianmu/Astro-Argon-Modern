/** 同文案沿用首次显示的时刻，站内切页、历史恢复和后台返回都无需补打每一帧。 */
let timer: number | undefined;
const startTimes = new Map<string, number>();
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

/** 仅占位符生成的横幅加载每日一图。取图失败或已经离开页面时保留原有渐变。 */
export async function initBingBanner() {
  const image = document.querySelector<HTMLImageElement>('#banner > img.banner-cover[data-bing]');
  if (!image) return;
  const { bingImageUrl } = await import('../../utils/bing.js');
  const url = await bingImageUrl();
  if (!url || !image.isConnected) return;
  image.onload = () => { image.hidden = false; };
  image.src = url;
}

export function destroyBannerTyping(next?: Document) {
  window.clearTimeout(timer);
  reduced.removeEventListener('change', initBannerTyping);
  // Astro 在 page-load 前已经绘制新文档。交换前先将横幅同步到当前进度。
  if (next) renderBanner(next, false);
}

export function initBannerTyping() {
  destroyBannerTyping();
  renderBanner(document, true);
}

function write(el: HTMLElement, letters: string[], count: number) {
  const value = letters.slice(0, count).join('');
  if (el.textContent !== value) el.textContent = value;
  el.classList.toggle('typing', count < letters.length);
  if (count < letters.length) el.setAttribute('aria-label', letters.join(''));
  else el.removeAttribute('aria-label');
}

function renderBanner(doc: Document, active: boolean) {
  const banner = doc.getElementById('banner');
  const title = banner?.querySelector<HTMLElement>('[data-typed-title]');
  if (!banner || !title) return;
  const subtitle = banner.querySelector<HTMLElement>('[data-typed-strings]');
  const strings: string[] = JSON.parse(subtitle?.dataset.typedStrings ?? '[]');
  const interval = Number(banner.dataset.interval);
  const text = title.dataset.typedTitle!;
  const key = JSON.stringify([text, strings, interval]);
  const start = startTimes.get(key) ?? performance.now();
  startTimes.set(key, start);
  doc.getElementById('banner_container')?.removeAttribute('data-typing-pending');
  if (active) reduced.addEventListener('change', initBannerTyping);

  const segmenter = new Intl.Segmenter(doc.documentElement.lang || undefined);
  const letters = (value: string) => Array.from(segmenter.segment(value), (part) => part.segment);
  const heading = letters(text);
  const lines = strings.map(letters);
  if (reduced.matches) {
    write(title, heading, heading.length);
    if (subtitle) write(subtitle, lines[0], lines[0].length);
    return;
  }
  const delay = Math.ceil(heading.length * interval / 1000) * 1000;
  const durations = lines.map((line) => line.length * (interval + 30) + 2200);
  const cycle = durations.reduce((sum, duration) => sum + duration, 0);

  const tick = () => {
    const elapsed = performance.now() - start;
    const length = 1 + Math.floor(elapsed / interval);
    write(title, heading, length);
    let wait = interval - elapsed % interval;
    if (elapsed < delay && subtitle) {
      subtitle.textContent = '';
      wait = Math.min(wait, delay - elapsed);
    } else if (subtitle && lines.length) {
      let time = elapsed - delay;
      if (lines.length > 1) time %= cycle;
      let i = 0;
      while (i < lines.length - 1 && time >= durations[i]) time -= durations[i++];
      const line = lines[i];
      const erase = time - line.length * interval - 2200;
      if (lines.length === 1 && time >= (line.length - 1) * interval) {
        write(subtitle, line, line.length);
        return;
      }
      const count = erase < 0 ? Math.floor(time / interval) + 1 : line.length - Math.floor(erase / 30) - 1;
      write(subtitle, line, Math.max(0, count));
      wait = erase >= 0 ? 30 - erase % 30 : Math.min(interval - time % interval, -erase);
    } else if (length >= heading.length) return;
    if (active) timer = window.setTimeout(tick, Math.max(1, Math.ceil(wait)));
  };
  tick();
}

// 仅原版占位符启用一言。站内切页复用同一条格言，网络失败时仍保持副标题隐藏。
let quotation: Promise<string> | undefined;

export async function initSidebarQuotation() {
  const target = document.querySelector<HTMLElement>('#leftbar_banner [data-hitokoto]');
  if (!target) return;
  quotation ??= fetch('https://v1.hitokoto.cn', {
    credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(5000),
  }).then(async (response) => {
    if (!response.ok) return '';
    const data = await response.json();
    return typeof data?.hitokoto === 'string' ? data.hitokoto.trim() : '';
  }).catch(() => '');
  const text = await quotation;
  if (!target.isConnected || !text) return;
  target.textContent = text;
  target.hidden = false;
}
