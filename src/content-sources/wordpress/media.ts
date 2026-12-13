/** 清理 WordPress 媒体的懒加载属性与图文包装，还原为标准的原生媒体元素。 */
import type { Element } from 'hast';

import siteConfig from '@/config';
import { t } from '../../utils/i18n.ts';
import { parseHttpUrl } from '@/utils/url';

import { h, textNode } from '../pipeline/hast';
import { mediaUrl, type MediaProxy, type WordPressLinks } from './links';

interface ImageSize {
  source_url: string;
  width: number;
  height: number;
}

export interface FeaturedImage {
  source_url: string;
  media_details?: { width: number; height: number; sizes?: Record<string, ImageSize> };
}

export function featuredImage(image: FeaturedImage, base: URL, proxy: MediaProxy) {
  const cover = mediaUrl(image.source_url, base, proxy);
  const details = image.media_details;
  if (!cover || !details?.sizes) return { cover };

  // WordPress 的缩略图可能已裁切。只把同一构图的不同分辨率交给浏览器选择。
  const sizes = new Map<number, string>();
  for (const size of Object.values(details.sizes)) {
    if (Math.abs(size.height - size.width * details.height / details.width) > 1) continue;
    const src = mediaUrl(size.source_url, base, proxy);
    if (src && size.width) sizes.set(size.width, src);
  }
  sizes.set(details.width, cover);
  if (sizes.size < 2) return { cover };
  const coverSrcset = Array.from(sizes, ([width, src]) => src + ' ' + width + 'w').join(', ');
  return { cover, coverSrcset };
}

const backgroundImage = /(?:^|;)\s*background-image\s*:\s*url\(\s*(?:"([^"]+)"|'([^']+)'|([^\s)'"]+))\s*\)/i;
const nonArticleMedia = new Set([
  'friend-link-avatar', 'wp-block-cover__image-background', 'wp-smiley', 'reference-list-container', 'reference-list',
]);

/** 仅从已知播放器提取视频标识，生成普通观看链接，不透传播放器参数或脚本。 */
function videoLink(src: unknown) {
  if (typeof src !== 'string') return;
  const url = parseHttpUrl(src.trim().replace(/^\/\//, 'https://'));
  if (!url || url.username || url.password || url.port) return;
  const { hostname, pathname, searchParams } = url;
  if (/^(?:www\.)?youtube(?:-nocookie)?\.com$/.test(hostname)) {
    const id = /^\/embed\/([\w-]+)\/?$/.exec(pathname)?.[1];
    if (id) return 'https://www.youtube.com/watch?v=' + id;
  }
  if (hostname === 'player.vimeo.com') {
    const id = /^\/video\/(\d+)\/?$/.exec(pathname)?.[1];
    if (id) return 'https://vimeo.com/' + id;
  }
  if (hostname === 'player.bilibili.com' && pathname === '/player.html') {
    const id = searchParams.get('bvid') || 'av' + (searchParams.get('aid') ?? '');
    if (/^(?:BV[a-zA-Z0-9]+|av\d+)$/.test(id)) return 'https://www.bilibili.com/video/' + id;
  }
}

/** 清理远程 HTML 前只提取结构信息，原始 CSS 和插件属性仍由清理器移除。 */
export function restoreMedia(node: Element) {
  const props = node.properties;
  // 列表和搜索在解析媒体地址前挑选首图，与详情共用相同的排除范围。
  if (props.className?.some((name) => nonArticleMedia.has(name))) props.dataNoPreview = '';
  if (node.tagName === 'iframe') {
    const href = videoLink(props.dataSrc || props.dataLazySrc || props.src);
    if (href) Object.assign(node, h('a', { href, target: '_blank', dataPagefindIgnore: '' }, [textNode(t('观看视频'))]));
    return;
  }
  if (node.tagName === 'div' || node.tagName === 'figure' || node.tagName === 'section') {
    const match = typeof props.style === 'string' && backgroundImage.exec(props.style);
    const src = props.dataBg || props.dataBackgroundImage || (match && (match[1] || match[2] || match[3]));
    if (typeof src === 'string' && src) {
      const classes = Array.isArray(props.className) ? props.className : [];
      if (!classes.includes('wp-block-cover')) props.className = [...classes, 'wp-block-cover'];
      // Gutenberg 可能同时保留旧版背景样式和新版图片。优先保留原节点的 srcset、尺寸和懒加载信息。
      const hasBackground = node.children.some((child) => child.type === 'element' &&
        (child.properties.className?.includes('wp-block-cover__image-background') ||
          child.properties.className?.includes('wp-block-cover__video-background')));
      if (!hasBackground) node.children.unshift(h('img', { className: ['wp-block-cover__image-background'], src, alt: '' }));
    }
  }
  if (!['img', 'source', 'audio', 'video'].includes(node.tagName)) return;
  const original = props.src?.startsWith('data:') ? undefined : props.src;
  const src = props.dataOriginal || props.dataOriginalSrc || props.dataSrc || props.dataLazySrc || original || props.dataFullUrl;
  const srcset = props.dataSrcset || props.dataLazySrcset;
  if (typeof src === 'string') props.src = src;
  if (typeof srcset === 'string') props.srcSet = srcset;
  if (typeof props.dataSizes === 'string') props.sizes = props.dataSizes;
  if (node.tagName === 'img' && typeof props.style === 'string') {
    const width = /(?:^|;)\s*width:\s*(\d+)px\b/i.exec(props.style);
    if (width) props.width = Number(width[1]);
  }
}

/** 在短代码展开后统一处理原始元素及新生成的头像、音视频和封面。 */
export function resolveMedia(node: Element, links: WordPressLinks) {
  const props = node.properties;
  if (typeof props.src === 'string') props.src = links.media(props.src);
  if (typeof props.poster === 'string') props.poster = links.media(props.poster);
  if (node.tagName === 'video' && props.autoPlay) {
    props.muted = true;
    props.playsInline = true;
  }
  if (node.tagName === 'img') {
    if (props.className?.includes('friend-link-avatar')) props.alt ??= '';
    if (typeof props.dataFullUrl === 'string') props.dataFullUrl = links.media(props.dataFullUrl);
    props.loading = !siteConfig.posts.lazyImages || props.loading === 'eager' ? 'eager' : 'lazy';
    props.decoding = 'async';
  }
  if (typeof props.srcSet === 'string') {
    // 描述符后可紧跟下一个相对地址（1x,./b.jpg），URL 内的 ?resize=640,360 要保留。
    const candidates: string[] = [];
    for (const candidate of props.srcSet.split(/,\s+|(?<=\s[\d.]+[wx]),|,(?=(?:https?:)?\/)/i)) {
      const [raw, descriptor] = candidate.trim().split(/\s+/);
      const src = links.media(raw);
      if (src) candidates.push(descriptor ? src + ' ' + descriptor : src);
    }
    props.srcSet = candidates.join(', ') || undefined;
  }
}
