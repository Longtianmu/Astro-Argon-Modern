/** 明暗主题各自维护一个草稿。预览只发送单侧配色，不提交文章或站点资料。 */
const labels = {
  foreground: '普通文本', background: '背景', keyword: '关键字', string: '字符串',
  variable: '变量', function: '函数', comment: '注释',
};

function drawSample(pre, { fg, bg, image, tokens }) {
  pre.style.backgroundImage = image || 'none';
  pre.style.color = fg;
  pre.style.backgroundColor = bg;
  pre.replaceChildren();
  for (const line of tokens) {
    const row = document.createElement('span');
    for (const token of line) {
      const span = document.createElement('span');
      span.textContent = token.content;
      span.style.color = token.color;
      if (token.fontStyle & 1) span.style.fontStyle = 'italic';
      if (token.fontStyle & 2) span.style.fontWeight = 'bold';
      span.style.textDecoration = [token.fontStyle & 4 && 'underline', token.fontStyle & 8 && 'line-through'].filter(Boolean).join(' ');
      row.append(span);
    }
    pre.append(row);
  }
}

function paletteEditor(type, palette, themes, update) {
  const mode = type === 'light' ? '浅色' : '深色';
  const panel = document.createElement('div');
  panel.className = 'code-palette';
  panel.dataset.side = type;
  panel.innerHTML = `
    <label>${mode}配色<select></select></label>
    <div class="sample-paper"><pre aria-label="${mode}配色示例"></pre></div>
    <p class="palette-error" role="alert" hidden></p>
    <details>
      <summary>自定义${mode}配色</summary>
      <div class="code-colors"></div>
      <label>注释字形<select>
        <option value="">跟随主题</option><option value="italic">斜体</option><option value="normal">常规</option>
      </select></label>
      <div class="code-import">
        <input type="file" accept=".json,application/json" hidden>
        <button type="button">导入 VS Code JSON</button>
        <button type="button">移除导入</button>
      </div>
      <p class="hint">导入独立主题文件，需包含 tokenColors，不能引用其他文件。自定义颜色优先于主题。</p>
      <button class="reset-colors" type="button">恢复主题原色和字形</button>
    </details>`;
  const [select, style] = panel.querySelectorAll('select');
  const [upload, remove, reset] = panel.querySelectorAll('button');
  const file = panel.querySelector('[type=file]');
  const pre = panel.querySelector('pre');
  const error = panel.querySelector('.palette-error');
  const colors = panel.querySelector('.code-colors');
  const inputs = new Map();
  for (const name of ['JetBrains', 'Argon', 'base16', 'Shiki']) {
    const group = document.createElement('optgroup');
    group.label = name;
    for (const theme of themes) {
      if (theme.type === type && (theme.group ?? 'Shiki') === name) group.append(new Option(theme.displayName, theme.id));
    }
    if (group.children.length) select.append(group);
  }
  function populate() {
    select.querySelector('[value=custom]')?.remove();
    if (palette.custom) select.add(new Option('已导入 · ' + (palette.custom.name || mode + '主题'), 'custom'));
    select.value = palette.theme;
    remove.hidden = !palette.custom;
    style.value = palette.colors.commentStyle ?? '';
    for (const [key, { field, picker }] of inputs) {
      field.value = palette.colors[key] ?? '';
      picker.value = field.value || '#808080';
      picker.title = field.value;
    }
  }

  let request;
  let timer;
  async function preview(custom) {
    request?.abort();
    const controller = request = new AbortController();
    error.hidden = true;
    try {
      const next = custom ? { ...palette, theme: 'custom', custom } : palette;
      const response = await fetch('/api/code-preview', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type, palette: next }), signal: controller.signal,
      });
      const data = await response.json();
      if (controller.signal.aborted || !panel.isConnected) return;
      if (!response.ok) throw new Error(data.error);
      if (custom) {
        Object.assign(palette, data.palette);
        populate();
        update();
      }
      drawSample(pre, data);
      for (const [key, { field, picker }] of inputs) {
        const value = data.swatches[key];
        if (!field.value && value) {
          picker.value = value.length <= 5 ? value.slice(0, 4).replace(/[a-f0-9]/gi, '$&$&') : value.slice(0, 7);
          picker.title = '主题色 ' + value;
        }
      }
    } catch (cause) {
      if (controller.signal.aborted) return;
      error.textContent = cause.message;
      error.hidden = false;
    }
  }
  function change() {
    update();
    clearTimeout(timer);
    request?.abort();
    timer = setTimeout(preview, 100);
  }
  select.onchange = () => { palette.theme = select.value; change(); };
  style.onchange = () => {
    if (style.value) palette.colors.commentStyle = style.value;
    else delete palette.colors.commentStyle;
    change();
  };
  for (const [key, label] of Object.entries(labels)) {
    const row = document.createElement('div');
    row.innerHTML = `<label>${label}<input type="color" aria-label="${mode}${label}选色"></label>
      <input type="text" maxlength="7" placeholder="跟随主题" pattern="#[0-9a-fA-F]{6}" aria-label="${mode}${label}色值" title="使用 # 开头的六位十六进制色值，留空跟随主题">`;
    const [picker, field] = row.querySelectorAll('input');
    inputs.set(key, { field, picker });
    field.oninput = () => {
      if (!field.validity.valid) return;
      if (field.value) palette.colors[key] = field.value;
      else delete palette.colors[key];
      picker.value = field.value || '#808080';
      picker.title = field.value;
      change();
    };
    picker.oninput = () => { field.value = picker.value; field.oninput(); };
    colors.append(row);
  }
  reset.onclick = () => { palette.colors = {}; populate(); change(); };
  remove.onclick = () => {
    delete palette.custom;
    if (palette.theme === 'custom') palette.theme = 'github-' + type;
    populate();
    change();
  };
  upload.onclick = () => file.click();
  file.onchange = async () => {
    const selected = file.files[0];
    if (!selected) return;
    file.value = '';
    clearTimeout(timer);
    try {
      if (selected.size > 512 * 1024) throw new Error('主题文件超过 512 KB。');
      const theme = JSON.parse(await selected.text());
      if (!theme || typeof theme !== 'object') throw new SyntaxError();
      await preview(theme);
    } catch (cause) {
      error.textContent = cause instanceof SyntaxError ? '无法读取 JSON，请选择不带注释的独立主题文件。' : cause.message;
      error.hidden = false;
    }
  };
  populate();
  timer = setTimeout(preview, 0);
  return panel;
}

export function renderCodePalettes(posts, choices, update) {
  const container = document.getElementById('code-palettes');
  container.replaceChildren(...['light', 'dark'].map((type) =>
    paletteEditor(type, posts.codePalettes[type], choices, update)));
}
