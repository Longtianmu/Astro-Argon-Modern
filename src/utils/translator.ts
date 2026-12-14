import type { Message, themeMessages } from './i18n-messages.ts';

/** 每份译文独立持有复数规则，替换或测试语言时无需重载站点配置。 */
export function createTranslator({ locale, messages }: ReturnType<typeof themeMessages>) {
  const plurals = new Intl.PluralRules(locale);

  function t(key: Message, values?: Record<string, string | number>): string {
    const entry = messages[key] ?? key;
    let text: string;
    if (typeof entry === 'string') text = entry;
    else {
      const form = plurals.select(Number(values?.count));
      text = form === 'one' ? entry.one : form === 'few' && entry.few ? entry.few : entry.other;
    }
    return values ? text.replace(/\{(\w+)\}/g, (match, name) => String(values[name] ?? match)) : text;
  }

  function footnoteBackLabel(index: number, occurrence: number) {
    const number = String(index + 1) + (occurrence > 1 ? '-' + occurrence : '');
    return t('返回脚注引用 {number}', { number });
  }

  /** 仅替换对应字段的出厂文案。菜单、文章和站长自定义的文字保持原样。 */
  function translateDefault(value: string, original: Message): string {
    return value === original ? t(original) : value;
  }

  function quantity(count: number, unit: '篇文章' | '篇' | '个分类' | '个标签' | '个结果' | '字' | '小时' | '分钟') {
    const number = locale === 'ru' ? String(count).replace('.', ',') : String(count);
    return number + ' ' + t(unit, { count });
  }

  /** 归档只本地化可见标签，URL 和筛选值始终使用站点日期。 */
  function archiveDate(date: string, monthOnly = false): string {
    if (locale.startsWith('zh')) {
      if (monthOnly) return date.slice(5) + ' 月';
      return date.length === 4 ? date + ' 年' : date.replace('-', ' 年 ') + ' 月';
    }
    if (date.length === 4) return date;
    return new Intl.DateTimeFormat(locale, {
      month: 'short', year: monthOnly ? undefined : 'numeric', timeZone: 'UTC',
    }).format(new Date(date + '-01T00:00:00Z'));
  }

  return { themeLocale: locale, t, footnoteBackLabel, translateDefault, quantity, archiveDate };
}
