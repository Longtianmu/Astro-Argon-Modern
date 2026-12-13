/** 只在本机渲染固定示例，返回可用 textContent 绘制的词元和实际主题色。 */
import { createHighlighterCoreSync } from 'shiki/core';
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript';
import javascript from 'shiki/langs/javascript.mjs';
import { codeBackground } from '../../src/config/code-theme-backgrounds.ts';
import { resolveCodeTheme } from '../../src/content-sources/pipeline/code-themes.ts';

export async function codePreview(type, palette) {
  const theme = await resolveCodeTheme(type, palette);
  const highlighter = createHighlighterCoreSync({
    engine: createJavaScriptRegexEngine(), langs: [javascript], themes: [theme],
  });
  try {
    const { bg, fg, tokens } = highlighter.codeToTokens(
      '// 文章标题\nfunction title(name) {\n  return "Hello " + name\n}', { lang: 'js', theme: theme.name, tokenizeTimeLimit: 0 },
    );
    const flat = tokens.flat();
    const swatches = { foreground: fg, background: bg };
    for (const [key, word] of Object.entries({ comment: '文章标题', keyword: 'function', function: 'title', variable: 'name', string: 'Hello' })) {
      swatches[key] = flat.find((token) => token.content.includes(word))?.color ?? fg;
    }
    return { bg, fg, tokens, swatches, palette, image: codeBackground(palette, (path) => '/api/images' + path) };
  } finally {
    highlighter.dispose();
  }
}
