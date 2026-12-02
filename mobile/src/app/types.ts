export type ProviderType = 'claude' | 'codex';
export type ProviderProtocol = 'anthropic-messages' | 'openai-responses' | 'openai-chat';
export type AuthType = 'api-key' | 'bearer';

export interface MobileProvider {
  id: string;
  name: string;
  type: ProviderType;
  baseUrl: string;
  apiKey: string;
  authType: AuthType;
  protocol: ProviderProtocol;
  model: string;
  websiteUrl?: string;
}

export interface TestPrompt {
  id: string;
  name: string;
  text: string;
  enabled: boolean;
}

export interface MobileExport {
  version: 1;
  exportedAt?: string;
  providers: MobileProvider[];
  skippedCount?: number;
}

export interface TestResult {
  ok: boolean;
  status: number;
  elapsedMs: number;
  response?: string;
  error?: string;
  errorCategory?: string;
}
