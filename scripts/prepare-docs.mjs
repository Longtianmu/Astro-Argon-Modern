/** 只在 Pages 的全新检出中准备文档，用同一份 Markdown 演示主题。 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { parseFrontmatter } from '@astrojs/markdown-remark';

import { siteConfigSchema } from '../src/config/schema.ts';
import defaults from '../src/config/site.defaults.json' with { type: 'json' };
import { projectRoot, settingsFile } from '../src/config/site-files.ts';
import { articleIdPattern } from '../src/utils/article-id.ts';

const title = 'Astro Argon Modern';
const description = 'Astro Argon Modern 博客主题的使用指南与示例';
const guides = [
  { label: '快速开始', file: 'docs-getting-started-and-config.md' },
  { label: '外观与阅读', file: 'docs-appearance-and-reading.md' },
  { label: '内容管理', file: 'docs-content-and-wordpress.md' },
  { label: '构建与部署', file: 'docs-build-and-deploy.md' },
  { label: '短代码', file: 'argon-shortcodes-guide.md' },
];
const postsDir = './content/docs';

export function prepareDocs(root, output, { SITE_URL, GITHUB_REPOSITORY }) {
  if (!SITE_URL || !GITHUB_REPOSITORY) throw new Error('文档构建需要 Pages 站点地址和仓库名称。');
  if (existsSync(output)) throw new Error('文档构建需要干净的检出，保留现有本机配置。');

  // 文件名只负责选择文档。菜单与将要写入的 Markdown 从同一份原文取得永久 ID。
  const sources = new Map();
  const menus = guides.map(({ label, file }) => {
    const source = readFileSync(join(root, 'content/posts', file), 'utf8');
    const { frontmatter: { articleId, draft } } = parseFrontmatter(source);
    if (draft !== undefined && draft !== false) throw new Error(file + ' 必须是公开文档。');
    if (typeof articleId !== 'string' || !articleIdPattern.test(articleId)) throw new Error(file + ' 缺少有效的 articleId。');
    if (sources.has(articleId)) throw new Error(file + ' 的 articleId 重复：' + articleId);
    sources.set(articleId, { file, source });
    return { label, post: articleId };
  });

  const github = { label: 'GitHub', icon: 'fa fa-github', href: 'https://github.com/' + GITHUB_REPOSITORY, external: true };
  const settings = siteConfigSchema.parse({
    ...defaults,
    site: {
      ...defaults.site, url: SITE_URL, title, subtitle: '使用文档', description,
      author: { ...defaults.site.author, name: GITHUB_REPOSITORY.split('/')[0], bio: description },
    },
    markdown: { postsDir, pagesDir: './content/docs-pages' },
    theme: { ...defaults.theme, defaultColorMode: 'system' },
    layout: { ...defaults.layout, postListColumns: 'masonry', showBannerWave: true },
    posts: {
      ...defaults.posts,
      codeThemeMode: 'dark',
      codePalettes: {
        ...defaults.posts.codePalettes,
        dark: { ...defaults.posts.codePalettes.dark, theme: 'darcula' },
      },
    },
    banner: { ...defaults.banner, title, subtitles: ['使用文档与主题演示'] },
    navbar: { ...defaults.navbar, brandText: title, menus: [menus[0], { label: '文档目录', children: menus }, github] },
    leftbar: { ...defaults.leftbar, menus: [...menus, github] },
    rightbar: { ...defaults.rightbar, showAnnouncement: false },
  });

  const directory = join(root, postsDir);
  mkdirSync(directory);
  for (const { file, source } of sources.values()) writeFileSync(join(directory, file), source, { flag: 'wx' });
  writeFileSync(output, JSON.stringify(settings, null, 2) + '\n', { flag: 'wx' });
}

if (import.meta.main) prepareDocs(projectRoot, settingsFile, process.env);
