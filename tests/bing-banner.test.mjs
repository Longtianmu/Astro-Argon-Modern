import assert from 'node:assert/strict';
import test from 'node:test';
import { bingImageUrl } from '../src/utils/bing.js';

const wallpaper = (name) => Response.json({
  images: [{ urlbase: 'https://www.bing.com/th?id=OHR.' + name + '_UHD.jpg&w=3840&h=2400' }],
});

test('必应横幅在同一小时合并请求，过期后获取新图，禁用存储时仍可使用', async (t) => {
  let now = 1000;
  t.mock.method(Date, 'now', () => now);
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://bingwallpaper.microsoft.com/api/BWC/getHPImages');
    assert.equal(options.credentials, 'omit');
    assert.equal(options.referrerPolicy, 'no-referrer');
    return wallpaper('Pic' + (++calls));
  });
  const first = 'https://www.bing.com/th?id=OHR.Pic1_1920x1080.jpg';
  assert.deepEqual(await Promise.all([bingImageUrl(), bingImageUrl()]), [first, first]);
  now += 3599999;
  assert.equal(await bingImageUrl(), first);
  assert.equal(calls, 1);
  now++;
  assert.equal(await bingImageUrl(), 'https://www.bing.com/th?id=OHR.Pic2_1920x1080.jpg');
  assert.equal(calls, 2);
});

test('每日一图遇到断网、错误响应或非必应地址时留空，下次切页可重试', async (t) => {
  const results = [
    () => { throw new Error('offline'); },
    () => new Response(null, { status: 503 }),
    () => new Response('invalid JSON'),
    () => Response.json({ images: [] }),
    () => Response.json({ images: [{ urlbase: 'https://invalid.example/th?id=OHR.Other_UHD.jpg' }] }),
    () => wallpaper('Retry'),
  ];
  t.mock.method(globalThis, 'fetch', async () => results.shift()());
  for (let i = 0; i < 5; i++) assert.equal(await bingImageUrl(), '');
  assert.equal(await bingImageUrl(), 'https://www.bing.com/th?id=OHR.Retry_1920x1080.jpg');
});
