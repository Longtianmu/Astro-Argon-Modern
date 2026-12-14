/**
 * Argon 代码块 Shiki 转换器，为代码块包裹 macOS 风格顶栏与交互操作按钮。
 */

import type { Element, Root } from 'hast';

import { toText } from 'hast-util-to-text';
import { SKIP, visit } from 'unist-util-visit';
import { t } from '../../utils/i18n.ts';
import { applyImageLoading } from './media.ts';
import { renderSettings } from './render-settings.ts';
import type { highlight } from './highlight.ts';
import { h, textNode } from './hast.ts';

/**
 * 从 `<pre>` 节点或其子 `<code>` 节点提取代码语言标识，默认回退为 `TEXT`。
 */
export function extractCodeLanguage(pre: Element): string {
  const code = pre.children.find((child) => child.type === 'element' && child.tagName === 'code');
  for (const node of [pre, code]) {
    if (node?.type !== 'element') continue;
    const { dataLanguage, dataLang, className } = node.properties;
    const language = dataLanguage || dataLang;
    if (typeof language === 'string' && language.trim()) return language.trim();
    const classes = Array.isArray(className) ? className.join(' ') : String(className ?? '');
    const match = /(?:^|\s)lang(?:uage)?-([^\s]+)/i.exec(classes);
    if (match) return match[1];
  }
  return 'text';
}

function createSvgNode(paths: Element[]): Element {
  return h('svg', {
    xmlns: 'http://www.w3.org/2000/svg',
    viewBox: '0 0 24 24',
    width: '14',
    height: '14',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: '2',
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    ariaHidden: 'true',
  }, paths);
}

function createActionButton(
  action: string,
  title: string,
  svgPaths: Element[],
  extraClass?: string,
): Element {
  const className = extraClass
    ? ['argon-code-btn', extraClass]
    : ['argon-code-btn'];

  return h('button', {
    type: 'button', className, dataCodeAction: action, title, ariaLabel: title,
    ...((action === 'linenos' || action === 'wrap') && { ariaPressed: String(extraClass === 'is-active') }),
  }, [createSvgNode(svgPaths)]);
}

