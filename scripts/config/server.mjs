/** 独立的本机配置工具，既不注册 Astro 路由，也不公开项目目录。 */
import { execFile } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { parseArgs, parseEnv } from 'node:util';
import { loadEnv } from 'vite';
import { articleIdPattern } from '../../src/content-sources/article-id.ts';
import { siteConfigSchema } from '../../src/config/schema.ts';
import { devVarsFile, readSiteFile, settingsFile } from '../../src/config/site-files.ts';
import { colorModes, layoutOptions, maxCardRadius, postListOptions } from '../../src/config/preferences.ts';

const assets = new Map([
  ['/', ['index.html', 'text/html']],
  ['/favicon.svg', ['../../public/favicon.svg', 'image/svg+xml']],
  ['/editor.css', ['editor.css', 'text/css']],
  ['/editor.js', ['editor.js', 'text/javascript']],
  ['/lists.css', ['lists.css', 'text/css']],
  ['/reading.js', ['reading.js', 'text/javascript']],
  ['/lists.js', ['lists.js', 'text/javascript']],
]);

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

export function createConfigServer({ file = settingsFile, readEnv = () => ({}) } = {}) {
  return createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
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
      if (req.url !== '/api/config') return json(404, { error: '找不到页面。' });
      const { CONTENT_SOURCE, WP_CACHE_TTL } = readEnv();
      const source = siteConfigSchema.shape.contentSource.optional().safeParse(CONTENT_SOURCE);
      const overrides = { source: source.success ? source.data : 'invalid', cacheTtl: Boolean(WP_CACHE_TTL) };
      function sendConfig(text, config) {
        res.setHeader('ETag', revision(text));
        json(200, { config, overrides, colorModes, layoutOptions, postListOptions, maxCardRadius, articleIdPattern: articleIdPattern.source });
      }
      if (req.method === 'GET') {
        const { text } = readSiteFile(file);
        const checked = validate(JSON.parse(text));
        return checked.error ? json(422, checked) : sendConfig(text, checked.config);
      }
      if (req.method !== 'PUT') return json(405, { error: '不支持该请求。' });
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
