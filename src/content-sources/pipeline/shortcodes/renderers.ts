/** Markdown 与 WordPress 共用的短代码渲染器。 */
import type { Element, ElementContent, Properties } from 'hast';
import { fromHtml } from 'hast-util-from-html';

import { t } from '../../../utils/i18n.ts';
import { renderSettings } from '../render-settings.ts';
import { resolveIconSvg } from '../../../icons/index.ts';
import { formatPhpDate } from '../../../utils/date.ts';
import { h, isBlock, textNode } from '../hast.ts';
import {
  normalizeShortcodeColor,
  parseBooleanAttr,
  shortcodeUrl,
  type ShortcodeColor,
} from './attributes.ts';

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

// 仅缓存本地图标库的解析结果。限制 Worker 常驻数量，含 ID 的图形按次生成。
const iconTemplates = new Map<string, Element>();
const maxIconTemplates = 64;

export function createIconNode(rawName?: string): Element | null {
  const icon = rawName && resolveIconSvg(rawName);
  if (!icon) return null;
  const svg = `<svg viewBox="${icon.viewBox}" fill="currentColor" aria-hidden="true">${icon.body}</svg>`;
  const template = iconTemplates.get(svg);
  if (template) return structuredClone(template);
  const [node] = fromHtml(svg, { fragment: true }).children;
  if (node.type !== 'element') return null;
  if (/\bid\s*=/i.test(icon.body)) return node;
  if (iconTemplates.size >= maxIconTemplates) iconTemplates.delete(iconTemplates.keys().next().value!);
  iconTemplates.set(svg, node);
  // 后续插件可以修改属性和子树，调用者不能拿到模板本身。
  return structuredClone(node);
}

