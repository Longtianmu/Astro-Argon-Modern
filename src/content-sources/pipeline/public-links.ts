/** Markdown 正文与站长填写的 HTML 共用公开地址转换，不改写脚本、代码示例或 Astro 图片占位符。 */
import { fromHtml } from 'hast-util-from-html';
import { visit } from 'unist-util-visit';
import { routeHref, withBase, withBaseSrcset } from '../../utils/url.ts';

const attributes = ['href', 'src', 'poster', 'action', 'srcSet', 'dataFullUrl', 'dataSrc', 'dataSrcset'];

export function publicHtml(html: string, markdownLink?: (path: string) => string | undefined) {
  if (!html || (!markdownLink && routeHref('/') === '/')) return html;
  const tree = fromHtml(html, { fragment: true, verbose: true });
  const edits: { start: number; end: number; text: string }[] = [];
  visit(tree, 'element', (node) => {
    const positions = node.data?.position?.properties;
    if (!positions) return;
    for (const key of attributes) {
      const value = node.properties[key];
      const position = positions[key];
      if (!position || typeof value !== 'string') continue;
      const resolved = key === 'href' && node.tagName === 'a' ? markdownLink?.(value) : undefined;
      const url = resolved ?? (key === 'srcSet' || key === 'dataSrcset' ? withBaseSrcset(value) : withBase(value));
      if (!url || url === value) continue;
      const start = position.start.offset!;
      const end = position.end.offset!;
      const name = html.slice(start, end).split('=', 1)[0];
      const escaped = url.replaceAll('&', '&amp;').replaceAll('"', '&quot;');
      edits.push({ start, end, text: name + '="' + escaped + '"' });
    }
  });
  // 属性顺序由作者决定。从末尾开始替换，避免改变前面的源位置。
  for (const { start, end, text } of edits.sort((a, b) => b.start - a.start)) {
    html = html.slice(0, start) + text + html.slice(end);
  }
  return html;
}
