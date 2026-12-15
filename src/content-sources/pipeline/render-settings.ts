/** 预渲染插件和集合缓存共用的配置投影，不包含只在页面渲染时读取的展示选项。 */
import type { DisplayOptions, SiteConfig } from '../../config/schema.ts';
import { createDateFormatters } from '../../utils/date-format.ts';
import { themeMessages } from '../../utils/i18n-messages.ts';
import { createTranslator } from '../../utils/translator.ts';

export function renderSettings({ site, posts }: SiteConfig) {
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
    readingSpeed: posts.readingSpeed,
    excerptShortcodes: posts.excerptShortcodes,
    excerptLength: posts.excerptLength,
  };
}

/** 逐篇规则只在加载集合时汇总一次，无需在每个代码块或图片上遍历。 */
export function markdownSettings(config: SiteConfig) {
  const overrides: Record<string, boolean> = {};
  for (const [id, rule] of Object.entries(config.articleOverrides)) {
    if (rule.autoCover !== undefined) overrides[id] = rule.autoCover;
  }
  return { ...renderSettings(config), overrides };
}

/** 独立页没有永久 ID，只取页面自己的设置与站点默认值。封面的可见范围留给展示层。 */
export function markdownAutoCover(
  { articleId, display }: { articleId?: string; display?: Pick<DisplayOptions, 'autoCover'> },
  { autoCover, overrides }: ReturnType<typeof markdownSettings>,
) {
  return display?.autoCover ?? (articleId ? overrides[articleId] : undefined) ?? autoCover;
}

/** 每个 Markdown 处理器只构造一次译文和日期格式器。缓存摘要仅使用上面的可序列化选项。 */
export function createRenderContext(config: SiteConfig) {
  const settings = renderSettings(config);
  const { t, footnoteBackLabel } = createTranslator(themeMessages(settings.lang));
  const { formatPhpDate } = createDateFormatters(settings.timeZone);
  return { ...settings, t, footnoteBackLabel, formatPhpDate };
}

type RenderContext = ReturnType<typeof createRenderContext>;
export type Translate = RenderContext['t'];
export type ShortcodeOptions = Pick<RenderContext, 't' | 'formatPhpDate' | 'referenceTitle'>;
export type CodeOptions = Pick<RenderContext,
  't' | 'codeStyle' | 'codeHighlight' | 'codeWrap' | 'codeLineNumbers' | 'codeTransparentNumbers' | 'lazyImages'>;
