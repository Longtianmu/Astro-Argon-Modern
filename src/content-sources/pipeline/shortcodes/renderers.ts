/** Markdown 与 WordPress 共用的短代码渲染器。 */
import type { Element, ElementContent, Properties } from 'hast';
import { fromHtml } from 'hast-util-from-html';

import { resolveIconSvg } from '../../../icons/index.ts';
import { formatPhpDate } from '../../../utils/date.ts';
import { parseHttpUrl } from '../../../utils/url.ts';
import { h, isBlock, textNode } from '../hast.ts';
import {
  normalizeShortcodeColor,
  parseBooleanAttr,
  type ShortcodeColor,
} from './attributes.ts';

/** 仅用基准地址判定协议，输出时保留相对路径交由当前内容源解析。 */
function shortcodeUrl(value?: string): string | undefined {
  if (parseHttpUrl(value, 'https://example.invalid/')) return value?.trim();
}

export interface FriendLinkGroup {
  category: string;
  links: Array<{
    url: string;
    name: string;
    desc: string;
    avatar?: string;
  }>;
}

export interface TimelineEntry {
  time: string;
  title: string;
  content: string;
}

export interface ReferenceEntry {
  index: number;
  note: ElementContent[];
  occurrences: number;
}

/**
 * 只解析本地图标库中的 SVG，两个内容源均可直接序列化节点。
 */
export function createIconNode(rawName?: string): Element | null {
  const icon = rawName && resolveIconSvg(rawName);
  if (!icon) return null;
  const svg = `<svg viewBox="${icon.viewBox}" fill="currentColor" aria-hidden="true">${icon.body}</svg>`;
  const [node] = fromHtml(svg, { fragment: true }).children;
  return node.type === 'element' ? node : null;
}

function resolveCollapseMeta(attrs: Record<string, string>): {
  color: ShortcodeColor;
  isOpen: boolean;
  title: string;
  headerChildren: ElementContent[];
} {
  const color = normalizeShortcodeColor(attrs.color, 'indigo');
  const isOpen =
    attrs.open !== undefined
      ? parseBooleanAttr(attrs.open, false)
      : attrs.collapsed !== undefined
        ? !parseBooleanAttr(attrs.collapsed, true)
        : false;
  const title = attrs.title || '点击展开';
  const iconNode = createIconNode(attrs.icon);

  const headerChildren: ElementContent[] = [];
  if (iconNode) {
    headerChildren.push(h('span', { className: ['argon-collapse-icon'] }, [iconNode]));
  }
  headerChildren.push(
    h('span', { className: ['argon-collapse-title'] }, [textNode(title)]),
    h('span', { className: ['argon-collapse-caret'], ariaHidden: 'true' }, []),
  );

  return { color, isOpen, title, headerChildren };
}

export function renderCollapseHast(
  attrs: Record<string, string>,
  innerChildren: ElementContent[],
): Element {
  const { color, isOpen, headerChildren } = resolveCollapseMeta(attrs);

  return h(
    'argon-collapse',
    {
      className: ['argon-collapse', `argon-sc-${color}`],
      dataOpen: isOpen ? 'true' : 'false',
    },
    [
      h(
        'button',
        {
          type: 'button',
          className: ['argon-collapse-header'],
          ariaExpanded: isOpen ? 'true' : 'false',
        },
        headerChildren,
      ),
      h('div', { className: ['argon-collapse-body'] }, [
        h('div', { className: ['argon-collapse-body-inner'] }, innerChildren),
      ]),
    ],
  );
}

function resolveAlertMeta(
  attrs: Record<string, string>,
  isWarning = false,
): {
  color: ShortcodeColor;
  iconNode: Element | null;
  title: string;
} {
  const defaultColor: ShortcodeColor = isWarning ? 'orange' : 'indigo';
  const color = normalizeShortcodeColor(attrs.color ?? attrs.type, defaultColor);
  const defaultIcon = isWarning ? 'exclamation-triangle' : 'info-circle';
  const iconNode =
    createIconNode(attrs.icon) ?? createIconNode(defaultIcon);
  const title = attrs.title ?? (isWarning ? '警告' : '');

  return { color, iconNode, title };
}

