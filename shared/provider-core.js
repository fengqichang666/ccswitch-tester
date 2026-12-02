const CODEX_ORIGINATOR = 'codex_cli_rs';
const CODEX_USER_AGENT = 'codex_cli_rs/0.148.0-alpha.9 (Android) CCSwitch Tester';
const CLAUDE_CODE_USER_AGENT = 'claude-cli/2.1.227 (external, cli)';

function normalizeBaseUrl(value) {
  return String(value || '').trim().replace(/\/+$/, '');
}

function endpointFor(baseUrl, pathSuffix) {
  const base = normalizeBaseUrl(baseUrl);
  if (!base) return '';
  if (base.endsWith('/v1') && pathSuffix.startsWith('/v1')) return `${base}${pathSuffix.slice(3)}`;
  if (!base.endsWith('/v1') && pathSuffix.startsWith('/v1')) return `${base}${pathSuffix}`;
  if (base.endsWith('/v1') && !pathSuffix.startsWith('/v1')) return `${base}${pathSuffix}`;
  return `${base}/v1${pathSuffix}`;
}

function randomId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function buildRequest(provider, model, prompt) {
  const headers = { 'content-type': 'application/json', accept: 'application/json', 'user-agent': 'CCSwitch-Tester' };
  let endpoint;
  let body;
  if (provider.type === 'claude') {
    const sessionId = randomId();
    endpoint = endpointFor(provider.baseUrl, '/messages');
    headers['anthropic-version'] = '2023-06-01';
    headers['user-agent'] = CLAUDE_CODE_USER_AGENT;
    headers['x-app'] = 'cli';
    headers['anthropic-client-platform'] = 'claude_code_cli';
    headers['x-claude-code-session-id'] = sessionId;
    if (provider.authType === 'api-key') headers['x-api-key'] = provider.apiKey;
    else headers.authorization = `Bearer ${provider.apiKey}`;
    body = { model, max_tokens: 64, messages: [{ role: 'user', content: prompt }] };
  } else if (provider.protocol === 'openai-chat') {
    endpoint = endpointFor(provider.baseUrl, '/chat/completions');
    headers.authorization = `Bearer ${provider.apiKey}`;
    body = { model, max_tokens: 64, stream: false, messages: [{ role: 'user', content: prompt }] };
  } else {
    const requestId = randomId();
    endpoint = endpointFor(provider.baseUrl, '/responses');
    headers.authorization = `Bearer ${provider.apiKey}`;
    headers['user-agent'] = CODEX_USER_AGENT;
    headers.originator = CODEX_ORIGINATOR;
    headers['session-id'] = requestId;
    headers['thread-id'] = requestId;
    headers['x-client-request-id'] = requestId;
    body = { model, max_output_tokens: 64, store: false, input: prompt };
  }
  return { endpoint, headers, body };
}

function responseText(payload) {
  if (!payload) return '';
  if (typeof payload === 'string') return payload;
  if (Array.isArray(payload.content)) return payload.content.map((part) => typeof part === 'string' ? part : part?.text || '').join('');
  if (typeof payload.output_text === 'string') return payload.output_text;
  if (Array.isArray(payload.output)) return payload.output.flatMap((item) => item?.content || []).map((part) => part?.text || '').join('');
  if (typeof payload.choices?.[0]?.message?.content === 'string') return payload.choices[0].message.content;
  if (Array.isArray(payload.choices?.[0]?.message?.content)) return payload.choices[0].message.content.map((part) => part?.text || '').join('');
  return '';
}

module.exports = { buildRequest, endpointFor, normalizeBaseUrl, responseText };
