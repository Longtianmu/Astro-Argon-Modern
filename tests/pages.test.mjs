import assert from 'node:assert/strict';
import test from 'node:test';

import { publishPages } from '../scripts/pages.mjs';
import { cloudflareAccountId as accountId, cloudflareToken as token, pagesUrl as url } from './fixtures/config.mjs';

const projects = `https://api.cloudflare.com/client/v4/accounts/${accountId}/pages/projects`;
const get = 'GET /blog';
const verify = 'GET /blog/deployments/d1';
const create = { create: true, productionBranch: 'release' };
const production = { production: true, branch: 'release' };
const missing = { status: 404, code: 8000007 };

function scenario(options = {}, overrides = {}) {
  const args = { project: 'blog', branch: 'review', ...options };
  const environment = args.production ? 'production' : 'preview';
  const calls = [];
  const request = async (address, { method = 'GET', headers, body }) => {
    const path = String(address).slice(projects.length);
    calls.push(`${method} ${path}`.trim());
    assert.equal(String(address), projects + path);
    assert.equal(new Headers(headers).get('authorization'), `Bearer ${token}`);
    if (calls.includes('upload') && overrides.unavailable === path) {
      return new Response('private-error-body', { status: 502 });
    }
    if (calls.length === 1 && overrides.error) {
      const { status, code } = overrides.error;
      return Response.json({ success: false, errors: [{ code }], result: null }, { status });
    }
    if (method === 'POST') {
      assert.deepEqual(JSON.parse(body), { name: 'blog', production_branch: 'release' });
    }
    const result = path === '/blog/deployments/d1' ? {
      id: 'd1', project_name: 'blog', environment, url,
      latest_stage: { name: 'deploy', status: 'success' },
      deployment_trigger: { metadata: { branch: args.branch } },
      ...overrides.deployment,
    } : {
      name: 'blog', production_branch: 'release',
      canonical_deployment: { id: calls.includes(verify) ? overrides.active ?? 'd1' : 'old' },
      ...overrides.project,
    };
    return Response.json({ success: true, errors: [], result });
  };
  const upload = async () => {
    calls.push('upload');
    return { type: 'pages-deploy-detailed', pages_project: 'blog', deployment_id: 'd1', environment, url };
  };
  return { calls, run: () => publishPages(args, { accountId, token, upload, request }) };
}

test('Pages 仅在明确缺少项目且允许创建时建站，重新读取项目后才上传预览', async () => {
  const { calls, run } = scenario(create, { error: missing });
  assert.deepEqual(await run(), { project: 'blog', environment: 'preview', branch: 'review', id: 'd1', url });
  assert.deepEqual(calls, [get, 'POST', get, 'upload', verify]);
});

test('Pages 缺少建站授权、分支冲突、权限不足或其他 404 均不得写入', async () => {
  for (const [args, error] of [
    [{}, missing], [{ ...create, branch: 'release' }, missing],
    [create, { status: 403, code: 8000007 }], [create, { status: 404, code: 123 }],
  ]) {
    const { calls, run } = scenario(args, { error });
    await assert.rejects(run, JSON.stringify({ args, error }));
    assert.deepEqual(calls, [get]);
  }
});

test('Pages 拒绝把预览发到生产分支、把正式版发到其他分支或上传到错误项目', async () => {
  for (const [args, project] of [[{ branch: 'release' }], [{ production: true }], [{}, { name: 'another' }]]) {
    const { calls, run } = scenario(args, { project });
    await assert.rejects(run, JSON.stringify({ args, project }));
    assert.deepEqual(calls, [get]);
  }
});

test('Pages 回查部署的项目、环境、分支和最终状态，不一致时不重复上传', async () => {
  for (const deployment of [
    { id: 'd2' }, { project_name: 'other' }, { environment: 'production' }, { url: 'https://other.invalid' },
    { deployment_trigger: { metadata: { branch: 'other' } } }, { latest_stage: { name: 'deploy', status: 'failure' } },
  ]) {
    const { calls, run } = scenario({}, { deployment });
    await assert.rejects(run, JSON.stringify(deployment));
    assert.deepEqual(calls, [get, 'upload', verify]);
  }
});

test('Pages 正式发布以当前生产部署 ID 为准', async () => {
  for (const active of ['d1', 'old']) {
    const { calls, run } = scenario(production, { active });
    if (active === 'd1') await run();
    else await assert.rejects(run);
    assert.deepEqual(calls, [get, 'upload', verify, get]);
  }
});

test('上传后回查异常时保留部署 ID，不泄露原始响应或重复上传', async () => {
  for (const unavailable of ['/blog/deployments/d1', '/blog']) {
    const { calls, run } = scenario(production, { unavailable });
    await assert.rejects(run, (error) => {
      assert.match(error.message, /d1/);
      assert.doesNotMatch(error.message, /private-error-body/);
      return true;
    });
    assert.equal(calls.filter((call) => call === 'upload').length, 1);
  }
});
