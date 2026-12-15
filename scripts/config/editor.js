/** 本机配置页主脚本：表单绑定、ETag 并发校验、预览与保存。 */
import { amoledPreference, isDarkMode } from '/shared/appearance.js';
import {
  announcementSettings, bannerImage, brandVisibility, masonryColumns, masonryWidths,
} from '/shared/layout.js';
import { desktopGrid, desktopListWidth, layoutBreakpoints } from '/shared/viewport.js';
import { renderCodePalettes } from './code-palettes.js';
import { setupImages, updateImages, imagePreviewUrl } from './images.js';
import { renderOrder, renderReading } from './reading.js';
import { addButton, renderList, setupIconPicker } from './lists.js';

const $ = (selector) => document.querySelector(selector);
const form = $('#settings');
const tabs = document.querySelectorAll('nav button');
const header = $('header');
const jump = $('#post-jump');
const save = $('#save');
const saveLabel = $('#save span');
const discard = $('#discard');
const storage = $('#config-storage');
const warnings = $('#config-warnings');
const preview = $('#preview');
const themePresets = document.querySelectorAll('#theme-presets button');
const subtitle = $('#banner-subtitle');
const extraSubtitles = $('#extra-subtitles');
let gradients;
let placeholders;
let codeThemeOptions;
let saved;
let savedStorage;
let draft;
let version;
let overrides;
let saving = false;
let previewDark;
let savedTimer;
let fallbackMenus;
let idPattern;
let readingOptions;

// 顶栏在渐变背景上透明，滚过卡片时保持操作区可读。
function updateHeader() {
  header.classList.toggle('pinned', window.scrollY > 12);
}
window.addEventListener('scroll', updateHeader, { passive: true });
updateHeader();

function showSection(id) {
  for (const section of form.querySelectorAll('section')) section.hidden = section.id !== id;
  jump.closest('label').hidden = id !== 'posts';
  // 菜单和侧栏共用同一份控件，切换分类时保留输入、折叠状态和校验信息。
  const links = $('#sidebar-links');
  if (id === 'menu' && links.parentElement.id !== id) $('#menu').append(links);
  if (id === 'sidebar' && links.parentElement.id !== id) $('#sidebar > .panel').after(links);
  for (const tab of tabs) {
    if (tab.dataset.section === id) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  }
}

// 分组目录使用表单本身的标题，避免文章设置增减时出现两套顺序。
const postGroups = $('#posts').querySelectorAll(':scope > .panel');
postGroups.forEach((panel, index) => {
  jump.add(new Option(panel.querySelector('h2, summary').textContent, String(index)));
});
jump.addEventListener('change', () => {
  const panel = postGroups[jump.value];
  jump.selectedIndex = 0;
  if (panel instanceof HTMLDetailsElement) panel.open = true;
  const heading = panel.querySelector('h2, summary');
  if (heading.tagName === 'H2') heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
  panel.scrollIntoView({ block: 'start' });
});

for (const tab of tabs) {
  tab.addEventListener('click', () => {
    showSection(tab.dataset.section);
    window.scrollTo(0, 0);
  });
}

function reveal(input) {
  showSection(input.closest('section').id);
  for (let parent = input.parentElement; parent !== form; parent = parent.parentElement) {
    parent.hidden = false;
    if (parent.tagName === 'DETAILS') parent.open = true;
  }
  input.focus();
}

function showError(message, path = '') {
  const list = path.match(/^(navbar|leftbar)\.(menus|socialLinks|friendLinks)\.(\d+(?:\.children\.\d+)*)/);
  let target = form.querySelector('[name="' + CSS.escape(path) + '"]');
  if (list) {
    const id = list[2] === 'menus' ? list[1] + '-menus' : list[2] === 'friendLinks' ? 'friend-links' : 'social-links';
    target = $('#' + id + ' [data-index-path="' + list[3] + '"] > .list-fields > label:last-child input');
  }
  if (target && !form.hidden) {
    form.inert = false;
    reveal(target);
    target.setCustomValidity(message);
    target.reportValidity();
    target.setCustomValidity('');
    return;
  }
  $('#error').textContent = message;
  $('#error').hidden = false;
  window.scrollTo(0, 0);
}

function read(path) {
  return path.split('.').reduce((obj, key) => obj[key], draft);
}

