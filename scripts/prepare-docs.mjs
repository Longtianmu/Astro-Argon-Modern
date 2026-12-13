/** 只在 Pages 的全新检出中准备文档，用同一份 Markdown 演示主题。 */
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import defaults from '../src/config/site.defaults.json' with { type: 'json' };
import { settingsFile } from '../src/config/site-files.ts';

const { SITE_URL, GITHUB_REPOSITORY } = process.env;
if (!SITE_URL || !GITHUB_REPOSITORY) throw new Error('文档构建需要 Pages 站点地址和仓库名称。');
if (existsSync(settingsFile)) throw new Error('文档构建需要干净的检出，保留现有本机配置。');

const title = 'Astro Argon Modern';
const guides = [
  { label: '快速开始', post: 'docs-getting-started-and-config' },
  { label: '外观与阅读', post: 'docs-appearance-and-reading' },
  { label: '内容管理', post: 'docs-content-and-wordpress' },
  { label: '构建与部署', post: 'docs-build-and-deploy' },
  { label: '短代码', post: 'argon-shortcodes-guide' },
];
const postsDir = './content/docs';
mkdirSync(postsDir);
// 内容管理指南另有一条指向时间轴和友链示例的相对链接。
for (const name of [...guides.map(({ post }) => post), 'project-roadmap-and-links']) {
  copyFileSync(`content/posts/${name}.md`, `${postsDir}/${name}.md`);
}

const github = { label: 'GitHub', icon: 'fa fa-github', href: 'https://github.com/' + GITHUB_REPOSITORY, external: true };
const description = 'Astro Argon Modern 博客主题的使用指南与示例';
const settings = {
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
  navbar: { ...defaults.navbar, brandText: title, menus: [guides[0], { label: '文档目录', children: guides }, github] },
  leftbar: { ...defaults.leftbar, menus: [...guides, github] },
  rightbar: { ...defaults.rightbar, showAnnouncement: false },
};
writeFileSync(settingsFile, JSON.stringify(settings, null, 2) + '\n', { flag: 'wx' });
