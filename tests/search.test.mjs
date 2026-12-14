import assert from 'node:assert/strict';
import { getEventListeners } from 'node:events';
import test from 'node:test';
import { loadFeature } from './fixtures/vite.mjs';

const entry = {
  title: 'Astro 搜索', href: '/post', type: 'post', excerpt: '', plainText: '正文', categories: [], tags: [],
  card: { pinned: true, split: 1, simpleMeta: false, visible: [{ id: 'author', text: 'Ada' }, { id: 'words', text: '10 字' }] },
};

// 测试模板只保留语义标记，不提供任何样式类。
function searchCard({ style = 'overlay', excerpt = 'plain', showTags = true } = {}) {
  const element = (slots = {}) => ({
    dataset: {}, children: [], removed: false, remove() { this.removed = true; },
    querySelector: (selector) => slots[selector],
    cloneNode() { return this; },
    append(...nodes) { this.children.push(...nodes); },
    replaceChildren(...nodes) { this.children = nodes; },
    get childElementCount() { return this.children.length; },
  });
  const fields = entry.card.visible.map(({ id }) => Object.assign(element(), { dataset: { field: id } }));
  const meta = Object.assign(element({
    '[data-meta-pinned]': { name: 'pinned' },
    '[data-meta-divider]': { cloneNode: () => ({ name: 'divider' }) },
    '[data-meta-break]': { cloneNode: () => ({ name: 'break' }) },
  }), { classList: { toggle() {} }, querySelectorAll: (selector) => selector === '[data-field]' ? fields : [] });
  const image = element();
  const cover = style === 'overlay' ? null : element();
  const title = element();
  const lines = excerpt === 'clamped' ? element() : null;
  const body = excerpt ? element({ '[data-search-excerpt]': lines }) : null;
  const header = { classList: new Set() };
  const article = element({
    header, '[data-search-cover]': cover, '[data-search-image]': image,
    '[data-search-title]': element({ '[data-search-title-text]': title }),
    '[data-search-meta]': meta, '[data-search-body]': body, '[data-search-tags]': showTags ? element() : null,
  });
  article.dataset.style = style;
  return { content: element({ '[data-post-card]': article }), article, header, meta, title, image, cover, body, lines };
}

async function browser(t, wordpress = false) {
  const lazy = t.mock.fn();
  const loadRouter = t.mock.fn(() => 'export const navigate = async url => window.navigate(url)');
  const { initSearchAndFilter, destroySearch } = await loadFeature(t, 'search', {
    define: { 'import.meta.env.WORDPRESS': String(wordpress) },
    plugins: [{
      name: 'search-test',
      resolveId(id) {
        if (id === 'astro:transitions/client') return '\0' + id;
      },
      load(id) {
        if (id === '\0astro:transitions/client') return loadRouter();
        if (id.endsWith('/features/search-page.ts')) lazy();
      },
    }],
  });
  const elements = {};
  const navigate = t.mock.fn();
  const assign = t.mock.fn();
  globalThis.window = { scrollTo: t.mock.fn(), navigate };
  globalThis.document = {
    getElementById: (id) => elements[id],
    querySelector: (selector) => elements[selector.slice(1)],
    querySelectorAll: (selector) => selector === '[data-search-input]' ? elements.inputs ?? [] : [],
    createElement: () => ({}),
    documentElement: { dataset: { navigation: 'client' }, classList: { contains: () => false } },
  };
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json([entry]));
  t.after(() => {
    destroySearch();
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.location;
  });
  function visit(path) {
    destroySearch();
    globalThis.location = new URL(path, 'https://blog.invalid');
    location.assign = assign;
    const summary = {};
    const results = { replaceChildren: t.mock.fn() };
    const template = searchCard();
    elements['argon-search-page'] = location.pathname === '/search'
      ? { dataset: {} } : null;
    elements['argon-search-summary'] = summary;
    elements['argon-search-results'] = results;
    elements['argon-search-empty'] = { hidden: true };
    elements['search-card'] = template;
    return { summary, results, template };
  }
  return { init: initSearchAndFilter, visit, elements, fetch, lazy, loadRouter, navigate, assign };
}

// dispatchEvent 不返回监听器产生的 Promise。直接等待表单或筛选器上实际绑定的唯一处理函数。
function submit(target, type = 'submit') {
  const listeners = getEventListeners(target, type);
  assert.equal(listeners.length, 1);
  const event = new Event(type, { cancelable: true });
  const pending = listeners[0].call(target, event);
  if (type === 'submit') assert.ok(event.defaultPrevented);
  return Promise.resolve(pending);
}

