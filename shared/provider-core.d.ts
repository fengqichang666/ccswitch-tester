export interface RequestProvider {
  type: 'claude' | 'codex';
  baseUrl: string;
  apiKey: string;
  authType?: 'api-key' | 'bearer';
  protocol?: 'anthropic-messages' | 'openai-responses' | 'openai-chat';
}

export function normalizeBaseUrl(value: unknown): string;
export function endpointFor(baseUrl: string, pathSuffix: string): string;
export function buildRequest(provider: RequestProvider, model: string, prompt: string): { endpoint: string; headers: Record<string, string>; body: Record<string, unknown> };
export function responseText(payload: unknown): string;
