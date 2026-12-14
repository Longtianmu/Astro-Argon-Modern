/** 首屏、搜索和详情共享信息筛选、顺序和字数口径。索引只携带用于显示的字段。 */
import { routeHref } from '@/utils/url';
import siteConfig from '@/config';
import { t, quantity } from '@/utils/i18n';
import { formatDate, formatPhpDate } from '@/utils/date';
import { estimateReading } from '@/utils/text';
import { authorHref } from './archives';
import { pageOptions, postOptions, type HeadingItem } from './display';
import type { SearchCard } from './types';
export type { SearchCard } from './types';

// 列表、详情和搜索模板共用图标，索引保留图标名以兼容既有消费者。
export const metaIcons = {
  published: 'clock-o', updated: 'history', author: 'user-circle-o', categories: 'bookmark-o',
  words: 'file-word-o', reading: 'hourglass-end',
} satisfies Record<SearchCard['visible'][number]['id'], string>;

export function postMeta(post: HeadingItem, options: ReturnType<typeof postOptions>, detail = false) {
  const { categories } = post;
  // WordPress 返回空日期时只省略该字段，避免整组独立页退出搜索。
  const publishedAt = Number.isFinite(post.publishedAt?.getTime()) ? post.publishedAt : undefined;
  const updatedAt = Number.isFinite(post.updatedAt?.getTime()) ? post.updatedAt : undefined;
  const counts = post.metrics?.argon;
  const listMetrics = counts ? estimateReading(counts.list, options.readingSpeed) : post.metrics;
  const metrics = detail && counts?.source ? estimateReading(counts.source, options.readingSpeed) : listMetrics;
  const simpleMeta = options.simpleMeta && (detail || options.simpleMetaScope === 'both');
  const hideRow = post.metrics?.hideReadingTime && options.hideReadingScope === 'row';
  const author = post.author || siteConfig.site.author.name;
  const format = { YMD: 'Y-n-d', DMY: 'd-n-Y', MDY: 'n-d-Y' }[options.dateFormat];
  const dateTitle = publishedAt && t('发布于 {date}', { date: formatPhpDate(publishedAt, format + ' G:i:s') }) +
    (options.showUpdated && updatedAt ? ' | ' + t('编辑于 {date}', { date: formatPhpDate(updatedAt, format + ' G:i:s') }) : '');
  const updated = detail && options.showUpdated && updatedAt && (!publishedAt || formatDate(updatedAt) !== formatDate(publishedAt));

  function formatReadingTime(minutes: number) {
    if (minutes < 0.3) return t('几秒读完');
    if (minutes < 1) return t('1 分钟内');
    if (minutes >= 60) return quantity(Math.round(minutes / 6) / 10, '小时');
    return quantity(Math.ceil(minutes), '分钟');
  }

  const fields = {
    published: options.showPublished && publishedAt && {
      text: formatPhpDate(publishedAt, format + ' G:i'),
    },
    updated: updated && updatedAt && { text: t('更新于 {date}', { date: formatPhpDate(updatedAt, format) }) },
    author: options.showAuthor && { text: author },
    categories: options.showCategories && categories?.length && { text: '' },
    words: !hideRow && options.showWordCount && metrics && { text: quantity(metrics.wordCount, '字') },
    reading: options.showReadingTime && metrics && !post.metrics?.hideReadingTime && {
      text: formatReadingTime(metrics.readingMinutes),
    },
  };
  const visible = options.metaOrder.flatMap((id) => {
    if (simpleMeta && id !== 'words' && id !== 'reading') return [];
    const field = fields[id];
    if (!field) return [];
    const links = id === 'categories' ? categories?.map(({ name, href }) => ({ name, href: routeHref(href) }))
      : id === 'author' && options.authorArchive && post.categories ? [{ name: author, href: routeHref(authorHref(author)) }] : undefined;
    return [{ ...field, id, icon: metaIcons[id], links }];
  });
  // 默认排序下，字数与预计时长单独一行。自定义排序时让信息按可用宽度换行。
  const split = options.metaOrder.slice(-2).join() === 'words,reading'
    ? visible.findIndex(({ id }) => id === 'words' || id === 'reading') : -1;
  const time = visible.some(({ id }) => id === 'published')
    ? { dateTitle, date: publishedAt?.toISOString() } : undefined;
  return { visible, split, simpleMeta, ...time, pinned: post.pinned };
}

export function searchCard(post: HeadingItem, page = false): SearchCard {
  const options = page ? pageOptions(post.display) : postOptions(post);
  const { cardStyle, showExcerpt, excerptLines, showListTags } = options;
  const tags = showListTags ? post.tags?.map(({ name, href }) => ({ name, href: routeHref(href) })) : undefined;
  return { cardStyle, showExcerpt, excerptLines, tags, ...postMeta(post, options) };
}
