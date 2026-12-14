import { fileURLToPath } from 'node:url';
import type { AstroIntegration } from 'astro';
import { checkPosts } from '../src/node/check-posts.ts';

/** astro check 通过 sync 加载集合。检查和构建都只读，开发时允许先写文章再分配 ID。 */
export function postChecks(postsDir: string): AstroIntegration {
  return {
    name: 'argon-check-posts',
    hooks: {
      'astro:config:setup': ({ command, config }) => {
        if (command === 'build' || command === 'sync') checkPosts(fileURLToPath(new URL(postsDir, config.root)));
      },
    },
  };
}
