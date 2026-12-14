/** 目录、正文引用和脚注回链共用一个定位入口。预览脚本未加载时仍能原生跳转。 */
import { decodeSegment } from '@/utils/url';
import { markElementBound, queryAll } from '../core/dom';
import { expandAncestorCollapse } from './article-visibility';
import { scrollToReadingPosition } from './scroll-progress';

/** 在 Astro 恢复滚动位置前，先在待换入的文档中展开正文锚点的折叠祖先。 */
export function expandArticleAnchor(doc: Document, hash: string): HTMLElement | null {
  const slug = decodeSegment(hash.slice(1));
  if (!slug) return null;
  const find = (id: string) => doc.querySelector<HTMLElement>(`#argon-article-body .post-content #${CSS.escape(id)}`);
  // 旧 WordPress 链接直接进入时，HTTP 请求不含片段，浏览器仍使用清洗前的锚点。
  const target = find(slug) ?? (import.meta.env.WORDPRESS && !doc.getElementById(slug) ? find('wp-' + slug) : null);
  if (target) expandAncestorCollapse(target);
  return target;
}

type Preview = ReturnType<typeof import('./footnotes').initFootnotes>;

export function bindArticleLink(link: HTMLAnchorElement, getPreview?: () => Preview | undefined) {
  if (!markElementBound(link)) return;
  link.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const preview = getPreview?.();
    if (preview?.showOnTouch(link, event)) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    const target = expandArticleAnchor(document, link.hash);
    if (!target) return;
    target.tabIndex = -1;
    if (!preview) return;
    event.preventDefault();
    preview.close();
    target.focus({ preventScroll: true });
    // 保留可复制的锚点，不让默认滚动与阅读动画争用位置。
    history.replaceState(history.state, '', link.hash);
    scrollToReadingPosition(target.getBoundingClientRect().top + scrollY - innerHeight * 0.45, 500);
  });
}

export async function initArticleReferences() {
  const article = document.querySelector<HTMLElement>('#argon-article-body .post-content');
  if (!article || article.dataset.referencesBound) return;
  const references = queryAll<HTMLAnchorElement>('a:is(.argon-ref-link, [data-footnote-ref])[href^="#"]', article);
  const back = queryAll<HTMLAnchorElement>('a:is(.argon-ref-back, [data-footnote-backref])[href^="#"]', article);
  if (!references.length && !back.length) return;
  article.dataset.referencesBound = 'true';
  let preview: Preview | undefined;
  const getPreview = () => preview;
  for (const link of [...references, ...back]) bindArticleLink(link, getPreview);
  if (!references.length) return;
  const module = await import('./footnotes').catch(() => null);
  if (!module || !article.isConnected) return;
  preview = module.initFootnotes(article, references);
  bindArticleLink(preview.jump, getPreview);
}
