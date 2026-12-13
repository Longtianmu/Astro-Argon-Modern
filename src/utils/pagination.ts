/** 文章列表在服务端生成分页，搜索在取得命中数后使用同一页码窗口。 */
export const paginationKinds = ['previous', 'page', 'current', 'ellipsis', 'next'] as const;
export interface PaginationItem {
  kind: (typeof paginationKinds)[number];
  page?: number;
}

type PaginationToken = number | 'ellipsis';

function buildPageWindow(current: number, total: number): PaginationToken[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, idx) => idx + 1);
  }

  const visible = new Set<number>([1, total]);
  for (let p = Math.max(2, current - 2); p <= Math.min(total - 1, current + 2); p += 1) {
    visible.add(p);
  }

  const sorted = Array.from(visible).sort((a, b) => a - b);
  const tokens: PaginationToken[] = [];
  for (let i = 0; i < sorted.length; i += 1) {
    const page = sorted[i];
    const prev = sorted[i - 1];
    if (prev !== undefined && page - prev > 1) {
      tokens.push('ellipsis');
    }
    tokens.push(page);
  }
  return tokens;
}

export function paginationItems(current: number, total: number): PaginationItem[] {
  if (total <= 1) return [];
  const items: PaginationItem[] = [];
  if (current > 1) items.push({ kind: 'previous', page: current - 1 });
  for (const token of buildPageWindow(current, total)) {
    if (token === 'ellipsis') items.push({ kind: 'ellipsis' });
    else items.push({ kind: token === current ? 'current' : 'page', page: token });
  }
  if (current < total) items.push({ kind: 'next', page: current + 1 });
  return items;
}
