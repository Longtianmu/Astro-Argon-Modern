/** 仅处理短代码文本语法，供 Markdown、WordPress 和纯文本索引共用。 */
const single = new Set(['br', 'hr', 'post_time', 'post_modified_time', 'github', 'video', 'audio']);
export const crossParagraphTags = new Set([
  'collapse', 'fold', 'alert', 'admonition', 'warning', 'timeline', 'sfriendlinks', 'friendlinks',
  'hidden', 'hide', 'spoiler', 'noshortcode', 'progressbar',
]);
const tags = new Set([
  ...single, ...crossParagraphTags, 'label', 'checkbox', 'todo', 'ref', 'timeline_item',
]);

export interface Marker {
  type: 'marker';
  tag: string;
  kind: 'open' | 'close' | 'single';
  raw: string;
  attributes: string;
  start: number;
  end: number;
}

/** 只在属性赋值后进入引号，兼容 WordPress 排版产生的弯引号和双撇号。 */
function closingBracket(input: string, start: number): number {
  let quote = '';
  let afterEquals = false;
  for (let i = start; i < input.length; i++) {
    const char = input[i];
    if (quote) {
      if (char === '\\') i++;
      else if (quote.includes(char)) quote = '';
      continue;
    }
    if (char === ']') return i;
    if (char === '[') return -1;
    if (/\s/.test(char)) continue;
    if (afterEquals) {
      if ('"“”″'.includes(char)) quote = '"“”″';
      if ("'‘’′".includes(char)) quote = "'‘’′";
    }
    afterEquals = char === '=';
  }
  return -1;
}

export function* scanShortcodes(input: string): Generator<Marker> {
  const name = /(?<!\[)\[(\/?)([a-z_]+)(?=[\s/\]])/gi;
  let match: RegExpExecArray | null;
  while ((match = name.exec(input))) {
    const tag = match[2].toLowerCase();
    if (!tags.has(tag)) continue;
    const bracket = closingBracket(input, name.lastIndex);
    if (bracket < 0) continue;
    const attributes = input.slice(name.lastIndex, bracket).trim();
    if (match[1] && (attributes || single.has(tag))) continue;

    let end = bracket + 1;
    if (single.has(tag)) {
      const close = /^\s*\[\/([a-z_]+)\]/i.exec(input.slice(end));
      if (close?.[1].toLowerCase() === tag) end += close[0].length;
    }
    yield {
      type: 'marker',
      tag,
      kind: match[1] ? 'close' : single.has(tag) ? 'single' : 'open',
      attributes: single.has(tag) ? attributes.replace(/\/$/, '') : attributes,
      raw: input.slice(match.index, end),
      start: match.index,
      end,
    };
    name.lastIndex = end;
  }
}

/** 只配对同层且按顺序闭合的标签。未配对的标记由调用方当作普通文本保留。 */
export function matchPairs(markers: Marker[]): Map<Marker, Marker> {
  const stack: Marker[] = [];
  const pairs = new Map<Marker, Marker>();
  for (const token of markers) {
    const open = stack.at(-1);
    if (open?.tag === 'noshortcode' && token.tag !== 'noshortcode') continue;
    if (token.kind === 'open') stack.push(token);
    if (token.kind === 'close' && open?.tag === token.tag) {
      stack.pop();
      pairs.set(open, token);
    }
  }
  return pairs;
}

/** 纯文本回退保留容器内容及脚注，原文块跳过内部标记。 */
export function stripShortcodes(input: string): string {
  const markers = Array.from(scanShortcodes(input));
  const pairs = matchPairs(markers);
  const closes = new Set(pairs.values());
  let cursor = 0;
  let output = '';
  for (const marker of markers) {
    if (marker.start < cursor) continue;
    const close = pairs.get(marker);
    if (marker.kind !== 'single' && !close && !closes.has(marker)) continue;
    output += input.slice(cursor, marker.start) + ' ';
    cursor = marker.end;
    if (close && marker.tag === 'noshortcode') {
      output += input.slice(marker.end, close.start);
      cursor = close.end;
    }
  }
  return output + input.slice(cursor);
}
