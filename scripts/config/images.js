/** 图片选择只修改当前表单草稿。外部地址由用户明确点击后才发起预览请求。 */
const approved = new Set();
const fields = new Map();
let bingPreview = '';
let bingPlaceholder;

function isBingBanner(key, value, marker = bingPlaceholder) {
  return key === 'banner.coverImage' && value === marker;
}

function remoteUrl(value) {
  if (!/^(?:https?:)?\/\//i.test(value)) return '';
  try {
    const url = new URL(value, 'https://example.invalid');
    return url.username || url.password ? '' : url.href;
  } catch {
    return '';
  }
}

export function imagePreviewUrl(value = '', key = '', marker = bingPlaceholder) {
  const path = value.trim();
  if (!path) return '';
  if (isBingBanner(key, path, marker)) return bingPreview;
  if (/^data:image\//i.test(path)) return path;
  if (/^(?:[a-z][\w+.-]*:|\/\/)/i.test(path)) {
    const url = remoteUrl(path);
    return approved.has(url) ? url : '';
  }
  const filename = path.split(/[?#]/)[0].replace(/^\//, '');
  if (!filename || filename.includes('\\') || filename.split('/').some((part) => part.startsWith('.'))) return '';
  return '/api/images/' + filename;
}

function action(text, handler) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = text;
  button.onclick = handler;
  return button;
}

function setValue(input, value) {
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

function createPicker() {
  const dialog = document.createElement('dialog');
  dialog.id = 'image-picker';
  dialog.setAttribute('aria-labelledby', 'image-picker-title');
  dialog.innerHTML = [
    '<div><h2 id="image-picker-title">选择站内图片</h2><button type="button">关闭</button></div>',
    '<p class="hint">可选图片来自 public 目录。添加文件后，重新打开即可选择。</p>',
    '<input type="search" aria-label="搜索图片" placeholder="按文件名或目录搜索" autofocus>',
    '<p role="status"></p><div class="image-grid"></div>',
  ].join('');
  document.body.append(dialog);
  const search = dialog.querySelector('input');
  const status = dialog.querySelector('[role="status"]');
  const grid = dialog.querySelector('.image-grid');
  dialog.querySelector('button').onclick = () => dialog.close();

  return async (input, name) => {
    dialog.querySelector('h2').textContent = '选择图片 · ' + name;
    grid.replaceChildren();
    search.value = '';
    search.oninput = null;
    status.textContent = '正在读取图片…';
    dialog.showModal();
    const controller = new AbortController();
    dialog.addEventListener('close', () => controller.abort(), { once: true });
    try {
      const response = await fetch('/api/images', { signal: controller.signal });
      if (!response.ok) throw new Error();
      const images = await response.json();
      if (controller.signal.aborted) return;
      search.oninput = () => {
        const query = search.value.trim().toLowerCase();
        const results = images.filter((path) => decodeURIComponent(path).toLowerCase().includes(query));
        status.textContent = results.length ? '共 ' + results.length + ' 张图片' : '没有符合条件的图片';
        grid.replaceChildren();
        for (const path of results) {
          const tile = action('', () => {
            setValue(input, path);
            dialog.close();
          });
          const image = new Image();
          image.loading = 'lazy';
          image.alt = '';
          image.src = imagePreviewUrl(path);
          const caption = document.createElement('span');
          caption.textContent = decodeURIComponent(path);
          tile.setAttribute('aria-pressed', String(input.value === path));
          tile.append(image, caption);
          grid.append(tile);
        }
      };
      search.oninput();
    } catch {
      if (!controller.signal.aborted) status.textContent = '读取失败，请检查 public 目录后重试。';
    }
  };
}

export function setupImages(bingSettings, marker) {
  if (fields.size) return;
  bingPlaceholder = marker;
  const pick = createPicker();
  for (const key of ['banner.coverImage', 'theme.dayBgImage', 'theme.nightBgImage', 'navbar.logo', 'site.author.avatar', 'posts.donation.qrCode']) {
    const input = document.querySelector('input[name="' + key + '"]');
    const label = input.closest('label');
    const name = label.textContent.trim();
    const wrapper = document.createElement('div');
    wrapper.className = 'image-field ' + label.className;
    label.replaceWith(wrapper);
    const actions = document.createElement('div');
    actions.className = 'image-actions';
    const thumb = new Image();
    thumb.alt = name + '预览';
    thumb.referrerPolicy = 'no-referrer';
    const preview = action('预览外链', async () => {
      const value = input.value.trim();
      if (isBingBanner(key, value)) {
        preview.disabled = true;
        error.textContent = '正在获取必应每日一图…';
        try {
          const response = await fetch('/api/bing-preview', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(bingSettings()),
          });
          if (!response.ok) throw new Error();
          const { url } = await response.json();
          if (input.value.trim() !== value) return;
          if (!url) throw new Error();
          bingPreview = url;
          error.textContent = '';
        } catch {
          if (input.value.trim() === value) error.textContent = '无法获取必应每日一图，请稍后重试。';
          return;
        } finally {
          preview.disabled = false;
        }
      } else {
        const url = remoteUrl(value);
        if (!url) return;
        approved.add(url);
      }
      updateImages();
      window.dispatchEvent(new Event('argon:image-preview'));
    });
    const choose = action('选择站内图片', () => pick(input, name));
    choose.setAttribute('aria-label', name + '，选择站内图片');
    const clear = action('清除', () => setValue(input, ''));
    clear.setAttribute('aria-label', '清除' + name);
    const error = document.createElement('span');
    error.className = 'hint';
    error.setAttribute('role', 'status');
    thumb.onerror = () => {
      thumb.hidden = true;
      if (isBingBanner(key, input.value.trim())) {
        bingPreview = '';
        thumb.removeAttribute('src');
        preview.hidden = false;
      }
      error.textContent = '无法预览，请检查图片地址。';
    };
    actions.append(thumb, choose, preview, clear, error);
    wrapper.append(label, actions);
    fields.set(input, { thumb, preview, clear, error });
  }
}

export function updateImages() {
  for (const [input, { thumb, preview, clear, error }] of fields) {
    const value = input.value.trim();
    const src = imagePreviewUrl(value, input.name);
    preview.hidden = !isBingBanner(input.name, value) && (!!src || !remoteUrl(value));
    clear.hidden = !value || input.required;
    if (thumb.getAttribute('src') === src) continue;
    error.textContent = '';
    thumb.hidden = !src;
    if (src) thumb.src = src;
    else thumb.removeAttribute('src');
  }
}