export function renderAlertHast(
  attrs: Record<string, string>,
  innerChildren: ElementContent[],
  isWarning = false,
): Element {
  const { color, iconNode, title } = resolveAlertMeta(attrs, isWarning);

  const bodyChildren: ElementContent[] = [];
  if (title) {
    bodyChildren.push(
      h('div', { className: ['argon-alert-title'] }, [textNode(title)]),
    );
  }
  bodyChildren.push(
    h('div', { className: ['argon-alert-content'] }, innerChildren),
  );

  return h(
    'div',
    {
      className: ['argon-alert', `argon-sc-${color}`],
      role: 'note',
    },
    [
      h(
        'div',
        { className: ['argon-alert-icon'] },
        iconNode ? [iconNode] : [],
      ),
      h('div', { className: ['argon-alert-body'] }, bodyChildren),
    ],
  );
}

export function renderCheckboxHast(
  attrs: Record<string, string>,
  innerChildren: ElementContent[],
): Element {
  const checked = parseBooleanAttr(attrs.checked, false);
  const inline = parseBooleanAttr(attrs.inline, false);
  const className = ['argon-checkbox'];
  if (checked) {
    className.push('is-checked');
  }
  if (inline) {
    className.push('is-inline');
  }

  return h(
    'span',
    {
      className,
      role: 'checkbox',
      ariaChecked: checked ? 'true' : 'false',
    },
    [
      h('span', { className: ['argon-checkbox-box'], ariaHidden: 'true' }, []),
      h('span', { className: ['argon-checkbox-label'] }, innerChildren),
    ],
  );
}

export function renderLabelHast(
  attrs: Record<string, string>,
  innerChildren: ElementContent[],
): Element {
  const color = normalizeShortcodeColor(attrs.color, 'indigo');
  const shape = (attrs.shape || '').trim().toLowerCase();
  const className = ['argon-label', `argon-sc-${color}`];
  if (shape === 'round' || shape === 'pill') {
    className.push('argon-label-pill');
  }

  return h('span', { className }, innerChildren);
}

export function renderProgressbarHast(
  attrs: Record<string, string>,
  innerText: string,
): Element {
  const color = normalizeShortcodeColor(attrs.color, 'indigo');
  const rawValue = Number.parseFloat(attrs.progress ?? attrs.value ?? '0');
  const val = Number.isFinite(rawValue)
    ? Math.max(0, Math.min(100, Math.round(rawValue)))
    : 0;
  const shape = (attrs.shape || '').trim().toLowerCase();
  const className = ['argon-progressbar', `argon-sc-${color}`];
  if (shape === 'round' || shape === 'pill') {
    className.push('argon-progressbar-pill');
  }

  const labelText = attrs.text || innerText.trim() || '进度';

  return h(
    'div',
    {
      className,
      role: 'progressbar',
      ariaValueNow: String(val),
      ariaValueMin: '0',
      ariaValueMax: '100',
    },
    [
      h('div', { className: ['argon-progressbar-meta'] }, [
        h('span', { className: ['argon-progressbar-text'] }, [textNode(labelText)]),
        h('span', { className: ['argon-progressbar-value'] }, [textNode(`${val}%`)]),
      ]),
      h('div', { className: ['argon-progressbar-track'] }, [
        h('div', {
          className: ['argon-progressbar-fill'],
          style: `width: ${val}%`,
        }),
      ]),
    ],
  );
}

export function renderTimelineHast(entries: TimelineEntry[]): Element {
  const items = entries.map((entry) =>
    h('div', { className: ['argon-timeline-item'] }, [
      h('div', { className: ['argon-timeline-dot'], ariaHidden: 'true' }, []),
      h('div', { className: ['argon-timeline-time'] }, [textNode(entry.time)]),
      h('div', { className: ['argon-timeline-card'] }, [
        h('div', { className: ['argon-timeline-title'] }, [textNode(entry.title)]),
        h('div', { className: ['argon-timeline-content'] }, [textNode(entry.content)]),
      ]),
    ]),
  );

  return h('div', { className: ['argon-timeline'] }, items);
}

