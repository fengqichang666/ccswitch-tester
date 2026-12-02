import { describe, expect, it } from 'vitest';
import { buildRequest, endpointFor } from '../../shared/provider-core.js';
import { choosePrompt } from '../src/app/request';

describe('shared provider request semantics', () => {
  it('normalizes protocol endpoints', () => {
    expect(endpointFor('https://example.com', '/responses')).toBe('https://example.com/v1/responses');
    expect(endpointFor('https://example.com/v1/', '/messages')).toBe('https://example.com/v1/messages');
  });

  it('builds Claude API-key requests without leaking bearer auth', () => {
    const request = buildRequest({ type: 'claude', baseUrl: 'https://example.com/v1', apiKey: 'secret', authType: 'api-key' }, 'claude-opus-5', 'ping');
    expect(request.endpoint).toBe('https://example.com/v1/messages');
    expect(request.headers['x-api-key']).toBe('secret');
    expect(request.headers.authorization).toBeUndefined();
  });

  it('requires an enabled test prompt', () => {
    expect(() => choosePrompt([{ id: 'off', name: '关闭', text: '测试', enabled: false }])).toThrow('语句管理');
    expect(choosePrompt([{ id: 'on', name: '开启', text: '测试', enabled: true }]).id).toBe('on');
  });
});