export function wrapCodeblock(preNode: Element, options = renderSettings()): Element {
  const { codeWrap, codeLineNumbers, codeTransparentNumbers } = options;
  const language = extractCodeLanguage(preNode).toUpperCase();
  const langUpper = language === 'PLAINTEXT' ? 'TEXT' : language;

  const title = h('div', { className: ['argon-code-header-left'] }, [
    h('span', { className: ['argon-code-dots'], ariaHidden: 'true' }, [h('i'), h('i'), h('i')]),
    createActionButton('fold', t('折叠或展开代码'), [h('polyline', { points: '6 9 12 15 18 9' })]),
    h('span', { className: ['argon-code-lang'] }, [textNode(langUpper)]),
  ]);
  const actions = h('div', { className: ['argon-code-actions'] }, [
    createActionButton(
      'linenos',
      t('显示或隐藏行号'),
      [
        h('line', { x1: '9', y1: '6', x2: '20', y2: '6' }),
        h('line', { x1: '9', y1: '12', x2: '20', y2: '12' }),
        h('line', { x1: '9', y1: '18', x2: '20', y2: '18' }),
        h('path', { d: 'M4 6h1v2M4 12h1.5L4 14h2M4 18h1.5a1 1 0 0 1 0 2H4' }),
      ],
      codeLineNumbers ? 'is-active' : undefined,
    ),
    createActionButton('wrap', t('切换自动换行'), [
      h('path', { d: 'M3 6h18M3 12h15a3 3 0 1 1 0 6h-4' }),
      h('polyline', { points: '16 16 14 18 16 20' }),
      h('line', { x1: '3', y1: '18', x2: '10', y2: '18' }),
    ], codeWrap === true ? 'is-active' : undefined),
    createActionButton('fullscreen', t('全屏查看代码'), [
      h('polyline', { points: '15 3 21 3 21 9' }),
      h('polyline', { points: '9 21 3 21 3 15' }),
      h('line', { x1: '21', y1: '3', x2: '14', y2: '10' }),
      h('line', { x1: '3', y1: '21', x2: '10', y2: '14' }),
    ]),
    createActionButton('copy', t('复制代码'), [
      h('rect', { x: '9', y: '9', width: '13', height: '13', rx: '2', ry: '2' }),
      h('path', { d: 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1' }),
    ]),
  ]);
  const className = ['argon-codeblock'];
  if (codeWrap === true) className.push('wrap-lines');
  if (!codeLineNumbers) className.push('hide-line-numbers');
  if (!codeTransparentNumbers) className.push('line-number-background');
  return h('figure', { className, dataCodeLang: langUpper, dataWrapMobile: codeWrap === 'mobile' ? '' : undefined }, [
    h('figcaption', { className: ['argon-code-header'], dataPagefindIgnore: '' }, [title, actions]),
    preNode,
  ]);
}

/** 在 Shiki 生成 `<pre class="astro-code">` 后原地包裹顶栏与操作按钮。 */
export function argonCodeblockTransformer(options = renderSettings()) {
  return {
    name: 'argon-codeblock',
    root(tree: Root): void {
      if (!Array.isArray(tree.children)) {
        return;
      }
      for (let index = 0; index < tree.children.length; index += 1) {
        const child = tree.children[index];
        if (child.type === 'element' && child.tagName === 'pre') {
          tree.children[index] = wrapCodeblock(child, options);
        }
      }
    },
  };
}

interface CodeBlockOptions {
  highlightCode?: typeof highlight;
  settings?: ReturnType<typeof renderSettings>;
  marked?: boolean;
}

/** 仅处理语义化代码块、显式语言标记和内容源已识别的代码。 */
export function renderCodeBlock(pre: Element, { highlightCode, settings = renderSettings(), marked }: CodeBlockOptions) {
  const language = extractCodeLanguage(pre).toLowerCase();
  const classes = pre.properties.className ?? [];
  if (classes.includes('no-hljs') || classes.includes('astro-code') ||
    pre.children.some((child) => child.type === 'element' && child.tagName === 'code' &&
      child.properties.className?.includes('no-hljs'))) return pre;
  if (language === 'text' && !marked &&
      !pre.children.some((node) => node.type === 'element' && node.tagName === 'code')) return pre;
  if (!settings.codeStyle && !settings.codeHighlight) return pre;
  const code = toText(pre);
  const highlighted = settings.codeHighlight ? highlightCode?.(code, language) : undefined;
  if (!settings.codeStyle && !highlighted) return pre;
  const block = highlighted ?? h('pre', { tabIndex: 0 }, [
    h('code', {}, code.split('\n').flatMap((line, index, lines) => {
      // 围栏未高亮时 Markdown 会补一个结尾换行。保留原文，但不为它再绘制一行行号。
      if (!line && index > 0 && index === lines.length - 1) return [textNode('\n')];
      const span = h('span', { className: ['line'] }, [textNode(line)]);
      return index === 0 ? [span] : [textNode('\n'), span];
    })),
  ]);
  block.properties.class = 'astro-code';
  block.properties.dataLanguage = language;
  block.properties.id = pre.properties.id;
  return settings.codeStyle ? wrapCodeblock(block, settings) : block;
}

/** 已高亮围栏跳过二次转换，手写 HTML 和关闭高亮的围栏共用此处理。 */
export function rehypeArticleMedia(highlightCode: typeof highlight, settings = renderSettings()) {
  return (tree: Root) => {
    const blocks: Element[] = [];
    visit(tree, 'element', (node) => {
      if (node.properties.className?.includes('argon-codeblock')) return SKIP;
      if (node.tagName === 'pre') {
        blocks.push(node);
        return SKIP;
      }
      if (node.tagName === 'img') applyImageLoading(node.properties, settings.lazyImages);
    });
    for (const pre of blocks) {
      const block = renderCodeBlock(pre, { highlightCode, settings });
      if (block !== pre) Object.assign(pre, block);
    }
  };
}
