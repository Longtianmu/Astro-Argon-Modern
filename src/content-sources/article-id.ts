/** 跨内容源使用的永久文章 ID；文件路径和 REST 数字 ID 仍由各自的数据源自行维护。 */
export const articleIdPattern = /^(?:md\/[a-z0-9][a-z0-9_-]{0,63}|wp\/[1-9]\d*)$/;

export function wordpressArticleId(id: unknown) {
  if ((typeof id !== 'number' && typeof id !== 'string') || !/^[1-9]\d*$/.test(String(id)) ||
      !Number.isSafeInteger(Number(id))) {
    throw new Error('WordPress 文章 ID 必须为正整数。');
  }
  return 'wp/' + id;
}
