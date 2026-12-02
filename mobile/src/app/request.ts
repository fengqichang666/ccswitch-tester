import { CapacitorHttp } from '@capacitor/core';
import { buildRequest, responseText } from '../../../shared/provider-core.js';
import type { MobileProvider, TestPrompt, TestResult } from './types';

export function choosePrompt(prompts: TestPrompt[]): TestPrompt {
  const enabled = prompts.filter((prompt) => prompt.enabled && prompt.text.trim());
  if (!enabled.length) throw new Error('请先在“语句管理”中启用至少一条测试语句');
  return enabled[Math.floor(Math.random() * enabled.length)];
}

export async function testProvider(provider: MobileProvider, prompt: string, timeoutMs = 30000): Promise<TestResult> {
  const started = Date.now();
  const { endpoint, headers, body } = buildRequest(provider, provider.model, prompt);
  try {
    const response = await CapacitorHttp.post({ url: endpoint, headers, data: body, connectTimeout: timeoutMs, readTimeout: timeoutMs });
    const elapsedMs = Date.now() - started;
    const payload = response.data;
    if (response.status < 200 || response.status >= 300) {
      const message = typeof payload === 'string' ? payload : payload?.error?.message || payload?.message || `HTTP ${response.status}`;
      return { ok: false, status: response.status, elapsedMs, errorCategory: classifyStatus(response.status), error: String(message).slice(0, 500) };
    }
    return { ok: true, status: response.status, elapsedMs, response: responseText(payload).slice(0, 500) };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, status: 0, elapsedMs: Date.now() - started, errorCategory: classifyNetwork(message), error: message.slice(0, 500) };
  }
}

function classifyStatus(status: number): string {
  if (status === 401 || status === 403) return '凭证无效或无权限';
  if (status === 404) return '接口路径或模型不存在';
  if (status === 408 || status === 429) return '超时或触发限流';
  if (status >= 500) return '供应商服务端错误';
  return '请求失败';
}

function classifyNetwork(message: string): string {
  if (/timeout|timed out/i.test(message)) return '请求超时';
  if (/dns|resolve|enotfound/i.test(message)) return 'DNS 解析失败';
  if (/certificate|tls|ssl/i.test(message)) return 'TLS 证书错误';
  return '网络请求失败';
}
