/** 独立的本机配置工具，既不注册 Astro 路由，也不公开项目目录。 */
import { execFile } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, lstatSync, readdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, parseEnv } from 'node:util';
import { loadEnv } from 'vite';
import { articleIdPattern } from '../../src/content-sources/article-id.ts';
import { siteConfigSchema } from '../../src/config/schema.ts';
import { codeThemeOptions } from '../../src/config/code-theme-catalog.ts';
import { codePalettes } from '../../src/config/code-theme-settings.ts';
import { readingOptions } from '../../src/config/reading-options.ts';
import { placeholders } from '../../src/config/placeholders.ts';
import { gradients } from '../../src/config/gradients.ts';
import { bingUrl, requestBingImage } from '../../src/utils/bing.js';
import { devVarsFile, readSiteFile, settingsFile } from '../../src/config/site-files.ts';
import { colorModes, layoutOptions, maxCardRadius, postListOptions } from '../../src/config/preferences.ts';

const assets = new Map([
  ['/', ['index.html', 'text/html']],
  ['/favicon.svg', ['../../public/favicon.svg', 'image/svg+xml']],
  ['/editor.css', ['editor.css', 'text/css']],
  ['/editor.js', ['editor.js', 'text/javascript']],
  ['/shared/color.js', ['../../src/utils/color.js', 'text/javascript']],
  ['/shared/layout.js', ['../../src/utils/layout.js', 'text/javascript']],
  ['/code-palettes.js', ['code-palettes.js', 'text/javascript']],
  ['/code-palettes.css', ['code-palettes.css', 'text/css']],
  ['/images.css', ['images.css', 'text/css']],
  ['/images.js', ['images.js', 'text/javascript']],
  ['/lists.css', ['lists.css', 'text/css']],
  ['/reading.js', ['reading.js', 'text/javascript']],
  ['/lists.js', ['lists.js', 'text/javascript']],
]);
for (let i = 1; i <= 11; i++) {
  const url = '/public-loaders/' + i + '.svg';
  assets.set(url, ['../../public' + url, 'image/svg+xml']);
}

const imageTypes = new Map(Object.entries({
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif',
  '.svg': 'image/svg+xml', '.avif': 'image/avif', '.webp': 'image/webp', '.ico': 'image/x-icon',
}));
const imageType = (path) => imageTypes.get(extname(path).toLowerCase());

function listImages(dir, prefix = '') {
  const images = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || (!prefix && ['public-loaders', 'code-textures'].includes(entry.name))) continue;
    const path = prefix + '/' + encodeURIComponent(entry.name);
    if (entry.isDirectory()) images.push(...listImages(join(dir, entry.name), path));
    else if (entry.isFile() && imageType(entry.name)) images.push(path);
  }
  return images;
}

// 预览只读 public 中的普通图片，逐层拒绝符号链接及隐藏路径。
function imageFile(dir, path) {
  let stat;
  for (const part of path.split('/')) {
    if (!part || part.startsWith('.') || /[\\:\0]/.test(part)) return;
    dir = join(dir, part);
    stat = lstatSync(dir, { throwIfNoEntry: false });
    if (!stat || stat.isSymbolicLink()) return;
  }
  if (stat?.isFile()) return dir;
}

function revision(text) {
  return '"' + createHash('sha256').update(text).digest('hex') + '"';
}

// 仅保留通过 Schema 校验的字段，遇到未知字段时直接报错。
function validate(input) {
  const result = siteConfigSchema.safeParse(input);
  if (!result.success) {
    const issue = result.error.issues[0];
    const path = issue.path.join('.');
    if (issue.code === 'unrecognized_keys') return { path, error: '配置中有无法识别的字段。' };
    if (issue.code === 'custom') return { path, error: issue.message };
    if (path === 'site.url') return { path, error: '请填写 HTTP 或 HTTPS 站点地址。' };
    return { path, error: '请检查 ' + path + ' 的格式或取值范围。' };
  }

  return { config: result.data };
}

function replaceFile(file, text) {
  const temp = file + '.' + randomUUID() + '.tmp';
  writeFileSync(temp, text, { flag: 'wx', mode: 0o600 });
  try {
    renameSync(temp, file);
  } catch (error) {
    unlinkSync(temp);
    throw error;
  }
}

