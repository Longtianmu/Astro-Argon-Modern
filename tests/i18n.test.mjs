import assert from 'node:assert/strict';
import test from 'node:test';
import { createDateFormatters } from '../src/utils/date-format.ts';
import { createTranslator } from '../src/utils/translator.ts';
import { themeMessages } from '../src/utils/i18n-messages.ts';

const ui = (lang) => createTranslator(themeMessages(lang));

test('同一时刻可分别按站点时区和夏令时计算归档日期和 PHP 时间', () => {
  const asia = createDateFormatters('Asia/Taipei');
  const us = createDateFormatters('America/Los_Angeles');
  const instant = new Date('2026-06-01T00:30:00Z');
  assert.equal(asia.formatDate(instant), '2026-06-01');
  assert.equal(us.formatDate(instant), '2026-05-31');
  assert.equal(us.formatPhpDate(instant, 'H:i P'), '17:30 -07:00');
  assert.equal(us.formatPhpDate('2026-01-01T00:30', 'H:i P'), '16:30 -08:00');
  assert.equal(asia.formatPhpDate(instant, 'H:i P e'), '08:30 +08:00 Asia/Taipei');
});

test('主题按站点语言和中文书写系统选取译文，未支持的语言回退到简体中文', () => {
  for (const lang of ['zh-CN', 'zh-Hans-TW', 'ja', 'und']) {
    assert.equal(themeMessages(lang).locale, 'zh-CN');
  }
  for (const lang of ['zh-TW', 'zh-HK', 'zh-Hant', 'zh-MO']) {
    assert.equal(themeMessages(lang).locale, 'zh-TW');
  }
  const zh = ui('zh-CN');
  assert.equal(zh.t('关闭滤镜'), '关闭');
  assert.equal(zh.archiveDate('2026-04'), '2026 年 04 月');
  const tw = ui('zh-Hant');
  assert.equal(tw.t('复制代码'), '複製程式碼');
  assert.equal(tw.footnoteBackLabel(2, 2), '返回註腳引用 3-2');
});

test('动态文本只替换一次，保留搜索词、站长自定义文案和站点日期', () => {
  const { t, translateDefault, quantity, archiveDate } = ui('en-GB');
  const query = '{count} $& <test>';
  assert.equal(t('{query} 的搜索结果', { query }), 'Search results for ' + query);
  assert.equal(quantity(1, '个结果'), '1 result');
  assert.equal(quantity(2, '个结果'), '2 results');
  assert.equal(translateDefault('搜索什么...', '搜索什么...'), 'Search…');
  assert.equal(translateDefault('文章归档', '搜索什么...'), '文章归档');
  assert.equal(quantity(2, '篇文章'), '2 posts');
  assert.equal(archiveDate('2026-01', true), 'Jan');
});

test('俄语按数量选择单复数，阅读时长使用小数逗号', () => {
  const { quantity, t } = ui('ru-RU');
  assert.equal(t('夜间模式'), 'Тёмная тема');
  assert.equal(quantity(1, '篇文章'), '1 статья');
  assert.equal(quantity(22, '篇文章'), '22 статьи');
  assert.equal(quantity(11, '篇文章'), '11 статей');
  assert.equal(quantity(1.5, '小时'), '1,5 ч');
});
