import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';

import { parseFrontmatter } from '@astrojs/markdown-remark';
import { runnerImport } from 'vite';

import { postChecks } from '../integrations/check-posts.ts';
import { siteConfigSchema } from '../src/config/schema.ts';
import { checkPosts } from '../src/node/check-posts.ts';
import { formatPosts } from '../scripts/format-posts.ts';
import { prepareDocs } from '../scripts/prepare-docs.mjs';
import { testAliases } from './fixtures/config.mjs';

function posts(t) {
  const dir = mkdtempSync(join(tmpdir(), 'argon-posts-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

const markdown = (fields) => '---\ntitle: 文章\npublishedAt: 2026-01-01\n' + fields + '\n---\n正文';
const read = (file) => readFileSync(file, 'utf8');
const id = (file) => parseFrontmatter(read(file)).frontmatter.articleId;

function docsFixture(t) {
  const root = posts(t);
  const source = join(root, 'content/posts');
  const output = join(root, 'site.settings.json');
  const env = { SITE_URL: 'https://example.invalid/docs', GITHUB_REPOSITORY: 'example/demo' };
  const files = [
    'docs-getting-started-and-config.md', 'docs-appearance-and-reading.md', 'docs-content-and-wordpress.md',
    'docs-build-and-deploy.md', 'argon-shortcodes-guide.md',
  ];
  mkdirSync(source, { recursive: true });
  for (const file of files) copyFileSync(new URL('../content/posts/' + file, import.meta.url), join(source, file));
  return { root, source, output, env, files };
}

test('文档站从选中的原文读取永久 ID，快速开始、目录和侧栏都指向实际复制的文章', (t) => {
  const { root, source, output, env, files } = docsFixture(t);
  const first = join(source, files[0]);
  writeFileSync(first, read(first).replace(id(first), 'md/new-first'));
  prepareDocs(root, output, env);
  const config = siteConfigSchema.parse(JSON.parse(read(output)));
  const directory = join(root, config.markdown.postsDir);
  checkPosts(directory);
  const ids = files.map((file) => {
    assert.equal(read(join(directory, file)), read(join(source, file)));
    return id(join(directory, file));
  });
  assert.equal(config.navbar.menus[0].post, 'md/new-first');
  assert.deepEqual(config.navbar.menus[1].children.map((item) => item.post), ids);
  assert.deepEqual(config.leftbar.menus.slice(0, -1).map((item) => item.post), ids);
});

test('文档站拒绝失效目标和错误配置，校验前不复制文章、不覆盖本机设置', (t) => {
  const { root, source, output, env, files } = docsFixture(t);
  const first = join(source, files[0]);
  const original = read(first);
  for (const [fields, expected] of [
    ['', /articleId/], ['articleId: bad', /articleId/],
    ['articleId: ' + id(join(source, files[1])), /重复/],
    ['articleId: md/private\ndraft: true', /公开文档/],
  ]) {
    writeFileSync(first, markdown(fields));
    assert.throws(() => prepareDocs(root, output, env), expected);
  }
  writeFileSync(first, original);
  assert.throws(() => prepareDocs(root, output, { ...env, SITE_URL: 'not-a-url' }), /url/);
  assert.equal(existsSync(output), false);
  writeFileSync(output, 'personal');
  assert.throws(() => prepareDocs(root, output, env), /保留现有本机配置/);
  assert.equal(read(output), 'personal');
  assert.equal(existsSync(join(root, 'content/docs')), false);
});

test('Astro 同步和构建均只读，缺少 ID 立即中止，开发预览保持原文', (t) => {
  const root = posts(t);
  const dir = join(root, 'articles');
  mkdirSync(dir);
  const file = join(dir, 'pending.md');
  const source = markdown('draft: false');
  writeFileSync(file, source);
  const hook = postChecks('./articles').hooks['astro:config:setup'];
  const config = { root: pathToFileURL(root + sep) };
  hook({ command: 'dev', config });
  for (const command of ['sync', 'build']) {
    assert.throws(() => hook({ command, config }), /缺少 articleId[\s\S]*pending\.md/);
    assert.equal(read(file), source);
  }
  assert.equal(formatPosts(dir), 1);
  const formatted = read(file);
  for (const command of ['sync', 'build']) hook({ command, config });
  assert.equal(read(file), formatted);
});

test('草稿发布后分配一次永久 ID，移动、改名、改日期和重复执行不改变 ID 或原文', (t) => {
  const dir = posts(t);
  const file = join(dir, '原文.md');
  const source = '\uFEFF' + markdown('draft: true # 备注\nexcerpt: |\n  摘要\n  articleId: 示例').replaceAll('\n', '\r\n');
  writeFileSync(file, source);
  assert.equal(formatPosts(dir), 0);
  assert.equal(read(file), source);
  const published = source.replace('draft: true', 'draft: false');
  writeFileSync(file, published);
  assert.throws(() => checkPosts(dir), /npm run format:posts/);
  assert.equal(read(file), published);
  assert.equal(formatPosts(dir), 1);
  const assigned = id(file);
  assert.match(assigned, /^md\/[a-f0-9-]{36}$/);
  assert.equal(read(file), published.replace('---\r\n', '---\r\narticleId: ' + assigned + '\r\n'));
  mkdirSync(join(dir, 'notes'));
  const moved = join(dir, 'notes/新文.md');
  renameSync(file, moved);
  const updated = read(moved).replace('2026-01-01', '2026-02-02').replace('文章', '新标题');
  writeFileSync(moved, updated);
  assert.equal(formatPosts(dir), 0);
  checkPosts(dir);
  assert.equal(read(moved), updated);
  assert.equal(id(moved), assigned);
});

test('迁移文章使用原 WordPress ID，保留已有永久 ID 和 TOML 格式', (t) => {
  const dir = posts(t);
  const legacy = join(dir, 'legacy.md');
  const manual = join(dir, 'manual.md');
  const toml = join(dir, 'other.md');
  writeFileSync(legacy, markdown('wordpress_id: 42'));
  writeFileSync(manual, markdown('articleId: md/astro-start'));
  writeFileSync(toml, '+++\ntitle = "其他"\npublishedAt = 2026-01-02\n+++\n正文');
  assert.throws(() => checkPosts(dir), /legacy.md[\s\S]*other.md/);
  assert.equal(read(legacy), markdown('wordpress_id: 42'));
  assert.equal(id(toml), undefined);
  assert.equal(formatPosts(dir), 2);
  assert.equal(id(legacy), 'wp/42');
  assert.equal(id(manual), 'md/astro-start');
  assert.match(id(toml), /^md\//);
  assert.equal(formatPosts(dir), 0);
});

test('永久 ID 已明确时，检查和格式化均不再解释导入编号', (t) => {
  const dir = posts(t);
  const file = join(dir, 'manual.md');
  const source = markdown('articleId: md/valid\nwordpress_id: 42');
  writeFileSync(file, source);
  writeFileSync(join(dir, 'other.md'), markdown('articleId: wp/42'));
  checkPosts(dir);
  assert.equal(formatPosts(dir), 0);
  assert.equal(read(file), source);
});

test('显式补写时检查导入编号冲突，整批校验失败时不修改其他文章', (t) => {
  const dir = posts(t);
  const first = join(dir, 'a.md');
  writeFileSync(first, markdown('wordpress_id: 42'));
  for (const [fields, error, checkError = /缺少 articleId/] of [
    ['articleId: wp/42', /重复/],
    ['wordpress_id: 42', /重复/],
    ['articleId: md/../x', /格式错误/, /格式错误/],
    ['wordpress_id: -2', /正整数/],
  ]) {
    writeFileSync(join(dir, 'b.md'), markdown(fields));
    assert.throws(() => checkPosts(dir), checkError);
    assert.throws(() => formatPosts(dir), error);
    assert.equal(read(first), markdown('wordpress_id: 42'));
  }
  writeFileSync(first, markdown('articleId: md/same'));
  writeFileSync(join(dir, 'b.md'), markdown('articleId: md/same'));
  assert.throws(() => checkPosts(dir), /重复/);
  assert.throws(() => formatPosts(dir), /重复/);
});

test('本地菜单按永久 ID 跟随文章改址，文件路径和短名都不参与匹配', async () => {
  const { module: { resolveMenus } } = await runnerImport('./src/content-sources/menus.ts', {
    configFile: false, envDir: false, resolve: { alias: testAliases },
  });
  const post = { articleId: 'wp/42', id: 'network/dn42', slug: 'dn42', href: '/notes/2026-01-01/dn42' };
  const menus = [{ label: '文章', post: post.articleId }];
  const config = { site: { title: '站点' }, navbar: { menus }, leftbar: { menus: [] } };
  const policy = { missingTarget: 'error' };
  assert.equal(resolveMenus(config, [post], [], [], policy).navbar[0].href, post.href);
  const moved = { ...post, id: 'new/file', slug: 'file', href: '/new/2026-01-02/file' };
  assert.equal(resolveMenus(config, [moved], [], [], policy).navbar[0].href, moved.href);
  for (const target of [post.id, post.slug]) {
    config.navbar.menus = [{ label: '文章', post: target }];
    assert.throws(() => resolveMenus(config, [post], [], [], policy), /不存在/);
    assert.deepEqual(resolveMenus(config, [post], [], [], { missingTarget: 'skip' }).navbar, []);
  }
});

test('本地菜单是否容忍失效引用由调用方决定，独立于源站菜单是否存在', async () => {
  const { module: { resolveMenus } } = await runnerImport('./src/content-sources/menus.ts', {
    configFile: false, envDir: false, resolve: { alias: testAliases },
  });
  for (const source of [undefined, { navbar: [], leftbar: [] }]) {
    for (const field of ['post', 'category', 'tag']) {
      const menus = [{ label: '已删除', [field]: 'missing' }];
      const config = { site: { title: '站点' }, navbar: { menus }, leftbar: { menus: [] } };
      const resolve = (missingTarget) => resolveMenus(config, [], [], [], { missingTarget, source });
      assert.throws(() => resolve('error'), /不存在/);
      assert.deepEqual(resolve('skip').navbar, []);
    }
  }
});
