/**
 * Argon 代码块 Rehype 插件，为 Shiki 渲染的代码块包裹 macOS 风格顶栏与交互操作按钮。
 */

interface HastNode {
  type: string;
  tagName?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
  value?: string;
}

/**
 * 判断节点是否为包含指定 CSS 类名的 HTML 元素。
 */
function hasClass(node: HastNode, targetClass: string): boolean {
  if (node.type !== 'element' || !node.properties) {
    return false;
  }
  const className = node.properties.className;
  if (Array.isArray(className)) {
    return className.includes(targetClass);
  }
  if (typeof className === 'string') {
    return className.split(/\s+/).includes(targetClass);
  }
  return false;
}

/**
 * 从 `<pre>` 节点或其子 `<code>` 节点提取代码语言标识，默认回退为 `TEXT`。
 */
function extractCodeLanguage(preNode: HastNode): string {
  const dataLang = preNode.properties?.dataLanguage;
  if (typeof dataLang === 'string' && dataLang.trim().length > 0) {
    return dataLang.trim();
  }

  const codeChild = preNode.children?.find(
    (child) => child.type === 'element' && child.tagName === 'code',
  );
  const codeClasses = codeChild?.properties?.className;
  const classList = Array.isArray(codeClasses)
    ? codeClasses
    : typeof codeClasses === 'string'
      ? codeClasses.split(/\s+/)
      : [];

  const langClass = classList.find(
    (item): item is string => typeof item === 'string' && item.startsWith('language-'),
  );
  if (langClass) {
    const parsed = langClass.slice('language-'.length).trim();
    if (parsed.length > 0) {
      return parsed;
    }
  }

  return 'TEXT';
}

/**
 * 构造内联 SVG 图标 HAST 节点。
 */
function createSvgNode(paths: HastNode[]): HastNode {
  return {
    type: 'element',
    tagName: 'svg',
    properties: {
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
    },
    children: paths,
  };
}

/**
 * 构造代码块操作按钮 HAST 节点。
 */
function createActionButton(
  action: string,
  title: string,
  svgPaths: HastNode[],
  extraClass?: string,
): HastNode {
  const className = extraClass
    ? ['argon-code-btn', extraClass]
    : ['argon-code-btn'];

  return {
    type: 'element',
    tagName: 'button',
    properties: {
      type: 'button',
      className,
      dataCodeAction: action,
      title,
      ariaLabel: title,
    },
    children: [createSvgNode(svgPaths)],
  };
}

/**
 * 为单个 `<pre class="astro-code">` 节点创建 `<figure class="argon-codeblock">` 包裹结构。
 */
