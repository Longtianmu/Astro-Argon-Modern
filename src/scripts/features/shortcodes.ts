/** 短代码交互、仓库信息、日期补全和脚注跳转。 */
import { formatPhpDate } from '@/utils/date';
import { parseHttpUrl } from '@/utils/url';
import { byId, markElementBound, queryAll } from '../core/dom';
import { readSessionStorage, writeSessionStorage } from '../core/storage';

interface GithubRepoCache {
  description: string;
  stars: number | string;
  forks: number | string;
  homepage?: string;
}

/** 只更新直属控件，嵌套折叠块保留各自的开关状态。 */
function setCollapseOpen(block: HTMLElement, open: boolean): void {
  block.dataset.open = String(open);
  block.querySelector(':scope > .argon-collapse-header')?.setAttribute('aria-expanded', String(open));
  const body = block.querySelector<HTMLElement>(':scope > .argon-collapse-body');
  if (body) body.inert = !open;
}

/** 目录与脚注的目标可能同时位于原生 details 和短代码折叠块内。 */
export function expandAncestorCollapse(target: HTMLElement): void {
  for (let current = target.parentElement; current; current = current.parentElement) {
    if (current instanceof HTMLDetailsElement) current.open = true;
    if (current.localName === 'argon-collapse') setCollapseOpen(current, true);
  }
}

/** 注册 `<argon-collapse>`、`<argon-hidden>` 与 `<argon-github>` 自定义元素 */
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
        // Argon PHP 可将服务端取得的数据放入属性，Gutenberg 则只输出仓库名和空占位。
        if (this.dataset.getdata === 'backend') {
          const { description, homepage, stars, forks } = this.dataset;
          if (stars || forks || description || homepage) {
            this.applyRepoStats({ description: description ?? '', homepage, stars: stars ?? '-', forks: forks ?? '-' });
            return;
          }
        }

        const author = this.dataset.author?.trim();
        const project = this.dataset.project?.trim();
        if (!author || !project) return;

        const description = this.querySelector('.github-info-card-description');
        if (description && !description.textContent.trim()) description.textContent = 'Loading...';
        void this.populateRepoStats(author, project);
      }

      private applyRepoStats(data: GithubRepoCache): void {
        const descEl = this.querySelector('.github-info-card-description');
        const starsEl = this.querySelector('.github-info-card-stars');
        const forksEl = this.querySelector('.github-info-card-forks');

        if (descEl) {
          descEl.textContent = data.description;
          const homepage = parseHttpUrl(data.homepage);
          if (homepage && !descEl.closest('a')) {
            const link = document.createElement('a');
            link.href = homepage.href;
            link.textContent = homepage.href;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            descEl.append(' ', link);
          }
        }
        if (starsEl) starsEl.textContent = String(data.stars);
        if (forksEl) forksEl.textContent = String(data.forks);
      }

      private async populateRepoStats(author: string, project: string): Promise<void> {
        const cacheKey = `argon_gh_${author}/${project}`;
        const cached = readSessionStorage<GithubRepoCache | null>(cacheKey, null);
        if (cached) {
          this.applyRepoStats(cached);
          return;
        }

        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), 10000);

        try {
          const repo = `${encodeURIComponent(author)}/${encodeURIComponent(project)}`;
          const response = await fetch(`https://api.github.com/repos/${repo}`, {
            signal: controller.signal,
            headers: { Accept: 'application/vnd.github+json' },
          });
          if (!response.ok) throw new Error(`GitHub HTTP ${response.status}`);

          const json = (await response.json()) as {
            description?: string | null;
            homepage?: string | null;
            stargazers_count?: number;
            forks_count?: number;
          };

          const payload: GithubRepoCache = {
            description: json.description || '',
            homepage: json.homepage || '',
            stars: Number(json.stargazers_count ?? 0),
            forks: Number(json.forks_count ?? 0),
          };
          writeSessionStorage(cacheKey, payload);
          this.applyRepoStats(payload);
        } catch {
          // 仓库链接始终可用，网络异常时结束加载状态。
          this.applyRepoStats({ description: '获取 Repo 信息失败', stars: '-', forks: '-' });
        } finally {
          window.clearTimeout(timer);
        }
      }
    }
    customElements.define('argon-github', ArgonGithubElement);
  }
}

/** 仅补全渲染正文时缺失的日期。 */
function hydratePostTimes(): void {
  const articleBody = byId('argon-article-body');
  if (!articleBody) return;

  const publishedRaw = articleBody.getAttribute('data-published-at');
  const updatedRaw = articleBody.getAttribute('data-updated-at') || publishedRaw;

  queryAll('.argon-post-time', articleBody).forEach((timeEl) => {
    if (!timeEl.hasAttribute('data-time-empty') && timeEl.textContent?.trim()) return;

    const kind = timeEl.getAttribute('data-time-kind') || 'published';
    const format = timeEl.getAttribute('data-format') || 'Y-n-d G:i:s';
    const iso = kind === 'modified' ? updatedRaw : publishedRaw;
    if (!iso) return;

    const formatted = formatPhpDate(iso, format);
    if (formatted) {
      timeEl.textContent = formatted;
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
      if (!href?.startsWith('#')) return;

      const targetId = href.slice(1);
      const targetEl = byId(targetId);
      if (!targetEl) return;

      event.preventDefault();
      expandAncestorCollapse(targetEl);
      targetEl.scrollIntoView({ block: 'center' });
      window.history.replaceState(window.history.state, '', href);
    });
  });
}

export function initShortcodes(): void {
  registerShortcodeElements();
  hydratePostTimes();
  initReferenceJumps();
}
