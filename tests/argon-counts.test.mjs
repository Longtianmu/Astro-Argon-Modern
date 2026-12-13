import assert from 'node:assert/strict';
import test from 'node:test';
import { fromHtml } from 'hast-util-from-html';
import { argonCounts } from '../src/content-sources/pipeline/argon-counts.ts';

const count = (html) => argonCounts(fromHtml(html, { fragment: true }));

test('Argon 移除行内代码后再分词，保留正文原有的空白', () => {
  assert.deepEqual(count('甲<code>x</code>乙'), { han: 2, words: 1, lines: 0 });
  assert.deepEqual(count('a<code>x</code><code>y</code>b'), count('ab'));
  assert.deepEqual(count('甲 <code>x</code>乙'), count('甲 乙'));
  assert.deepEqual(count('甲<code>x</code> 乙'), count('甲 乙'));
});

test('行内代码不跨标签或遮罩连接词，块级代码仍只按行计数', () => {
  for (const html of [
    '<strong>甲</strong><code>x</code>乙',
    '甲<code>x</code><strong>乙</strong>',
    '<p>甲<code>x</code></p><p>乙</p>',
    '甲<code>x</code><argon-hidden>隐藏</argon-hidden>乙',
    '甲<code hidden>忽略</code>乙',
    '甲<code>x</code><span data-pagefind-ignore>忽略</span>乙',
  ]) {
    assert.deepEqual(count(html), { han: 2, words: 2, lines: 0 }, html);
  }
  assert.deepEqual(count('甲<pre><code>a\nb\n</code></pre>乙'), { han: 2, words: 2, lines: 2 });
});
