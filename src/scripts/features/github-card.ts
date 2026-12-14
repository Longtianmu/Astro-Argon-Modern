/** 页面包含 GitHub 卡片时才加载统计信息与缓存逻辑。 */
import { t } from '../../utils/i18n.ts';
import { parseHttpUrl } from '@/utils/url';
import { markElementBound } from '../core/dom';
import { readSessionStorage, writeSessionStorage } from '../core/storage';

interface GithubRepoCache {
  description: string;
  stars: number | string;
  forks: number | string;
  homepage?: string;
}

export function registerGithubCard(): void {
  if (customElements.get('argon-github')) return;
  class ArgonGithubElement extends HTMLElement {
    connectedCallback(): void {
      if (!markElementBound(this)) return;
      // Argon PHP 会在服务端把统计数据写入属性，Gutenberg 区块则只输出仓库名和空占位。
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
        this.applyRepoStats({ description: t('获取 Repo 信息失败'), stars: '-', forks: '-' });
      } finally {
        window.clearTimeout(timer);
      }
    }
  }
  customElements.define('argon-github', ArgonGithubElement);
}
