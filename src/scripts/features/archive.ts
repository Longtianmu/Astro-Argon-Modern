/** 静态归档页按 URL ?date= 参数筛选时间线与目录。 */
import { t, quantity } from '../../utils/i18n.ts';
import { byId, queryAll } from '../core/dom';

/** 静态页面在目录初始化前应用 URL 日期。动态页已在服务端选好文章。 */
export function initArchive() {
  // 正文中也可能存在同名标题。目录只认归档根节点，不依赖筛选表单是否显示。
  const timeline = document.querySelector<HTMLElement>('#archive-timeline[data-archive-timeline]');
  if (!timeline) return;
  if (!import.meta.env.WORDPRESS) filterTimeline(timeline);
  return { root: timeline, selector: 'h2[id], h3[id]', offset: 100 };
}

function filterTimeline(timeline: HTMLElement) {
  const date = new URLSearchParams(location.search).get('date');
  if (!date) return;

  const valid = /^\d{4}(?:-\d{2}){0,2}$/.test(date);
  let total = 0;
  for (const year of queryAll('[data-year]', timeline)) {
    let count = 0;
    for (const month of queryAll('[data-month]', year)) {
      let matches = 0;
      for (const row of queryAll('li', month)) {
        row.hidden = !valid || !row.querySelector('time')!.dateTime.startsWith(date);
        if (!row.hidden) matches++;
      }
      month.hidden = matches === 0;
      count += matches;
    }
    year.hidden = count === 0;
    year.querySelector('small')!.textContent = quantity(count, '篇');
    total += count;
  }
  for (const link of queryAll<HTMLAnchorElement>('nav a', timeline)) {
    const hidden = Boolean(byId(link.hash.slice(1))?.closest('[hidden]'));
    (link.closest('li') ?? link).hidden = hidden;
  }
  for (const nav of queryAll('nav', timeline)) nav.hidden = nav.querySelectorAll('a:not([hidden])').length <= 1;
  // 原版布局只在访问旧的日期筛选链接时显示表单，关闭月份节点后也能回显原月份。
  const filter = timeline.querySelector<HTMLSelectElement>('#archive-date');
  if (!filter) return;
  if (filter.form) filter.form.hidden = false;
  filter.value = total || date.length === 10 ? date : '';
  if (valid && filter.selectedIndex === -1) filter.add(new Option(date, date, true, true));
  byId('archive-reset')!.hidden = false;
  byId('archive-status')!.textContent = total ? date + ' · ' + quantity(total, '篇文章') : t('该日期没有文章');
}
