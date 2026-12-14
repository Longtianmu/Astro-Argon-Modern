import assert from 'node:assert/strict';
import test from 'node:test';
import { bannerImage, bannerSize } from '../src/components/banner/state.ts';

test('仅首页全屏横幅让列表首卡延迟加载', () => {
  assert.equal(bannerSize('fullscreen', true), 'fullscreen');
  assert.equal(bannerSize('fullscreen', false), 'full');
  for (const size of ['full', 'mini', 'hide']) {
    assert.equal(bannerSize(size, true), size);
    assert.equal(bannerSize(size, false), size);
  }
});

test('横幅图片与首卡共用优先级判断，隐藏优先于详情封面，详情封面优先于透明设置', () => {
  for (const coverImage of ['/hero.jpg', '--bing--']) {
    const banner = { size: 'full', transparent: false, coverImage };
    assert.deepEqual(bannerImage(banner), { clear: false, image: coverImage });
    assert.equal(bannerImage({ ...banner, size: 'hide' }).image, undefined);
    assert.deepEqual(bannerImage({ ...banner, transparent: true }), { clear: true, image: undefined });
    assert.deepEqual(bannerImage({ ...banner, transparent: true }, '/post.jpg'), { clear: false, image: '/post.jpg' });
    assert.equal(bannerImage({ ...banner, size: 'hide' }, '/post.jpg').image, undefined);
  }
  assert.equal(bannerImage({ size: 'mini', transparent: false }).image, undefined);
});