function write(path, value) {
  const keys = path.split('.');
  const key = keys.pop();
  const parent = keys.reduce((obj, part) => obj[part], draft);
  if (value === undefined) delete parent[key];
  else parent[key] = value;
}

function edit(input) {
  const path = input.name;
  let value = input.value;
  if (input.type === 'checkbox') value = input.checked;
  else if (path === 'posts.codeWrap' && value !== 'mobile') value = value === 'true';
  else if (input.hasAttribute('data-terms')) value = value.split(/\r?\n/).map((term) => term.trim()).filter(Boolean);
  else if (value === '' && input.hasAttribute('data-optional')) value = undefined;
  else if (input.type === 'number') value = input.valueAsNumber;
  else if (input.hasAttribute('data-number')) value = Number(value);
  write(path, value);
  if (path === 'theme.defaultColorMode') {
    previewDark = undefined;
    if (value === 'amoled') {
      draft.theme.enableAmoledDark = true;
      form.elements.namedItem('theme.enableAmoledDark').checked = true;
    }
  }
  update(input);
}

function renderPalette() {
  const palette = $('#palette');
  const colors = draft.theme.presetColors;
  palette.replaceChildren();
  colors.forEach((color, index) => {
    const swatch = document.createElement('span');
    const input = document.createElement('input');
    input.type = 'color';
    input.value = color;
    input.setAttribute('aria-label', '预设颜色 ' + (index + 1));
    input.oninput = () => {
      colors[index] = input.value;
      update();
    };
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = '×';
    remove.disabled = colors.length === 1;
    remove.setAttribute('aria-label', '移除预设颜色 ' + (index + 1));
    remove.onclick = () => {
      colors.splice(index, 1);
      renderPalette();
      update();
    };
    swatch.append(input, remove);
    palette.append(swatch);
  });
  palette.append(addButton('添加颜色', () => {
    colors.push($('#picker').value);
    renderPalette();
    update();
  }));
}

function populate() {
  draft = structuredClone(saved);
  storage.value = savedStorage;
  for (const input of form.querySelectorAll('[name]')) {
    const value = read(input.name);
    if (input.type === 'checkbox') input.checked = value;
    else if (input.type === 'radio') input.checked = input.value === String(value);
    else if (input.hasAttribute('data-terms')) input.value = value.join('\n');
    else input.value = value ?? '';
  }
  subtitle.value = draft.banner.subtitles[0] ?? '';
  subtitle.setCustomValidity('');
  extraSubtitles.value = draft.banner.subtitles.slice(1).join('\n');
  setupIconPicker(form.elements.namedItem('rightbar.announcement.icon'), { emptyLabel: '默认' });
  renderList($('#navbar-menus'), draft.navbar.menus, { onChange: update, idPattern });
  renderList($('#leftbar-menus'), draft.leftbar.menus, { onChange: update, idPattern });
  renderList($('#social-links'), draft.leftbar.socialLinks, { linkType: '社交链接', onChange: update });
  renderList($('#friend-links'), draft.leftbar.friendLinks, { linkType: '友情链接', onChange: update });
  renderOrder($('#sidebar-tools'), draft.leftbar.tools, { categories: '分类目录', tags: '标签云', recentPosts: '近期文章' }, update, 0);
  renderPalette();
  renderReading(draft, update, idPattern, readingOptions);
  renderCodePalettes(draft.posts, codeThemeOptions, update);
  update();
}

function applyAppearance() {
  const { theme, site } = draft;
  const clock = new Date().toTimeString().slice(0, 5);
  const dark = previewDark ?? isDarkMode(theme.defaultColorMode, matchMedia('(prefers-color-scheme: dark)').matches, clock, theme);
  preview.classList.toggle('darkmode', dark);
  preview.classList.toggle('amoled-dark', dark && amoledPreference(theme));
  preview.classList.toggle('immersion-color', theme.immersionColor);
  preview.classList.toggle('frosted', theme.frostedGlass);
  preview.classList.toggle('serif', theme.defaultFont === 'serif');
  preview.classList.toggle('deep-shadow', theme.cardShadow === 'big');
  $('#switch-mode').title = dark ? '切换日间模式' : '切换夜间模式';
  $('#switch-mode').setAttribute('aria-label', $('#switch-mode').title);
  const selected = theme.primaryColor.toLowerCase();
  for (const preset of themePresets) preset.setAttribute('aria-pressed', String(preset.value === selected));
  if ($('#hex').validity.valid) {
    $('#picker').value = theme.primaryColor;
    preview.style.setProperty('--themecolor', theme.primaryColor);
  }
  if ($('#radius').validity.valid) {
    $('#radius-slider').value = theme.cardRadius;
    preview.style.setProperty('--argon-card-radius', theme.cardRadius + 'px');
  }
  $('#site-title').textContent = site.title || '未命名站点';
  setImage('#site-avatar', site.author.avatar);
  $('#opacity-value').textContent = Math.round(theme.backgroundOpacity * 100) + '%';
  $('.mock-bg').style.opacity = theme.backgroundOpacity;
  setImage('.mock-bg', dark && theme.nightBgImage || theme.dayBgImage);
  setImage('.mock-cover', bannerImage(draft.banner).image, 'banner.coverImage');
}