export function createConfigServer({
  file = settingsFile, readEnv = () => ({}), publicDir = fileURLToPath(new URL('../../public/', import.meta.url)),
} = {}) {
  return createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data: https: http:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    function json(status, data) {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(data));
    }

    try {
      const host = '127.0.0.1:' + req.socket.localPort;
      const origin = req.headers.origin;
      if (req.headers.host !== host || ((origin || req.method !== 'GET') && origin !== 'http://' + host)) {
        return json(403, { error: '仅允许本机配置页访问。' });
      }
      const asset = assets.get(req.url);
      if (asset && req.method === 'GET') {
        res.setHeader('Content-Type', asset[1] + '; charset=utf-8');
        return res.end(readFileSync(new URL(asset[0], import.meta.url)));
      }
      if (req.method === 'GET' && req.url === '/api/images') {
        return json(200, listImages(publicDir).sort());
      }
      if (req.method === 'GET' && req.url.startsWith('/api/images/')) {
        let path;
        try { path = decodeURIComponent(req.url.slice('/api/images/'.length)); } catch { path = ''; }
        const type = imageType(path);
        const file = type && imageFile(publicDir, path);
        if (!file) return json(404, { error: '找不到图片。' });
        res.setHeader('Content-Type', type);
        res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'; style-src 'unsafe-inline'");
        return createReadStream(file).on('error', () => res.destroy()).pipe(res);
      }
      const preview = req.method === 'POST' && (req.url === '/api/code-preview' || req.url === '/api/bing-preview');
      if (!preview && req.url !== '/api/config') return json(404, { error: '找不到页面。' });
      const { CONTENT_SOURCE, WP_CACHE_TTL } = readEnv();
      const source = siteConfigSchema.shape.contentSource.optional().safeParse(CONTENT_SOURCE);
      const overrides = { source: source.success ? source.data : 'invalid', cacheTtl: Boolean(WP_CACHE_TTL) };
      function sendConfig(text, config) {
        res.setHeader('ETag', revision(text));
        json(200, {
          apiVersion: 1, config, overrides, placeholders, readingOptions, codeThemeOptions, gradients,
          colorModes, layoutOptions, postListOptions, maxCardRadius, articleIdPattern: articleIdPattern.source,
        });
      }
      if (req.method === 'GET') {
        const { text } = readSiteFile(file);
        const checked = validate(JSON.parse(text));
        return checked.error ? json(422, checked) : sendConfig(text, checked.config);
      }
      if (!preview && req.method !== 'PUT') return json(405, { error: '不支持该请求。' });
      if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
        return json(415, { error: '仅支持 JSON。' });
      }

      let body = '';
      req.setEncoding('utf8');
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 512 * 1024) return json(413, { error: '配置过大，请缩减内容。' });
      }
      let input;
      try {
        input = JSON.parse(body);
      } catch {
        return json(400, { error: '配置不是有效的 JSON。' });
      }
      if (preview && req.url === '/api/bing-preview') {
        const lang = siteConfigSchema.shape.site.shape.lang.safeParse(input?.lang);
        const source = siteConfigSchema.shape.contentSource.safeParse(input?.source);
        if (!lang.success || !source.success) return json(422, { error: '请检查站点语言和内容源。' });
        const id = await requestBingImage(source.data === 'wordpress' ? lang.data : undefined);
        return json(id ? 200 : 502, { url: bingUrl(id) });
      }
      if (preview) {
        const type = input?.type;
        if (type !== 'light' && type !== 'dark') return json(422, { error: '请选择浅色或深色。' });
        const result = codePalettes.shape[type].safeParse(input.palette);
        if (!result.success) return json(422, { error: '主题无效。请使用含 tokenColors 数组的独立 VS Code JSON 主题，颜色需为十六进制。' });
        try {
          const { codePreview } = await import('./code-preview.mjs');
          return json(200, await codePreview(type, result.data));
        } catch {
          return json(422, { error: 'Shiki 无法解析这个主题，请检查主题的颜色和语法规则。' });
        }
      }
      const checked = validate(input);
      if (checked.error) return json(422, checked);

      // 在同一事件循环中完成版本比对和原子替换，防止并发保存或写入不完整。
      const current = readSiteFile(file);
      if (req.headers['if-match'] !== revision(current.text)) {
        return json(412, { error: '其他窗口已修改配置。本次未保存，请复制需要保留的更改后刷新。' });
      }
      const next = JSON.stringify(checked.config, null, 2) + '\n';
      if (current.path !== file || next !== current.text) replaceFile(file, next);
      sendConfig(next, checked.config);
    } catch {
      json(500, { error: '无法读写配置，请检查 site.settings.json 的格式和文件权限。' });
    }
  });
}

if (import.meta.main) {
  const { values } = parseArgs({ options: {
    'no-open': { type: 'boolean' },
    port: { type: 'string', default: '0' },
  } });
  const server = createConfigServer({
    readEnv() {
      const env = loadEnv('development', process.cwd(), ['CONTENT_SOURCE', 'CLOUDFLARE_ENV', 'WP_CACHE_TTL']);
      // 内容源始终由 Vite 选择，有 .dev.vars 时 Worker 的缓存覆盖只取自该文件。
      const file = devVarsFile(env.CLOUDFLARE_ENV);
      const vars = file ? parseEnv(readFileSync(file, 'utf8')) : env;
      return { CONTENT_SOURCE: env.CONTENT_SOURCE, WP_CACHE_TTL: vars.WP_CACHE_TTL };
    },
  });
  server.listen(Number(values.port), '127.0.0.1', () => {
    const url = 'http://127.0.0.1:' + server.address().port + '/';
    console.log('博客配置页  ' + url + '\n按 Ctrl+C 停止本机服务。');
    if (values['no-open']) return;
    const [command, ...args] = process.platform === 'win32' ? ['cmd', '/c', 'start', '']
      : [process.platform === 'darwin' ? 'open' : 'xdg-open'];
    execFile(command, [...args, url], (error) => {
      if (error) console.warn('无法自动打开浏览器，请访问上方地址。');
    });
  });
}
