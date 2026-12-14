/** 本机配置页中的动态列表（导航菜单、社交链接、预设颜色与图标选择器）。 */
const targets = {
  href: ['链接', '链接地址', '/archives'],
  post: ['文章', '文章永久 ID', 'md/welcome 或 wp/42'],
  category: ['分类', '分类名称或短名', '前端工程'],
  tag: ['标签', '标签名称或短名', 'Astro'],
  children: ['分组', '分组链接（可选）', '留空只展开子菜单'],
};

const icons = {
  up: 'M12 19V5m-6 6 6-6 6 6',
  down: 'M12 5v14m-6-6 6 6 6-6',
  remove: 'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  add: 'M12 5v14M5 12h14',
};

const menuIcons = {
  'fa fa-home': '首页',
  'fa fa-archive': '归档',
  'ni ni-folder-17': '分类',
  'fa fa-tags': '标签',
  'ni ni-book-bookmark': '文章',
  'ni ni-calendar-grid-58': '日历',
  'fa fa-user': '个人资料',
  'fa fa-link': '链接',
  'fa fa-search': '搜索',
  'ni ni-bell-55': '铃铛',
  'fa fa-bullhorn': '公告',
  'ni ni-bulb-61': '灯泡',
  'ni ni-chat-round': '留言',
  'ni ni-favourite-28': '爱心',
};

const socialIcons = {
  'fa fa-github': 'GitHub',
  'fa fa-envelope': '邮件',
  'fa fa-rss': 'RSS 订阅',
  'fa fa-globe': '个人网站',
  'fa fa-weixin': '微信',
  'fa fa-weibo': '微博',
  'fa fa-qq': 'QQ',
  'fa fa-telegram': 'Telegram',
  'fa fa-twitter': 'Twitter',
  'fa fa-youtube': 'YouTube',
  'fa fa-instagram': 'Instagram',
  'fa fa-facebook': 'Facebook',
};

