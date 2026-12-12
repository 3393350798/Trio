import type { ModelSpec } from './types.ts';

export const LOCAL_PROVIDERS = [
  { name: 'Ollama', url: 'http://127.0.0.1:11434/v1' },
  { name: 'LM Studio', url: 'http://127.0.0.1:1234/v1' },
  { name: '其他本机服务', url: 'http://127.0.0.1:8080/v1' },
];

export function localBaseUrl(raw: string) {
  const url = new URL(raw.trim());
  if (!['http:', 'https:'].includes(url.protocol) || !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    || url.username || url.password || url.search || url.hash) throw new Error('请填写本机回环地址，不含用户名、查询参数或密钥。');
  if (url.hostname === 'localhost') url.hostname = '127.0.0.1';
  return url.origin + (url.pathname.replace(/\/+$/, '') || '/v1');
}

export async function listLocalModels(raw: string, key = '') {
  const endpoint = localBaseUrl(raw) + '/models';
  const response = await fetch(endpoint, { redirect: 'error', signal: AbortSignal.timeout(6000),
    headers: key.trim() ? { Authorization: `Bearer ${key.trim()}` } : {} });
  if (!response.ok) throw new Error(`本地模型列表请求失败：HTTP ${response.status}`);
  const payload = await response.json() as { data?: { id?: string }[] };
  if (!Array.isArray(payload.data)) throw new Error('本机服务未返回兼容的模型列表。');
  return [...new Set(payload.data.flatMap(item => typeof item?.id === 'string' && item.id.trim() ? [item.id.trim()] : []))];
}

export function makeLocalModel(raw: string, slug: string, key = '', tools = true): ModelSpec {
  const model = slug.trim();
  if (!model || model.length > 256 || /[\r\n\0]/.test(model)) throw new Error('请输入有效的本地模型 ID。');
  return { id: 'local:' + crypto.randomUUID(), vendor: 'local', displayName: '本地 · ' + model,
    familyBadge: '本机', cliModelId: model, apiModelId: model, preferredCliDriver: 'custom_cli',
    preferredApiProtocol: 'openai_compatible', defaultThinking: 'none', description: '本机推理服务',
    customBaseUrl: localBaseUrl(raw), customApiKey: key.trim() || undefined, localTools: tools };
}
