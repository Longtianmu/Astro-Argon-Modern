/** 经典菜单接口需要额外权限，区块导航接口也可能包含未启用的菜单，因此直接抓取访客可见的首页导航。 */
import type { Element, Root } from 'hast';
import { fromHtml } from 'hast-util-from-html';
import { toText } from 'hast-util-to-text';
import { EXIT, visit } from 'unist-util-visit';

import { origin } from '@/config/worker';

import type { PageItem, PostItem, ResolvedNavMenuItem, SidebarData } from '../types';
import { fetchOrigin } from './client';
import { wordpressLinks, type WordPressLinks } from './links';
import { mediaProxy } from './proxy';

export async function loadMenuDocument() {
  try {
    const response = await fetchOrigin(origin, new Headers({ Accept: 'text/html' }));
    if (!response.ok || !response.headers.get('content-type')?.includes('text/html')) {
      throw new Error(`HTTP ${response.status}`);
    }
    return fromHtml(await response.text());
  } catch (error) {
    console.warn('无法读取 WordPress 首页导航', error);
  }
}

function find(root: Root | Element, match: (node: Element) => boolean) {
  let result: Element | undefined;
  visit(root, 'element', (node) => {
    if (match(node)) {
      result = node;
      return EXIT;
    }
  });
  return result;
}

function hasClass(node: Element, name: string) {
  const classes = node.properties.className;
  return Array.isArray(classes) && classes.includes(name);
}

function menuIcon(label: Element) {
  const icon = find(label, (node) => node.tagName === 'i');
  const classes = icon?.properties.className;
  if (!Array.isArray(classes)) return;
  // 本地 Font Awesome 4 使用 -o 区分线框图标。
  if (classes.includes('far') || classes.includes('fa-regular')) {
    const name = classes.find((token) => String(token).startsWith('fa-') && token !== 'fa-regular');
    if (name) return `${name}-o ${name}`;
  }
  return classes.join(' ');
}

function menuItems(list: Element | undefined, links: WordPressLinks): ResolvedNavMenuItem[] {
  if (!list) return [];
  const items: ResolvedNavMenuItem[] = [];
  for (const item of list.children) {
    if (item.type !== 'element') continue;
    // WordPress 原生菜单使用 li > a + ul，Argon 主题的下拉菜单使用 div > a。
    const parts = item.children.filter((child) => child.type === 'element');
    const link = item.tagName === 'a' ? item : parts.find((child) =>
      child.tagName === 'a' || hasClass(child, 'wp-block-navigation-item__content'),
    );
    if (!link) continue;
    const labelNode = find(link, (node) =>
      hasClass(node, 'nav-link-inner--text') || hasClass(node, 'wp-block-navigation-item__label'),
    ) ?? link;
    const label = toText(labelNode).trim();
    const submenu = parts.find((child) =>
      child.tagName === 'ul' || hasClass(child, 'dropdown-menu') || hasClass(child, 'dropdown-group-panel'),
    );
    const children = menuItems(submenu, links);
    const raw = link.properties.href;
    const href = typeof raw === 'string' && raw && raw !== '#' ? links.href(raw) : undefined;
    if (!label || (!href && !children.length)) continue;
    items.push({
      label,
      href,
      icon: menuIcon(labelNode),
      external: link.properties.target === '_blank',
      children: children.length ? children : undefined,
    });
  }
  return items;
}

export function resolveMenus(document: Root | undefined, posts: PostItem[], pages: PageItem[]): SidebarData['menus'] {
  if (!document) return { navbar: [], leftbar: [] };
  const header = find(document, (node) => node.tagName === 'header' || node.properties.id === 'navbar-main');
  const scope = header ?? document;
  const brand = find(scope, (node) =>
    hasClass(node, 'navbar-title') || hasClass(node, 'wp-block-site-title') || hasClass(node, 'site-title'),
  );
  // 经典主题可能把主导航放在 header 的同级。
  const nav = find(document, (node) =>
    node.properties.id === 'navbar-main' || node.properties.id === 'site-navigation' ||
    hasClass(node, 'main-navigation') || hasClass(node, 'wp-block-navigation'),
  ) ?? (header && find(header, (node) => node.tagName === 'nav'));
  const primary = nav && find(nav, (node) =>
    node.tagName === 'ul' && (nav.properties.id !== 'navbar-main' || hasClass(node, 'navbar-nav-hover')),
  );
  const sidebar = find(document, (node) => node.properties.id === 'leftbar_part1_menu');
  const links = wordpressLinks(posts, pages, origin, mediaProxy);
  return {
    brandText: brand ? toText(brand).trim() || undefined : undefined,
    navbar: menuItems(primary, links),
    leftbar: menuItems(sidebar, links),
  };
}
