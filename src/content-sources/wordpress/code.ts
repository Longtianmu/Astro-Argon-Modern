/** 只在 WordPress 详情渲染时加载 Shiki，Worker 使用 JS 正则引擎和指定的语法库。 */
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
import dark from 'shiki/themes/github-dark.mjs';
import light from 'shiki/themes/github-light.mjs';

import { codeThemes } from '../pipeline/rehype-codeblock';

const highlighter = createHighlighterCoreSync({
  engine: createJavaScriptRegexEngine(),
  themes: [light, dark],
  langs: [css, go, html, ini, javascript, json, nginx, php, python, shell, sql, typescript, yaml],
});

export function highlight(code: string, lang: string) {
  if (!highlighter.getLoadedLanguages().includes(lang)) return;
  const [block] = highlighter.codeToHast(code, {
    lang, themes: codeThemes, defaultColor: false,
  }).children;
  if (block.type === 'element') return block;
}