function setImage(selector, value, key) {
  const img = $(selector);
  const src = imagePreviewUrl(value, key);
  if (src && img.getAttribute('src') === src) return;
  img.hidden = !src;
  if (!src) return img.removeAttribute('src');
  img.referrerPolicy = 'no-referrer';
  img.onerror = () => { img.hidden = true; };
  img.src = src;
}

function showPreview() {
  const { site, layout, banner, navbar, leftbar, rightbar, posts } = draft;
  $('#mock').dataset.layout = layout.mode;
  const columns = layout.postListColumns;
  const width = layout.wideWidth || desktopGrid.wideWidth;
  const listWidth = desktopListWidth(layout.mode, width);
  const cards = $('.mock-posts');
  const count = masonryColumns(String(columns), listWidth, cards.childElementCount);
  const masonry = { 1: '1', 2: 'masonry', 3: 'masonry-3' };
  cards.dataset.columns = String(columns).startsWith('masonry') ? masonry[count] : columns;
  $('.mock-posts').style.setProperty('--list-gap', 100 * layout.masonryGap / width + 'cqw');
  $('.mock-posts').dataset.style = posts.cardStyle;
  $('.mock-posts').classList.toggle('with-cover', ['both', 'list'].includes(posts.cover));
  for (const lines of document.querySelectorAll('.mock-posts .lines')) {
    lines.hidden = !posts.showExcerpt;
    lines.classList.toggle('one-line', posts.excerptLines === 1);
  }
  $('.mock-nav').classList.toggle('masked', navbar.mask);
  const { showLogo, showText } = brandVisibility(navbar.brandDisplay, navbar.logo);
  setImage('.mock-logo', showLogo ? navbar.logo : '');
  $('.mock-nav b').textContent = showText ? navbar.brandText || site.title : '';
  $('.mock-nav b').hidden = !showText;
  $('.mock-nav').classList.toggle('blur', navbar.blur);
  $('.mock-nav span').textContent = fallbackMenus ? '' : navbar.menus.map((item) => item.label).join('　');
  $('.hero').dataset.size = banner.size;
  $('.hero').classList.toggle('shapes', banner.showShapes && !banner.coverImage && !banner.transparent);
  $('.hero').classList.toggle('clear', banner.transparent);
  $('.hero').classList.toggle('shadow-title', banner.textShadow);
  $('.hero').style.setProperty('--gradient', gradients[banner.gradient]);
  $('#mock').style.setProperty('--hero-height', banner.height ? 100 * banner.height / width + 'cqw' : '36cqw');
  $('.hero strong').textContent = banner.title.trim() || site.title;
  $('.hero small').textContent = banner.subtitles[0] || '';
  $('.hero svg').toggleAttribute('hidden', !layout.showBannerWave);
  $('.mock-brand b').textContent = leftbar.title || site.title;
  $('.mock-brand small').textContent = leftbar.subtitle === placeholders.hitokoto ? '一言' : leftbar.subtitle;
  const name = leftbar.authorName.trim() || site.author.name;
  $('.mock-author i').textContent = Array.from(name)[0] || '';
  $('.mock-author b').textContent = name;
  setImage('.mock-avatar', site.author.avatar);
  $('.mock-author i').hidden = !$('.mock-avatar').hidden;
  $('.mock-author small').textContent = site.author.bio;
  $('.mock-author .lines').hidden = !draft.leftbar.showStats;
  $('.mock-footer').hidden = !draft.footer.text;
  $('.mock-footer').textContent = draft.footer.text;
  const announcement = announcementSettings(draft);
  const inRight = layout.mode === 'triple' && announcement.right;
  $('.mock-announcement').hidden = !announcement.left || inRight;
  $('.mock-announcement b').textContent = announcement.title;
  $('.mock-announcement small').textContent = announcement.content;
  const widget = (inRight && announcement.title) ||
    (rightbar.showCategories && '分类目录') || (rightbar.showTags && '标签云') || (rightbar.showRecentPosts && '近期文章');
  $('.mock-right').hidden = !widget;
  $('.mock-right b').textContent = widget || '';
  $('.mock-right small').textContent = inRight ? announcement.content : '';
  preview.showModal();
}

