import type { AuthType, MobileExport, MobileProvider, ProviderProtocol, ProviderType } from './types';

const protocols = new Set<ProviderProtocol>(['anthropic-messages', 'openai-responses', 'openai-chat']);
const types = new Set<ProviderType>(['claude', 'codex']);
const authTypes = new Set<AuthType>(['api-key', 'bearer']);

function requiredString(value: unknown, field: string): string {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`${field} 必须是非空字符串`);
  return value.trim();
}

function httpsUrl(value: unknown, field: string): string {
  const url = requiredString(value, field);
  let parsed: URL;
  try { parsed = new URL(url); } catch { throw new Error(`${field} 不是合法 URL`); }
  if (parsed.protocol !== 'https:') throw new Error(`${field} 只允许 HTTPS`);
  return url.replace(/\/+$/, '');
}

export function parseMobileExport(input: unknown): { data: MobileExport; duplicateCount: number } {
  if (!input || typeof input !== 'object') throw new Error('导入文件必须是 JSON 对象');
  const value = input as Record<string, unknown>;
  if (value.version !== 1) throw new Error('不支持的导出版本，仅支持 version=1');
  if (!Array.isArray(value.providers)) throw new Error('providers 必须是数组');
  const seen = new Set<string>();
  let duplicateCount = 0;
  const providers: MobileProvider[] = [];
  for (const raw of value.providers) {
    if (!raw || typeof raw !== 'object') throw new Error('供应商记录必须是对象');
    const item = raw as Record<string, unknown>;
    const id = requiredString(item.id, 'id');
    const name = requiredString(item.name, 'name');
    const type = requiredString(item.type, 'type') as ProviderType;
    const protocol = requiredString(item.protocol, 'protocol') as ProviderProtocol;
    const authType = requiredString(item.authType, 'authType') as AuthType;
    if (!types.has(type)) throw new Error(`供应商 ${name} 的 type 不受支持`);
    if (!protocols.has(protocol)) throw new Error(`供应商 ${name} 的 protocol 不受支持`);
    if (!authTypes.has(authType)) throw new Error(`供应商 ${name} 的 authType 不受支持`);
    if (type === 'claude' && protocol !== 'anthropic-messages') throw new Error(`供应商 ${name} 的协议与类型不匹配`);
    if (type === 'codex' && protocol === 'anthropic-messages') throw new Error(`供应商 ${name} 的协议与类型不匹配`);
    const provider: MobileProvider = {
      id,
      name,
      type,
      baseUrl: httpsUrl(item.baseUrl, `${name}.baseUrl`),
      apiKey: requiredString(item.apiKey, `${name}.apiKey`),
      authType,
      protocol,
      model: requiredString(item.model, `${name}.model`),
      websiteUrl: item.websiteUrl ? httpsUrl(item.websiteUrl, `${name}.websiteUrl`) : '',
    };
    if (seen.has(id)) duplicateCount += 1;
    seen.add(id);
    const existing = providers.findIndex((entry) => entry.id === id);
    if (existing >= 0) providers.splice(existing, 1);
    providers.push(provider);
  }
  return { data: { version: 1, exportedAt: typeof value.exportedAt === 'string' ? value.exportedAt : undefined, providers, skippedCount: typeof value.skippedCount === 'number' ? value.skippedCount : undefined }, duplicateCount };
}