function resolveCollapseMeta(attrs: Record<string, string>): {
  color: ShortcodeColor | 'grey' | 'none';
  isOpen: boolean;
  title: string;
  headerChildren: ElementContent[];
} {
  const value = attrs.color?.toLowerCase();
  const color = value === 'grey' || value === 'none' ? value : normalizeShortcodeColor(value);
  const isOpen =
    attrs.open !== undefined
      ? parseBooleanAttr(attrs.open, false)
      : attrs.collapsed !== undefined
        ? !parseBooleanAttr(attrs.collapsed, true)
        : false;
  const title = attrs.title || t('点击展开');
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
  const className = ['argon-collapse', `argon-sc-${color}`];
  if (parseBooleanAttr(attrs.showleftborder)) className.push('argon-collapse-bordered');

  return h(
    'argon-collapse',
    {
      className,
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

/** 使用 Argon 原有的边框和标题配色，保留短代码的颜色别名。 */
const admonitionColors: Record<ShortcodeColor, string> = {
  indigo: 'primary', green: 'success', red: 'danger', blue: 'info', orange: 'warning', black: 'default',
};

export function renderAdmonitionHast(
  attrs: Record<string, string>,
  innerChildren: ElementContent[],
): Element {
  const value = (attrs.color ?? attrs.type)?.toLowerCase();
  const color = value === 'grey' || value === 'default' ? value : admonitionColors[normalizeShortcodeColor(value)];
  const icon = createIconNode(attrs.icon);
  const children: ElementContent[] = [];
  if (attrs.title || icon) {
    const title: ElementContent[] = [];
    if (icon) title.push(h('i', {}, [icon]));
    if (attrs.title) title.push(textNode(attrs.title));
    children.push(h('div', { className: ['admonition-title'] }, title));
  }
  children.push(h('div', { className: ['admonition-body'] }, innerChildren));
  return h('div', {
    className: ['admonition', `admonition-${color}`, 'argon-admonition'],
    role: 'note',
  }, children);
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
  const title = attrs.title ?? (isWarning ? t('警告') : '');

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
  content: ElementContent[],
): Element {
  const color = normalizeShortcodeColor(attrs.color, 'indigo');
  const rawValue = Number.parseFloat(attrs.progress ?? attrs.value ?? '100');
  const val = Number.isFinite(rawValue)
    ? Math.max(0, Math.min(100, rawValue))
    : 0;
  const shape = (attrs.shape || '').trim().toLowerCase();
  const className = ['argon-progressbar', `argon-sc-${color}`];
  if (shape === 'round' || shape === 'pill') {
    className.push('argon-progressbar-pill');
  }

  const hasLabel = content.some((part) => part.type !== 'text' || part.value.trim());
  const label = !attrs.text && hasLabel ? content : [textNode(attrs.text || t('进度'))];
  const customColor = /^#[\da-f]{6}$/i.test(attrs.color ?? '') ? attrs.color : undefined;

  return h(
    'div',
    {
      className,
      role: 'progressbar',
      ...(customColor && { style: `--sc-color: ${customColor}` }),
      ariaValueNow: String(val),
      ariaValueMin: '0',
      ariaValueMax: '100',
    },
    [
      h('div', { className: ['argon-progressbar-meta'] }, [
        h('span', { className: ['argon-progressbar-text'] }, label),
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

/** 服务端先输出可顺序阅读的分节，脚本加载后才切换为互斥的选项卡。 */
export function renderTabHast(title: ElementContent[], body: ElementContent[], active: boolean): Element {
  const className = active ? ['argon-tab', 'argon-tab-selected'] : ['argon-tab'];
  return h('div', { className }, [
    h('div', { className: ['argon-tab-title'] }, title),
    ...body,
  ]);
}

export function renderTimelineItem(children: ElementContent[]): Element {
  return h('div', { className: ['argon-timeline-item'] }, [
    h('div', { className: ['argon-timeline-dot'], ariaHidden: 'true' }),
    ...children,
  ]);
}

function timelineLines(value: string, delimiter: string): ElementContent[] {
  return value.split(delimiter).flatMap((part, index) => index ? [h('br'), textNode(part)] : [textNode(part)]);
}

export function renderTimelineHast(entries: TimelineEntry[]): Element {
  const items = entries.map((entry) =>
    renderTimelineItem([
      h('div', { className: ['argon-timeline-time'] }, timelineLines(entry.time, '/')),
      h('div', { className: ['argon-timeline-card'] }, [
        h('div', { className: ['argon-timeline-title'] }, [textNode(entry.title)]),
        h('div', { className: ['argon-timeline-content'] }, timelineLines(entry.content, '\n')),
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
  const tip = attrs.tip || t('点击显示或隐藏内容');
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

  // 与 Argon PHP 和 Gutenberg 区块共用卡片样式与交互，由浏览器在加载后获取仓库信息。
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
    const backLinks: ElementContent[] = ref.occurrences > 1 ? [textNode('^')] : [];
    for (let occ = 1; occ <= ref.occurrences; occ += 1) {
      const label = occ <= 26 ? String.fromCharCode(96 + occ) : String(occ);
      backLinks.push(
        h(
          'a',
          {
            className: ['argon-ref-back'],
            href: `#argon-ref-src-${ref.index}-${occ}`,
            ariaLabel:
              ref.occurrences > 1
                ? t('返回正文第 {number} 处引用', { number: occ })
                : t('返回正文引用'),
          },
          [textNode(ref.occurrences > 1 ? label : '^')],
        ),
      );
    }

    return h(
      'li',
      { className: ['argon-reference-item'], id: `argon-ref-${ref.index}` },
      [
        h('span', { className: ['argon-reference-links'], dataPagefindIgnore: '' }, backLinks),
        h(ref.note.some(isBlock) ? 'div' : 'span', { className: ['argon-reference-text'] }, ref.note),
      ],
    );
  });

  const { referenceTitle } = renderSettings();
  return h(
    'section',
    {
      className: ['argon-references'],
      ariaLabel: referenceTitle || t('参考文献'),
    },
    [
      h('div', { className: ['argon-references-title'], role: 'heading', ariaLevel: 3, dataPagefindIgnore: '' }, [textNode(referenceTitle || t('参考'))]),
      h('ol', { className: ['argon-references-list'] }, items),
    ],
  );
}
