/** 发布前仅在 Frontmatter 中插入缺少的 articleId，不重新序列化 YAML 或正文。 */
import { randomUUID } from 'node:crypto';
import { readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';

import { parseFrontmatter } from '@astrojs/markdown-remark';

import { inspectPosts } from '../integrations/check-posts.ts';
import { wordpressArticleId } from '../src/utils/article-id.ts';

function insertId(source: string, id: string, data: Record<string, unknown>) {
  const opening = source.match(/^(?:\uFEFF?|\s*\n)(---|\+\+\+)[ \t]*(\r?\n)/);
  if (!opening) throw new Error('找不到 Frontmatter 起始行。');
  const field = opening[1] === '---' ? 'articleId: ' + id : 'articleId = "' + id + '"';
  const next = opening[0] + field + opening[2] + source.slice(opening[0].length);
  if (!isDeepStrictEqual(parseFrontmatter(next).frontmatter, { ...data, articleId: id })) {
    throw new Error('无法在保留原字段的情况下插入 articleId，请手动填写。');
  }
  return next;
}

function save(file: string, source: string, next: string) {
  const temp = file + '.' + randomUUID() + '.tmp';
  writeFileSync(temp, next, { flag: 'wx', mode: statSync(file).mode });
  try {
    if (readFileSync(file, 'utf8') !== source) throw new Error('文章已被修改，请重试：' + file);
    renameSync(temp, file);
  } catch (error) {
    unlinkSync(temp);
    throw error;
  }
}

export function formatPosts(directory: string) {
  const { missing, seen } = inspectPosts(directory);
  // 先确认整批文章都能无损插入 ID，随后才逐个写入。
  const changes = missing.map(({ file, source, data }) => {
    try {
      // 仅首次显式补写时沿用导入编号。日常检查和构建只认 articleId。
      let id: string;
      if (data.wordpress_id !== undefined) {
        id = wordpressArticleId(data.wordpress_id);
        if (seen.has(id)) throw new Error('articleId ' + id + ' 与 ' + seen.get(id) + ' 重复。');
      } else {
        do { id = 'md/' + randomUUID(); } while (seen.has(id));
      }
      seen.set(id, file);
      return { file, source, next: insertId(source, id, data) };
    } catch (error) {
      throw new Error(file + '：' + (error instanceof Error ? error.message : error), { cause: error });
    }
  });
  for (const { file, source, next } of changes) save(file, source, next);
  return changes.length;
}