function searchInput(elements) {
  const input = Object.assign(new EventTarget(), {
    dataset: { searchInput: 'sidebar' }, form: new EventTarget(), blur() {},
  });
  elements.inputs = [input];
  return input;
}

test('普通页和空查询不加载结果脚本，输入法选字与重复初始化不触发多次提交', async (t) => {
  const { init, visit, elements, fetch, lazy, loadRouter, navigate } = await browser(t);
  visit('/?q=ignored');
  const focusButton = new EventTarget();
  const [input, mobile, sidebar] = elements.inputs = ['desktop', 'mobile', 'sidebar'].map((searchInput) =>
    Object.assign(new EventTarget(), {
      dataset: { searchInput }, focus: t.mock.fn(), select: t.mock.fn(), blur: t.mock.fn(),
      form: Object.assign(new EventTarget(), { querySelector: (selector) => selector === '[data-search-focus]' && focusButton }),
    }));
  const panel = elements['navbar-mobile-panel'] = { open: true, close: t.mock.fn() };
  await init();
  await init();
  focusButton.dispatchEvent(new Event('click'));
  assert.equal(input.focus.mock.callCount(), 1);
  assert.equal(input.select.mock.callCount(), 1);
  sidebar.dispatchEvent(new Event('focus'));
  assert.equal(sidebar.select.mock.callCount(), 1);
  mobile.form.dispatchEvent(new Event('submit'));
  assert.equal(panel.close.mock.callCount(), 1);
  assert.equal(input.value, '');
  input.value = '  搜索 ';
  input.dispatchEvent(new Event('compositionstart'));
  input.form.dispatchEvent(new Event('submit'));
  assert.equal(navigate.mock.callCount(), 0);
  assert.equal(loadRouter.mock.callCount(), 0);
  input.dispatchEvent(new Event('compositionend'));
  await submit(input.form);
  assert.equal(loadRouter.mock.callCount(), 1);
  assert.equal(navigate.mock.callCount(), 1);
  assert.equal(new URL(navigate.mock.calls[0].arguments[0]).searchParams.get('q'), '搜索');
  visit('/search');
  await init();
  assert.equal(lazy.mock.callCount(), 0);
  assert.equal(fetch.mock.callCount(), 0);
});

test('关闭客户端导航时直接提交搜索地址，全程不加载 Astro 路由', async (t) => {
  const { init, visit, elements, loadRouter, navigate, assign } = await browser(t);
  visit('/archives');
  document.documentElement.dataset.navigation = 'document';
  const input = searchInput(elements);
  await init();
  input.value = ' Astro ';
  await submit(input.form);
  assert.equal(loadRouter.mock.callCount(), 0);
  assert.equal(navigate.mock.callCount(), 0);
  assert.equal(assign.mock.callCount(), 1);
  assert.equal(assign.mock.calls[0].arguments[0].href, 'https://blog.invalid/search?q=Astro');
});

test('路由加载期间切页作废旧提交，快速提交只导航到最后一个不同地址', async (t) => {
  const { init, visit, elements, navigate, assign } = await browser(t);
  visit('/');
  const old = searchInput(elements);
  await init();
  old.value = 'old';
  const stale = submit(old.form);
  visit('/archives');
  await stale;
  assert.equal(navigate.mock.callCount(), 0);
  const input = searchInput(elements);
  await init();
  input.value = 'first';
  const first = submit(input.form);
  input.value = 'last';
  await Promise.all([first, submit(input.form), submit(input.form)]);
  assert.equal(navigate.mock.callCount(), 1);
  assert.equal(navigate.mock.calls[0].arguments[0], 'https://blog.invalid/search?q=last');
  assert.equal(assign.mock.callCount(), 0);
});

test('路由模块不可用时回退到浏览器导航', async (t) => {
  const { init, visit, elements, loadRouter, navigate, assign } = await browser(t);
  visit('/');
  const input = searchInput(elements);
  await init();
  input.value = 'fallback';
  loadRouter.mock.mockImplementationOnce(() => { throw new Error('offline'); });
  await submit(input.form);
  assert.equal(navigate.mock.callCount(), 0);
  assert.equal(assign.mock.callCount(), 1);
  assert.equal(assign.mock.calls[0].arguments[0].href, 'https://blog.invalid/search?q=fallback');
});

