/** 仅补取公开文章引用的词条。WordPress 的 embed 上下文通常不返回 parent 和 description。 */
import { decodeSegment, parseHttpUrl } from '@/utils/url';

import { ContentUnavailable } from '../errors';
import type { Term } from '../types';
import { pageSize, requestPublished } from './client';
import { plainText } from './plain-text';

export interface WordPressTerm {
  id: number;
  name: string;
  slug: string;
  link: string;
  taxonomy: string;
  parent?: number;
  description?: string;
}

type SourceTerm = Term & { sourceId: number; sourceUrl?: string };

interface Post {
  categories?: number[];
  tags?: number[];
  _embedded?: { 'wp:term'?: WordPressTerm[][] };
}

function validId(id: number) {
  return Number.isSafeInteger(id) && id > 0;
}

async function loadTaxonomy(posts: Post[], key: 'categories' | 'tags', archives: boolean) {
  const taxonomy = key === 'categories' ? 'category' : 'post_tag';
  const terms = new Map<number, WordPressTerm>();
  const direct = new Map<Post, number[]>();
  const needed = new Set<number>();

  function register(term: WordPressTerm) {
    if (term?.taxonomy !== taxonomy || !validId(term.id) ||
        typeof term.slug !== 'string' || !term.slug || typeof term.name !== 'string' || !term.name) return;
    terms.set(term.id, term);
  }

  for (const post of posts) {
    const embedded = post._embedded?.['wp:term']?.flat().filter((term) => term?.taxonomy === taxonomy) ?? [];
    embedded.forEach(register);
    // 文章上的 ID 列表优先，避免沿用已经移除的嵌入词条。
    const ids = post[key] ?? embedded.map((term) => term.id);
    if (!Array.isArray(ids) || !ids.every(validId)) throw new ContentUnavailable('WordPress 词条 ID 无效');
    const unique = [...new Set(ids)];
    // 按 WordPress 默认的固定链接规则选主分类，避免 REST 返回顺序改变文章地址。
    if (key === 'categories') unique.sort((a, b) => a - b);
    direct.set(post, unique);
    for (const id of unique) needed.add(id);
  }

  const refs = new Map<number, SourceTerm>();
  let level = [...needed];
  let directLevel = true;
  while (level.length) {
    const missing = level.filter((id) => {
      const term = terms.get(id);
      return !term || (archives && (term.description === undefined || (key === 'categories' && term.parent === undefined)));
    });
    for (let offset = 0; offset < missing.length; offset += pageSize) {
      const batch = missing.slice(offset, offset + pageSize);
      try {
        const { items } = await requestPublished<WordPressTerm>(key, {
          include: batch.join(','),
          per_page: String(batch.length),
          hide_empty: 'false',
          _fields: 'id,name,slug,link,taxonomy,description,parent',
        });
        items.forEach(register);
      } catch (error) {
        // 只有归档说明或层级不可用时，保留完整的嵌入数据。缺少直接词条则不能猜测路由。
        if (!(error instanceof ContentUnavailable) || (directLevel && batch.some((id) => !terms.has(id)))) throw error;
        console.warn('无法读取 WordPress 归档详情', error);
      }
    }
    const parents: number[] = [];
    for (const id of level) {
      const term = terms.get(id);
      const name = term && plainText(term.name);
      if (!term || !name) {
        if (directLevel) throw new ContentUnavailable('WordPress 返回的分类或标签不完整');
        continue;
      }
      refs.set(id, {
        name, slug: decodeSegment(term.slug), sourceId: id, sourceUrl: parseHttpUrl(term.link)?.href,
        description: term.description ? plainText(term.description) : undefined,
      });
      const parent = term.parent;
      if (archives && key === 'categories' && parent && validId(parent) && !needed.has(parent)) {
        needed.add(parent);
        parents.push(parent);
      }
    }
    level = parents;
    directLevel = false;
  }
  return { direct, terms, refs, get: (id: number) => refs.get(id)! };
}

export async function loadTerms(posts: Post[], archives = true) {
  const [categories, tags] = await Promise.all([
    loadTaxonomy(posts, 'categories', archives),
    loadTaxonomy(posts, 'tags', archives),
  ]);
  return (post: Post) => {
    const ids = categories.direct.get(post)!;
    const ancestors: SourceTerm[] = [];
    if (archives) {
      // 同时勾选父子分类、多条路径共享祖先，甚至错误的循环父级，都只访问一次。
      const seen = new Set(ids);
      for (const id of seen) {
        const parent = categories.terms.get(id)?.parent;
        if (!parent || seen.has(parent) || !categories.refs.has(parent)) continue;
        seen.add(parent);
        ancestors.push(categories.get(parent));
      }
    }
    return {
      categories: ids.map(categories.get),
      categoryAncestors: ancestors.length ? ancestors : undefined,
      tags: tags.direct.get(post)!.map(tags.get),
    };
  };
}
