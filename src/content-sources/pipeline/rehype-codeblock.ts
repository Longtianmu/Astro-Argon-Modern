/**
 * Argon 代码块 Shiki 转换器，为代码块包裹 macOS 风格顶栏与交互操作按钮。
 */

import type { Element, Root } from 'hast';

import { h, textNode } from './hast.ts';

export const codeThemes = { light: 'github-light', dark: 'github-dark' } as const;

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

/**
 * 构造内联 SVG 图标 HAST 节点。
 */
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

/**
 * 构造代码块操作按钮 HAST 节点。
 */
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
  }, [createSvgNode(svgPaths)]);
}

/**
 * 为单个 `<pre class="astro-code">` 节点创建 `<figure class="argon-codeblock">` 包裹结构。
 */
export function wrapCodeblock(preNode: Element): Element {
  const langUpper = extractCodeLanguage(preNode).toUpperCase();

  const title = h('div', { className: ['argon-code-header-left'] }, [
    h('span', { className: ['argon-code-dots'], ariaHidden: 'true' }, [h('i'), h('i'), h('i')]),
    createActionButton('fold', '折叠或展开代码', [h('polyline', { points: '6 9 12 15 18 9' })]),
    h('span', { className: ['argon-code-lang'] }, [textNode(langUpper)]),
  ]);
  const actions = h('div', { className: ['argon-code-actions'] }, [
    createActionButton(
      'linenos',
      '显示或隐藏行号',
      [
        h('line', { x1: '9', y1: '6', x2: '20', y2: '6' }),
        h('line', { x1: '9', y1: '12', x2: '20', y2: '12' }),
        h('line', { x1: '9', y1: '18', x2: '20', y2: '18' }),
        h('path', { d: 'M4 6h1v2M4 12h1.5L4 14h2M4 18h1.5a1 1 0 0 1 0 2H4' }),
      ],
      'is-active',
    ),
    createActionButton('wrap', '切换自动换行', [
      h('path', { d: 'M3 6h18M3 12h15a3 3 0 1 1 0 6h-4' }),
      h('polyline', { points: '16 16 14 18 16 20' }),
      h('line', { x1: '3', y1: '18', x2: '10', y2: '18' }),
    ]),
    createActionButton('fullscreen', '全屏查看代码', [
      h('polyline', { points: '15 3 21 3 21 9' }),
      h('polyline', { points: '9 21 3 21 3 15' }),
      h('line', { x1: '21', y1: '3', x2: '14', y2: '10' }),
      h('line', { x1: '3', y1: '21', x2: '10', y2: '14' }),
    ]),
    createActionButton('copy', '复制代码', [
      h('rect', { x: '9', y: '9', width: '13', height: '13', rx: '2', ry: '2' }),
      h('path', { d: 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1' }),
    ]),
  ]);
  return h('figure', { className: ['argon-codeblock'], dataCodeLang: langUpper }, [
    h('figcaption', { className: ['argon-code-header'], dataPagefindIgnore: '' }, [title, actions]),
    preNode,
  ]);
}

/**
 * 创建 Argon 代码块装饰 Shiki Transformer，在 Shiki 生成 `<pre class="astro-code">` 后原地包裹顶栏与操作按钮。
 */
export function argonCodeblockTransformer() {
  return {
    name: 'argon-codeblock',
    root(tree: Root): void {
      if (!Array.isArray(tree.children)) {
        return;
      }
      for (let index = 0; index < tree.children.length; index += 1) {
        const child = tree.children[index];
        if (child.type === 'element' && child.tagName === 'pre') {
          tree.children[index] = wrapCodeblock(child);
        }
      }
    },
  };
}
