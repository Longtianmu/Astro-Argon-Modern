/** 预渲染插件和集合缓存共用的配置投影，不包含只在页面渲染时读取的展示选项。 */
import siteConfig from '../../config/index.ts';
import type { ReadingCounts } from '../../utils/text.ts';

/** 短代码插件写入 Astro 渲染元数据，集合加载器和文章摘要分别取用。 */
export interface ArticleMetadata {
  argonFirstImage?: string;
  argonSourceCounts?: ReadingCounts;
}

export function renderSettings({ site, posts } = siteConfig) {
  return {
    timeZone: site.timeZone,
    lang: site.lang,
    math: posts.math,
    codeStyle: posts.codeStyle,
    codeHighlight: posts.codeHighlight,
    codePalettes: posts.codePalettes,
    codeWrap: posts.codeWrap,
    codeLineNumbers: posts.codeLineNumbers,
    codeTransparentNumbers: posts.codeTransparentNumbers,
    lazyImages: posts.lazyImages,
    referenceTitle: posts.referenceTitle,
    autoCover: posts.autoCover,
  };
}

/** 逐篇规则只在加载集合时汇总一次，无需在每个代码块或图片上遍历。 */
export function markdownSettings(config = siteConfig) {
  const overrides: Record<string, boolean> = {};
  for (const [id, rule] of Object.entries(config.articleOverrides)) {
    if (rule.autoCover !== undefined) overrides[id] = rule.autoCover;
  }
  return { ...renderSettings(config), overrides };
}
