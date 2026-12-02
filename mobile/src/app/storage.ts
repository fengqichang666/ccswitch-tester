import { Preferences } from '@capacitor/preferences';
import { SecureStoragePlugin } from 'capacitor-secure-storage-plugin';
import type { MobileProvider, TestPrompt } from './types';

const providersKey = 'mobile.providers';
const promptsKey = 'mobile.prompts';

const defaultPrompts: TestPrompt[] = [
  { id: '5a80498b-58be-42ed-98cd-0f681bbc54b2', name: 'js', text: 'js数据类型有哪些', enabled: true },
  { id: '79f70511-4e45-4f8d-82ea-ce1adce3c972', name: 'java', text: 'java数据类型都有哪些', enabled: true },
  { id: 'ed828dfe-607f-4e69-9d40-5add4091321b', name: 'mysql', text: 'mysql数据类型都有哪些', enabled: true },
  { id: '0ec33901-f315-4c10-8c39-6d2a950fc15d', name: 'java 字符串', text: 'java字符串 是复杂数据类型吗', enabled: true },
  { id: '493b489b-6fe3-4f3b-9c3d-1f5f5140a4f1', name: '相等', text: 'java中有==与===的区别吗', enabled: true },
  { id: 'e5b25467-860d-49ad-88be-ad5555a7e2c5', name: '电脑正常温度范围', text: '电脑正常温度范围是多少', enabled: true },
  { id: 'fff45aa8-fcb5-40af-b462-44fe63c28c3a', name: '包装类', text: '简单告诉我 java数据类型包装类有哪些', enabled: true },
  { id: '00fa8be6-40e6-48b3-a1fb-c619f4904e25', name: 'maven', text: 'maven是什么 简略说下', enabled: true },
  { id: 'js-const-let', name: 'js常量', text: 'JavaScript 中 const 和 let 有什么区别？请简短回答。', enabled: true },
  { id: 'java-try-catch', name: 'java异常', text: 'Java 中 try-catch 的作用是什么？请简短回答。', enabled: true },
  { id: 'mysql-primary-key', name: 'mysql主键', text: 'MySQL 主键的作用是什么？请简短回答。', enabled: true },
  { id: 'http-404', name: 'http状态码', text: 'HTTP 404 状态码表示什么？请简短回答。', enabled: true },
  { id: 'git-branch', name: 'git分支', text: 'Git 分支有什么作用？请简短回答。', enabled: true },
  { id: 'windows-memory', name: '内存查看', text: 'Windows 如何查看内存占用？请给出一种方法。', enabled: true },
  { id: 'cpu-temperature', name: 'cpu温度', text: 'CPU 温度达到 90°C 需要注意吗？请简短回答。', enabled: true },
  { id: 'connection-ok', name: '连接测试', text: '请只回复“连接正常”。', enabled: true },
];

export async function loadProviders(): Promise<MobileProvider[]> {
  const stored = await Preferences.get({ key: providersKey });
  const providers = stored.value ? JSON.parse(stored.value) as MobileProvider[] : [];
  return Promise.all(providers.map(async (provider) => ({ ...provider, apiKey: await readSecret(provider.id) })));
}

export async function saveProviders(providers: MobileProvider[]): Promise<void> {
  const previous = await loadMetadata();
  const nextIds = new Set(providers.map((provider) => provider.id));
  await Promise.all(previous.filter((provider) => !nextIds.has(provider.id)).map((provider) => SecureStoragePlugin.remove({ key: secretKey(provider.id) }).catch(() => undefined)));
  const metadata = providers.map(({ apiKey: _apiKey, ...provider }) => provider);
  await Preferences.set({ key: providersKey, value: JSON.stringify(metadata) });
  await Promise.all(providers.map((provider) => SecureStoragePlugin.set({ key: secretKey(provider.id), value: provider.apiKey })));
}

export async function clearProviders(): Promise<void> {
  const providers = await loadMetadata();
  await Promise.all(providers.map((provider) => SecureStoragePlugin.remove({ key: secretKey(provider.id) }).catch(() => undefined)));
  await Preferences.remove({ key: providersKey });
}

export async function loadPrompts(): Promise<TestPrompt[]> {
  const stored = await Preferences.get({ key: promptsKey });
  if (!stored.value) return defaultPrompts.map((prompt) => ({ ...prompt }));
  const parsed = JSON.parse(stored.value) as unknown;
  return Array.isArray(parsed) ? parsed as TestPrompt[] : defaultPrompts.map((prompt) => ({ ...prompt }));
}

export async function savePrompts(prompts: TestPrompt[]): Promise<void> {
  await Preferences.set({ key: promptsKey, value: JSON.stringify(prompts) });
}

async function loadMetadata(): Promise<Array<Omit<MobileProvider, 'apiKey'>>> {
  const stored = await Preferences.get({ key: providersKey });
  return stored.value ? JSON.parse(stored.value) : [];
}

async function readSecret(id: string): Promise<string> {
  const result = await SecureStoragePlugin.get({ key: secretKey(id) });
  return result.value;
}

function secretKey(id: string): string { return `provider:${id}:apiKey`; }
