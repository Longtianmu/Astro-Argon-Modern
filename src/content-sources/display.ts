/** 合并全站默认值、按永久 ID 覆盖的本地规则与单篇文章的 display 字段。 */
import siteConfig from '@/config';
import type { DisplayOptions } from '@/config/schema';
import { t } from '@/utils/i18n';
import type { PostItem } from './types';

/** 文章、独立页与检索结果使用相同的空标题回退。 */
export function displayTitle(title: string) {
  return title.trim() || t('无标题');
}

export type HeadingItem = Pick<PostItem, 'title' | 'href' | 'cover' | 'coverSrcset' | 'display' | 'metrics' | 'author' | 'articleId'> &
  Partial<Pick<PostItem, 'publishedAt' | 'updatedAt' | 'categories' | 'tags' | 'pinned'>>;

type Presentation = { articleId?: string; display?: DisplayOptions };

/** 文章内显式设置优先，其次是本机按永久 ID 指定的规则。 */
export function postOptions({ articleId, display }: Presentation) {
  return { ...siteConfig.posts, ...(articleId && siteConfig.articleOverrides[articleId]), ...display };
}

export function pageOptions(display?: DisplayOptions) {
  return {
    ...siteConfig.posts,
    ...siteConfig.pages,
    cover: siteConfig.pages.showCover ? 'detail' as const : 'none' as const,
    showUpdated: false,
    showCategories: false,
    ...display,
  };
}

export function hasCover(scope: DisplayOptions['cover'], detail: boolean) {
  return scope === 'both' || scope === (detail ? 'detail' : 'list');
}
