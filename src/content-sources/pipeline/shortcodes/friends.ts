/** 兼容原有紧凑网格，以及与 WordPress Argon 成品卡片共用样式的四种布局。 */
import type { Element, ElementContent } from 'hast';

import type { Translate } from '../render-settings.ts';
import { h, textNode } from '../hast.ts';
import { shortcodeUrl } from './attributes.ts';
import { createIconNode } from './renderers.ts';

export interface FriendLink {
  url: string;
  name: string;
  desc: string;
  avatar?: string;
  actions?: Array<{ icon: string; url: string }>;
}

export interface FriendLinkGroup {
  category: string;
  links: FriendLink[];
}

const external = { target: '_blank', rel: ['noopener', 'noreferrer'] };

function renderCard(link: FriendLink, t: Translate): Element {
  const href = shortcodeUrl(link.url);
  const src = shortcodeUrl(link.avatar);
  const title = textNode(link.name);
  const actions: Element[] = [];
  for (const action of link.actions ?? []) {
    const url = shortcodeUrl(action.url);
    const icon = createIconNode(action.icon);
    if (!url || !icon) continue;
    const label = link.name + ' · ' + action.icon.replace(/^fa-/, '');
    actions.push(h('a', { ...external, href: url, ariaLabel: label }, [h('i', {}, [icon])]));
  }
  const arrow = createIconNode('fa-angle-right');
  if (href && arrow) {
    actions.push(h('a', { ...external, href, ariaLabel: t('前往{name}', { name: link.name }) }, [h('i', {}, [arrow])]));
  }
  const children: ElementContent[] = [];
  if (src) children.push(h('img', {
    className: ['friend-link-avatar'], src, alt: '', loading: 'lazy', decoding: 'async', dataNoPreview: '',
  }));
  children.push(h('div', { className: ['friend-link-content'] }, [
    h('div', { className: ['friend-link-title'] }, [href ? h('a', { ...external, href }, [title]) : title]),
    h('div', { className: ['friend-link-description'] }, [textNode(link.desc)]),
    h('div', { className: ['friend-link-links'] }, actions),
  ]));
  return h('div', { className: ['friend-link-container'] }, children);
}

export function renderFriendLinksHast(groups: FriendLinkGroup[], style: string | undefined, t: Translate): Element {
  if (style && ['1', '1-square', '2', '2-big'].includes(style)) {
    const classes = ['friend-links', 'friend-links-style' + style[0]];
    if (style.includes('-')) classes.push('friend-links-style' + style);
    const children: Element[] = [];
    for (const group of groups) {
      if (group.category) children.push(h('h3', { className: ['argon-sfriendlinks-category'] }, [textNode(group.category)]));
      children.push(h('div', {}, group.links.map((link) => renderCard(link, t))));
    }
    return h('div', { className: classes }, children);
  }
  const groupNodes = groups.map((group) => {
    const cards = group.links.map((link) => {
      const href = shortcodeUrl(link.url);
      const avatar = shortcodeUrl(link.avatar);
      const avatarNode = avatar
        ? h('img', {
            className: ['argon-friend-avatar'],
            dataNoPreview: '',
            src: avatar,
            alt: link.name,
            loading: 'lazy',
          })
        : h(
            'span',
            {
              className: ['argon-friend-avatar', 'argon-friend-avatar-fallback'],
              ariaHidden: 'true',
            },
            [textNode(link.name.trim().slice(0, 1).toUpperCase() || '?')],
          );

      return h(
        href ? 'a' : 'div',
        {
          className: ['argon-friend-card'],
          ...(href && { href, ...external }),
        },
        [
          avatarNode,
          h('div', { className: ['argon-friend-info'] }, [
            h('div', { className: ['argon-friend-name'] }, [textNode(link.name)]),
            h('div', { className: ['argon-friend-desc'] }, [textNode(link.desc)]),
          ]),
        ],
      );
    });

    return h('section', { className: ['argon-sfriendlinks-group'] }, [
      ...(group.category ? [h('h3', { className: ['argon-sfriendlinks-category'] }, [textNode(group.category)])] : []),
      h('div', { className: ['argon-sfriendlinks-grid'] }, cards),
    ]);
  });

  return h('div', { className: ['argon-sfriendlinks'] }, groupNodes);
}