export function renderHiddenHast(
  attrs: Record<string, string>,
  innerChildren: ElementContent[],
): Element {
  const mode = (attrs.type || '').trim().toLowerCase() === 'background'
    ? 'background'
    : 'blur';
  const tip = attrs.tip || '点击显示或隐藏内容';
  const className = ['argon-hidden', `argon-hidden-${mode}`];
  if (innerChildren.some(isBlock)) className.push('argon-hidden-block');

  return h(
    'argon-hidden',
    {
      className,
      dataRevealed: 'false',
      dataPagefindIgnore: '',
      tabIndex: 0,
      role: 'button',
      ariaPressed: 'false',
      title: tip,
    },
    // 纯文本也放进可设 inert 的节点，揭示前读屏只读出外层提示。
    innerChildren.map((child) => child.type === 'text' && child.value.trim() ? h('span', {}, [child]) : child),
  );
}

/** 旧主题的成品区块也使用本地遮罩、键盘交互和 Pagefind 排除标记。 */
export function restoreLegacyHidden(node: Element) {
  const { className, title } = node.properties;
  if (!className?.includes('argon-hidden-text')) return;
  const type = className.includes('argon-hidden-text-background') ? 'background' : 'blur';
  const tip = typeof title === 'string' ? title : '';
  const hidden = renderHiddenHast({ type, tip }, node.children);
  node.tagName = hidden.tagName;
  node.children = hidden.children;
  Object.assign(node.properties, hidden.properties);
}

/** 缺少 `author` 或 `project`/`repo` 时返回 `null` 并保留原文。 */
export function renderGithubHast(attrs: Record<string, string>): Element | null {
  const author = attrs.author?.trim();
  const project = (attrs.project ?? attrs.repo)?.trim();
  if (!author || !project) {
    return null;
  }

  const size = (attrs.size || '').trim().toLowerCase() === 'mini' ? 'mini' : 'full';
  const repo = `${author}/${project}`;
  const href = `https://github.com/${encodeURIComponent(author)}/${encodeURIComponent(project)}`;
  const icon = (name: string) => {
    const svg = createIconNode(name);
    return h('i', {}, svg ? [svg] : []);
  };
  const link = { target: '_blank', rel: ['noopener', 'noreferrer'] };

  // 与 Argon PHP 和 Gutenberg 区块共用卡片样式与交互，纯文本短代码没有后端统计数据。
  return h('argon-github', {
    className: ['github-info-card', `github-info-card-${size}`],
    dataAuthor: author,
    dataProject: project,
  }, [
    h('div', { className: ['github-info-card-header'] }, [
      h('a', { ...link, href: 'https://github.com/', title: 'GitHub' }, [
        icon('fa-github'), textNode(size === 'mini' ? '' : ' GitHub'),
      ]),
    ]),
    h('div', { className: ['github-info-card-body'] }, [
      h('div', { className: ['github-info-card-name-a'] }, [
        h('a', { ...link, href }, [textNode(repo)]),
      ]),
      h('div', { className: ['github-info-card-description'] }),
    ]),
    h('div', { className: ['github-info-card-bottom'] }, [
      h('span', { className: ['github-info-card-meta-stars'] }, [
        icon('fa-star'), textNode(' '), h('span', { className: ['github-info-card-stars'] }),
      ]),
      h('span', { className: ['github-info-card-meta-forks'] }, [
        icon('fa-code-fork'), textNode(' '), h('span', { className: ['github-info-card-forks'] }),
      ]),
    ]),
  ]);
}

export function renderVideoHast(attrs: Record<string, string>): Element {
  const src = shortcodeUrl(attrs.url || attrs.mp4 || attrs.src);
  const autoplay = parseBooleanAttr(attrs.autoplay, false);
  const videoProps: Properties = {
    className: ['argon-video'],
    src,
    controls: true,
    preload: 'metadata',
  };
  if (attrs.poster) {
    videoProps.poster = shortcodeUrl(attrs.poster);
  }
  if (attrs.width && attrs.width !== 'auto') {
    videoProps.width = attrs.width;
  }
  if (attrs.height && attrs.height !== 'auto') {
    videoProps.height = attrs.height;
  }
  if (autoplay) {
    videoProps.autoPlay = true;
    videoProps.muted = true;
  }

  return h('figure', { className: ['argon-media-card', 'argon-video-card'] }, [
    h('video', videoProps, []),
  ]);
}

