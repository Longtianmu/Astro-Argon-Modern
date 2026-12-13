/** 短代码容器内部文本行提取，用于解析时间轴与友链分组结构。 */
import type { ElementContent } from 'hast';

import { t } from '../../../utils/i18n.ts';
import { parseShortcodeAttributes } from './attributes.ts';
import type { FriendLink, FriendLinkGroup } from './friends.ts';
import type { TimelineEntry } from './renderers.ts';
import { matchPairs, scanShortcodes } from '../../../utils/shortcodes.ts';

/** 还原 Markdown 自动链接以及 WordPress wpautop 生成的段落和换行。 */
export function blockLines(nodes: ElementContent[]): string {
  return nodes.map((node) => {
    if (node.type === 'text') return node.value;
    if (node.type !== 'element') return '';
    if (node.tagName === 'br') return '\n';
    const value = blockLines(node.children);
    // GFM 会把友链分隔符一起识别为 URL，并把 href 中的竖线编码为 %7C。
    if (node.tagName === 'a' && node.properties.href && !value.includes('|')) return node.properties.href;
    return node.tagName === 'p' ? '\n' + value + '\n' : value;
  }).join('');
}

/**
 * 解析 `[timeline]` 内部文本行，兼容 `time | title | content` 与 `[timeline_item]` 两种写法。
 */
export function parseTimelineEntries(rawBody: string): TimelineEntry[] {
  const entries: TimelineEntry[] = [];
  const items = Array.from(scanShortcodes(rawBody)).filter((marker) => marker.tag === 'timeline_item');
  for (const [open, close] of matchPairs(items)) {
    const attrs = parseShortcodeAttributes(open.attributes);
    entries.push({
      time: attrs.time || '',
      title: attrs.title || '',
      content: rawBody.slice(open.end, close.start).trim(),
    });
  }

  if (entries.length > 0) {
    return entries;
  }

  const lines = rawBody
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  for (const line of lines) {
    const parts = line.split('|').map((part) => part.trim());
    if (parts.length >= 3) {
      entries.push({
        time: parts[0],
        title: parts[1],
        content: parts.slice(2).join('\n'),
      });
    } else if (parts.length === 2) {
      entries.push({
        time: parts[0],
        title: parts[1],
        content: '',
      });
    } else {
      entries.push({
        time: '',
        title: parts[0],
        content: '',
      });
    }
  }

  return entries;
}

/**
 * 解析 `[sfriendlinks]` / `[friendlinks]` 内部的 `category|...` 与 `link|...` 管道语法。
 */
export function parseFriendLinkGroups(rawBody: string): FriendLinkGroup[] {
  const groups: FriendLinkGroup[] = [];
  let currentGroup: FriendLinkGroup | null = null;

  const ensureGroup = (categoryName: string): FriendLinkGroup => {
    const existing = groups.find((group) => group.category === categoryName);
    if (existing) {
      return existing;
    }
    const created: FriendLinkGroup = { category: categoryName, links: [] };
    groups.push(created);
    return created;
  };

  const lines = rawBody
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  for (const line of lines) {
    const parts = line.split('|').map((part) => part.trim());
    const kind = (parts[0] || '').toLowerCase();

    if (kind === 'category' && parts[1]) {
      currentGroup = ensureGroup(parts[1]);
      continue;
    }

    if (kind === 'link' && parts[1]) {
      if (!currentGroup) {
        currentGroup = ensureGroup(t('友情链接'));
      }
      const actions: FriendLink['actions'] = [];
      for (let i = 5; i + 1 < parts.length; i += 2) {
        if (/^fa-[a-z0-9-]+$/.test(parts[i])) actions.push({ icon: parts[i], url: parts[i + 1] });
      }
      currentGroup.links.push({
        url: parts[1],
        name: parts[2] || parts[1],
        desc: parts[3] || '',
        avatar: parts[4] || undefined,
        ...(actions.length && { actions }),
      });
    }
  }

  return groups;
}
