/** 配置页使用这里的标签，校验器使用同一组选项的键。 */
const metadata = {
  published: '发布时间', updated: '更新时间', author: '作者', categories: '所属分类', words: '字数', reading: '预计阅读时长',
};
const channels = {
  wechat: '微信', douban: '豆瓣', qq: 'QQ', qzone: 'QQ 空间', weibo: '微博',
  facebook: 'Facebook', twitter: 'Twitter', telegram: 'Telegram', copy: '复制链接',
};

const switches = {
  autoCover: '提取正文首图', showToc: '目录', showPublished: '发布时间', showAuthor: '作者',
  showCategories: '所属分类', showUpdated: '更新时间', simpleMeta: '简洁信息', showWordCount: '字数', showReadingTime: '预计阅读时长',
  showShare: '分享', showDonation: '赞赏',
};

const choices = {
  cover: { both: '列表和正文', list: '仅列表', detail: '仅正文', none: '隐藏' },
  coverPosition: { card: '正文卡片顶部', banner: '替换顶部横幅' },
  hideReadingScope: { row: '字数和阅读时长', time: '仅阅读时长' },
  simpleMetaScope: { both: '列表和详情', detail: '仅详情' },
  outdatedMode: { always: '始终显示', never: '始终隐藏' },
};

export const readingOptions = {
  metadata, channels, switches, choices,
  minOutdatedDays: -1, maxExcerptLines: 12, maxTocDepth: 6,
};

export function optionIds<T extends Record<string, string>>(options: T) {
  return Object.keys(options) as (keyof T & string)[];
}
