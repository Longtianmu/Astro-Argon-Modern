import assert from 'node:assert/strict';
import test from 'node:test';

import { runnerImport } from 'vite';

import siteConfig from '../src/config/index.ts';
import { buildExcerptFromPlain } from '../src/utils/text.ts';
import { testAliases } from './fixtures/config.mjs';

const config = { configFile: false, envDir: false, resolve: { alias: testAliases } };
const { module: wp } = await runnerImport('./src/content-sources/wordpress/text.ts', config);
const dates = { publishedAt: new Date('2026-01-01T00:00:00Z') };

test('Markdown 自动摘要按码点计长，不把引用编号切成半截', () => {
  assert.equal(buildExcerptFromPlain('正文', 0), '');
  const text = '甲😀[1][23]乙';
  for (const limit of [6, 7, 8]) {
    assert.equal(buildExcerptFromPlain(text, limit), '甲😀[1]...');
  }
  assert.equal(buildExcerptFromPlain(text, 9), '甲😀[1][23]...');
  assert.equal(buildExcerptFromPlain(text, 10), text);
  assert.equal(buildExcerptFromPlain('正文 [提示]', 4), '正文...');
  assert.equal(buildExcerptFromPlain('正文[2026年]', 5), '正文[20...');
});

test('WordPress 自动摘要保留实体计长、完整引用、搜索正文与手写摘要', () => {
  for (const remaining of [1, 2, 3, 4]) {
    // &amp; 占 5 个字符，表情占 1 个，余下的额度落在上标内或其右侧。
    const prefix = '文'.repeat(siteConfig.posts.excerptLength - 6 - remaining) + '😀';
    const html = '<p>' + prefix + '&amp;<sup><a href="#note">[12]</a></sup>后文</p>';
    const expected = prefix + '&' + (remaining === 4 ? '[12]' : '') + '…';
    const search = wp.searchFields(html, dates);
    assert.equal(wp.parsePreview(html, dates).excerpt, expected);
    assert.equal(search.excerpt, expected);
    assert.equal(search.plainText, prefix + '&[12]后文');
    assert.equal(wp.parsePreview(html, { ...dates, excerpt: '手写[1…' }).excerpt, '手写[1…');
  }
});
