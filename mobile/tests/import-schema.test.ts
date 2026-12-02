import { describe, expect, it } from 'vitest';
import { parseMobileExport } from '../src/app/import-schema';

const base = { id: 'claude:a', name: 'A', type: 'claude', baseUrl: 'https://example.com/v1', apiKey: 'sk-test', authType: 'api-key', protocol: 'anthropic-messages', model: 'claude-opus-5' };

describe('parseMobileExport', () => {
  it('parses valid exports and replaces duplicate IDs with the latest record', () => {
    const result = parseMobileExport({ version: 1, providers: [base, { ...base, name: 'Latest' }] });
    expect(result.duplicateCount).toBe(1);
    expect(result.data.providers).toHaveLength(1);
    expect(result.data.providers[0].name).toBe('Latest');
  });

  it('rejects unknown versions and insecure URLs', () => {
    expect(() => parseMobileExport({ version: 2, providers: [] })).toThrow('不支持');
    expect(() => parseMobileExport({ version: 1, providers: [{ ...base, baseUrl: 'http://example.com' }] })).toThrow('只允许 HTTPS');
    expect(() => parseMobileExport({ version: 1, providers: [{ ...base, protocol: 'openai-chat' }] })).toThrow('协议与类型不匹配');
  });
});
