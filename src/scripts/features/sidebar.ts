// 仅原版占位符启用一言。站内切页复用同一条格言，网络失败时仍保持副标题隐藏。
let quotation: Promise<string> | undefined;

export async function initSidebarQuotation() {
  const target = document.querySelector<HTMLElement>('#leftbar_banner [data-hitokoto]');
  if (!target) return;
  quotation ??= fetch('https://v1.hitokoto.cn', {
    credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(5000),
  }).then(async (response) => {
    if (!response.ok) return '';
    const data = await response.json();
    return typeof data?.hitokoto === 'string' ? data.hitokoto.trim() : '';
  }).catch(() => '');
  const text = await quotation;
  if (!target.isConnected || !text) return;
  target.textContent = text;
  target.hidden = false;
}