function element(tag, className, text = '') {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

/** 原输入框保留配置值和已有监听，仅在自定义图标时显示。 */
export function setupIconPicker(input, { social = false, emptyLabel = '无图标' } = {}) {
  let picker = input.closest('.icon-picker');
  if (!picker) {
    const label = input.closest('label');
    picker = element('div', 'icon-picker');
    label.before(picker);
    input.replaceWith(document.createElement('select'));
    input.setAttribute('aria-label', '自定义图标');
    picker.append(label, input);
  }
  const select = picker.querySelector('select');
  select.required = input.required;
  select.replaceChildren(new Option(input.required ? '选择图标' : emptyLabel, ''));
  for (const group of social ? [socialIcons, menuIcons] : [menuIcons, socialIcons]) {
    for (const [value, text] of Object.entries(group)) select.add(new Option(text, value));
  }
  select.add(new Option('自定义', 'custom'));
  select.value = input.value;
  if (select.selectedIndex === -1) select.value = 'custom';
  input.hidden = input.readOnly = select.value !== 'custom';
  select.onchange = () => {
    input.hidden = input.readOnly = select.value !== 'custom';
    if (!input.hidden) {
      input.focus();
      input.select();
      return;
    }
    input.value = select.value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };
}

function action(icon, label, run, disabled = false) {
  const button = element('button', `list-${icon}`);
  button.type = 'button';
  button.title = label;
  button.setAttribute('aria-label', label);
  button.disabled = disabled;
  button.addEventListener('click', run);
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', icons[icon]);
  svg.append(path);
  button.append(svg);
  if (icon === 'add') {
    button.classList.add('action');
    button.append(label);
  }
  return button;
}

export function addButton(label, run) {
  return action('add', label, run);
}

/** 文本修改直接写入草稿，只有调整列表结构时才重绘。 */
export function renderList(container, items, { linkType, onChange, idPattern }) {
  const social = linkType === '社交链接';
  container.classList.add('config-list');

  function field(item, key, title, placeholder, required = true) {
    const label = element('label', 'list-field', title);
    const input = document.createElement('input');
    input.type = 'text';
    input.placeholder = placeholder;
    input.required = required;
    input.value = item[key] ?? '';
    if (key === 'post') {
      const checkId = () => input.setCustomValidity(idPattern.test(input.value.trim()) ? '' : '请填写文章永久 ID，例如 md/welcome 或 wp/42。');
      input.addEventListener('input', checkId);
      checkId();
    }
    input.addEventListener('input', () => {
      if (!required && !input.value) delete item[key];
      else item[key] = input.value;
      onChange();
    });
    label.append(input);
    return label;
  }

  function destination(item, kind) {
    const label = element('label', 'list-field', '指向');
    const select = document.createElement('select');
    for (const [value, [name]] of Object.entries(targets)) select.add(new Option(name, value));
    select.value = kind;
    select.addEventListener('change', () => {
      const next = select.value;
      if (item.children && !confirm('更改分组类型将移除所有子菜单，继续吗？')) {
        select.value = kind;
        return;
      }
      // 分组与普通链接可共用 href；切换到文章、分类或标签时移除链接专属字段。
      const reference = kind === 'href' || kind === 'children' ? '' : item[kind];
      if (kind !== 'href') delete item[kind];
      if (next === 'children') {
        if (!item.href) delete item.href;
        item.children = [{ label: '', href: '' }];
      } else if (next === 'href') {
        item.href ??= '';
      } else {
        delete item.href;
        delete item.external;
        item[next] = reference;
      }
      refresh(item.children?.[0] ?? item);
    });
    label.append(select);
    return label;
  }

  function external(item) {
    const label = element('label', 'toggle list-external', '在新标签页打开');
    const check = document.createElement('input');
    check.type = 'checkbox';
    check.setAttribute('role', 'switch');
    check.checked = Boolean(item.external);
    check.addEventListener('change', () => {
      if (check.checked) item.external = true;
      else delete item.external;
      onChange();
    });
    label.append(check);
    return label;
  }

  function refresh(focusItem = null) {
    draw(focusItem);
    onChange();
  }

  function draw(focusItem) {
    let focus;
    function branch(entries, parent, ancestors = []) {
      const list = element('div', 'list-branch');
      entries.forEach((item, index) => {
        const kind = item.children ? 'children' : Object.keys(targets).find((key) => key in item);
        const path = [...ancestors, index];
        const position = path.map((i) => i + 1).join('.');
        const name = `${linkType ?? (item.children ? '分组' : '菜单项')} ${position}`;
        const card = element('div', 'list-item');
        card.dataset.indexPath = path.join('.children.');
        card.setAttribute('role', 'group');
        card.setAttribute('aria-label', name);
        const bar = element('div', 'list-bar');
        bar.append(element('span', 'list-position', name));
        const newTab = !linkType && (kind === 'href' || item.children) && external(item);
        if (newTab) bar.append(newTab);

        function move(to) {
          entries.splice(index, 1);
          entries.splice(to, 0, item);
          refresh(item);
        }
        function remove() {
          if (parent && entries.length === 1) {
            if (!confirm('删除此项及下级菜单后，上级分组将变为普通链接。继续吗？')) return;
            delete parent.children;
            parent.href ??= '';
          } else if (item.children && !confirm('删除此分组及其所有子菜单吗？')) return;
          entries.splice(index, 1);
          refresh(entries[index] ?? entries[index - 1] ?? parent);
        }
        const buttons = element('div', 'list-actions');
        buttons.append(
          action('up', '上移' + name, () => move(index - 1), index === 0),
          action('down', '下移' + name, () => move(index + 1), index === entries.length - 1),
          action('remove', '删除' + name, remove),
        );
        bar.append(buttons);

        const fields = element('div', 'fields list-fields');
        const title = field(item, 'label', '名称', social ? 'GitHub' : linkType ? '站点名称' : '首页');
        if (item === focusItem) focus = title.querySelector('input');
        const icon = field(item, 'icon', '图标', social ? 'fa fa-github' : linkType ? 'fa fa-link' : 'fa fa-home', false);
        fields.append(title, icon);
        setupIconPicker(icon.querySelector('input'), { social });
        if (!linkType) fields.append(destination(item, kind));
        const [, caption, example] = targets[kind];
        const target = field(item, item.children ? 'href' : kind, caption,
          social ? 'https://github.com/' : linkType ? 'https://example.com/' : example, !item.children);
        if (linkType) target.classList.add('wide');
        fields.append(target);
        if (item.children && newTab) {
          const updateNewTab = () => { newTab.hidden = !item.href?.trim(); };
          target.addEventListener('input', updateNewTab);
          updateNewTab();
        }
        card.append(bar, fields);
        if (item.children) card.append(branch(item.children, item, path));
        list.append(card);
      });
      const add = addButton(linkType ? '添加' + linkType : parent ? '添加子菜单' : '添加菜单项', () => {
        const item = { label: '', href: '' };
        entries.push(item);
        refresh(item);
      });
      list.append(add);
      if (!parent && !entries.length) focus = add;
      return list;
    }
    container.replaceChildren(branch(items));
    if (focusItem !== undefined) focus?.focus();
  }

  draw();
}
