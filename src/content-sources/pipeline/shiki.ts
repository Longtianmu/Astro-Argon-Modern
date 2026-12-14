/** 按需为两种内容源中手写的 HTML 代码加载 Shiki，Worker 环境使用 JS 正则引擎。 */
import { createHighlighterCoreSync } from 'shiki/core';
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript';
import css from 'shiki/langs/css.mjs';
import go from 'shiki/langs/go.mjs';
import html from 'shiki/langs/html.mjs';
import ini from 'shiki/langs/ini.mjs';
import javascript from 'shiki/langs/javascript.mjs';
import json from 'shiki/langs/json.mjs';
import nginx from 'shiki/langs/nginx.mjs';
import php from 'shiki/langs/php.mjs';
import python from 'shiki/langs/python.mjs';
import shell from 'shiki/langs/shellscript.mjs';
import sql from 'shiki/langs/sql.mjs';
import typescript from 'shiki/langs/typescript.mjs';
import yaml from 'shiki/langs/yaml.mjs';

import type { codeThemes as selectedThemes } from '#argon/code-themes';

type CodeThemes = typeof selectedThemes;

function createHighlighter(codeThemes: CodeThemes) {
  return createHighlighterCoreSync({
    engine: createJavaScriptRegexEngine(),
    themes: Object.values(codeThemes),
    langs: [css, go, html, ini, javascript, json, nginx, php, python, shell, sql, typescript, yaml],
  });
}

// 处理器之间不共享可变的高亮实例，同一处理器内只在遇到代码时初始化一次。
export function createHighlight(codeThemes: CodeThemes) {
  let highlighter: ReturnType<typeof createHighlighter> | undefined;
  return (code: string, lang: string) => {
    highlighter ??= createHighlighter(codeThemes);
    if (!highlighter.getLoadedLanguages().includes(lang)) lang = 'text';
    const [block] = highlighter.codeToHast(code, {
      lang, themes: codeThemes, defaultColor: false,
    }).children;
    if (block.type === 'element') return block;
  };
}

export type Highlight = ReturnType<typeof createHighlight>;
