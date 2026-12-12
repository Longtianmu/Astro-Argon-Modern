/** Node 端读取配置。只在本机文件不存在时使用仓库默认值。 */
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const settingsFile = fileURLToPath(new URL('./site.settings.json', import.meta.url));
export const defaultsFile = fileURLToPath(new URL('./site.defaults.json', import.meta.url));

/** Wrangler 优先使用当前环境的专用文件，缺失时再读通用文件。 */
export function devVarsFile(environment?: string) {
  const named = environment && `.dev.vars.${environment}`;
  if (named && existsSync(named)) return named;
  if (existsSync('.dev.vars')) return '.dev.vars';
}

export function readSiteFile(file = settingsFile) {
  try {
    return { path: file, text: readFileSync(file, 'utf8') };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT' || file === defaultsFile) throw error;
    return { path: defaultsFile, text: readFileSync(defaultsFile, 'utf8') };
  }
}