const { tablet, triple, wide } = layoutBreakpoints;
$('#wide-width-hint').textContent = `三栏布局从 ${triple} px 开始使用此宽度，其他布局从 ${wide} px 开始使用。`;
$('#rightbar-hint').textContent = `右侧栏仅在三栏布局且窗口宽度达到 ${triple} px 时显示。`;
$('#code-wrap-mobile').textContent = `仅窄屏（窗口宽度不足 ${tablet} px）`;

const columnHints = {
  2: `窗口宽度不足 ${tablet} px 时改为单列。`,
  masonry: `主栏宽度达到 ${masonryWidths.two} px 时显示双列，较窄时改为单列。`,
  'masonry-3': `主栏宽度达到 ${masonryWidths.three} px 时显示三列，较窄时改为单列。`,
  'masonry-auto': `按主栏可用宽度自动调整，达到 ${masonryWidths.two} px 时显示双列，超过 ${masonryWidths.autoThreeAbove} px 时显示三列。`,
};

function announcementHint(layout, position) {
  if (position === 'right') return layout === 'triple'
    ? `公告仅在窗口宽度达到 ${triple} px 时显示。窄屏和抽屉中不显示。`
    : '当前布局没有右栏，公告不会显示。可改选自动位置或切换到三栏布局。';
  if (position === 'auto' && layout === 'triple') return `宽屏显示在右栏。窗口不足 ${triple} px 时移到左栏，手机上可打开抽屉查看。`;
  return layout === 'single' ? '单栏布局中，打开侧栏抽屉即可查看公告。'
    : '公告显示在个人侧栏顶部。手机上可打开侧栏抽屉查看。';
}

// 只改变控件的可见性，切换内容源、栏目或开关时保留草稿。
function updateVisibility(editing) {
  const { theme, layout, banner, posts, rightbar } = draft;
  const source = overrides.source ?? draft.contentSource;
  $('#site-source').textContent = source === 'wordpress' ? 'WordPress' : 'Markdown';
  for (const group of form.querySelectorAll('[data-source]')) {
    group.hidden = group.dataset.source !== source && !group.contains(editing);
  }
  for (const group of form.querySelectorAll('[data-when]')) {
    const value = read(group.dataset.when);
    const visible = group.dataset.is ? group.dataset.is.split(' ').includes(String(value)) : Boolean(value);
    // 校验失败时会临时展开隐藏字段，保留正在更正的输入框。
    group.hidden = !visible && !group.contains(editing);
  }
  $('#code-palettes').dataset.mode = posts.codeThemeMode;
  $('#code-palettes').classList.toggle('transparent', posts.codeTransparent);
  $('#cover-fallback').hidden = banner.size !== 'hide' || posts.coverPosition !== 'banner';
  $('#related-order').hidden = !posts.relatedCount || posts.relatedSort === 'random';
  $('#column-hint').textContent = columnHints[layout.postListColumns] || '';
  $('#column-hint').hidden = !columnHints[layout.postListColumns];
  const hint = announcementHint(layout.mode, rightbar.announcementPosition);
  if ($('#announcement-hint').textContent !== hint) $('#announcement-hint').textContent = hint;
  if (!subtitle.validity.valid) extraSubtitles.closest('label').hidden = false;
  $('#source-choice').hidden = Boolean(overrides.source);
  $('#source-name').hidden = !overrides.source;
  const sources = form.elements.namedItem('contentSource').options;
  $('#source-name').textContent = [...sources].find((option) => option.value === source)?.textContent ?? '本机 CONTENT_SOURCE 无效';
  $('#cache-ttl').hidden = overrides.cacheTtl;
  const count = $('#recent-post-count');
  count.hidden = !rightbar.showRecentPosts && !draft.leftbar.tools.includes('recentPosts') && !count.contains(editing);
  $('#amoled-default').hidden = !theme.enableAmoledDark || theme.defaultColorMode === 'amoled';
  $('#banner-art').hidden = banner.transparent;
  $('#gradient-options').hidden = Boolean(banner.coverImage);
  $('#gradient-hint').hidden = !banner.coverImage;
  const demo = $('#loader-demo');
  const loader = /^loader(\d+)$/.exec(posts.lazyPlaceholder);
  demo.dataset.style = posts.lazyPlaceholder;
  demo.hidden = posts.lazyPlaceholder === 'none';
  const icon = demo.querySelector('img');
  icon.hidden = !loader;
  if (loader && icon.dataset.id !== loader[1]) {
    icon.dataset.id = loader[1];
    icon.src = '/public-loaders/' + loader[1] + '.svg';
  }
  $('#amoled-option').hidden = draft.theme.defaultColorMode === 'amoled';

  const fallback = source === 'wordpress' && draft.wordpress.navigation === 'source';
  if (fallback !== fallbackMenus) {
    fallbackMenus = fallback;
    $('#top-menu-title span').textContent = fallback ? '备用顶栏菜单' : '顶栏菜单';
    $('#side-menu-title span').textContent = fallback ? '备用侧栏菜单' : '侧栏菜单';
    for (const panel of form.querySelectorAll('#menu > details')) panel.open = !fallback;
  }
}

