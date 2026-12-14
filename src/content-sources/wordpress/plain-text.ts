/** 标题、作者与词条只需提取文本和还原 HTML 实体。 */
import { fromHtml } from 'hast-util-from-html';
import { toText } from 'hast-util-to-text';

export function plainText(html: string): string {
  const text = /[<&]/.test(html) ? toText(fromHtml(html, { fragment: true })) : html;
  return text.replace(/\s+/g, ' ').trim();
}
