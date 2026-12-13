import { decodeSegment } from '@/utils/url';
import { expandArticleAnchor } from './toc';

// 仅提取可公开的文本。复制整个脚注 DOM 会重复 ID、媒体和可交互控件。
function previewText(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent || '';
  if (!(node instanceof Element) || node.matches(
    'argon-hidden, .argon-hidden-text, [hidden], [data-pagefind-ignore], .argon-ref-back, [data-footnote-backref], script, style, template',
  )) return '';
  return Array.from(node.childNodes, previewText).join('') + (node.matches('p, br, li, div') ? ' ' : '');
}

export function initFootnotes(): void {
  const article = document.querySelector('#argon-article-body .post-content');
  const selector = 'a.argon-ref-link, a[data-footnote-ref]';
  if (!article?.querySelector(selector) || document.getElementById('argon-note-preview')) return;
  const box = document.createElement('aside');
  box.className = 'argon-card argon-thin-scrollbar';
  box.id = 'argon-note-preview';
  box.setAttribute('aria-label', '脚注预览');
  box.hidden = true;
  const content = document.createElement('p');
  const jump = document.createElement('a');
  jump.textContent = '跳至脚注 ↓';
  jump.className = 'argon-accent-text';
  box.append(content, jump);
  document.body.append(box);

  let current: HTMLAnchorElement | undefined;
  let description: string | null = null;
  let timer: number | undefined;
  let touch = false;
  const close = () => {
    window.clearTimeout(timer);
    if (description) current?.setAttribute('aria-describedby', description);
    else current?.removeAttribute('aria-describedby');
    current = undefined;
    box.hidden = true;
  };
  function open(link: HTMLAnchorElement) {
    const target = document.getElementById(decodeSegment(link.hash.slice(1)));
    if (!target || !article!.contains(target) || target.closest('argon-hidden, [hidden]')) return false;
    const text = previewText(target.querySelector('.argon-reference-text') ?? target).trim();
    if (!text) return false;
    close();
    current = link;
    description = link.getAttribute('aria-describedby');
    link.setAttribute('aria-describedby', box.id);
    content.textContent = text;
    jump.href = link.hash;
    box.hidden = false;
    box.scrollTop = 0;
    const rect = link.getBoundingClientRect();
    const x = rect.left + (rect.width - box.offsetWidth) / 2;
    const above = rect.top - box.offsetHeight - 7;
    const y = above >= 10 ? above : rect.bottom + 7;
    box.style.left = Math.min(innerWidth - box.offsetWidth - 10, Math.max(10, x)) + 'px';
    box.style.top = Math.max(10, Math.min(innerHeight - box.offsetHeight - 10, y)) + 'px';
    return true;
  }
  const cancelClose = () => window.clearTimeout(timer);
  const delayClose = () => {
    cancelClose();
    timer = window.setTimeout(close, 220);
  };
  for (const link of article.querySelectorAll<HTMLAnchorElement>(selector)) {
    if (!link.getAttribute('href')?.startsWith('#')) continue;
    link.addEventListener('pointerenter', (event) => {
      touch = event.pointerType === 'touch';
      if (!touch) open(link);
    });
    link.addEventListener('pointerdown', (event) => { touch = event.pointerType === 'touch'; });
    link.addEventListener('pointerleave', () => { if (!touch) delayClose(); });
    link.addEventListener('focus', () => { if (link.matches(':focus-visible')) open(link); });
    link.addEventListener('blur', () => { if (!touch) delayClose(); });
    link.addEventListener('click', (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (touch && event.detail && current !== link && open(link)) {
        event.preventDefault();
        event.stopPropagation();
      } else close();
    }, { capture: true });
  }
  box.addEventListener('pointerenter', cancelClose);
  box.addEventListener('pointerleave', () => { if (!touch) delayClose(); });
  box.addEventListener('focusin', cancelClose);
  box.addEventListener('focusout', close);
  jump.addEventListener('click', () => {
    const target = expandArticleAnchor(document, jump.hash);
    if (target) target.tabIndex = -1;
    close();
  });
  const controller = new AbortController();
  const { signal } = controller;
  document.addEventListener('pointerdown', (event) => {
    const node = event.target as Node;
    if (!box.contains(node) && !current?.contains(node)) close();
  }, { signal });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') close();
  }, { signal });
  window.addEventListener('scroll', close, { signal, passive: true });
  window.addEventListener('resize', close, { signal });
  document.addEventListener('astro:before-swap', () => {
    controller.abort();
    close();
  }, { once: true });
}