test('路由执行失败仅为当前提交回退，离开后不再跳回旧地址', async (t) => {
  const { init, visit, elements, navigate, assign } = await browser(t);
  visit('/');
  const input = searchInput(elements);
  await init();
  input.value = 'current';
  navigate.mock.mockImplementationOnce(async () => { throw new Error('failed'); });
  await submit(input.form);
  assert.equal(assign.mock.calls[0].arguments[0].href, 'https://blog.invalid/search?q=current');
  input.value = 'stale';
  navigate.mock.mockImplementationOnce(async () => {
    visit('/archives');
    throw new Error('late failure');
  });
  await submit(input.form);
  assert.equal(navigate.mock.callCount(), 2);
  assert.equal(assign.mock.callCount(), 1);
});

test('静态站中文与英文复用同一份索引和卡片模板，后退恢复位置', async (t) => {
  const { init, visit, lazy, fetch } = await browser(t);
  for (const query of ['搜索', '搜索', 'Astro']) {
    const { summary, template } = visit('/search?q=' + query);
    await init(184);
    assert.equal(summary.textContent, '1 个结果');
    assert.deepEqual(template.meta.children.map((el) => el.name ?? el.dataset.field), ['pinned', 'divider', 'author', 'break', 'words']);
  }
  assert.equal(lazy.mock.callCount(), 1);
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(window.scrollTo.mock.callCount(), 3);
  assert.equal(window.scrollTo.mock.calls[2].arguments[0].top, 184);
});

test('字面子串不因中文分词漏项，多词可跨字段，短英文和符号保持原义', async (t) => {
  const { init, visit, fetch } = await browser(t);
  fetch.mock.mockImplementationOnce(async () => Response.json([
    { ...entry, title: '快速开始', plainText: '安装依赖并启动 WP。', categories: ['指南'] },
    { ...entry, title: '构建指南', plainText: '在工作流中安装依赖后运行 Astro 和 WP_ORIGIN。' },
    { ...entry, title: '短代码', plainText: 'C++ 指南' },
  ]));
  for (const [word, count] of [['安装依赖', 2], ['安装依赖 指南', 2], ['短代码 指南', 1], ['stro', 1], ['WP', 1], ['C++', 1], ['C#', 0]]) {
    const { summary, results } = visit('/search?q=' + encodeURIComponent(word));
    await init();
    assert.equal(summary.textContent, count + ' 个结果', word);
    assert.equal(results.replaceChildren.mock.calls[0].arguments.length, count);
  }
  assert.equal(fetch.mock.callCount(), 1);
});

test('模板决定图文排版，缺图或摘要时移除对应位置，缺失卡片数据仍保留标题链接', async (t) => {
  const { init, visit, elements, fetch } = await browser(t);
  fetch.mock.mockImplementationOnce(async () => Response.json([{
    ...entry, title: 'Astro', cover: '/cover.webp', excerpt: '介绍 Astro',
  }, { ...entry, href: '/page', title: '搜索', card: undefined, plainText: '' }]));
  visit('/search?q=Astro');
  const side = elements['search-card'] = searchCard({ style: 'side', excerpt: 'clamped' });
  await init();
  assert.equal(fetch.mock.calls[0].arguments[0], '/search-index.json');
  assert.equal(side.article.dataset.style, 'side');
  assert.equal(side.cover.href, 'https://blog.invalid/post');
  assert.equal(side.image.src, 'https://blog.invalid/cover.webp');
  assert.equal(side.title.children[1].textContent, 'Astro');
  assert.equal(side.lines.children[1].textContent, 'Astro');
  assert.equal(side.body.children.length, 0);

  visit('/search?q=Astro');
  const overlay = elements['search-card'] = searchCard({ excerpt: false, showTags: false });
  await init();
  assert.ok(overlay.header.classList.has('has-cover'));
  assert.equal(overlay.image.src, side.image.src);
  assert.equal(overlay.article.dataset.style, 'overlay');

  visit('/search?q=搜索');
  const empty = elements['search-card'] = searchCard({ style: 'side' });
  await init();
  assert.ok(empty.cover.removed && empty.meta.removed && empty.body.removed);
  assert.equal(empty.article.querySelector('[data-search-title]').href, 'https://blog.invalid/page');
  assert.equal(empty.title.children[1].textContent, '搜索');
});

