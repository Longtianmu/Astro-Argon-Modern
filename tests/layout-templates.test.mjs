import assert from 'node:assert/strict';
import test from 'node:test';
import { astroComponents } from './fixtures/astro.mjs';

const data = {
  stats: { postCount: 0, tagCount: 0, categoryCount: 0 },
  menus: { navbar: [], leftbar: [] }, categories: [], tags: [], recentPosts: [],
};

test('按实际页面和 HTML 配置输出正文资源，关闭样式不移除站长代码', async (t) => {
  const { site, html } = await astroComponents(t);
  const base = () => html('layouts/BaseLayout');
  const page = (kind = 'list') => html('layouts/PageLayout', { data, kind });
  function styles(rendered, expected) {
    assert.equal(rendered.includes('/styles/article.css'), expected);
    for (const key of ['data-pangu', 'data-lazy-effect', 'data-code-theme', 'data-heading-style']) {
      assert.equal(rendered.includes(key + '='), expected, key);
    }
  }
  styles(await base(), false);
  styles(await page(), false);
  styles(await page('archive'), false);
  styles(await page('article'), true);
  site.site.headHtml = '  ';
  site.footer.customHtml = '<span data-footer-test>站长内容</span>';
  styles(await page(), false);
  site.site.customHtmlArticleStyles = true;
  styles(await base(), false);
  styles(await page(), true);
  site.footer.customHtml = '';
  site.rightbar.announcement.html = true;
  site.rightbar.announcementPosition = 'right';
  site.layout.mode = 'double';
  styles(await page(), false);
  site.layout.mode = 'triple';
  styles(await page(), true);
  site.rightbar.showAnnouncement = false;
  styles(await page(), false);
  site.site.bodyEndHtml = '<div data-extra>站长内容</div>';
  styles(await base(), true);
  site.site.customHtmlArticleStyles = false;
  for (const markup of [await base(), await page()]) {
    styles(markup, false);
    assert.match(markup, /<div data-extra>站长内容<\/div>/);
  }
  styles(await page('article'), true);
  site.site.bodyEndHtml = '';
  site.site.headHtml = '<meta name="example">';
  styles(await base(), false);
  site.site.customHtmlArticleStyles = true;
  styles(await base(), true);
});

test('404 与普通布局共用导航指示器，归档目录独立于阅读设置', async (t) => {
  const { site, html } = await astroComponents(t);
  const tocHeadings = [{ depth: 2, slug: 'year', text: '2026' }, { depth: 3, slug: 'month', text: '四月' }];
  const page = (kind) => html('layouts/PageLayout', { data, kind, tocHeadings });
  const progress = /id="argon-top-progress"/g;
  site.posts.showToc = false;
  site.posts.tocNumbered = true;
  site.posts.tocDepth = 2;
  const archive = await page('archive');
  assert.match(archive, /归档目录/);
  assert.match(archive, /data-toc-link="month"/);
  assert.doesNotMatch(archive, /data-toc-link="year"[^>]*><span/);
  for (const kind of ['list', 'article']) assert.doesNotMatch(await page(kind), /data-toc-link=/);
  site.posts.showToc = true;
  const article = await page('article');
  assert.match(article, /文章目录/);
  assert.match(article, /data-toc-link="year"/);
  assert.doesNotMatch(article, /data-toc-link="month"/);
  for (const markup of [archive, article, await html('pages/404')]) {
    assert.equal(markup.match(progress)?.length, 1);
    assert.match(markup, /navigation-progress\.css/);
    assert.match(markup, /data-astro-transition-persist="argon-top-progress"/);
  }
  assert.match(archive, /aria-controls="leftbar"/);
  assert.match(archive, /<aside id="leftbar"/);
  for (const role of ['desktop', 'mobile', 'sidebar']) {
    assert.equal(archive.split('data-search-input="' + role + '"').length, 2);
  }
  site.theme.clientNavigation = false;
  for (const markup of [await page('list'), await html('pages/404')]) {
    assert.doesNotMatch(markup, progress);
    assert.doesNotMatch(markup, /navigation-progress\.css/);
    assert.match(markup, /data-navigation="document"/);
  }
});

test('分享栏通过 aria-controls 关联自身，给正文的 Share 标题保留锚点', async (t) => {
  const { html } = await astroComponents(t);
  const markup = await html('components/post/detail/PostShare', { title: 'Share', excerpt: '' });
  const controls = markup.match(/aria-controls="([^"]+)"/)?.[1];
  assert.ok(controls && controls !== 'share');
  assert.ok(markup.includes(`id="${controls}" role="group"`));
  assert.doesNotMatch(markup, /id="share"/);
});

test('访客设置使用同一个非模态弹出层，关闭按钮可直接回焦，关闭功能时不输出控件', async (t) => {
  const { site, html } = await astroComponents(t);
  const render = () => html('components/floating/FloatingButtons');
  const markup = await render();
  const panel = markup.match(/<div id="([^"]+)" popover="auto"/)?.[1];
  assert.ok(panel);
  assert.equal(markup.split('popovertarget="' + panel + '"').length, 3);
  assert.match(markup, /id="blog-settings-close"[^>]*autofocus[^>]*popovertargetaction="hide"/);
  assert.match(markup, /aria-haspopup="dialog"/);
  site.theme.showSettingsButton = false;
  assert.doesNotMatch(await render(), /popovertarget|popover="auto"/);
});
