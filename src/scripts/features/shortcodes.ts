/** 折叠、隐藏内容、选项卡与日期补全。 */
import { byId, markElementBound, queryAll } from '../core/dom';
import { initArticleTabs } from './article-tabs';
import { setCollapseOpen } from './article-visibility';

function registerShortcodeElements(): void {
  if (typeof customElements === 'undefined') return;

  if (!customElements.get('argon-collapse')) {
    class ArgonCollapseElement extends HTMLElement {
      connectedCallback(): void {
        const header = this.querySelector<HTMLButtonElement>(':scope > .argon-collapse-header');
        if (!markElementBound(header)) return;
        setCollapseOpen(this, this.dataset.open === 'true');
        header.addEventListener('click', () => {
          setCollapseOpen(this, this.dataset.open !== 'true');
        });
      }
    }
    customElements.define('argon-collapse', ArgonCollapseElement);
  }

  if (!customElements.get('argon-hidden')) {
    class ArgonHiddenElement extends HTMLElement {
      connectedCallback(): void {
        if (!markElementBound(this)) return;

        const setRevealed = (revealed: boolean) => {
          this.dataset.revealed = String(revealed);
          this.setAttribute('aria-pressed', String(revealed));
          this.ariaLabel = revealed ? null : this.title;
          for (const child of this.children) child.toggleAttribute('inert', !revealed);
        };

        setRevealed(this.dataset.revealed === 'true');
        this.addEventListener('click', (event) => {
          // 展开后，链接、内嵌控件和嵌套剧透各自处理点击。
          const action = (event.target as Element).closest('argon-hidden, a, button, summary, input, audio, video');
          if (action === this) setRevealed(this.dataset.revealed !== 'true');
        });
        this.addEventListener('keydown', (event) => {
          if (event.target === this && (event.key === 'Enter' || event.key === ' ')) {
            event.preventDefault();
            this.click();
          }
        });
      }
    }
    customElements.define('argon-hidden', ArgonHiddenElement);
  }

  if (!customElements.get('argon-github') && document.querySelector('argon-github')) {
    void import('./github-card').then(({ registerGithubCard }) => registerGithubCard())
      .catch((error) => console.warn('无法加载仓库信息，仍可直接访问仓库链接', error));
  }
}

/** 仅补全渲染正文时缺失的日期。 */
async function hydratePostTimes(): Promise<void> {
  const articleBody = byId('argon-article-body');
  if (!articleBody) return;

  const publishedRaw = articleBody.getAttribute('data-published-at');
  const updatedRaw = articleBody.getAttribute('data-updated-at') || publishedRaw;
  if (!updatedRaw) return;

  const missing = queryAll('.argon-post-time', articleBody).filter((el) =>
    el.hasAttribute('data-time-empty') || !el.textContent?.trim());
  if (!missing.length) return;

  const date = await import('@/utils/date').catch((error) => console.warn('无法加载日期格式化模块', error));
  if (!date || !articleBody.isConnected) return;
  missing.forEach((timeEl) => {
    const kind = timeEl.getAttribute('data-time-kind') || 'published';
    const format = timeEl.getAttribute('data-format') || 'Y-n-d G:i:s';
    const iso = kind === 'modified' ? updatedRaw : publishedRaw;
    if (!iso) return;

    const formatted = date.formatPhpDate(iso, format);
    if (formatted) {
      timeEl.textContent = formatted;
      timeEl.removeAttribute('data-time-empty');
    }
  });
}

export function initShortcodes(onTabChange: () => void) {
  initArticleTabs(onTabChange);
  registerShortcodeElements();
  return hydratePostTimes();
}
