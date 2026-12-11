/**
 * Argon 短代码客户端交互模块：注册自定义元素、GitHub 卡片异步拉取、时间兜底格式化与脚注跳转展开。
 */

import { byId, markElementBound, queryAll } from '../core/dom';
import { readSessionStorage, writeSessionStorage } from '../core/storage';

/** GitHub 仓库缓存数据结构 */
interface GithubRepoCache {
  description: string;
  stars: number;
  forks: number;
  language: string;
}

/** 同步单个 `<argon-collapse>` 直属折叠体 `.argon-collapse-body` 的 `inert` 属性 */
function syncCollapseInert(collapseEl: HTMLElement, isOpen: boolean): void {
  const bodyEl = Array.from(collapseEl.children).find((child): child is HTMLElement =>
    child.classList.contains('argon-collapse-body'),
  );
  if (bodyEl) {
    bodyEl.inert = !isOpen;
  }
}

/** 若目标元素位于折叠面板内部，先自动展开祖先 `<argon-collapse>` */
export function expandAncestorCollapse(target: HTMLElement | null): void {
  let current: HTMLElement | null = target;
  while (current) {
    if (current.tagName.toLowerCase() === 'argon-collapse') {
      if (current.getAttribute('data-open') !== 'true') {
        current.setAttribute('data-open', 'true');
        Array.from(current.children)
          .find((child): child is HTMLButtonElement =>
            child.classList.contains('argon-collapse-header'),
          )
          ?.setAttribute('aria-expanded', 'true');
        syncCollapseInert(current, true);
      }
    }
    current = current.parentElement;
  }
}

/** 按 PHP 风格格式串格式化日期（支持 Y,m,n,d,j,H,G,i,s） */
function formatPhpDate(date: Date, format: string): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const tokens: Record<string, string> = {
    Y: String(date.getFullYear()),
    m: pad(date.getMonth() + 1),
    n: String(date.getMonth() + 1),
    d: pad(date.getDate()),
    j: String(date.getDate()),
    H: pad(date.getHours()),
    G: String(date.getHours()),
    i: pad(date.getMinutes()),
    s: pad(date.getSeconds()),
  };
  return format.replace(/[YmndjHGis]/g, (token) => tokens[token] ?? token);
}

