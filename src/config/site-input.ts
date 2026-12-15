/** 读取未经校验的个人配置，允许仅包含部分字段。 */
import { defaultsFile, readSiteFile } from './site-files.ts';

// Node 测试进程及其启动的 CLI 不读取站长的个人设置。
const testing = process.env.NODE_TEST_CONTEXT || process.env.NODE_ENV === 'test';
const input = readSiteFile(testing ? defaultsFile : undefined);
export default JSON.parse(input.text) as unknown;
