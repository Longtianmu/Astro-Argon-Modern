/**
 * Argon 短代码 HAST 节点渲染器集合，统一输出符合共享 DOM 契约的 HTML 结构。
 */

import { resolveIconSvg } from '../../../icons/index.ts';
import {
  formatPhpDate,
  normalizeShortcodeColor,
  parseBooleanAttr,
  type ShortcodeColor,
} from './attributes.ts';

/**
 * 轻量 HAST 节点类型定义，避免直接耦合特定 unist 版本。
 */
export interface HastNode {
  type: string;
  tagName?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
  value?: string;
}

/**
 * 友链分组与链接条目数据结构。
 */
export interface FriendLinkGroup {
  category: string;
  links: Array<{
    url: string;
    name: string;
    desc: string;
    avatar?: string;
  }>;
}

/**
 * 时间轴条目数据结构。
 */
export interface TimelineEntry {
  time: string;
  title: string;
  content: string;
}

/**
 * 创建 HAST 元素节点。
 */
export function h(
  tagName: string,
  properties: Record<string, unknown> = {},
  children: HastNode[] = [],
): HastNode {
  return {
    type: 'element',
    tagName,
    properties,
    children,
  };
}

/**
 * 创建 HAST 文本节点。
 */
export function textNode(value: string): HastNode {
  return {
    type: 'text',
    value,
  };
}

/**
 * 将图标名称解析为内联 SVG raw 节点；未找到时返回 `null`。
 */
export function createIconRawNode(rawName?: string): HastNode | null {
  if (!rawName || !rawName.trim()) {
    return null;
  }
  const resolved = resolveIconSvg(rawName);
  if (!resolved) {
    return null;
  }
  return {
    type: 'raw',
    value: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${resolved.viewBox}" fill="currentColor" aria-hidden="true">${resolved.body}</svg>`,
  };
}

/**
 * 渲染 `[collapse]` / `[fold]` 折叠面板 HAST 节点。
 */
