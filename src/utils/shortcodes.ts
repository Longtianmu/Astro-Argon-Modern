/** 两种来源共用语法。别名保留原名配对，渲染时使用同一个组件。 */
const aliases = new Map([
  ['fold', 'collapse'], ['spoiler', 'hidden'], // Argon 原版别名
  ['hide', 'hidden'], ['todo', 'checkbox'],   // 本站简写
]);
const single = new Set(['br', 'hr', 'post_time', 'post_modified_time', 'github', 'video', 'audio', 'friend', 'hide_reading_time']);
export const crossParagraphTags = new Set([
  'collapse', 'alert', 'admonition', 'warning', 'timeline', 'sfriendlinks', 'friendlinks',
  'hidden', 'noshortcode', 'progressbar', 'tabs', 'tab',
]);
const tags = new Set([
  ...single, ...crossParagraphTags, 'label', 'checkbox', 'ref', 'timeline_item',
]);

export interface Marker {
  type: 'marker';
  tag: string;
  canonical: string;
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
    const canonical = aliases.get(tag) ?? tag;
    if (!tags.has(canonical)) continue;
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
      canonical,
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
