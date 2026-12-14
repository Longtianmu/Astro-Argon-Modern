import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import postcss from 'postcss';
import { runnerImport } from 'vite';
import { setupIconPicker } from '../scripts/config/lists.js';
import { masonryColumns, masonryWidths } from '../src/utils/layout.js';
import { desktopGrid, desktopListWidth, layoutBreakpoints } from '../src/utils/viewport.js';

// 核对规则所在的媒体查询和实际声明，避免另一个选择器恰好使用相同断点而误通过。
function stylesheet(path) {
  const root = postcss.parse(readFileSync(new URL(`../src/styles/${path}.css`, import.meta.url), 'utf8'));
  return (query, selector, prop) => {
    let value;
    root.walkRules((rule) => {
      const parent = rule.parent;
      if (query ? parent.name !== 'media' || parent.params !== query : parent !== root) return;
      if (!rule.selectors.includes(selector)) return;
      for (const node of rule.nodes) if (node.prop === prop) value = node.value;
    });
    assert.ok(value, `${path} ${query} ${selector} ${prop}`);
    return value;
  };
}

test('正文间距随开关调整，关闭后保持原排版', () => {
  const prose = stylesheet('components/prose');
  assert.equal(prose('', 'html[data-pangu="true"] .post-content.argon-prose', 'text-autospace'), 'normal');
  assert.equal(prose('', 'html[data-pangu="false"] .post-content.argon-prose', 'text-autospace'), 'no-autospace');
});

test('配置页提示与列表、代码换行、抽屉及右栏的站点断点一致', () => {
  const { tablet, desktop, triple, wide } = layoutBreakpoints;
  const min = (width) => `(min-width: ${width}px)`;
  const list = stylesheet('components/post-list');
  const grid = stylesheet('layout/grid');
  const code = stylesheet('components/code-math');
  const nav = stylesheet('components/navbar');
  const sidebar = stylesheet('components/sidebar');
  assert.equal(list(min(tablet), 'html[data-post-columns="2"] .argon-post-list', 'grid-template-columns'), 'repeat(2, minmax(0, 1fr))');
  assert.equal(code(`(width < ${tablet}px)`, '.argon-codeblock[data-wrap-mobile]', '--code-white-space'), 'break-spaces');
  assert.equal(nav(min(desktop), 'html:not([data-layout="single"]) #fabtn_open_sidebar', 'display'), 'none');
  assert.equal(grid(min(desktop), 'html:not([data-layout="single"]) .argon-leftbar', 'position'), 'static');
  const three = 'html[data-layout="triple"]';
  assert.equal(grid(min(triple), three + ' .argon-rightbar', 'display'), 'block');
  assert.equal(sidebar(min(triple), three + ' #leftbar_announcement[data-placement="auto"]', 'display'), 'none');
  const width = `var(--argon-wide-width, ${desktopGrid.wideWidth}px)`;
  assert.equal(grid(min(triple), three, '--argon-page-width'), width);
  assert.equal(grid(min(wide), ':root', '--argon-page-width'), width);

  const side = desktopGrid.sidebar + 'px';
  const columns = (at, mode) => grid(min(at), `html[data-layout="${mode}"] .argon-main-grid`, 'grid-template-columns');
  assert.equal(grid('', '.argon-main-grid', 'gap'), desktopGrid.gap + 'px');
  assert.equal(columns(desktop, 'double'), `${side} minmax(0, 1fr)`);
  assert.equal(columns(desktop, 'double-reverse'), `minmax(0, 1fr) ${side}`);
  assert.equal(columns(desktop, 'triple'), `${side} minmax(0, 1fr)`);
  assert.equal(columns(triple, 'triple'), `${side} minmax(0, 1fr) ${side}`);
  assert.equal(grid(min(desktop), '#argon-page-content', 'padding-inline'), list(min(desktop), '.argon-post-list', '--list-padding'));
});

test('桌面示意扣除实际侧栏和间距，列数按主栏宽度及文章数量切换', () => {
  const modes = ['single', 'double', 'double-reverse', 'triple'];
  assert.deepEqual(modes.map((mode) => desktopListWidth(mode, 1500)), [1500, 1220, 1220, 940]);
  const columns = (mode, width, count = 4) => masonryColumns(mode, desktopListWidth('triple', width), count);
  const { two, three, autoThreeAbove } = masonryWidths;
  const sides = 2 * (desktopGrid.sidebar + desktopGrid.gap);
  for (const [mode, threshold, expected] of [
    ['masonry', two, [1, 2, 2]],
    ['masonry-3', three, [1, 3, 3]],
    ['masonry-auto', two, [1, 2, 2]],
    ['masonry-auto', autoThreeAbove, [2, 2, 3]],
  ]) {
    assert.deepEqual([-1, 0, 1].map((delta) => columns(mode, sides + threshold + delta)), expected, mode);
  }
  assert.deepEqual([0, 1, 2, 3, 4].map((count) => columns('masonry-auto', 1800, count)), [1, 1, 2, 3, 3]);
});

test('菜单和社交链接的 26 个精选图标均可解析，列表外的自定义值保留', async (t) => {
  const { module: { resolveIconSvg } } = await runnerImport('./src/icons/index.ts', {
    configFile: false, envDir: false,
  });
  globalThis.Option = class {
    constructor(text, value) { this.text = text; this.value = value; }
  };
  t.after(() => { delete globalThis.Option; });
  const select = {
    replaceChildren(...options) { this.options = options; },
    add(option) { this.options.push(option); },
    get selectedIndex() { return this.options.findIndex(({ value }) => value === this.value); },
  };
  const input = { value: 'fa fa-trophy', closest: () => ({ querySelector: () => select }) };
  for (const social of [false, true]) {
    setupIconPicker(input, { social });
    const icons = select.options.map(({ value }) => value).filter((v) => v && v !== 'custom');
    assert.ok(select.options.every(({ text }) => text.trim()));
    assert.equal(icons.length, 26);
    assert.equal(new Set(icons).size, 26);
    for (const name of icons) assert.ok(resolveIconSvg(name)?.body, name);
    assert.equal(select.value, 'custom');
    assert.equal(input.value, 'fa fa-trophy');
    assert.equal(input.hidden, false);
  }
});
