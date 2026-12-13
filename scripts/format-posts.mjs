import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { formatPosts } from '../integrations/format-posts.ts';
import siteConfig from '../src/config/index.ts';

const { values: { check } } = parseArgs({ options: { check: { type: 'boolean' } } });
const directory = fileURLToPath(new URL(siteConfig.markdown.postsDir, new URL('../', import.meta.url)));
const count = formatPosts(directory, check);
console.log(check ? '文章永久 ID 校验通过。' : '已为 ' + count + ' 篇文章写入 articleId。');
