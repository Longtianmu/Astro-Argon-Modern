/** Cloudflare Pages 项目管理与发布后状态校验（文件上传由 Wrangler 执行）。 */
import { setTimeout as delay } from 'node:timers/promises';

export async function publishPages(
  { project, branch, production = false, create = false, productionBranch },
  { accountId, token, upload, request = fetch },
) {
  const base = `https://api.cloudflare.com/client/v4/accounts/${accountId}/pages/projects`;
  const path = '/' + encodeURIComponent(project);
  const environment = production ? 'production' : 'preview';

  async function api(route, body) {
    const method = body ? 'POST' : 'GET';
    const response = await request(base + route, {
      method, redirect: 'error', signal: AbortSignal.timeout(20_000),
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    });
    const data = await response.json().catch(() => null);
    // 仅在确认项目不存在时返回 null 以触发创建流程，不打印完整响应以免泄露环境变量或绑定。
    const code = data?.errors?.[0]?.code;
    if (!body && route === path && response.status === 404 && code === 8000007) return null;
    if (!response.ok || !data?.success || !data.result) {
      throw new Error(`Pages API ${method} 失败（HTTP ${response.status}，错误码 ${code ?? '未知'}）。`);
    }
    return data.result;
  }

  const checkBranch = (expected) => {
    if (!expected || (branch === expected) !== production) {
      throw new Error(`目标分支与 ${environment} 不符，Pages 生产分支为 ${expected ?? '未知'}。`);
    }
  };

  let target = await api(path);
  if (!target && create) {
    checkBranch(productionBranch);
    await api('', { name: project, production_branch: productionBranch });
    target = await api(path);
  }
  if (!target) throw new Error('未找到 Pages 项目。核对账号和项目名，首次创建需明确选择 Direct Upload。');
  if (target.name !== project || (productionBranch && target.production_branch !== productionBranch)) {
    throw new Error('Pages 项目名称或预期生产分支与远端不一致。');
  }
  checkBranch(target.production_branch);

  let event;
  try {
    event = await upload();
  } catch {
    throw new Error(`无法确认 Pages 项目 ${project} 的上传结果。请先查部署历史，勿重复上传。`);
  }
  const id = event?.deployment_id;
  if (!id || event.pages_project !== project || event.environment !== environment) {
    throw new Error('无法确认本次 Pages 部署的目标。请先查部署历史，勿重复上传。');
  }
  async function readBack(route) {
    try {
      return await api(route);
    } catch {
      throw new Error(`已提交 Pages 部署 ${id}，但查询状态失败。请先查看部署历史，勿重复上传。`);
    }
  }

  // 即使 Wrangler 以 0 退出，最后的部署阶段也可能仍在进行。
  const deploymentPath = `${path}/deployments/${encodeURIComponent(id)}`;
  for (let attempt = 0; attempt < 5; attempt++) {
    if (attempt) await delay(2000);
    const result = await readBack(deploymentPath);
    if (!event.url || result.url !== event.url || result.id !== id ||
        result.project_name !== project || result.environment !== environment ||
        result.deployment_trigger?.metadata?.branch !== branch) {
      throw new Error(`Pages 部署 ${id} 的项目、环境、分支或地址与本次上传不符。`);
    }
    const stage = result.latest_stage;
    if (stage?.name === 'deploy' && stage.status === 'success') {
      if (production && (await readBack(path))?.canonical_deployment?.id !== id) {
        throw new Error(`Pages 部署 ${id} 已完成，尚未确认线上生产版本，请核对当前部署。`);
      }
      return { project, environment, branch, id, url: result.url };
    }
    if (stage?.status === 'failure' || stage?.status === 'canceled') {
      throw new Error(`Pages 部署 ${id} 在 ${stage.name} 阶段结束（${stage.status}），请查看部署记录。`);
    }
  }
  throw new Error(`Pages 部署 ${id} 未确认成功，请查看部署记录后再操作。`);
}
