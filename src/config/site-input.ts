import { defaultsFile, readSiteFile } from './site-files.ts';

// Node 的测试进程和测试启动的 CLI 不读取站长的个人设置。
const testing = process.env.NODE_TEST_CONTEXT || process.env.NODE_ENV === 'test';
const input = readSiteFile(testing ? defaultsFile : undefined);
export const siteInputPath = input.path;
export default JSON.parse(input.text) as typeof import('./site.defaults.json');
