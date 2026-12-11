/**
 * 顶部横幅副标题打字机动画初始化与销毁模块。
 */

import Typed from 'typed.js';

import { byId } from '../core/dom';

let typedInstance: Typed | null = null;

/** 销毁当前活跃的打字机实例 */
export function destroyBannerTyping(): void {
  if (typedInstance) {
    typedInstance.destroy();
    typedInstance = null;
  }
}

/** 读取横幅上的文案列表并初始化打字机效果 */
export function initBannerTyping(): void {
  destroyBannerTyping();

  const el = byId('argon-banner-typed');
  if (!el) return;

  const raw = el.getAttribute('data-typed-strings');
  let strings: string[] = [];

  try {
    const parsed = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) {
      strings = parsed.filter((item): item is string => typeof item === 'string' && item.length > 0);
    }
  } catch {
    strings = [];
  }

  if (strings.length === 0) return;

  el.textContent = '';
  typedInstance = new Typed(el, {
    strings,
    typeSpeed: 55,
    backSpeed: 30,
    backDelay: 2200,
    startDelay: 0,
    loop: strings.length > 1,
    smartBackspace: true,
  });
}
