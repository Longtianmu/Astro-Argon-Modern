/** 只读校验所有文章，保留待分配 ID 的原文供显式格式化使用。 */
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { parseFrontmatter } from '@astrojs/markdown-remark';
import type { AstroIntegration } from 'astro';
import { globSync } from 'tinyglobby';

import { articleIdPattern, wordpressArticleId } from '../src/utils/article-id.ts';

export function inspectPosts(directory: string) {
  if (!statSync(directory, { throwIfNoEntry: false })?.isDirectory()) {
    throw new Error('找不到 Markdown 文章目录，请检查 markdown.postsDir：' + directory);
  }
  const files = globSync('**/*.md', { cwd: directory, followSymbolicLinks: false, expandDirectories: false });
  const seen = new Map<string, string>();
  const missing = [];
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
      const id = data.articleId ?? legacy;
      if (id) {
        if (seen.has(id)) throw new Error('articleId ' + id + ' 与 ' + seen.get(id) + ' 重复。');
        seen.set(id, name);
      }
      if (!data.draft && !data.articleId) missing.push({ file, source, data, legacy });
    } catch (error) {
      throw new Error(name + '：' + (error instanceof Error ? error.message : error), { cause: error });
    }
  }
  return { missing, seen };
}

export function checkPosts(directory: string) {
  const { missing } = inspectPosts(directory);
  if (missing.length) {
    throw new Error('以下文章缺少 articleId，请运行 npm run format:posts 并提交改动：\n' +
      missing.map(({ file }) => file).join('\n'));
  }
}

/** astro check 通过 sync 加载集合。检查和构建都只读，开发时允许先写文章再分配 ID。 */
export function postChecks(postsDir: string): AstroIntegration {
  return {
    name: 'argon-check-posts',
    hooks: {
      'astro:config:setup': ({ command, config }) => {
        if (command === 'build' || command === 'sync') checkPosts(fileURLToPath(new URL(postsDir, config.root)));
      },
    },
  };
}
