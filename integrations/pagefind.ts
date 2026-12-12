import { fileURLToPath } from 'node:url';

import type { AstroIntegration } from 'astro';
import { close, createIndex } from 'pagefind';

/** 静态页面输出完成后，按页面上的索引标记生成 Pagefind 分片。 */
export function pagefindIntegration(): AstroIntegration {
  return {
    name: 'astro-argon-pagefind',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const { index, errors } = await createIndex();
        if (!index) {
          throw new Error(`Pagefind 索引初始化失败: ${errors.join('; ')}`);
        }

        try {
          const distPath = fileURLToPath(dir);
          const outputPath = fileURLToPath(new URL('./pagefind', dir));

          const addResult = await index.addDirectory({ path: distPath });
          if (addResult.errors.length > 0) {
            throw new Error(`Pagefind 索引目录读取失败: ${addResult.errors.join('; ')}`);
          }

          const writeResult = await index.writeFiles({ outputPath });
          if (writeResult.errors.length > 0) {
            throw new Error(`Pagefind 索引文件写入失败: ${writeResult.errors.join('; ')}`);
          }

          logger.info(
            `Pagefind 索引已生成（共扫描 ${addResult.page_count} 个 HTML 页面，含文章详情、归档及分类/标签页）`,
          );
        } finally {
          await close();
        }
      },
    },
  };
}
