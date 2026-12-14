import assert from 'node:assert/strict';
import test from 'node:test';
import { menuState } from '../src/components/navigation/menu.ts';

const leaf = { label: '文章', href: '/article' };
const section = { label: '分类', href: '/category', children: [leaf] };

test('共用菜单仅对带子项的父链接应用展开策略', () => {
  assert.equal(menuState('/', section, 'expand').href, undefined);
  assert.equal(menuState('/', section, 'link').href, '/category');
  for (const action of ['link', 'expand']) {
    assert.equal(menuState('/', leaf, action).href, '/article');
    assert.equal(menuState('/', { ...section, children: [] }, action).href, '/category');
    assert.equal(menuState('/', { label: '分类', children: [leaf] }, action).href, undefined);
  }
});

test('多级菜单的命中子项展开祖先，但只标记当前链接', () => {
  const parent = { label: '导航', children: [section] };
  for (const action of ['link', 'expand']) {
    assert.deepEqual(menuState('/article', parent, action), { active: true, current: false, href: undefined });
    assert.equal(menuState('/article', section, action).active, true);
    assert.equal(menuState('/article', leaf, action).current, true);
    assert.equal(menuState('/other', parent, action).active, false);
  }
});
