/** 增强正文内的选项卡交互；脚本未加载时各节内容仍保留标题并完整展示。 */
import { t } from '../../utils/i18n.ts';
import { markElementBound, queryAll } from '../core/dom';

const selectPanel = new WeakMap<HTMLElement, () => void>();

export function revealArticleTab(panel: HTMLElement) {
  const select = selectPanel.get(panel);
  if (select) select();
  else panel.dataset.anchorTab = '';
}

export function initArticleTabs(onTabChange: () => void) {
  const groups = queryAll('.argon-prose .argon-tabs');
  groups.forEach((group, groupIndex) => {
    const panels = queryAll(':scope > .argon-tab', group);
    if (!panels.length || !markElementBound(group)) return;
    const list = document.createElement('div');
    list.className = 'argon-tab-list';
    list.setAttribute('role', 'tablist');
    list.setAttribute('aria-label', t('内容选项'));
    const buttons = panels.map((panel, index) => {
      const title = panel.querySelector<HTMLElement>(':scope > .argon-tab-title');
      const button = document.createElement('button');
      panel.id ||= `argon-panel-${groupIndex + 1}-${index + 1}`;
      button.id = title?.id || panel.id + '-tab';
      button.type = 'button';
      button.textContent = title?.textContent?.trim() || t('选项') + ' ' + (index + 1);
      title?.remove();
      button.setAttribute('role', 'tab');
      button.setAttribute('aria-controls', panel.id);
      panel.setAttribute('role', 'tabpanel');
      panel.setAttribute('aria-labelledby', button.id);
      panel.tabIndex = 0;
      list.append(button);
      return button;
    });
    group.prepend(list);

    function select(index: number) {
      panels.forEach((panel, i) => {
        panel.hidden = i !== index;
        buttons[i].tabIndex = i === index ? 0 : -1;
        buttons[i].setAttribute('aria-selected', String(i === index));
      });
      // 等高面板切换不会触发正文的 ResizeObserver，也需要更新目录高亮。
      onTabChange();
    }
    buttons.forEach((button, index) => {
      const activate = () => select(index);
      selectPanel.set(panels[index], activate);
      selectPanel.set(button, activate);
      button.addEventListener('click', activate);
      button.addEventListener('keydown', (event) => {
        let next: number;
        switch (event.key) {
          case 'ArrowLeft': next = (index + buttons.length - 1) % buttons.length; break;
          case 'ArrowRight': next = (index + 1) % buttons.length; break;
          case 'Home': next = 0; break;
          case 'End': next = buttons.length - 1; break;
          default: return;
        }
        event.preventDefault();
        select(next);
        buttons[next].focus();
      });
    });
    const target = panels.findIndex((panel) => panel.hasAttribute('data-anchor-tab') || panel.matches(':target') || panel.querySelector(':target'));
    const initial = panels.findIndex((panel) => panel.classList.contains('argon-tab-selected'));
    select(target >= 0 ? target : Math.max(0, initial));
  });
}
