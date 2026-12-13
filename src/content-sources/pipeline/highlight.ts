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
import dark from 'shiki/themes/github-dark.mjs';
import light from 'shiki/themes/github-light.mjs';
import vitesseDark from 'shiki/themes/vitesse-dark.mjs';
import vitesseLight from 'shiki/themes/vitesse-light.mjs';
import latte from 'shiki/themes/catppuccin-latte.mjs';
import mocha from 'shiki/themes/catppuccin-mocha.mjs';
import dawn from 'shiki/themes/rose-pine-dawn.mjs';
import pine from 'shiki/themes/rose-pine.mjs';
import oneLight from 'shiki/themes/one-light.mjs';
import oneDark from 'shiki/themes/one-dark-pro.mjs';

import { codeThemes } from './rehype-codeblock.ts';

function createHighlighter() {
  return createHighlighterCoreSync({
    engine: createJavaScriptRegexEngine(),
    themes: [light, dark, vitesseLight, vitesseDark, latte, mocha, dawn, pine, oneLight, oneDark]
      .filter(({ name }) => name === codeThemes.light || name === codeThemes.dark),
    langs: [css, go, html, ini, javascript, json, nginx, php, python, shell, sql, typescript, yaml],
  });
}

let highlighter: ReturnType<typeof createHighlighter> | undefined;

export function highlight(code: string, lang: string) {
  highlighter ??= createHighlighter();
  if (!highlighter.getLoadedLanguages().includes(lang)) return;
  const [block] = highlighter.codeToHast(code, {
    lang, themes: codeThemes, defaultColor: false,
  }).children;
  if (block.type === 'element') return block;
}
