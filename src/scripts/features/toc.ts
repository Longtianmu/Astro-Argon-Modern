/** 文章目录与滚动高亮。 */
import { decodeSegment } from '@/utils/url';
import { revealTocLink } from '../core/sidebar';
import { byId, queryAll } from '../core/dom';
import { inClosedSection } from './article-visibility';
import { bindArticleLink, expandArticleAnchor } from './article-anchor';

interface TocScope {
  root: HTMLElement;
  selector: string;
  offset: number;
}

let activeOffset = 80;
const headingSelector = '.post-content :is(h1,h2,h3,h4,h5,h6)';

let cachedLinks: HTMLAnchorElement[] = [];
let cachedHeadings: HTMLElement[] = [];
let activeSlug: string | undefined;

export function updateActiveTocHeading(slug: string | undefined): void {
  if (slug === activeSlug) return;
  activeSlug = slug;
  cachedLinks.forEach((link) => {
    const active = link.getAttribute('data-toc-link') === slug;
    if (active === link.hasAttribute('aria-current')) return;
    if (active) {
      link.setAttribute('aria-current', 'location');
      revealTocLink(link);
    } else link.removeAttribute('aria-current');
  });
}

/** 仅保留指向正文标题的链接，按相同顺序保存链接与标题。 */
function collectTocTargets(scope?: TocScope): { links: HTMLAnchorElement[]; headings: HTMLElement[] } {
  const articleBody = scope?.root ?? byId('argon-article-body');
  const links = queryAll<HTMLAnchorElement>('[data-toc-link]');
  if (!articleBody || links.length === 0) {
    return { links: [], headings: [] };
  }

  // 目录只在正文标题中查找，避免跳到同名的横幅、侧栏或脚注。
  const selector = scope?.selector ?? headingSelector + '[id]';
  const targets = queryAll<HTMLHeadingElement>(selector, articleBody);
  const bySlug = new Map(targets.map((heading) => [heading.id, heading]));
  const validLinks: HTMLAnchorElement[] = [];
  const headings: HTMLElement[] = [];

  for (const link of links) {
    const slug = link.getAttribute('data-toc-link');
    const heading = slug && bySlug.get(slug);
    if (heading) {
      // 归档日期筛选已完成，正文中的折叠标题仍可从目录打开。
      if (scope) (link.closest('li') ?? link).hidden = Boolean(heading.closest('[hidden]'));
      validLinks.push(link);
      headings.push(heading);
    }
  }

  return { links: validLinks, headings };
}

/** 页尾较短的章节可能无法滚动到顶栏下方，此时优先高亮最后一个可见章节。 */
export function measureActiveTocHeading(): string | undefined {
  if (cachedHeadings.length === 0) return;

  const nearBottom =
    window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 8;

  const threshold = nearBottom ? window.innerHeight * 0.85 : activeOffset;
  let activeHeading: HTMLElement | undefined;
  for (const heading of cachedHeadings) {
    if (inClosedSection(heading)) continue;
    if (activeHeading && heading.getBoundingClientRect().top > threshold) break;
    activeHeading = heading;
  }
  return activeHeading?.id;
}

/** 锚点定位独立于目录显示；即使隐藏目录或限制层级，跳转时仍能展开对应的折叠内容。 */
export function revealHashHeading(): void {
  const target = expandArticleAnchor(document, window.location.hash);
  if (target && (target.matches(headingSelector) || target.id !== decodeSegment(window.location.hash.slice(1)))) {
    target.scrollIntoView();
  }
}

export function initArticleToc(restoringHistory: boolean, scope?: TocScope): void {
  activeOffset = scope?.offset ?? 80;
  const { links, headings } = collectTocTargets(scope);
  cachedLinks = links;
  cachedHeadings = headings;
  activeSlug = undefined;

  for (const link of links) bindArticleLink(link);

  // 前进、后退由 Astro 恢复离开前的阅读位置，可能已经远离原锚点。
  if (!restoringHistory) revealHashHeading();
}
