import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { loadEnv } from 'vite';

import { checkWorkerOutput } from '../integrations/build-output.ts';
import { rawSiteConfig } from '../src/config/site.config.ts';
import { readWordPressEnv } from '../src/config/wordpress-env.ts';

const workerConfig = 'dist/server/wrangler.json';

// 直接执行项目锁定的 CLI，避免通过 shell 拼接参数。
function run(name, args, options = {}) {
  const manifest = new URL(import.meta.resolve(`${name}/package.json`));
  const { bin } = JSON.parse(readFileSync(manifest, 'utf8'));
  const cli = fileURLToPath(new URL(bin[name], manifest));
  return execFileSync(process.execPath, [cli, ...args], { stdio: 'inherit', ...options });
}

function contentSource() {
  const env = loadEnv('production', process.cwd(), 'CONTENT_SOURCE');
  const source = env.CONTENT_SOURCE ?? rawSiteConfig.contentSource;
  if (source !== 'markdown' && source !== 'wordpress') throw new Error('CONTENT_SOURCE 必须是 markdown 或 wordpress。');
  return source;
}

function workerBindings(env, config) {
  const hasVpc = ['vpc_services', 'vpc_networks', 'services'].some((key) =>
    config[key]?.some(({ binding }) => binding === 'WP_VPC'),
  );
  const { origin, access, restAuth, mediaSecret, cacheTtl, publicWindow } = readWordPressEnv(env, { hasVpc });
  const secrets = {};
  if (mediaSecret && env.WP_MEDIA_SECRET) secrets.WP_MEDIA_SECRET = mediaSecret;
  if (access) {
    secrets.CF_ACCESS_CLIENT_ID = access.id;
    secrets.CF_ACCESS_CLIENT_SECRET = access.secret;
  } else if (env.CF_ACCESS_CLIENT_ID || env.CF_ACCESS_CLIENT_SECRET) {
    console.warn('Access 凭据未配齐，已跳过这组认证。');
  }
  if (restAuth) {
    secrets.WP_USERNAME = restAuth.username;
    secrets.WP_APP_PASSWORD = restAuth.password;
  } else if (env.WP_USERNAME || env.WP_APP_PASSWORD) {
    console.warn('WordPress 用户名和应用密码未配齐，已跳过这组认证。');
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
  const { origin } = readWordPressEnv(env);
  if (!dryRun && /(^|\.)invalid\.?$/i.test(origin.hostname)) {
    throw new Error('占位 WP_ORIGIN 仅供 deploy:check 试跑。');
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

function preview(args) {
  if (!existsSync(workerConfig)) {
    // 临时覆盖内容源构建后，预览仍应匹配这次生成的静态页面。
    process.env.CONTENT_SOURCE = 'markdown';
    return run('astro', ['preview', ...args]);
  }

  const persist = args.some((arg) => arg === '--persist-to' || arg.startsWith('--persist-to='))
    ? [] : ['--persist-to', resolve('.wrangler/state')];
  const command = ['dev', '--local', '--config', workerConfig, ...persist, ...args];
  if (args.some((arg) => arg === '--env-file' || arg.startsWith('--env-file='))) return run('wrangler', command);

  // Vite 已合并进程变量和生产环境文件。只把 WordPress 绑定交给本地 Worker。
  const env = loadEnv('production', process.cwd(), ['WP_', 'CF_ACCESS_']);
  const config = JSON.parse(readFileSync(workerConfig, 'utf8'));
  const { vars, secrets } = workerBindings(env, config);
  const lines = Object.entries({ ...vars, ...secrets }).map(([key, value]) =>
    key + '=' + JSON.stringify(value).replaceAll('$', '\\$'),
  );
  runWithBindings(command, '--env-file', '.env', lines.join('\n'));
}

function main([command, ...args]) {
  if (command === 'preview') return preview(args);
  if (command !== 'deploy') throw new Error('请使用 npm run preview 或 npm run deploy。');
  const source = contentSource();
  if (source === 'markdown') throw new Error('Markdown 静态站请使用 Cloudflare Pages。');
  const { values } = parseArgs({ args, options: { 'dry-run': { type: 'boolean' } } });
  process.env.CONTENT_SOURCE = source;
  deployWordPress(values['dry-run'] || process.env.npm_config_dry_run === 'true');
}

try {
  main(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
