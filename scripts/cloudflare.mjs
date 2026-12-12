import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { loadEnv } from 'vite';

import { readWordPressEnv } from '../src/config/wordpress-env.ts';

const workerConfig = 'dist/server/wrangler.json';

// 直接执行项目锁定的 CLI，避免通过 shell 拼接参数。
function run(name, args) {
  const manifest = new URL(import.meta.resolve(`${name}/package.json`));
  const { bin } = JSON.parse(readFileSync(manifest, 'utf8'));
  const cli = fileURLToPath(new URL(bin[name], manifest));
  execFileSync(process.execPath, [cli, ...args], { stdio: 'inherit' });
}

function deployWordPress(deploy) {
  const env = loadEnv('production', process.cwd(), ['WP_', 'CF_ACCESS_']);
  const { origin, access, restAuth, mediaSecret, cacheTtl, publicWindow } = readWordPressEnv(env);
  if (!access && (env.CF_ACCESS_CLIENT_ID || env.CF_ACCESS_CLIENT_SECRET)) {
    console.warn('Access 凭据未配齐，已跳过这组认证。');
  }
  if (!restAuth && (env.WP_USERNAME || env.WP_APP_PASSWORD)) {
    console.warn('WordPress 用户名和应用密码未配齐，已跳过这组认证。');
  }

  // 只同步运行时使用的机密。部署账号、内容源和其他本地变量留在构建环境。
  const secrets = {};
  if (mediaSecret && env.WP_MEDIA_SECRET) secrets.WP_MEDIA_SECRET = mediaSecret;
  if (access) {
    secrets.CF_ACCESS_CLIENT_ID = access.id;
    secrets.CF_ACCESS_CLIENT_SECRET = access.secret;
  }
  if (restAuth) {
    secrets.WP_USERNAME = restAuth.username;
    secrets.WP_APP_PASSWORD = restAuth.password;
  }
  const keys = Object.keys(secrets);
  const args = [
    ...deploy, '--config', workerConfig,
    '--var', `WP_ORIGIN:${origin.origin}`,
    '--var', `WP_CACHE_TTL:${cacheTtl}`,
    '--var', `WP_PUBLIC_WINDOW:${publicWindow}`,
    '--var', `WP_ACTIVE_SECRETS:${keys.join(',') || 'none'}`,
  ];
  if (!keys.length) return run('wrangler', args);

  // Wrangler 将机密和代码作为同一版本发布，避免先上线一个缺少凭据的 Worker。
  const directory = mkdtempSync(join(tmpdir(), 'astro-argon-'));
  try {
    const file = join(directory, 'secrets.json');
    writeFileSync(file, JSON.stringify(secrets), { mode: 0o600 });
    run('wrangler', [...args, '--secrets-file', file]);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

function deploy(args) {
  const { values } = parseArgs({ args, options: { 'dry-run': { type: 'boolean' } } });
  const flags = ['deploy', '--keep-vars'];
  if (values['dry-run'] || process.env.npm_config_dry_run === 'true') flags.push('--dry-run');

  run('astro', ['build']);
  if (existsSync(workerConfig)) return deployWordPress(flags);
  if (!existsSync('dist/index.html')) throw new Error('找不到可部署的 Astro 构建产物。');
  // 显式选择根配置，避免上一次 WordPress 构建留下的 Wrangler 重定向。
  run('wrangler', [...flags, '--config', 'wrangler.jsonc', '--assets', 'dist']);
}

function preview(args) {
  if (!existsSync(workerConfig)) {
    // 临时覆盖内容源构建后，预览仍应匹配这次生成的静态页面。
    process.env.CONTENT_SOURCE = 'markdown';
    return run('astro', ['preview', ...args]);
  }

  // 与 Vite 生产构建使用相同的文件覆盖顺序，构建目录中无需保存凭据副本。
  const envFiles = ['.env', '.env.local', '.env.production', '.env.production.local']
    .filter(existsSync)
    .flatMap((file) => ['--env-file', resolve(file)]);
  const persist = args.some((arg) => arg === '--persist-to' || arg.startsWith('--persist-to='))
    ? [] : ['--persist-to', resolve('.wrangler/state')];
  run('wrangler', ['dev', '--local', '--config', workerConfig, ...envFiles, ...persist, ...args]);
}

const [command, ...args] = process.argv.slice(2);
if (command === 'preview') preview(args);
else if (command === 'deploy') deploy(args);
else throw new Error('请使用 npm run preview 或 npm run deploy。');
