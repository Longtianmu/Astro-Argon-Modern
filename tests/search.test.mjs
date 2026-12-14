import assert from 'node:assert/strict';
import test from 'node:test';
import { loadFeature } from './fixtures/vite.mjs';

const entry = {
  title: 'Astro 搜索', href: '/post', type: 'post', excerpt: '', plainText: '正文', categories: [], tags: [],
  card: { pinned: true, split: 1, visible: [{ id: 'author', text: 'Ada' }, { id: 'words', text: '10 字' }] },
};

// 测试模板只保留语义标记，不提供任何样式类。
function searchCard() {
  const element = (slots = {}) => ({
    dataset: {}, children: [], remove() {},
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
  const article = element({
    header: element({
      '[data-search-title]': element({ span: element() }),
      '[data-search-meta]': meta,
      '[data-search-overlay]': element(),
    }),
    '[data-search-cover]': element(), '[data-search-body]': element(), '[data-search-tags]': element(),
  });
  return { content: element({ '[data-post-card]': article }), meta };
}

async function browser(t, wordpress = false) {
  const lazy = t.mock.fn();
  const { initSearchAndFilter, destroySearch } = await loadFeature(t, 'search', {
    define: { 'import.meta.env.WORDPRESS': String(wordpress) },
    plugins: [{
      name: 'search-test',
      resolveId(id) {
        if (id === 'astro:transitions/client' || id === '/pagefind/pagefind.js') return '\0' + id;
      },
      load(id) {
        if (id === '\0astro:transitions/client') return 'export const navigate = async url => window.navigate(url)';
        if (id === '\0/pagefind/pagefind.js') return 'export const options = async () => {}; export const search = (...args) => window.search(...args)';
        if (id.endsWith('/features/search-page.ts')) lazy();
      },
    }],
  });
  const elements = {};
  const navigate = t.mock.fn();
  globalThis.window = { scrollTo: t.mock.fn(), navigate, search: t.mock.fn(async () => ({ results: [] })) };
  globalThis.document = {
    getElementById: (id) => elements[id],
    querySelector: (selector) => elements[selector.slice(1)],
    querySelectorAll: () => [],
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
  function visit(path, pagefind = false) {
    destroySearch();
    globalThis.location = new URL(path, 'https://blog.invalid');
    const summary = {};
    const results = { replaceChildren: t.mock.fn() };
    const template = searchCard();
    elements['argon-search-page'] = location.pathname === '/search'
      ? { dataset: {}, hasAttribute: (name) => pagefind && name === 'data-use-pagefind' } : null;
    elements['argon-search-summary'] = summary;
    elements['argon-search-results'] = results;
    elements['argon-search-empty'] = { hidden: true };
    elements['search-card'] = template;
    return { summary, results, template };
  }
  return { init: initSearchAndFilter, visit, elements, fetch, lazy, navigate };
}

test('普通页和空查询不加载结果脚本，输入法选字与重复初始化不触发多次提交', async (t) => {
  const { init, visit, elements, fetch, lazy, navigate } = await browser(t);
  visit('/?q=ignored');
  const input = Object.assign(new EventTarget(), { dataset: {}, form: new EventTarget(), blur() {} });
  elements.navbar_search_input = input;
  await init();
  await init();
  assert.equal(input.value, '');
  input.value = '  搜索 ';
  input.dispatchEvent(new Event('compositionstart'));
  input.form.dispatchEvent(new Event('submit'));
  assert.equal(navigate.mock.callCount(), 0);
  input.dispatchEvent(new Event('compositionend'));
  input.form.dispatchEvent(new Event('submit'));
  assert.equal(navigate.mock.callCount(), 1);
  assert.equal(new URL(navigate.mock.calls[0].arguments[0]).searchParams.get('q'), '搜索');
  visit('/search');
  await init();
  assert.equal(lazy.mock.callCount(), 0);
  assert.equal(fetch.mock.callCount(), 0);
});

test('Pagefind 与 JSON 结果使用同一套无样式类模板，静态索引复用，后退恢复位置', async (t) => {
  const { init, visit, lazy, fetch } = await browser(t);
  const hit = { data: async () => ({
    url: entry.href, excerpt: '', meta: { title: entry.title, card: encodeURIComponent(JSON.stringify(entry.card)) },
  }) };
  window.search.mock.mockImplementationOnce(async () => ({ results: [hit] }));
  for (const query of ['搜索', '搜索', 'Astro']) {
    const { summary, template } = visit('/search?q=' + query, true);
    await init(184);
    assert.equal(summary.textContent, '1 个结果');
    assert.deepEqual(template.meta.children.map((el) => el.name ?? el.dataset.field), ['pinned', 'divider', 'author', 'break', 'words']);
  }
  assert.equal(lazy.mock.callCount(), 1);
  assert.equal(window.search.mock.callCount(), 2);
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(window.scrollTo.mock.callCount(), 3);
  assert.equal(window.scrollTo.mock.calls[2].arguments[0].top, 184);
});

test('分页只载入当前页分片，保留关键词和类型，更改筛选时从第一页开始', async (t) => {
  const { init, visit, elements, fetch, navigate } = await browser(t);
  visit('/search?q=搜索&post_type=post&page=2#top', true);
  elements['argon-search-page'].dataset.pageSize = '1';
  const filters = [{ value: 'post' }, { value: 'page' }];
  const filter = elements['search-type'] = Object.assign(new EventTarget(), { querySelectorAll: () => filters });
  const list = {
    querySelector: () => ({ cloneNode: () => ({ link: {}, querySelector() { return this.link; } }) }),
    replaceChildren: t.mock.fn(),
  };
  elements['search-pagination'] = { content: { cloneNode: () => ({ querySelector: () => list }) }, after() {} };
  const hits = [1, 2].map((n) => ({ data: t.mock.fn(async () => ({ url: '/post/' + n, excerpt: '' })) }));
  window.search.mock.mockImplementationOnce(async () => ({ results: hits }));
  await init();
  assert.deepEqual(window.search.mock.calls[0].arguments, ['"搜索"', { filters: { type: 'post' } }]);
  assert.equal(hits[0].data.mock.callCount(), 0);
  assert.equal(hits[1].data.mock.callCount(), 1);
  assert.equal(fetch.mock.callCount(), 0);
  const [previous, , current] = list.replaceChildren.mock.calls[0].arguments;
  const first = new URL(previous.link.href);
  assert.deepEqual(Object.fromEntries(first.searchParams), { q: '搜索', post_type: 'post' });
  assert.equal(first.hash, '');
  assert.equal(current.link.textContent, '2');
  filters[0].checked = false;
  filter.dispatchEvent(new Event('change'));
  const changed = new URL(navigate.mock.calls[0].arguments[0]);
  assert.deepEqual(Object.fromEntries(changed.searchParams), { q: '搜索', post_type: 'none' });
  assert.equal(changed.hash, '');
});

test('模板错误不触发 Pagefind 降级或误报网络故障，索引请求失败单独提示', async (t) => {
  const { init, visit, elements, fetch } = await browser(t);
  const errors = t.mock.method(console, 'error', () => {});
  window.search.mock.mockImplementation(async () => ({ results: [{ data: async () => ({ url: '/post' }) }] }));
  const page = visit('/search?q=搜索', true);
  delete elements['search-card'];
  await init();
  assert.match(page.summary.textContent, /无法显示搜索结果/);
  assert.equal(errors.mock.callCount(), 1);
  assert.equal(fetch.mock.callCount(), 0);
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
