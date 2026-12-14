import assert from 'node:assert/strict';
import test from 'node:test';
import { placeholders } from '../src/config/placeholders.ts';
import { imagePreviewUrl } from '../scripts/config/images.js';

test('图片预览将站内地址转给本机服务，未确认的外链不发起请求', () => {
  assert.equal(imagePreviewUrl('/covers/example.jpg?v=3'), '/api/images/covers/example.jpg');
  assert.equal(imagePreviewUrl('avatar.svg'), '/api/images/avatar.svg');
  assert.equal(imagePreviewUrl('--bing--', 'banner.coverImage', placeholders.bing), '');
  assert.equal(imagePreviewUrl('--bing--', 'theme.dayBgImage', placeholders.bing), '/api/images/--bing--');
  assert.equal(imagePreviewUrl('--bing--', 'theme.nightBgImage', placeholders.bing), '/api/images/--bing--');
  assert.equal(imagePreviewUrl('data:image/png;base64,AAAA'), 'data:image/png;base64,AAAA');
  for (const name of ['', undefined, 'https://example.org/demo.png', '//example.org/image', 'file:///images/demo.jpg']) {
    assert.equal(imagePreviewUrl(name), '');
  }
});