function updateActions() {
  const changed = storage.value !== savedStorage || JSON.stringify(draft) !== JSON.stringify(saved);
  discard.disabled = saving || !changed;
  // 允许直接保存以清理旧配置，警告本身不算未保存的修改。
  save.disabled = saving || (!changed && warnings.hidden);
}

function update(editing = null) {
  $('#error').hidden = true;
  updateActions();
  clearTimeout(savedTimer);
  saveLabel.textContent = saving ? '保存中' : '保存配置';

  updateVisibility(editing);
  updateImages();
  applyAppearance();
}

form.addEventListener('input', (event) => {
  if (event.target.name) edit(event.target);
});
storage.addEventListener('change', () => update());
subtitle.oninput = extraSubtitles.oninput = (event) => {
  const first = subtitle.value.trim();
  const extra = extraSubtitles.value.split('\n').map((text) => text.trim()).filter(Boolean);
  // 不能让关闭动画后隐藏的下一句悄悄替代被清空的副标题。
  subtitle.setCustomValidity(!first && extra.length ? '请填写横幅副标题，或清空其他轮播副标题。' : '');
  draft.banner.subtitles = first || extra.length ? [first, ...extra] : [];
  update(event.target);
};
function selectPrimaryColor(color) {
  $('#hex').value = color;
  edit($('#hex'));
}
$('#picker').oninput = () => selectPrimaryColor($('#picker').value);
for (const preset of themePresets) {
  preset.style.setProperty('--swatch', preset.value);
  preset.title = preset.value;
  preset.onclick = () => selectPrimaryColor(preset.value);
}
$('#radius-slider').oninput = () => {
  $('#radius').value = $('#radius-slider').value;
  edit($('#radius'));
};
$('#switch-mode').onclick = () => {
  previewDark = !preview.classList.contains('darkmode');
  applyAppearance();
};
$('#open-preview').onclick = showPreview;
$('#close-preview').onclick = () => preview.close();
preview.addEventListener('click', (event) => {
  if (event.target === preview) preview.close();
});
discard.onclick = () => {
  if (confirm('放弃所有尚未保存的更改？')) {
    previewDark = undefined;
    populate();
  }
};
window.addEventListener('beforeunload', (event) => {
  if (!discard.disabled || saving) {
    event.preventDefault();
  }
});
window.addEventListener('keydown', (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
    event.preventDefault();
    if (!save.disabled) form.requestSubmit();
  }
});