/** 注册 `<argon-collapse>`、`<argon-hidden>` 与 `<argon-github>` 自定义元素 */
function registerShortcodeElements(): void {
  if (typeof customElements === 'undefined') return;

  if (!customElements.get('argon-collapse')) {
    class ArgonCollapseElement extends HTMLElement {
      connectedCallback(): void {
        syncCollapseInert(this, this.getAttribute('data-open') === 'true');

        const header = Array.from(this.children).find((child): child is HTMLButtonElement =>
          child.classList.contains('argon-collapse-header'),
        );
        if (!markElementBound(header ?? null) || !header) return;

        header.addEventListener('click', () => {
          const nextOpen = this.getAttribute('data-open') !== 'true';
          this.setAttribute('data-open', String(nextOpen));
          header.setAttribute('aria-expanded', String(nextOpen));
          syncCollapseInert(this, nextOpen);
        });
      }
    }
    customElements.define('argon-collapse', ArgonCollapseElement);
  }

  if (!customElements.get('argon-hidden')) {
    class ArgonHiddenElement extends HTMLElement {
      connectedCallback(): void {
        if (!markElementBound(this)) return;

        const toggleRevealed = () => {
          const next = this.getAttribute('data-revealed') !== 'true';
          this.setAttribute('data-revealed', String(next));
          this.setAttribute('aria-pressed', String(next));
        };

        this.addEventListener('click', toggleRevealed);
        this.addEventListener('keydown', (event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            toggleRevealed();
          }
        });
      }
    }
    customElements.define('argon-hidden', ArgonHiddenElement);
  }

  if (!customElements.get('argon-github')) {
    class ArgonGithubElement extends HTMLElement {
      connectedCallback(): void {
        if (!markElementBound(this)) return;
        const getDataMode = this.getAttribute('data-getdata') || 'frontend';
        if (getDataMode === 'backend') return;

        const author = (this.getAttribute('data-author') || '').trim();
        const project = (this.getAttribute('data-project') || '').trim();
        if (!author || !project) return;

        void this.populateRepoStats(author, project);
      }

      private applyRepoStats(data: GithubRepoCache): void {
        const descEl = this.querySelector<HTMLElement>('.argon-github-desc');
        const starsEl = this.querySelector<HTMLElement>('[data-field="stars"]');
        const forksEl = this.querySelector<HTMLElement>('[data-field="forks"]');
        const langEl = this.querySelector<HTMLElement>('[data-field="language"]');

        if (descEl && data.description) {
          descEl.textContent = data.description;
        }
        if (starsEl) {
          starsEl.textContent = `★ ${data.stars}`;
        }
        if (forksEl) {
          forksEl.textContent = `⑂ ${data.forks}`;
        }
        if (langEl && data.language) {
          langEl.textContent = data.language;
        }
      }

      private async populateRepoStats(author: string, project: string): Promise<void> {
        const cacheKey = `argon_gh_${author}/${project}`;
        const cached = readSessionStorage<GithubRepoCache | null>(cacheKey, null);
        if (cached) {
          this.applyRepoStats(cached);
          return;
        }

        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), 4000);

        try {
          const response = await fetch(`https://api.github.com/repos/${author}/${project}`, {
            signal: controller.signal,
            headers: { Accept: 'application/vnd.github+json' },
          });
          if (!response.ok) return;

          const json = (await response.json()) as {
            description?: string | null;
            stargazers_count?: number;
            forks_count?: number;
            language?: string | null;
          };

          const payload: GithubRepoCache = {
            description: json.description || '',
            stars: Number(json.stargazers_count ?? 0),
            forks: Number(json.forks_count ?? 0),
            language: json.language || '',
          };
          writeSessionStorage(cacheKey, payload);
          this.applyRepoStats(payload);
        } catch {
          // 离线、超时或限流时静默保留静态兜底内容
        } finally {
          window.clearTimeout(timer);
        }
      }
    }
    customElements.define('argon-github', ArgonGithubElement);
  }
}

/** 为空内容 `.argon-post-time` 节点执行客户端时间兜底水合 */
function hydratePostTimes(): void {
  const articleBody = byId('argon-article-body');
  if (!articleBody) return;

  const publishedRaw = articleBody.getAttribute('data-published-at');
  const updatedRaw = articleBody.getAttribute('data-updated-at') || publishedRaw;

  queryAll<HTMLElement>('.argon-post-time').forEach((timeEl) => {
    const isEmpty =
      timeEl.hasAttribute('data-time-empty') || !timeEl.textContent || !timeEl.textContent.trim();
    if (!isEmpty) return;

    const kind = timeEl.getAttribute('data-time-kind') || 'published';
    const format = timeEl.getAttribute('data-format') || 'Y-n-d G:i:s';
    const iso = kind === 'modified' ? updatedRaw : publishedRaw;
    if (!iso) return;

    const date = new Date(iso);
    if (!Number.isNaN(date.getTime())) {
      timeEl.textContent = formatPhpDate(date, format);
      timeEl.removeAttribute('data-time-empty');
    }
  });
}

/** 绑定脚注双向跳转，确保折叠面板内的目标可自动展开 */
function initReferenceJumps(): void {
  queryAll<HTMLAnchorElement>('.argon-ref-link, .argon-ref-back').forEach((link) => {
    if (!markElementBound(link)) return;
    link.addEventListener('click', (event) => {
      const href = link.getAttribute('href');
      if (!href || !href.startsWith('#')) return;

      const targetId = href.slice(1);
      const targetEl = byId(targetId);
      if (!targetEl) return;

      event.preventDefault();
      expandAncestorCollapse(targetEl);
      targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      window.history.replaceState(window.history.state, '', href);
    });
  });
}

/** 初始化全部 Argon 短代码客户端交互能力 */
export function initShortcodes(): void {
  registerShortcodeElements();
  hydratePostTimes();
  initReferenceJumps();
}