export function renderAudioHast(attrs: Record<string, string>): Element {
  const src = shortcodeUrl(attrs.url || attrs.src || attrs.mp3);
  const title = attrs.title || attrs.name || '';
  const children: ElementContent[] = [];

  if (title) {
    children.push(
      h('figcaption', { className: ['argon-media-caption'] }, [textNode(title)]),
    );
  }

  children.push(
    h(
      'audio',
      {
        className: ['argon-audio'],
        src,
        controls: true,
        preload: 'metadata',
      },
      [],
    ),
  );

  return h(
    'figure',
    { className: ['argon-media-card', 'argon-audio-card'] },
    children,
  );
}

export function renderPostTimeHast(
  kind: 'published' | 'modified',
  format: string,
  dateValue?: Date | string | number,
): Element {
  const formatted = formatPhpDate(dateValue, format);
  const props: Properties = {
    className: ['argon-post-time'],
    dataTimeKind: kind,
    dataFormat: format,
  };
  if (!formatted) {
    props.dataTimeEmpty = 'true';
  }

  return h('time', props, [textNode(formatted || '--')]);
}

export function renderRefSupHast(index: number, occurrence: number): Element {
  return h(
    'sup',
    {
      className: ['argon-ref-sup'],
      id: `argon-ref-src-${index}-${occurrence}`,
    },
    [
      h(
        'a',
        {
          className: ['argon-ref-link'],
          href: `#argon-ref-${index}`,
          dataRefIndex: String(index),
        },
        [textNode(`[${index}]`)],
      ),
    ],
  );
}

/** 汇总文末参考文献列表，同一 ID 被多次引用时会逐个输出回链。 */
export function renderReferencesSectionHast(
  references: ReferenceEntry[],
): Element {
  const items = references.map((ref) => {
    const backLinks: ElementContent[] = [];
    for (let occ = 1; occ <= ref.occurrences; occ += 1) {
      backLinks.push(textNode(' '));
      backLinks.push(
        h(
          'a',
          {
            className: ['argon-ref-back'],
            href: `#argon-ref-src-${ref.index}-${occ}`,
            ariaLabel:
              ref.occurrences > 1
                ? `返回正文第 ${occ} 处引用`
                : '返回正文引用',
          },
          [textNode(ref.occurrences > 1 ? `↩ ${occ}` : '↩')],
        ),
      );
    }

    return h(
      'li',
      { className: ['argon-reference-item'], id: `argon-ref-${ref.index}` },
      [
        h(ref.note.some(isBlock) ? 'div' : 'span', { className: ['argon-reference-text'] }, ref.note),
        ...backLinks,
      ],
    );
  });

  return h(
    'section',
    {
      className: ['argon-references'],
      ariaLabel: '参考文献',
    },
    [
      h('h2', { className: ['argon-references-title'] }, [textNode('参考文献')]),
      h('ol', { className: ['argon-references-list'] }, items),
    ],
  );
}

export function renderFriendLinksHast(groups: FriendLinkGroup[]): Element {
  const groupNodes = groups.map((group) => {
    const cards = group.links.map((link) => {
      const href = shortcodeUrl(link.url);
      const avatar = shortcodeUrl(link.avatar);
      const avatarNode = avatar
        ? h('img', {
            className: ['argon-friend-avatar'],
            src: avatar,
            alt: link.name,
            loading: 'lazy',
          })
        : h(
            'span',
            {
              className: ['argon-friend-avatar', 'argon-friend-avatar-fallback'],
              ariaHidden: 'true',
            },
            [textNode(link.name.trim().slice(0, 1).toUpperCase() || '?')],
          );

      return h(
        href ? 'a' : 'div',
        {
          className: ['argon-friend-card'],
          ...(href && { href, target: '_blank', rel: ['noopener', 'noreferrer'] }),
        },
        [
          avatarNode,
          h('div', { className: ['argon-friend-info'] }, [
            h('div', { className: ['argon-friend-name'] }, [textNode(link.name)]),
            h('div', { className: ['argon-friend-desc'] }, [textNode(link.desc)]),
          ]),
        ],
      );
    });

    return h('section', { className: ['argon-sfriendlinks-group'] }, [
      h('h3', { className: ['argon-sfriendlinks-category'] }, [
        textNode(group.category),
      ]),
      h('div', { className: ['argon-sfriendlinks-grid'] }, cards),
    ]);
  });

  return h('div', { className: ['argon-sfriendlinks'] }, groupNodes);
}
