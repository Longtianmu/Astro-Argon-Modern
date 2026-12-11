/**
 * Argon 短代码 Rehype 插件：在 `rehypeKatex` 之后展开行内与自闭合短代码、
 * 处理 `[ref]` 参考文献编号与文末引用区，并兼容规范化原版 WordPress Argon DOM 类名。
 */

import { parseShortcodeAttributes } from './attributes.ts';
import {
  h,
  renderAlertHast,
  renderAudioHast,
  renderCheckboxHast,
  renderCollapseHast,
  renderGithubHast,
  renderHiddenHast,
  renderLabelHast,
  renderPostTimeHast,
  renderProgressbarHast,
  renderReferencesSectionHast,
  renderRefSupHast,
  renderVideoHast,
  textNode,
  type HastNode,
} from './renderers.ts';

interface VFileLike {
  data?: {
    astro?: {
      frontmatter?: Record<string, unknown>;
    };
  };
}

interface ReferenceTracker {
  byKey: Map<string, { index: number; note: string; occurrences: number }>;
  list: Array<{ index: number; note: string }>;
}

const SKIPPED_PARENT_TAGS = new Set(['pre', 'code', 'script', 'style']);

const BLOCK_LEVEL_TAGS = new Set([
  'argon-collapse',
  'argon-github',
  'figure',
  'hr',
  'section',
]);

const SELF_CLOSING_PATTERN =
  /\[(br|hr|post_time|post_modified_time|github|video|audio)(?:\s+([^\]]*))?\]/i;

const PAIRED_PATTERN =
  /\[(label|checkbox|todo|progressbar|hidden|hide|spoiler|ref|collapse|fold|alert|admonition|warning)(?:\s+([^\]]*))?\]([\s\S]*?)\[\/\1\]/i;

/**
 * 判断 HAST 节点是否包含指定 CSS 类名。
 */
function hasClass(node: HastNode, target: string): boolean {
  if (node.type !== 'element' || !node.properties) {
    return false;
  }
  const className = node.properties.className;
  if (Array.isArray(className)) {
    return className.includes(target);
  }
  if (typeof className === 'string') {
    return className.split(/\s+/).includes(target);
  }
  return false;
}

/**
 * 规范化原版 WordPress Argon PHP 输出的遗留 DOM 类名，为后续 WordPress 内容源留好接口。
 */
function normalizeLegacyArgonClasses(node: HastNode): void {
  if (node.type !== 'element' || !node.properties) {
    return;
  }
  const className = node.properties.className;
  const list = Array.isArray(className)
    ? [...className]
    : typeof className === 'string'
      ? className.split(/\s+/).filter(Boolean)
      : [];

  if (list.length === 0) {
    return;
  }

  const classMap: Record<string, string> = {
    'collapse-block': 'argon-collapse',
    'collapse-block-title': 'argon-collapse-header',
    'collapse-block-body': 'argon-collapse-body',
    'github-info-card': 'argon-github-card',
    'reference-list': 'argon-references-list',
  };

  let changed = false;
  for (const [legacy, modern] of Object.entries(classMap)) {
    if (list.includes(legacy) && !list.includes(modern)) {
      list.push(modern);
      changed = true;
    }
  }

  if (changed) {
    node.properties.className = list;
  }
}

/**
 * 根据节点属性判断是否为需要从 `<p>` 中拆出的块级短代码元素。
 */
function isBlockShortcodeElement(node: HastNode): boolean {
  if (node.type !== 'element' || !node.tagName) {
    return false;
  }
  if (BLOCK_LEVEL_TAGS.has(node.tagName)) {
    return true;
  }
  if (node.tagName === 'div') {
    return (
      hasClass(node, 'argon-alert') ||
      hasClass(node, 'argon-progressbar') ||
      hasClass(node, 'argon-timeline') ||
      hasClass(node, 'argon-sfriendlinks')
    );
  }
  return false;
}

/**
 * 登记一条 `[ref]` 参考文献并生成行内上标跳转节点。
 */
function registerReference(
  attrs: Record<string, string>,
  noteText: string,
  tracker: ReferenceTracker,
): HastNode {
  const cleanNote = noteText.trim();
  const key = attrs.id ? `id:${attrs.id.trim()}` : `anon:${tracker.list.length + 1}`;
  let entry = tracker.byKey.get(key);

  if (!entry) {
    const index = tracker.list.length + 1;
    entry = { index, note: cleanNote, occurrences: 1 };
    tracker.byKey.set(key, entry);
    tracker.list.push({ index, note: cleanNote });
  } else {
    entry.occurrences += 1;
    if (!entry.note && cleanNote) {
      entry.note = cleanNote;
      const listItem = tracker.list.find((item) => item.index === entry?.index);
      if (listItem) {
        listItem.note = cleanNote;
      }
    }
  }

  return renderRefSupHast(entry.index, entry.occurrences);
}

/**
 * 展开单个文本节点内的行内与自闭合短代码。
 */
