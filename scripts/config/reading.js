/** “文章与阅读”中的有序选项和永久文章 ID 规则。动态控件直接修改草稿。 */
const metadata = {
  published: '发布时间', updated: '更新时间', author: '作者', categories: '所属分类', words: '字数', reading: '预计阅读时长',
};
const channels = {
  wechat: '微信', douban: '豆瓣', qq: 'QQ', qzone: 'QQ 空间', weibo: '微博',
  facebook: 'Facebook', twitter: 'Twitter', telegram: 'Telegram', copy: '复制链接',
};

function button(text, run, label = text) {
  const node = document.createElement('button');
  node.type = 'button';
  node.textContent = text;
  node.setAttribute('aria-label', label);
  node.onclick = run;
  return node;
}

function row(className, ...children) {
  const node = document.createElement('div');
  node.className = className;
  node.append(...children);
  return node;
}

export function renderOrder(container, values, labels, onChange, minimum = null) {
  function draw(focus) {
    container.replaceChildren();
    const items = [...values, ...Object.keys(labels).filter((id) => !values.includes(id))];
    items.forEach((id, index) => {
      const label = document.createElement('label');
      label.textContent = labels[id];
      const enabled = index < values.length;
      if (minimum !== null) {
        const toggle = document.createElement('input');
        toggle.type = 'checkbox';
        toggle.checked = enabled;
        toggle.disabled = enabled && values.length === minimum;
        toggle.onchange = () => {
          if (toggle.checked) values.push(id);
          else values.splice(index, 1);
          draw(id);
          onChange();
        };
        label.className = 'toggle';
        label.append(toggle);
      }
      function move(delta) {
        [values[index], values[index + delta]] = [values[index + delta], values[index]];
        draw(id);
        onChange();
      }
      const up = button('↑', () => move(-1), '上移' + labels[id]);
      const down = button('↓', () => move(1), '下移' + labels[id]);
      up.disabled = !enabled || index === 0;
      down.disabled = !enabled || index === values.length - 1;
      const item = row('order-row', label, up, down);
      container.append(item);
      if (focus === id) item.querySelector(':enabled')?.focus({ preventScroll: true });
    });
  }
  draw();
}

const switches = {
  autoCover: '提取正文首图', showToc: '目录', showPublished: '发布时间', showAuthor: '作者',
  showCategories: '所属分类', showUpdated: '更新时间', simpleMeta: '简洁信息', showWordCount: '字数', showReadingTime: '预计阅读时长',
  showShare: '分享', showDonation: '赞赏',
};

function ruleFields(rule, onChange) {
  const fields = row('fields');
  function field(title, control) {
    const label = document.createElement('label');
    label.append(title, control);
    fields.append(label);
    return label;
  }
  function change(key, value) {
    if (value === undefined) delete rule[key];
    else rule[key] = value;
    onChange();
  }
  function choice(key, title, choices) {
    const select = document.createElement('select');
    select.add(new Option('沿用全局', ''));
    for (const [value, text] of Object.entries(choices)) select.add(new Option(text, value));
    select.value = String(rule[key] ?? '');
    select.onchange = () => {
      const value = select.value;
      change(key, value === '' ? undefined : value === 'true' ? true : value === 'false' ? false : value);
    };
    field(title, select);
  }
  choice('cover', '封面范围', { both: '列表和正文', list: '仅列表', detail: '仅正文', none: '隐藏' });
  choice('coverPosition', '详情页封面位置', { card: '正文卡片顶部', banner: '替换顶部横幅' });
  for (const [key, label] of Object.entries(switches)) choice(key, label, { true: '开启', false: '关闭' });

  choice('hideReadingScope', '使用 [hide_reading_time] 时隐藏', { row: '字数和阅读时长', time: '仅阅读时长' });
  choice('simpleMetaScope', '简洁模式适用范围', { both: '列表和详情', detail: '仅详情' });
  choice('outdatedMode', '过时提醒', { always: '始终显示', never: '始终隐藏' });
  const days = document.createElement('input');
  days.type = 'number';
  days.min = '-1';
  days.placeholder = '沿用全局';
  days.value = rule.outdatedDays ?? '';
  days.oninput = () => change('outdatedDays', days.value ? days.valueAsNumber : undefined);
  field('提醒天数（0 或 -1 关闭）', days);
  const note = document.createElement('textarea');
  note.placeholder = '留空关闭，支持与全局附言相同的变量';
  note.value = rule.footerNote ?? '';
  note.oninput = () => change('footerNote', note.value);
  const inherit = document.createElement('input');
  inherit.type = 'checkbox';
  inherit.checked = rule.footerNote === undefined;
  note.disabled = inherit.checked;
  inherit.onchange = () => {
    note.disabled = inherit.checked;
    change('footerNote', inherit.checked ? undefined : note.value);
  };
  field('沿用全局附言', inherit).className = 'toggle';
  field('本文附言', note).className = 'wide';
  return fields;
}

function renderRules(container, rules, onChange, pattern) {
  const input = document.createElement('input');
  input.placeholder = 'md/文章永久 ID 或 wp/数字';
  input.setAttribute('aria-label', '永久文章 ID');
  const list = row('stack');
  function addItem(id, open) {
    const details = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = id;
    const remove = button('移除规则', () => {
      delete rules[id];
      details.remove();
      onChange();
    }, '移除规则 ' + id);
    remove.className = 'action';
    details.open = open;
    details.append(summary, ruleFields(rules[id], onChange), remove);
    list.prepend(details);
  }
  function add() {
    const id = input.value.trim();
    if (!pattern.test(id) || Object.hasOwn(rules, id)) {
      input.setCustomValidity(Object.hasOwn(rules, id) ? '这篇文章已有规则。' : '请填写有效的永久文章 ID，例如 md/welcome 或 wp/123。');
      input.reportValidity();
      input.setCustomValidity('');
      return;
    }
    rules[id] = {};
    addItem(id, true);
    input.value = '';
    onChange();
  }
  input.onkeydown = (event) => {
    if (!event.isComposing && event.key === 'Enter') {
      event.preventDefault();
      add();
    }
  };
  container.replaceChildren(row('rule-row', input, button('添加规则', add)), list);
  for (const id of Object.keys(rules)) addItem(id, false);
}

export function renderReading(draft, update, idPattern) {
  renderOrder(document.getElementById('meta-order'), draft.posts.metaOrder, metadata, update);
  renderOrder(document.getElementById('share-order'), draft.posts.shareChannels, channels, update, 1);
  renderRules(document.getElementById('article-rules'), draft.articleOverrides, update, idPattern);
}
