/** 发布前仅在 Frontmatter 中插入缺少的 articleId，不重新序列化 YAML 或正文。 */
import { randomUUID } from 'node:crypto';
import { readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';

import { parseFrontmatter } from '@astrojs/markdown-remark';
import { globSync } from 'tinyglobby';

import { articleIdPattern, wordpressArticleId } from '../src/content-sources/article-id.ts';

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

export function formatPosts(directory: string, checkOnly = false) {
  if (!statSync(directory, { throwIfNoEntry: false })?.isDirectory()) {
    throw new Error('找不到 Markdown 文章目录，请检查 markdown.postsDir：' + directory);
  }
  const files = globSync('**/*.md', { cwd: directory, followSymbolicLinks: false, expandDirectories: false });
  const seen = new Map<string, string>();
  const changes = [];
  for (const name of files.sort()) {
    const file = join(directory, name);
    try {
      const source = readFileSync(file, 'utf8');
      const { frontmatter: data, rawFrontmatter } = parseFrontmatter(source);
      if (!rawFrontmatter || typeof data.title !== 'string') throw new Error('缺少文章 Frontmatter 或 title。');
      if (data.draft !== undefined && typeof data.draft !== 'boolean') throw new Error('draft 必须为布尔值。');
      const legacy = data.wordpress_id === undefined ? undefined : wordpressArticleId(data.wordpress_id);
      if (data.articleId !== undefined) {
        if (typeof data.articleId !== 'string' || !articleIdPattern.test(data.articleId)) {
          throw new Error('articleId 格式错误，请使用 md/小写标识 或 wp/数字。');
        }
        if (legacy && legacy !== data.articleId) throw new Error('articleId 与 wordpress_id 冲突。');
      }
      const id = data.articleId ?? legacy ?? (data.draft ? undefined : 'md/' + randomUUID());
      if (!id) continue;
      if (seen.has(id)) throw new Error('articleId ' + id + ' 与 ' + seen.get(id) + ' 重复。');
      seen.set(id, name);
      if (!data.draft && !data.articleId) changes.push({ file, source, next: insertId(source, id, data) });
    } catch (error) {
      throw new Error(name + '：' + (error instanceof Error ? error.message : error), { cause: error });
    }
  }

  // 所有文章通过校验后再写回；CI 环境的工作区会被丢弃，因此禁止在 CI 中自动生成。
  if (checkOnly && changes.length) {
    throw new Error('以下文章缺少 articleId，请在本地运行 npm run format:posts 并提交改动：\n' +
      changes.map(({ file }) => file).join('\n'));
  }
  for (const { file, source, next } of changes) save(file, source, next);
  return changes.length;
}
