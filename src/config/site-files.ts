/** Node 端文件入口。保留原文供配置服务检查并发修改。 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const projectRoot = fileURLToPath(new URL('../../', import.meta.url));
export const settingsFile = fileURLToPath(new URL('./site.settings.json', import.meta.url));
export const defaultsFile = fileURLToPath(new URL('./site.defaults.json', import.meta.url));

/** Wrangler 优先读取当前环境对应的配置文件，不存在时再回退到通用文件。 */
export function devVarsFile(root: string, environment?: string) {
  const named = environment && join(root, `.dev.vars.${environment}`);
  if (named && existsSync(named)) return named;
  const file = join(root, '.dev.vars');
  if (existsSync(file)) return file;
}

export function readSiteFile(file = settingsFile, fallback = defaultsFile) {
  try {
    return { path: file, text: readFileSync(file, 'utf8') };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT' || file === fallback) throw error;
    return { path: fallback, text: readFileSync(fallback, 'utf8') };
  }
}