export function renderCollapseHast(
  attrs: Record<string, string>,
  innerChildren: HastNode[],
): HastNode {
  const color = normalizeShortcodeColor(attrs.color, 'indigo');
  const isOpen =
    attrs.open !== undefined
      ? parseBooleanAttr(attrs.open, false)
      : attrs.collapsed !== undefined
        ? !parseBooleanAttr(attrs.collapsed, true)
        : false;
  const title = attrs.title || '点击展开';
  const iconNode = createIconRawNode(attrs.icon);

  const headerChildren: HastNode[] = [];
  if (iconNode) {
    headerChildren.push(h('span', { className: ['argon-collapse-icon'] }, [iconNode]));
  }
  headerChildren.push(
    h('span', { className: ['argon-collapse-title'] }, [textNode(title)]),
    h('span', { className: ['argon-collapse-caret'], ariaHidden: 'true' }, []),
  );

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

/**
 * 渲染 `[alert]` / `[admonition]` / `[warning]` 提示框 HAST 节点。
 */
export function renderAlertHast(
  attrs: Record<string, string>,
  innerChildren: HastNode[],
  isWarning = false,
): HastNode {
  const defaultColor: ShortcodeColor = isWarning ? 'orange' : 'indigo';
  const color = normalizeShortcodeColor(attrs.color ?? attrs.type, defaultColor);
  const defaultIcon = isWarning ? 'exclamation-triangle' : 'info-circle';
  const iconNode =
    createIconRawNode(attrs.icon) ?? createIconRawNode(defaultIcon);
  const title = attrs.title ?? (isWarning ? '警告' : '');

  const bodyChildren: HastNode[] = [];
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

/**
 * 渲染 `[checkbox]` / `[todo]` 任务勾选框 HAST 节点。
 */
export function renderCheckboxHast(
  attrs: Record<string, string>,
  innerChildren: HastNode[],
): HastNode {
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

/**
 * 渲染 `[label]` 内联徽章标签 HAST 节点。
 */
export function renderLabelHast(
  attrs: Record<string, string>,
  innerChildren: HastNode[],
): HastNode {
  const color = normalizeShortcodeColor(attrs.color, 'indigo');
  const shape = (attrs.shape || '').trim().toLowerCase();
  const className = ['argon-label', `argon-sc-${color}`];
  if (shape === 'round' || shape === 'pill') {
    className.push('argon-label-pill');
  }

  return h('span', { className }, innerChildren);
}

/**
 * 渲染 `[progressbar]` 进度条 HAST 节点。
 */
export function renderProgressbarHast(
  attrs: Record<string, string>,
  innerText: string,
): HastNode {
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
      ariaValuenow: String(val),
      ariaValuemin: '0',
      ariaValuemax: '100',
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

/**
 * 渲染 `[timeline]` 垂直时间轴 HAST 节点。
 */
export function renderTimelineHast(entries: TimelineEntry[]): HastNode {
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

/**
 * 渲染 `[hidden]` / `[hide]` / `[spoiler]` 隐藏剧透文本 HAST 节点。
 */
export function renderHiddenHast(
  attrs: Record<string, string>,
  innerChildren: HastNode[],
): HastNode {
  const mode = (attrs.type || '').trim().toLowerCase() === 'background'
    ? 'background'
    : 'blur';
  const tip = attrs.tip || '点击显示或隐藏内容';

  return h(
    'argon-hidden',
    {
      className: ['argon-hidden', `argon-hidden-${mode}`],
      dataRevealed: 'false',
      tabIndex: 0,
      role: 'button',
      ariaPressed: 'false',
      title: tip,
    },
    innerChildren,
  );
}

/**
 * 渲染 `[github]` 仓库信息卡片 HAST 节点。
 */
export function renderGithubHast(attrs: Record<string, string>): HastNode {
  const author = attrs.author || 'solstice23';
  const project = attrs.project || attrs.repo || 'argon-theme';
  const size = (attrs.size || '').trim().toLowerCase() === 'mini' ? 'mini' : 'full';
  const getdata =
    (attrs.getdata || '').trim().toLowerCase() === 'backend' ? 'backend' : 'frontend';
  const iconNode = createIconRawNode('fa fa-github');

  return h(
    'argon-github',
    {
      className: ['argon-github', `argon-github-${size}`],
      dataAuthor: author,
      dataProject: project,
      dataSize: size,
      dataGetdata: getdata,
    },
    [
      h(
        'a',
        {
          className: ['argon-github-card'],
          href: `https://github.com/${author}/${project}`,
          target: '_blank',
          rel: 'noopener noreferrer',
        },
        [
          h('div', { className: ['argon-github-header'] }, [
            h(
              'span',
              { className: ['argon-github-icon'] },
              iconNode ? [iconNode] : [],
            ),
            h('span', { className: ['argon-github-repo'] }, [
              h('span', { className: ['argon-github-author'] }, [textNode(author)]),
              textNode(' / '),
              h('strong', { className: ['argon-github-project'] }, [textNode(project)]),
            ]),
          ]),
          h('p', { className: ['argon-github-desc'] }, [
            textNode(`GitHub 开源仓库 · ${author}/${project}`),
          ]),
          h('div', { className: ['argon-github-meta'] }, [
            h(
              'span',
              { className: ['argon-github-stat'], dataField: 'stars' },
              [textNode('★ --')],
            ),
            h(
              'span',
              { className: ['argon-github-stat'], dataField: 'forks' },
              [textNode('⑂ --')],
            ),
            h('span', { className: ['argon-github-stat'], dataField: 'language' }, []),
          ]),
        ],
      ),
    ],
  );
}

/**
 * 渲染 `[video]` 视频播放器卡片 HAST 节点。
 */
export function renderVideoHast(attrs: Record<string, string>): HastNode {
  const src = attrs.url || attrs.mp4 || attrs.src || '';
  const autoplay = parseBooleanAttr(attrs.autoplay, false);
  const videoProps: Record<string, unknown> = {
    className: ['argon-video'],
    src,
    controls: true,
    preload: 'metadata',
  };
  if (attrs.poster) {
    videoProps.poster = attrs.poster;
  }
  if (attrs.width && attrs.width !== 'auto') {
    videoProps.width = attrs.width;
  }
  if (attrs.height && attrs.height !== 'auto') {
    videoProps.height = attrs.height;
  }
  if (autoplay) {
    videoProps.autoplay = true;
    videoProps.muted = true;
  }

  return h('figure', { className: ['argon-media-card', 'argon-video-card'] }, [
    h('video', videoProps, []),
  ]);
}

/**
 * 渲染 `[audio]` 音频播放器卡片 HAST 节点。
 */
export function renderAudioHast(attrs: Record<string, string>): HastNode {
  const src = attrs.url || attrs.src || attrs.mp3 || '';
  const title = attrs.title || attrs.name || '';
  const children: HastNode[] = [];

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

/**
 * 渲染 `[post_time]` / `[post_modified_time]` 时间戳 HAST 节点。
 */
export function renderPostTimeHast(
  kind: 'published' | 'modified',
  format: string,
  dateValue?: Date | string | number,
): HastNode {
  const formatted = formatPhpDate(dateValue, format) || '--';
  return h(
    'time',
    {
      className: ['argon-post-time'],
      dataTimeKind: kind,
      dataFormat: format,
    },
    [textNode(formatted)],
  );
}

/**
 * 渲染 `[ref]` 行内上标脚注引用 HAST 节点。
 */
export function renderRefSupHast(index: number, occurrence: number): HastNode {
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

/**
 * 渲染文末自动汇总的参考文献列表 HAST 节点。
 */
export function renderReferencesSectionHast(
  references: Array<{ index: number; note: string }>,
): HastNode {
  const items = references.map((ref) =>
    h('li', { className: ['argon-reference-item'], id: `argon-ref-${ref.index}` }, [
      h('span', { className: ['argon-reference-text'] }, [textNode(ref.note)]),
      textNode(' '),
      h(
        'a',
        {
          className: ['argon-ref-back'],
          href: `#argon-ref-src-${ref.index}-1`,
          ariaLabel: '返回正文引用',
        },
        [textNode('↩')],
      ),
    ]),
  );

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

/**
 * 渲染 `[sfriendlinks]` / `[friendlinks]` 友情链接卡片网格 HAST 节点。
 */
export function renderFriendLinksHast(groups: FriendLinkGroup[]): HastNode {
  const groupNodes = groups.map((group) => {
    const cards = group.links.map((link) => {
      const avatarNode = link.avatar
        ? h('img', {
            className: ['argon-friend-avatar'],
            src: link.avatar,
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
        'a',
        {
          className: ['argon-friend-card'],
          href: link.url,
          target: '_blank',
          rel: 'noopener noreferrer',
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
