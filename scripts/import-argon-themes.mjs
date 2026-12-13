/**
 * 从 Argon 1.3.5 (21621938086ef0c626d6b62f672ddeca6f93596f) 复现本地色表。
 * node scripts/import-argon-themes.mjs /path/to/argon-theme
 * 仅维护色表时运行。站点构建及配置页都不需要原仓库。
 */
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import postcss from 'postcss';

const root = process.argv[2];
if (!root) throw new Error('请提供原版 Argon 源码目录。');
const source = join(root, 'assets/vendor/highlight/styles');
const settings = readFileSync(join(root, 'settings.php'), 'utf8');
const entries = JSON.parse('[' + settings.match(/\$argon_code_themes_list\s*=\s*array\((.*?)\);/s)[1] + ']');
const names = { white: '#ffffff', black: '#000000', navy: '#000080', gold: '#ffd700', 'rgba(149,165,166,.8)': '#95a5a6cc' };
function color(value = '') {
  const hex = names[value] ?? value.match(/#[\da-f]{3,8}\b/i)?.[0].toLowerCase();
  return hex?.length === 4 ? hex.replace(/[0-9a-f]/g, (c) => c + c) : hex;
}

const palettes = [];
const credits = [];
for (const id of entries) {
  // 原表把一张纹理文件也列成了主题，darkula.css 则只是对 darcula 的导入。
  const filename = id === 'pojoaque.jpg' ? 'pojoaque' : id === 'darkula' ? 'darcula' : id;
  const css = readFileSync(join(source, filename + '.css'), 'utf8');
  const sheet = postcss.parse(css);
  const rules = new Map();
  for (const rule of sheet.nodes) {
    if (rule.type !== 'rule') continue;
    for (const selector of rule.selectors) {
      const key = selector.replaceAll('.hljs-', '.').trim();
      const style = rules.get(key) ?? {};
      for (const decl of rule.nodes) {
        if (decl.type === 'decl') style[decl.prop] = decl.value;
      }
      rules.set(key, style);
    }
  }
  const base = rules.get('.hljs');
  const fg = color(base.color);
  const bg = color(base['background-color'] ?? base.background);
  if (!fg || !bg) throw new Error('缺少基础色 ' + id);
  const row = { fg, bg };
  for (const [key, style] of rules) {
    if (key === '.hljs' || !/^\.[\w.-]+( \.[\w.-]+)?$/.test(key)) continue;
    const value = [color(style.color), style['font-style'] === 'italic' && 'italic',
      style['font-weight'] === 'bold' && 'bold', style['text-decoration'] === 'underline' && 'underline']
      .filter(Boolean).join(' ');
    if (value) row[key.slice(1)] = value;
  }
  palettes.push('  ' + JSON.stringify(id) + ': ' + JSON.stringify(row));
  const notice = sheet.first?.type === 'comment' ? sheet.first.text.replace(/^!/, '').replace(/[ \t]+$/gm, '').trim() : '';
  if (notice) credits.push(id + '\n' + notice);
}
writeFileSync(new URL('../src/config/argon-themes.json', import.meta.url), '{\n' + palettes.join(',\n') + '\n}\n');
const textures = new URL('../public/code-textures/', import.meta.url);
mkdirSync(textures, { recursive: true });
for (const name of ['brown-papersq.png', 'pojoaque.jpg']) copyFileSync(join(source, name), new URL(name, textures));
writeFileSync(new URL('../src/config/argon-themes.NOTICE', import.meta.url),
  'Color and typeface data adapted from the Highlight.js themes bundled in Argon 1.3.5.\n' +
  'https://github.com/solstice23/argon-theme/tree/21621938086ef0c626d6b62f672ddeca6f93596f/assets/vendor/highlight/styles\n' +
  'See highlight.LICENSE and the original theme credits below. CC BY-SA themes retain their respective licenses.\n\n' +
  credits.join('\n\n') + '\n');
