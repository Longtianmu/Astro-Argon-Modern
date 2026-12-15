/**
 * Cloudflare 部署与本地预览入口：
 * - WordPress 动态站：将 WP_ORIGIN、缓存 TTL 与启用的 Secrets 同步至 Worker。
 * - Markdown 静态站：直接用 Astro 构建，只有 pages 命令可以上传到 Pages。
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { loadEnv } from 'vite';

import { checkStaticOutput, checkWorkerOutput } from '../src/node/check-output.ts';
import { resolveContentSource } from '../src/config/content-source.ts';
import siteConfig from '../src/config/index.ts';
import { parseWordPressOrigin, readWordPressEnv } from '../src/config/wordpress-env.ts';
import { publishPages } from './pages.mjs';

const workerConfig = 'dist/server/wrangler.json';

// 直接执行项目锁定的 CLI，避免通过 shell 拼接参数。
function run(name, args, options = {}) {
  const manifest = new URL(import.meta.resolve(`${name}/package.json`));
  const { bin } = JSON.parse(readFileSync(manifest, 'utf8'));
  const cli = fileURLToPath(new URL(bin[name], manifest));
  // 本进程读取配置时已经打印过警告，避免 Astro 子进程再次输出。
  const env = name === 'astro' ? { ...process.env, ARGON_CONFIG_REPORTED: '1' } : process.env;
  return execFileSync(process.execPath, [cli, ...args], { stdio: 'inherit', env, ...options });
}

function contentSource() {
  const env = loadEnv('production', process.cwd(), 'CONTENT_SOURCE');
  return resolveContentSource(siteConfig.contentSource, env.CONTENT_SOURCE);
}

function workerBindings(env, config) {
  const service = config.vpc_services?.find(({ binding }) => binding === 'VPC_SERVICE');
  const other = [...(config.vpc_networks ?? []), ...(config.services ?? [])];
  if ((service && !service.service_id?.trim()) || other.some(({ binding }) => binding === 'VPC_SERVICE')) {
    throw new Error('VPC_SERVICE 必须在 vpc_services 中配置 service_id。');
  }
  const legacy = [...(config.vpc_services ?? []), ...other].some(({ binding }) => binding === 'WP_VPC');
  if (service && legacy) throw new Error('VPC_SERVICE 和 WP_VPC 只能配置一个。');
  const binding = service ? 'VPC_SERVICE' : legacy ? 'WP_VPC' : undefined;
  const { media, cacheTtl: defaultTtl } = siteConfig.wordpress;
  const { origin, access, restAuth, mediaSecret, cacheTtl, publicWindow } = readWordPressEnv(env, {
    media, cacheTtl: defaultTtl, binding,
  });
  const secrets = {};
  if (mediaSecret && env.WP_MEDIA_SECRET) secrets.WP_MEDIA_SECRET = mediaSecret;
  if (access) {
    secrets.CF_ACCESS_CLIENT_ID = access.id;
    secrets.CF_ACCESS_CLIENT_SECRET = access.secret;
  } else if (env.CF_ACCESS_CLIENT_ID || env.CF_ACCESS_CLIENT_SECRET) {
    console.warn('Access 凭据未配齐，已跳过这组认证。');
  }
  if (restAuth) {
    // 预览和部署统一使用原有 Worker 绑定名，只同步完整的一对。
    secrets.WP_USERNAME = restAuth.username;
    secrets.WP_APP_PASSWORD = restAuth.password;
  } else if (env.WP_USER || env.WP_USERNAME || env.WP_APP_PASSWORD || env.WP_PASSWORD) {
    console.warn('WordPress 用户名和应用密码未配齐，REST 请求将匿名读取公开内容。');
  }
  const vars = {
    WP_ORIGIN: origin.origin,
    WP_CACHE_TTL: String(cacheTtl),
    WP_PUBLIC_WINDOW: String(publicWindow),
    WP_ACTIVE_SECRETS: Object.keys(secrets).join(',') || 'none',
  };
  return { vars, secrets };
}

// 不在命令行参数或构建产物里保存机密。
function runWithBindings(args, flag, name, contents) {
  const directory = mkdtempSync(join(tmpdir(), 'astro-argon-'));
  // Ctrl+C 同时发给 CLI 和当前脚本。让 Wrangler 先退出，确保执行 finally。
  process.once('SIGINT', () => { process.exitCode = 130; });
  try {
    const file = join(directory, name);
    writeFileSync(file, contents, { mode: 0o600 });
    run('wrangler', [...args, flag, file], {
      env: { ...process.env, CLOUDFLARE_INCLUDE_PROCESS_ENV: 'false' },
    });
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

function deployWordPress(dryRun) {
  const env = loadEnv('production', process.cwd(), ['WP_', 'CF_ACCESS_']);
  // 此时还没有 Astro 的最终绑定配置。构建后由 workerBindings 校验回源协议和签名密钥。
  const origin = parseWordPressOrigin(env.WP_ORIGIN);
  if (!dryRun && /(^|\.)invalid\.?$/i.test(origin.hostname)) {
    throw new Error('示例 WP_ORIGIN 仅供 deploy:check 试跑。');
  }
  run('astro', ['build']);
  const config = checkWorkerOutput(resolve('dist/client'), resolve('dist/server'));
  const { vars, secrets } = workerBindings(env, config);
  const args = [
    'deploy', '--keep-vars', ...(dryRun ? ['--dry-run'] : []), '--config', workerConfig,
    ...Object.entries(vars).flatMap(([key, value]) => ['--var', key + ':' + value]),
  ];
  if (!Object.keys(secrets).length) return run('wrangler', args);
  runWithBindings(args, '--secrets-file', 'secrets.json', JSON.stringify(secrets));
}

function pagesToken() {
  if (process.env.CLOUDFLARE_API_TOKEN) return process.env.CLOUDFLARE_API_TOKEN;
  try {
    const output = run('wrangler', ['auth', 'token', '--json'], {
      stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8',
    });
    const { type, token } = JSON.parse(output);
    if ((type === 'oauth' || type === 'api_token') && token) return token;
  } catch {
    // 不传播含有认证输出的子进程错误。
  }
  throw new Error('无法获取 Pages 身份。请使用 wrangler login 或提供 CLOUDFLARE_API_TOKEN。');
}

function uploadPages(project, branch, accountId, token) {
  // 在临时目录运行 Wrangler，避免当前仓库的 Worker 配置、Functions 或本地缓存干扰 Pages 上传。
  const cwd = mkdtempSync(join(tmpdir(), 'argon-pages-'));
  const output = join(cwd, 'events.ndjson');
  try {
    run('wrangler', ['pages', 'deploy', resolve('dist'), '--project-name', project, '--branch', branch], {
      cwd, stdio: ['ignore', 'inherit', 'inherit'],
      env: {
        PATH: process.env.PATH, HOME: process.env.HOME, CI: 'true',
        CLOUDFLARE_ACCOUNT_ID: accountId, CLOUDFLARE_API_TOKEN: token,
        WRANGLER_OUTPUT_FILE_PATH: output,
      },
    });
    return readFileSync(output, 'utf8').trim().split('\n').map((line) => JSON.parse(line))
      .find((entry) => entry.type === 'pages-deploy-detailed');
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

async function deployPages(values, dryRun) {
  const { 'project-name': project, branch, production, create, 'production-branch': productionBranch } = values;
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  if (!dryRun) {
    if (!/^[a-f0-9]{32}$/i.test(accountId ?? '')) throw new Error('请指定目标 CLOUDFLARE_ACCOUNT_ID。');
    if (!project || !/^[a-z0-9][a-z0-9-]*$/.test(project) || !branch?.trim() || branch !== branch.trim()) {
      throw new Error('请显式提供有效的 --project-name 和 --branch。');
    }
    if (create && !productionBranch?.trim()) throw new Error('--create 需要明确指定 --production-branch。');
  }
  run('astro', ['build']);
  checkStaticOutput(resolve('dist'));
  if (dryRun) return console.log('Pages 静态产物检查通过，未上传。');
  const token = pagesToken();
  const result = await publishPages({ project, branch, production, create, productionBranch }, {
    accountId, token, upload: () => uploadPages(project, branch, accountId, token),
  });
  console.log(JSON.stringify(result));
}

function previewVariable([key, value]) {
  // Wrangler 解析 dotenv 后还会展开 $，双引号内的字面量 \n 和 \r 也会被改写。
  const escaped = value.replaceAll('$', '\\$');
  // 末尾的反斜杠可能吞掉结束引号，把下一行并入当前值。
  if (value.endsWith('\\') && !/^[\s'"`]|[#\0\r\n]/.test(value)) return key + '=' + escaped;
  const quote = ["'", '`', '"'].find((q) => !value.includes(q) && (q !== '"' || !/\\[nr]/.test(value)));
  if (!quote || /[\0\r]|\\$/.test(value)) throw new Error(`${key} 无法无损写入 Wrangler 预览环境文件。`);
  return key + '=' + quote + escaped + quote;
}

function preview(args) {
  if (!existsSync(workerConfig)) {
    // 没有生成 Worker 配置时按静态站预览，避免受当前环境变量影响。
    process.env.CONTENT_SOURCE = 'markdown';
    return run('astro', ['preview', ...args]);
  }

  const persist = args.some((arg) => arg === '--persist-to' || arg.startsWith('--persist-to='))
    ? [] : ['--persist-to', resolve('.wrangler/state')];
  const command = ['dev', '--local', '--config', workerConfig, ...persist];
  // Wrangler 按生成的 wrangler.json 所在目录解析文件，调用者按项目根目录传参。
  let explicitEnv = false;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--env-file' || arg.startsWith('--env-file=')) {
      const file = arg === '--env-file' ? args[++i] : arg.slice('--env-file='.length);
      if (!file || (arg === '--env-file' && file.startsWith('--'))) throw new Error('请为 --env-file 提供文件路径。');
      command.push('--env-file', resolve(file));
      explicitEnv = true;
    } else {
      command.push(arg);
    }
  }
  if (explicitEnv) return run('wrangler', command, {
    env: { ...process.env, CLOUDFLARE_INCLUDE_PROCESS_ENV: 'false' },
  });

  // Vite 已合并进程变量和生产环境文件，这里只筛选并传入 WordPress 所需的绑定。
  const env = loadEnv('production', process.cwd(), ['WP_', 'CF_ACCESS_']);
  const config = JSON.parse(readFileSync(workerConfig, 'utf8'));
  const { vars, secrets } = workerBindings(env, config);
  const lines = Object.entries({ ...vars, ...secrets }).map(previewVariable);
  runWithBindings(command, '--env-file', '.env', lines.join('\n'));
}

async function main([command, ...args]) {
  if (command === 'preview') return preview(args);
  const source = contentSource();
  const pages = source === 'markdown';
  if (command === 'plan') {
    return console.log(JSON.stringify({
      source, platform: pages ? 'pages' : 'workers',
      check: pages ? 'npm run deploy:pages:check' : 'npm run deploy:check',
    }));
  }
  if (command !== (pages ? 'pages' : 'deploy')) {
    throw new Error(pages ? 'Markdown 静态站请使用 deploy:pages 或 deploy:pages:check。'
      : 'WordPress 动态站请使用 deploy 或 deploy:check，不能上传到 Pages。');
  }
  const { values } = parseArgs({ args, options: {
    'dry-run': { type: 'boolean' },
    ...(pages && {
      'project-name': { type: 'string' }, branch: { type: 'string' }, production: { type: 'boolean' },
      create: { type: 'boolean' }, 'production-branch': { type: 'string' },
    }),
  } });
  const dryRun = values['dry-run'] || process.env.npm_config_dry_run === 'true';
  process.env.CONTENT_SOURCE = source;
  // Vite 通过 NODE_ENV 决定是否保留开发工具，发布和试跑使用相同的生产构建。
  process.env.NODE_ENV = 'production';
  if (pages) return deployPages(values, dryRun);
  deployWordPress(dryRun);
}

main(process.argv.slice(2)).catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
