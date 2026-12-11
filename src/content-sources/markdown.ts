import { getCollection, type CollectionEntry } from 'astro:content';
import readingTime from 'reading-time';

export interface NormalizedPost {
  id: string;
  slug: string;
  title: string;
  publishedAt: Date;
  updatedAt?: Date;
  excerpt: string;
  cover?: string;
  categories: string[];
  tags: string[];
  pinned: boolean;
  wordCount: number;
  readingMinutes: number;
  href: string;
  entry: CollectionEntry<'posts'>;
}

export interface TaxonomyTerm {
  name: string;
  slug: string;
  count: number;
}

export interface HomepageStats {
  postCount: number;
  categoryCount: number;
  tagCount: number;
}

export interface SidebarData {
  stats: HomepageStats;
  categories: TaxonomyTerm[];
  tags: TaxonomyTerm[];
  recentPosts: NormalizedPost[];
}

export interface HomepageData extends SidebarData {
  posts: NormalizedPost[];
}

export interface AdjacentPosts {
  /** Older post in chronological order (WordPress previous_post_link) */
  prev?: NormalizedPost;
  /** Newer post in chronological order (WordPress next_post_link) */
  next?: NormalizedPost;
}

function stripMarkdown(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]*`/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_~>-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function computeReadingMetrics(markdownBody: string): {
  wordCount: number;
  readingMinutes: number;
} {
  const plain = stripMarkdown(markdownBody);
  const cjkMatches = plain.match(/[\u4e00-\u9fff\u3400-\u4dbf]/g);
  const cjkCount = cjkMatches ? cjkMatches.length : 0;
  const nonCjkText = plain.replace(/[\u4e00-\u9fff\u3400-\u4dbf]/g, ' ').trim();
  const latinStats = readingTime(nonCjkText);
  const latinWords = nonCjkText.length > 0 ? latinStats.words : 0;

  const wordCount = cjkCount + latinWords;
  const cjkMinutes = cjkCount / 300;
  const latinMinutes = nonCjkText.length > 0 ? latinStats.minutes : 0;
  const readingMinutes = Math.max(1, Math.ceil(cjkMinutes + latinMinutes));

  return { wordCount, readingMinutes };
}

function slugify(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^\p{L}\p{N}-]+/gu, '');
}

function buildExcerpt(rawBody: string, maxLength = 140): string {
  const plain = stripMarkdown(rawBody);
  if (plain.length <= maxLength) return plain;
  return `${plain.slice(0, maxLength).trim()}...`;
}

export async function getMarkdownPosts(): Promise<NormalizedPost[]> {
  const entries = await getCollection('posts');

  return entries
    .map((entry) => {
      const body = entry.body ?? '';
      const { wordCount, readingMinutes } = computeReadingMetrics(body);
      const slug = entry.id.replace(/\.md$/i, '');

      return {
        id: entry.id,
        slug,
        title: entry.data.title,
        publishedAt: entry.data.publishedAt,
        updatedAt: entry.data.updatedAt,
        excerpt: entry.data.excerpt ?? buildExcerpt(body),
        cover: entry.data.cover,
        categories: entry.data.categories,
        tags: entry.data.tags,
        pinned: entry.data.pinned,
        wordCount,
        readingMinutes,
        href: `/posts/${slug}`,
        entry,
      };
    })
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.publishedAt.getTime() - a.publishedAt.getTime();
    });
}

export async function getMarkdownSidebarData(
  existingPosts?: NormalizedPost[],
): Promise<SidebarData> {
  const posts = existingPosts ?? (await getMarkdownPosts());
  const categoryCounts = new Map<string, number>();
  const tagCounts = new Map<string, number>();

  for (const post of posts) {
    for (const cat of post.categories) {
      categoryCounts.set(cat, (categoryCounts.get(cat) ?? 0) + 1);
    }
    for (const tag of post.tags) {
      tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
    }
  }

  const categories: TaxonomyTerm[] = Array.from(categoryCounts.entries())
    .map(([name, count]) => ({ name, slug: slugify(name), count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-CN'));

  const tags: TaxonomyTerm[] = Array.from(tagCounts.entries())
    .map(([name, count]) => ({ name, slug: slugify(name), count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-CN'));

  const recentPosts = [...posts]
    .sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime())
    .slice(0, 5);

  return {
    stats: {
      postCount: posts.length,
      categoryCount: categories.length,
      tagCount: tags.length,
    },
    categories,
    tags,
    recentPosts,
  };
}

export async function getMarkdownHomepageData(): Promise<HomepageData> {
  const posts = await getMarkdownPosts();
  const sidebar = await getMarkdownSidebarData(posts);

  return {
    posts,
    ...sidebar,
  };
}

export async function getAdjacentPosts(
  slug: string,
  existingPosts?: NormalizedPost[],
): Promise<AdjacentPosts> {
  const posts = existingPosts ?? (await getMarkdownPosts());
  const chronological = [...posts].sort(
    (a, b) => b.publishedAt.getTime() - a.publishedAt.getTime(),
  );
  const index = chronological.findIndex((p) => p.slug === slug);

  if (index === -1) {
    return {};
  }

  return {
    next: index > 0 ? chronological[index - 1] : undefined,
    prev: index < chronological.length - 1 ? chronological[index + 1] : undefined,
  };
}
