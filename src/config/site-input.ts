/** 选择构建或测试时读取的站点配置 JSON 路径，并导出解析后的原始对象。 */
import { defaultsFile, readSiteFile } from './site-files.ts';

// Node 测试进程及其启动的 CLI 不读取站长的个人设置。
const testing = process.env.NODE_TEST_CONTEXT || process.env.NODE_ENV === 'test';
const input = readSiteFile(testing ? defaultsFile : undefined);
export const siteInputPath = input.path;
export default JSON.parse(input.text) as typeof import('./site.defaults.json');