function wrapCodeblock(preNode: HastNode, explicitLang?: string): HastNode {
  const langUpper = (explicitLang?.trim() || extractCodeLanguage(preNode)).toUpperCase();

  const headerNode: HastNode = {
    type: 'element',
    tagName: 'figcaption',
    properties: {
      className: ['argon-code-header'],
    },
    children: [
      {
        type: 'element',
        tagName: 'div',
        properties: {
          className: ['argon-code-header-left'],
        },
        children: [
          {
            type: 'element',
            tagName: 'span',
            properties: {
              className: ['argon-code-dots'],
              ariaHidden: 'true',
            },
            children: [
              { type: 'element', tagName: 'i', properties: {}, children: [] },
              { type: 'element', tagName: 'i', properties: {}, children: [] },
              { type: 'element', tagName: 'i', properties: {}, children: [] },
            ],
          },
          createActionButton('fold', '折叠或展开代码', [
            {
              type: 'element',
              tagName: 'polyline',
              properties: { points: '6 9 12 15 18 9' },
              children: [],
            },
          ]),
          {
            type: 'element',
            tagName: 'span',
            properties: {
              className: ['argon-code-lang'],
            },
            children: [{ type: 'text', value: langUpper }],
          },
        ],
      },
      {
        type: 'element',
        tagName: 'div',
        properties: {
          className: ['argon-code-actions'],
        },
        children: [
          createActionButton(
            'linenos',
            '显示或隐藏行号',
            [
              { type: 'element', tagName: 'line', properties: { x1: '9', y1: '6', x2: '20', y2: '6' }, children: [] },
              { type: 'element', tagName: 'line', properties: { x1: '9', y1: '12', x2: '20', y2: '12' }, children: [] },
              { type: 'element', tagName: 'line', properties: { x1: '9', y1: '18', x2: '20', y2: '18' }, children: [] },
              { type: 'element', tagName: 'path', properties: { d: 'M4 6h1v2M4 12h1.5L4 14h2M4 18h1.5a1 1 0 0 1 0 2H4' }, children: [] },
            ],
            'is-active',
          ),
          createActionButton('wrap', '切换自动换行', [
            { type: 'element', tagName: 'path', properties: { d: 'M3 6h18M3 12h15a3 3 0 1 1 0 6h-4' }, children: [] },
            { type: 'element', tagName: 'polyline', properties: { points: '16 16 14 18 16 20' }, children: [] },
            { type: 'element', tagName: 'line', properties: { x1: '3', y1: '18', x2: '10', y2: '18' }, children: [] },
          ]),
          createActionButton('fullscreen', '全屏查看代码', [
            { type: 'element', tagName: 'polyline', properties: { points: '15 3 21 3 21 9' }, children: [] },
            { type: 'element', tagName: 'polyline', properties: { points: '9 21 3 21 3 15' }, children: [] },
            { type: 'element', tagName: 'line', properties: { x1: '21', y1: '3', x2: '14', y2: '10' }, children: [] },
            { type: 'element', tagName: 'line', properties: { x1: '3', y1: '21', x2: '10', y2: '14' }, children: [] },
          ]),
          createActionButton('copy', '复制代码', [
            {
              type: 'element',
              tagName: 'rect',
              properties: { x: '9', y: '9', width: '13', height: '13', rx: '2', ry: '2' },
              children: [],
            },
            {
              type: 'element',
              tagName: 'path',
              properties: { d: 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1' },
              children: [],
            },
          ]),
        ],
      },
    ],
  };

  return {
    type: 'element',
    tagName: 'figure',
    properties: {
      className: ['argon-codeblock'],
      dataCodeLang: langUpper,
    },
    children: [headerNode, preNode],
  };
}

/**
 * 递归遍历 HAST 节点树并包裹尚未处理的 `astro-code` 代码块。
 */
function transformChildren(parent: HastNode): void {
  if (!Array.isArray(parent.children)) {
    return;
  }

  for (let index = 0; index < parent.children.length; index += 1) {
    const child = parent.children[index];
    if (child.type !== 'element') {
      continue;
    }

    // 已包裹的 argon-codeblock 容器跳过重复处理
    if (child.tagName === 'figure' && hasClass(child, 'argon-codeblock')) {
      continue;
    }

    if (child.tagName === 'pre' && hasClass(child, 'astro-code')) {
      parent.children[index] = wrapCodeblock(child);
      continue;
    }

    transformChildren(child);
  }
}

/**
 * 创建 Argon 代码块装饰 Rehype 插件。
 */
export function rehypeArgonCodeblock() {
  return (tree: HastNode): void => {
    transformChildren(tree);
  };
}

/**
 * 创建 Argon 代码块装饰 Shiki Transformer，在 Shiki 生成 `<pre class="astro-code">` 后包裹顶栏与操作按钮。
 */
export function argonCodeblockTransformer() {
  return {
    name: 'argon-codeblock',
    root(
      this: { options?: { lang?: string } },
      tree: HastNode,
    ): HastNode | void {
      if (!Array.isArray(tree.children)) {
        return;
      }
      const lang = this.options?.lang;
      for (let index = 0; index < tree.children.length; index += 1) {
        const child = tree.children[index];
        if (child.type === 'element' && child.tagName === 'pre') {
          tree.children[index] = wrapCodeblock(child, lang);
        }
      }
      return tree;
    },
  };
}
