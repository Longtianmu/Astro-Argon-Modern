/** 脚注悬停与触屏预览浮层，以及文末跳转回链处理。 */
import { t } from '../../utils/i18n.ts';
import { decodeSegment } from '@/utils/url';
import { scrollToReadingPosition } from './scroll-progress';
import { expandArticleAnchor } from './toc';

// 只重建行内格式和可访问的链接，不把脚注的 ID、事件、隐藏内容或媒体带进浮层。
function previewContent(source: Element) {
  const fragment = document.createDocumentFragment();
  function append(node: Node, parent: ParentNode) {
    if (node.nodeType === Node.TEXT_NODE) {
      parent.append(node.textContent ?? '');
      return;
    }
    if (!(node instanceof HTMLElement) || node.matches(
      'argon-hidden, .argon-hidden-text, [hidden], [aria-hidden="true"], [data-pagefind-ignore], ' +
      '.argon-ref-back, [data-footnote-backref], script, style, template, iframe, button, audio, video, object',
    )) return;
    let inline: HTMLElement | undefined;
    if (node instanceof HTMLAnchorElement && node.hasAttribute('href') && /^(https?:|mailto:|tel:)$/.test(node.protocol)) {
      const link = document.createElement('a');
      link.href = node.getAttribute('href')!;
      if (node.target === '_blank') {
        link.target = '_blank';
        link.rel = 'noopener';
      }
      inline = link;
    } else if (node.matches('strong, em, b, i, u, del, s, code, sub, sup, mark, br')) {
      inline = document.createElement(node.localName);
    }
    if (inline) parent.append(inline);
    for (const child of node.childNodes) append(child, inline ?? parent);
    if (node.matches('p, li, div, blockquote')) parent.append(' ');
  }
  for (const child of source.childNodes) append(child, fragment);
  return fragment;
}

export function initFootnotes(): void {
  const article = document.querySelector('#argon-article-body .post-content');
  const selector = 'a.argon-ref-link, a[data-footnote-ref]';
  if (!article?.querySelector(selector) || document.getElementById('argon-note-preview')) return;
  const box = document.createElement('aside');
  box.className = 'argon-card argon-thin-scrollbar';
  box.id = 'argon-note-preview';
  box.setAttribute('aria-label', t('脚注预览'));
  box.hidden = true;
  const content = document.createElement('p');
  const jump = document.createElement('a');
  jump.textContent = t('跳至脚注 ↓');
  jump.className = 'argon-accent-text';
  box.append(content, jump);
  document.body.append(box);

  let current: HTMLAnchorElement | undefined;
  let description: string | null = null;
  let showTimer: number | undefined;
  let hideTimer: number | undefined;
  let touch = false;
  function close() {
    window.clearTimeout(showTimer);
    window.clearTimeout(hideTimer);
    if (description) current?.setAttribute('aria-describedby', description);
    else current?.removeAttribute('aria-describedby');
    current = undefined;
    box.hidden = true;
  }
  function open(link: HTMLAnchorElement) {
    const target = document.getElementById(decodeSegment(link.hash.slice(1)));
    if (!target || !article!.contains(target) || target.closest('argon-hidden, [hidden]')) return false;
    const fragment = previewContent(target.querySelector('.argon-reference-text') ?? target);
    if (!fragment.textContent?.trim()) return false;
    close();
    current = link;
    description = link.getAttribute('aria-describedby');
    link.setAttribute('aria-describedby', box.id);
    content.replaceChildren(fragment);
    jump.href = link.hash;
    box.hidden = false;
    box.scrollTop = 0;
    const rect = link.getBoundingClientRect();
    const x = rect.left + (rect.width - box.offsetWidth) / 2;
    const above = rect.top - box.offsetHeight - 9;
    const y = above >= 10 ? above : rect.bottom + 9;
    box.style.left = Math.min(innerWidth - box.offsetWidth - 10, Math.max(10, x)) + 'px';
    box.style.top = Math.max(10, Math.min(y, innerHeight - box.offsetHeight - 10)) + 'px';
    return true;
  }
  const cancelClose = () => window.clearTimeout(hideTimer);
  const delayClose = () => {
    window.clearTimeout(showTimer);
    cancelClose();
    hideTimer = window.setTimeout(close, 250);
  };

  function navigate(event: MouseEvent, link: HTMLAnchorElement) {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const target = expandArticleAnchor(document, link.hash);
    if (!target || !article!.contains(target)) return;
    event.preventDefault();
    close();
    target.tabIndex = -1;
    target.focus({ preventScroll: true });
    // 保留可复制的锚点，但不让浏览器的默认平滑滚动与阅读动画争用位置。
    history.replaceState(history.state, '', link.hash);
    scrollToReadingPosition(target.getBoundingClientRect().top + scrollY - innerHeight * 0.45, 500);
  }
  for (const link of article.querySelectorAll<HTMLAnchorElement>(selector)) {
    if (!link.getAttribute('href')?.startsWith('#')) continue;
    link.addEventListener('pointerenter', (event) => {
      touch = event.pointerType === 'touch';
      cancelClose();
      window.clearTimeout(showTimer);
      if (!touch && current !== link) showTimer = window.setTimeout(() => open(link), 100);
    });
    link.addEventListener('pointerdown', (event) => { touch = event.pointerType === 'touch'; });
    link.addEventListener('pointerleave', () => { if (!touch) delayClose(); });
    link.addEventListener('focus', () => { if (link.matches(':focus-visible')) open(link); });
    link.addEventListener('blur', () => { if (!touch) delayClose(); });
    link.addEventListener('keydown', (event) => {
      if (event.key !== 'Tab' || event.shiftKey || current !== link) return;
      event.preventDefault();
      box.querySelector('a')?.focus({ preventScroll: true });
    });
    link.addEventListener('click', (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (touch && event.detail && current !== link && open(link)) {
        event.preventDefault();
        event.stopPropagation();
      } else navigate(event, link);
    }, { capture: true });
  }
  for (const link of article.querySelectorAll<HTMLAnchorElement>('a.argon-ref-back, a[data-footnote-backref]')) {
    if (link.getAttribute('href')?.startsWith('#')) link.addEventListener('click', (event) => navigate(event, link));
  }
  box.addEventListener('pointerenter', cancelClose);
  box.addEventListener('pointerleave', () => { if (!touch) delayClose(); });
  box.addEventListener('focusin', cancelClose);
  box.addEventListener('focusout', delayClose);
  box.addEventListener('keydown', (event) => {
    if (event.key === 'Tab' && event.shiftKey && event.target === box.querySelector('a')) {
      event.preventDefault();
      current?.focus({ preventScroll: true });
    }
  });
  jump.addEventListener('click', (event) => navigate(event, jump));
  const controller = new AbortController();
  const { signal } = controller;
  document.addEventListener('pointerdown', (event) => {
    const node = event.target as Node;
    if (!box.contains(node) && !current?.contains(node)) close();
  }, { signal });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (box.contains(document.activeElement)) current?.focus({ preventScroll: true });
    close();
  }, { signal });
  window.addEventListener('scroll', close, { signal, passive: true });
  window.addEventListener('resize', close, { signal });
  document.addEventListener('astro:before-swap', () => {
    controller.abort();
    close();
  }, { once: true });
}
