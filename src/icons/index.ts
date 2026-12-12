/**
 * 图标解析模块，统一处理 Argon Nucleo (`ni ni-*`) 与 FontAwesome (`fa fa-*`) 图标的 SVG 输出。
 */

import { getIconData, iconToSVG, replaceIDs } from '@iconify/utils';
import faIcons from '@iconify-json/fa/icons.json';

import { FALLBACK_ICON_BODY, NUCLEO_ICONS } from './nucleo';

export interface ResolvedIconSvg {
  viewBox: string;
  body: string;
}

export const FALLBACK_ICON: ResolvedIconSvg = {
  viewBox: '0 0 24 24',
  body: FALLBACK_ICON_BODY,
};

/** FontAwesome 风格前缀与尺寸/动效修饰类（解析图标名时跳过） */
const FA_MODIFIER_TOKENS = new Set([
  'fa',
  'fas',
  'far',
  'fab',
  'fal',
  'fad',
  'fa-fw',
  'fa-lg',
  'fa-xs',
  'fa-sm',
  'fa-1x',
  'fa-2x',
  'fa-3x',
  'fa-4x',
  'fa-5x',
  'fa-spin',
  'fa-pulse',
  'fa-border',
  'fa-inverse',
  'fa-pull-left',
  'fa-pull-right',
  'fa-ul',
  'fa-li',
]);

/** 解析 `ni ni-*` 或 `fa fa-*` 图标类名对应的 SVG，跳过修饰类，未命中返回 `null`。 */
export function resolveIconSvg(rawName: string): ResolvedIconSvg | null {
  const trimmed = rawName.trim();
  if (!trimmed) {
    return null;
  }

  const tokens = trimmed.split(/\s+/);

  for (const token of tokens) {
    if (token.startsWith('ni-')) {
      const key = token.slice(3);
      if (NUCLEO_ICONS[key]) {
        return { viewBox: '0 0 24 24', body: NUCLEO_ICONS[key] };
      }
    }
  }

  const candidates: string[] = [];
  for (const token of tokens) {
    if (FA_MODIFIER_TOKENS.has(token) || token === 'ni') {
      continue;
    }
    if (token.startsWith('fa-')) {
      candidates.push(token.slice(3));
    } else if (!token.startsWith('ni-')) {
      candidates.push(token);
    }
  }

  for (const candidate of candidates) {
    const iconData = getIconData(faIcons, candidate);
    if (iconData) {
      const rendered = iconToSVG(iconData, { height: '1em' });
      return {
        viewBox: rendered.attributes.viewBox ?? '0 0 24 24',
        body: replaceIDs(rendered.body),
      };
    }

    if (NUCLEO_ICONS[candidate]) {
      return { viewBox: '0 0 24 24', body: NUCLEO_ICONS[candidate] };
    }
  }

  return null;
}

export { FALLBACK_ICON_BODY, NUCLEO_ICONS } from './nucleo';