test('JSON 中个别卡片的展示字段缺损仍可访问文章', async (t) => {
  const { init, visit, fetch } = await browser(t);
  fetch.mock.mockImplementationOnce(async () => Response.json([{ ...entry, card: { visible: null } }]));
  const { template, summary } = visit('/search?q=Astro');
  await init();
  assert.equal(summary.textContent, '1 个结果');
  assert.ok(template.meta.removed);
  assert.equal(template.article.querySelector('[data-search-title]').href, 'https://blog.invalid/post');
});

test('分页只渲染当前页，保留关键词和类型，更改筛选时从第一页开始', async (t) => {
  const { init, visit, elements, fetch, navigate } = await browser(t);
  const { template } = visit('/search?q=搜索&post_type=post&page=2#top');
  elements['argon-search-page'].dataset.pageSize = '1';
  const filters = [{ value: 'post' }, { value: 'page' }];
  const filter = elements['search-type'] = Object.assign(new EventTarget(), { querySelectorAll: () => filters });
  const list = {
    querySelector: () => ({ cloneNode: () => ({ link: {}, querySelector() { return this.link; } }) }),
    replaceChildren: t.mock.fn(),
  };
  elements['search-pagination'] = { content: { cloneNode: () => ({ querySelector: () => list }) }, after() {} };
  fetch.mock.mockImplementationOnce(async () => Response.json([
    { ...entry, type: 'page' }, { ...entry, href: '/post/1' }, { ...entry, href: '/post/2' },
  ]));
  await init();
  assert.equal(template.article.querySelector('[data-search-title]').href, 'https://blog.invalid/post/2');
  assert.equal(fetch.mock.callCount(), 1);
  const [previous, , current] = list.replaceChildren.mock.calls[0].arguments;
  const first = new URL(previous.link.href);
  assert.deepEqual(Object.fromEntries(first.searchParams), { q: '搜索', post_type: 'post' });
  assert.equal(first.hash, '');
  assert.equal(current.link.textContent, '2');
  filters[0].checked = false;
  await submit(filter, 'change');
  const changed = new URL(navigate.mock.calls[0].arguments[0]);
  assert.deepEqual(Object.fromEntries(changed.searchParams), { q: '搜索', post_type: 'none' });
  assert.equal(changed.hash, '');
});

test('模板错误不误报网络故障，动态索引请求失败单独提示', async (t) => {
  const { init, visit, elements, fetch } = await browser(t, true);
  const errors = t.mock.method(console, 'error', () => {});
  const page = visit('/search?q=搜索');
  delete elements['search-card'];
  await init();
  assert.match(page.summary.textContent, /无法显示搜索结果/);
  assert.equal(errors.mock.callCount(), 1);
  assert.equal(fetch.mock.callCount(), 1);
  fetch.mock.mockImplementationOnce(async () => new Response(null, { status: 503 }));
  const failed = visit('/search?q=astro');
  await init();
  assert.match(failed.results.replaceChildren.mock.calls[0].arguments[0].textContent, /无法加载站内搜索索引/);
  const retry = visit('/search?q=astro');
  delete elements['search-card'];
  await init();
  assert.match(retry.summary.textContent, /无法显示搜索结果/);
});

test('换页取消异步模块和未完成请求，旧结果不覆盖新页面，WordPress 每次重新拉取索引', async (t) => {
  const { init, visit, fetch } = await browser(t, true);
  visit('/search?q=astro');
  const loading = init();
  const old = visit('/search?q=old');
  await loading;
  assert.equal(fetch.mock.callCount(), 0);
  const started = Promise.withResolvers();
  const pending = Promise.withResolvers();
  fetch.mock.mockImplementationOnce((_url, { signal }) => {
    started.resolve(signal);
    return pending.promise;
  });
  const stale = init(999);
  const signal = await started.promise;
  const current = visit('/search?q=astro');
  assert.equal(signal.aborted, true);
  await init(12);
  pending.resolve(Response.json([]));
  await stale;
  assert.equal(old.results.replaceChildren.mock.callCount(), 0);
  assert.equal(current.summary.textContent, '1 个结果');
  assert.equal(window.scrollTo.mock.callCount(), 1);
  assert.equal(window.scrollTo.mock.calls[0].arguments[0].top, 12);
  visit('/search?q=astro');
  await init();
  assert.equal(fetch.mock.callCount(), 3);
});