function expandTextNodeShortcodes(
  value: string,
  frontmatter: Record<string, unknown>,
  tracker: ReferenceTracker,
): HastNode[] {
  const output: HastNode[] = [];
  let cursor = 0;

  while (cursor < value.length) {
    const remaining = value.slice(cursor);
    const pairedMatch = PAIRED_PATTERN.exec(remaining);
    const selfMatch = SELF_CLOSING_PATTERN.exec(remaining);

    let nextKind: 'paired' | 'self' | null = null;
    let nextIndex = remaining.length;

    if (pairedMatch && pairedMatch.index < nextIndex) {
      nextKind = 'paired';
      nextIndex = pairedMatch.index;
    }
    if (selfMatch && selfMatch.index < nextIndex) {
      nextKind = 'self';
      nextIndex = selfMatch.index;
    }

    if (!nextKind) {
      output.push(textNode(remaining));
      break;
    }

    if (nextIndex > 0) {
      output.push(textNode(remaining.slice(0, nextIndex)));
    }

    if (nextKind === 'self' && selfMatch) {
      const tag = selfMatch[1].toLowerCase();
      const attrs = parseShortcodeAttributes(selfMatch[2] ?? '');

      if (tag === 'br') {
        output.push(h('br', { className: ['argon-sc-br'] }, []));
      } else if (tag === 'hr') {
        output.push(h('hr', { className: ['argon-sc-hr'] }, []));
      } else if (tag === 'post_time') {
        const format = attrs.format || 'Y-n-d G:i:s';
        const publishedAt = frontmatter.publishedAt as
          | Date
          | string
          | number
          | undefined;
        output.push(renderPostTimeHast('published', format, publishedAt));
      } else if (tag === 'post_modified_time') {
        const format = attrs.format || 'Y-n-d G:i:s';
        const updatedAt = (frontmatter.updatedAt ?? frontmatter.publishedAt) as
          | Date
          | string
          | number
          | undefined;
        output.push(renderPostTimeHast('modified', format, updatedAt));
      } else if (tag === 'github') {
        output.push(renderGithubHast(attrs));
      } else if (tag === 'video') {
        output.push(renderVideoHast(attrs));
      } else if (tag === 'audio') {
        output.push(renderAudioHast(attrs));
      }

      cursor += nextIndex + selfMatch[0].length;
      continue;
    }

    if (nextKind === 'paired' && pairedMatch) {
      const tag = pairedMatch[1].toLowerCase();
      const attrs = parseShortcodeAttributes(pairedMatch[2] ?? '');
      const rawInner = pairedMatch[3];
      const innerNodes = expandTextNodeShortcodes(rawInner, frontmatter, tracker);

      if (tag === 'label') {
        output.push(renderLabelHast(attrs, innerNodes));
      } else if (tag === 'checkbox' || tag === 'todo') {
        output.push(renderCheckboxHast(attrs, innerNodes));
      } else if (tag === 'progressbar') {
        output.push(renderProgressbarHast(attrs, rawInner));
      } else if (tag === 'hidden' || tag === 'hide' || tag === 'spoiler') {
        output.push(renderHiddenHast(attrs, innerNodes));
      } else if (tag === 'ref') {
        output.push(registerReference(attrs, rawInner, tracker));
      } else if (tag === 'collapse' || tag === 'fold') {
        output.push(renderCollapseHast(attrs, [h('p', {}, innerNodes)]));
      } else if (tag === 'alert' || tag === 'admonition') {
        output.push(renderAlertHast(attrs, [h('p', {}, innerNodes)], false));
      } else if (tag === 'warning') {
        output.push(renderAlertHast(attrs, [h('p', {}, innerNodes)], true));
      }

      cursor += nextIndex + pairedMatch[0].length;
    }
  }

  return output;
}

/**
 * 递归处理 HAST 节点树，跳过代码块、脚本样式与 `.argon-noshortcode` 保护区域。
 */
function transformHastChildren(
  parent: HastNode,
  frontmatter: Record<string, unknown>,
  tracker: ReferenceTracker,
): void {
  if (!Array.isArray(parent.children)) {
    return;
  }

  const nextChildren: HastNode[] = [];

  for (const child of parent.children) {
    if (child.type === 'text' && typeof child.value === 'string') {
      nextChildren.push(
        ...expandTextNodeShortcodes(child.value, frontmatter, tracker),
      );
      continue;
    }

    if (child.type === 'element') {
      normalizeLegacyArgonClasses(child);

      if (
        (child.tagName && SKIPPED_PARENT_TAGS.has(child.tagName)) ||
        hasClass(child, 'argon-noshortcode')
      ) {
        nextChildren.push(child);
        continue;
      }

      transformHastChildren(child, frontmatter, tracker);

      // 若 `<p>` 内包含块级短代码元素，拆分包裹避免非法 `<p><div>` 嵌套
      if (
        child.tagName === 'p' &&
        Array.isArray(child.children) &&
        child.children.some(isBlockShortcodeElement)
      ) {
        let inlineBuffer: HastNode[] = [];
        const flushInline = () => {
          const hasMeaningfulContent = inlineBuffer.some(
            (node) => node.type !== 'text' || Boolean(node.value?.trim()),
          );
          if (hasMeaningfulContent) {
            nextChildren.push(h('p', {}, inlineBuffer));
          }
          inlineBuffer = [];
        };

        for (const pChild of child.children) {
          if (isBlockShortcodeElement(pChild)) {
            flushInline();
            nextChildren.push(pChild);
          } else {
            inlineBuffer.push(pChild);
          }
        }
        flushInline();
        continue;
      }
    }

    nextChildren.push(child);
  }

  parent.children = nextChildren;
}

/**
 * 创建 Argon 短代码 Rehype 插件。
 */
export function rehypeArgonShortcodes() {
  return (tree: HastNode, file?: VFileLike): void => {
    const frontmatter = file?.data?.astro?.frontmatter ?? {};
    const tracker: ReferenceTracker = {
      byKey: new Map(),
      list: [],
    };

    transformHastChildren(tree, frontmatter, tracker);

    if (tracker.list.length > 0 && Array.isArray(tree.children)) {
      tree.children.push(renderReferencesSectionHast(tracker.list));
    }
  };
}
