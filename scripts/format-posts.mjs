/** 为缺失永久 articleId 的已发布 Markdown 文章批量补写 ID（传 --check 仅校验）。 */
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { checkPosts } from '../integrations/check-posts.ts';
import { formatPosts } from '../integrations/format-posts.ts';
import siteConfig from '../src/config/index.ts';

const { values: { check } } = parseArgs({ options: { check: { type: 'boolean' } } });
const directory = fileURLToPath(new URL(siteConfig.markdown.postsDir, new URL('../', import.meta.url)));
if (check) {
  checkPosts(directory);
  console.log('文章永久 ID 校验通过。');
} else {
  console.log('已为 ' + formatPosts(directory) + ' 篇文章写入 articleId。');
}