async function request(options) {
  const signal = AbortSignal.timeout(10_000);
  const response = await fetch('/api/config', { ...options, signal });
  const data = await response.json();
  signal.throwIfAborted();
  if (!response.ok) {
    showError(data.error, data.path);
    return;
  }
  if (data.apiVersion !== 1 || !['overrides', 'full'].includes(data.storage) ||
      !data.config?.posts || !data.codeThemeOptions?.length || !data.gradients ||
      !data.placeholders?.bing || !data.placeholders.hitokoto || !data.articleIdPattern || !data.readingOptions?.choices || !data.numberLimits || !data.shadowOptions) {
    showError('配置服务版本不匹配或缺少必要选项。请重启 npm run config 并刷新页面。');
    return;
  }
  saved = data.config;
  savedStorage = data.storage;
  const messages = data.warnings ?? [];
  warnings.querySelector('ul').replaceChildren(...messages.map((message) => {
    const item = document.createElement('li');
    item.textContent = message;
    return item;
  }));
  warnings.hidden = !messages.length;
  version = response.headers.get('etag');
  overrides = data.overrides;
  return data;
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (save.disabled) return;
  const invalid = form.querySelector('input:invalid, select:invalid, textarea:invalid') ||
    [...form.querySelectorAll('input:required, textarea:required')].find((input) => !input.value.trim());
  if (invalid) {
    reveal(invalid);
    const blank = invalid.validity.valid;
    if (blank) invalid.setCustomValidity('请填写内容，不能只包含空白字符。');
    invalid.reportValidity();
    if (blank) invalid.setCustomValidity('');
    return;
  }
  saving = form.inert = true;
  update();
  try {
    const data = await request({
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'If-Match': version, 'X-Config-Storage': storage.value },
      body: JSON.stringify(draft),
    });
    if (data) {
      populate();
      saveLabel.textContent = '已保存';
      savedTimer = setTimeout(() => { saveLabel.textContent = '保存配置'; }, 1800);
    }
  } catch {
    showError('保存结果未知，请检查本机配置服务是否仍在运行。');
  } finally {
    saving = form.inert = false;
    updateActions();
    if (!save.disabled) saveLabel.textContent = '保存配置';
  }
});

function choices(container, name, options) {
  for (const { label, value } of options) {
    const option = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = name;
    input.value = value;
    if (typeof value === 'number') input.dataset.number = '';
    option.append(input);
    if (name === 'layout.mode') {
      const layout = document.createElement('span');
      layout.className = 'diagram ' + value;
      option.append(layout);
    }
    option.append(label);
    container.append(option);
  }
}

async function init() {
  const data = await request();
  if (!data) return;
  placeholders = data.placeholders;
  readingOptions = data.readingOptions;
  codeThemeOptions = data.codeThemeOptions;
  gradients = data.gradients;
  for (const radio of form.querySelectorAll('[name="banner.gradient"]')) {
    radio.nextElementSibling.style.background = gradients[radio.value];
  }
  setupImages(() => ({ source: overrides.source ?? draft.contentSource, lang: draft.site.lang }), placeholders.bing);
  window.addEventListener('argon:image-preview', applyAppearance);
  idPattern = new RegExp(data.articleIdPattern);
  choices($('#color-modes'), 'theme.defaultColorMode', data.colorModes);
  choices($('#layouts'), 'layout.mode', data.layoutOptions);
  choices($('#post-lists'), 'layout.postListColumns', data.postListOptions);
  for (let i = 1; i <= readingOptions.maxExcerptLines; i++) form.elements.namedItem('posts.excerptLines').add(new Option(i + ' 行', i));
  for (let i = 1; i <= readingOptions.maxTocDepth; i++) form.elements.namedItem('posts.tocDepth').add(new Option('H' + i + ' 标题', i));
  choices($('#card-shadows'), 'theme.cardShadow', data.shadowOptions);
  for (const select of form.querySelectorAll('select[data-reading-choice]')) {
    const options = readingOptions.choices[select.name.split('.')[1]];
    for (const [value, label] of Object.entries(options)) select.add(new Option(label, value));
  }
  for (const input of form.querySelectorAll('input[type="number"], input[type="range"]')) {
    const { min, max, step } = data.numberLimits[input.name || input.dataset.limits];
    if (min != null) input.min = min;
    if (max != null) input.max = max;
    if (!input.step) input.step = step;
  }
  const scale = data.numberLimits['posts.zoomScale'];
  $('#zoom-range').textContent = '（' + scale.min + '–' + scale.max + '）';
  for (const zone of Intl.supportedValuesOf('timeZone')) $('#zones').append(new Option(zone));
  populate();
  form.hidden = false;
  $('#switch-mode').disabled = $('#open-preview').disabled = false;
}

init().catch(() => {
  showError('无法载入配置，请确认 npm run config 正在运行并刷新页面。');
});
