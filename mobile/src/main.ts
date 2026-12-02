import { loadProviders, clearProviders, saveProviders, loadPrompts, savePrompts } from './app/storage';
import { parseMobileExport } from './app/import-schema';
import { choosePrompt, testProvider } from './app/request';
import type { MobileProvider, TestPrompt } from './app/types';
import './styles.css';

const root = document.querySelector<HTMLDivElement>('#app')!;
let providers: MobileProvider[] = [];
let prompts: TestPrompt[] = [];
let selected = new Set<string>();
let busy = false;
let searchQuery = '';
let activeType: 'all' | 'claude' | 'codex' = 'all';
let editingPromptId = '';
const results = new Map<string, string>();

void initialize();

async function initialize() {
  try { providers = await loadProviders(); } catch { providers = []; }
  try { prompts = await loadPrompts(); } catch { prompts = []; }
  render();
}

function render() {
  root.innerHTML = `<header><h1>CCSwitch Tester</h1><div class="actions"><button id="import">导入配置</button><button id="prompt">语句管理</button><button id="clear" class="danger">清空</button></div></header>
    <main><nav class="tabs" aria-label="供应商维度">${renderTab('all', '全部')} ${renderTab('claude', 'Claude')} ${renderTab('codex', 'Codex')}</nav><div class="toolbar"><input id="search" value="${escapeHtml(searchQuery)}" placeholder="搜索名称或地址"><button id="batch" ${busy || !selected.size ? 'disabled' : ''}>测试选中项</button></div><p class="hint">当前显示 ${filteredProviders().length} / ${providers.length} 个供应商</p><section id="list">${renderProviders(filteredProviders())}</section></main>${renderPromptDialog()}`;
  root.querySelector('#import')?.addEventListener('click', importFile);
  root.querySelector('#prompt')?.addEventListener('click', openPromptDialog);
  root.querySelector('#clear')?.addEventListener('click', clearAll);
  root.querySelector('#batch')?.addEventListener('click', batchTest);
  root.querySelectorAll<HTMLButtonElement>('button[data-type]').forEach((button) => button.addEventListener('click', () => { activeType = button.dataset.type as typeof activeType; selected.clear(); render(); }));
  root.querySelector<HTMLInputElement>('#search')?.addEventListener('input', (event) => { searchQuery = (event.target as HTMLInputElement).value; render(); });
  bindPromptEvents();
  bindProviderEvents();
}

function renderTab(type: typeof activeType, label: string) { return `<button class="tab ${activeType === type ? 'active' : ''}" data-type="${type}" type="button">${label} <strong>${type === 'all' ? providers.length : providers.filter((provider) => provider.type === type).length}</strong></button>`; }

function renderPromptDialog() {
  if (!editingPromptId) return '';
  const prompt = prompts.find((item) => item.id === editingPromptId);
  return `<div class="dialog-backdrop"><section class="dialog" role="dialog" aria-modal="true"><div class="dialog-head"><h2>语句管理</h2><button id="close-prompt" type="button">关闭</button></div><div class="prompt-list">${prompts.length ? prompts.map((item) => `<div class="prompt-item"><label><input type="checkbox" data-prompt-toggle="${escapeHtml(item.id)}" ${item.enabled ? 'checked' : ''}> <strong>${escapeHtml(item.name)}</strong></label><p>${escapeHtml(item.text)}</p><div><button type="button" data-prompt-edit="${escapeHtml(item.id)}">编辑</button><button type="button" class="danger" data-prompt-delete="${escapeHtml(item.id)}">删除</button></div></div>`).join('') : '<div class="empty">还没有测试语句</div>'}</div><form id="prompt-form"><input id="prompt-id" type="hidden" value="${prompt ? escapeHtml(prompt.id) : ''}"><input id="prompt-name" required maxlength="60" placeholder="语句名称" value="${prompt ? escapeHtml(prompt.name) : ''}"><textarea id="prompt-text" required maxlength="500" rows="3" placeholder="输入测试问题">${prompt ? escapeHtml(prompt.text) : ''}</textarea><div class="dialog-actions"><button id="new-prompt" type="button">新建</button><button type="submit">保存语句</button></div></form></section></div>`;
}

function openPromptDialog() { editingPromptId = '__new__'; render(); }
function bindPromptEvents() {
  root.querySelector('#close-prompt')?.addEventListener('click', () => { editingPromptId = ''; render(); });
  root.querySelector('#new-prompt')?.addEventListener('click', () => { editingPromptId = '__new__'; render(); });
  root.querySelectorAll<HTMLInputElement>('input[data-prompt-toggle]').forEach((input) => input.addEventListener('change', async () => { const prompt = prompts.find((item) => item.id === input.dataset.promptToggle); if (prompt) { prompt.enabled = input.checked; await savePrompts(prompts); } }));
  root.querySelectorAll<HTMLButtonElement>('button[data-prompt-edit]').forEach((button) => button.addEventListener('click', () => { editingPromptId = button.dataset.promptEdit!; render(); }));
  root.querySelectorAll<HTMLButtonElement>('button[data-prompt-delete]').forEach((button) => button.addEventListener('click', async () => { if (!confirm('确认删除这条语句？')) return; prompts = prompts.filter((item) => item.id !== button.dataset.promptDelete); await savePrompts(prompts); render(); }));
  root.querySelector<HTMLFormElement>('#prompt-form')?.addEventListener('submit', async (event) => { event.preventDefault(); const id = root.querySelector<HTMLInputElement>('#prompt-id')!.value || crypto.randomUUID(); const existing = prompts.find((item) => item.id === id); const next = { id, name: root.querySelector<HTMLInputElement>('#prompt-name')!.value.trim(), text: root.querySelector<HTMLTextAreaElement>('#prompt-text')!.value.trim(), enabled: existing?.enabled ?? true }; if (!next.name || !next.text) return; const index = prompts.findIndex((item) => item.id === id); if (index >= 0) prompts[index] = next; else prompts.push(next); await savePrompts(prompts); editingPromptId = '__new__'; render(); });
}

function bindProviderEvents() {
  root.querySelectorAll<HTMLInputElement>('input[data-model]').forEach((input) => input.addEventListener('change', async () => {
    const provider = providers.find((item) => item.id === input.dataset.model);
    if (provider && input.value.trim()) { provider.model = input.value.trim(); await saveProviders(providers); }
  }));
  root.querySelectorAll<HTMLInputElement>('input[data-select]').forEach((input) => input.addEventListener('change', () => { input.checked ? selected.add(input.dataset.select!) : selected.delete(input.dataset.select!); render(); }));
  root.querySelectorAll<HTMLButtonElement>('button[data-test]').forEach((button) => button.addEventListener('click', () => singleTest(button.dataset.test!)));
}

function renderProviders(list = providers) {
  if (!list.length) return '<div class="empty">暂无供应商，请从 PC 端导入 JSON 配置。</div>';
  return list.map((provider) => `<article><div class="row"><input type="checkbox" data-select="${escapeHtml(provider.id)}" ${selected.has(provider.id) ? 'checked' : ''}><strong>${escapeHtml(provider.name)}</strong><span class="tag">${provider.type}</span><button data-test="${escapeHtml(provider.id)}" ${busy ? 'disabled' : ''}>测试</button></div><div class="meta">${escapeHtml(provider.baseUrl)} · ${provider.protocol} · ${mask(provider.apiKey)}</div><input data-model="${escapeHtml(provider.id)}" value="${escapeHtml(provider.model)}" aria-label="测试模型"><div id="result-${escapeHtml(provider.id)}" class="result">${escapeHtml(results.get(provider.id) || '')}</div></article>`).join('');
}

async function importFile() {
  const input = document.createElement('input');
  input.type = 'file'; input.accept = 'application/json,.json';
  input.onchange = async () => {
    const file = input.files?.[0]; if (!file) return;
    try {
      const parsed = parseMobileExport(JSON.parse(await file.text()));
      providers = parsed.data.providers; selected.clear(); results.clear(); await saveProviders(providers);
      alert(`导入 ${providers.length} 个供应商${parsed.duplicateCount ? `，覆盖重复记录 ${parsed.duplicateCount} 条` : ''}`); render();
    } catch (error) { alert(error instanceof Error ? error.message : '导入失败'); }
  };
  input.click();
}

async function clearAll() {
  if (!providers.length || !confirm('将删除全部供应商和本地 API Key，是否继续？')) return;
  await clearProviders(); providers = []; selected.clear(); results.clear(); render();
}

async function singleTest(id: string) {
  const provider = providers.find((item) => item.id === id); if (!provider) return;
  if (busy) return;
  busy = true; setButtonsDisabled(true);
  await runTest(id);
  busy = false; setButtonsDisabled(false);
}

async function runTest(id: string) {
  const provider = providers.find((item) => item.id === id); if (!provider) return;
  let prompt;
  try { prompt = choosePrompt(prompts); } catch (error) { renderResult(id, { ok: false, status: 0, elapsedMs: 0, errorCategory: '语句未配置', error: error instanceof Error ? error.message : String(error) }); return; }
  const result = await testProvider(provider, prompt.text);
  renderResult(id, result);
}

async function batchTest() {
  if (busy) return;
  busy = true; setButtonsDisabled(true);
  const visibleIds = new Set(filteredProviders().map((provider) => provider.id));
  const ids = [...selected].filter((id) => visibleIds.has(id)); let cursor = 0;
  const worker = async () => { while (cursor < ids.length) { const id = ids[cursor++]; await runTest(id); } };
  await Promise.all(Array.from({ length: Math.min(3, ids.length) }, worker));
  busy = false; setButtonsDisabled(false);
}

function renderResult(id: string, result: { ok: boolean; status: number; elapsedMs: number; response?: string; errorCategory?: string; error?: string }) {
  const text = result.ok ? `成功 · HTTP ${result.status} · ${result.elapsedMs}ms · ${result.response || '无文本响应'}` : `失败 · ${result.errorCategory} · ${result.error}`;
  results.set(id, text);
  const target = document.querySelector(`#result-${CSS.escape(id)}`); if (target) target.textContent = text;
}

function filteredProviders() { const q = searchQuery.trim().toLowerCase(); return providers.filter((provider) => (activeType === 'all' || provider.type === activeType) && `${provider.name} ${provider.baseUrl}`.toLowerCase().includes(q)); }
function setButtonsDisabled(disabled: boolean) { root.querySelectorAll<HTMLButtonElement>('button[data-test], #batch').forEach((button) => { button.disabled = disabled || (button.id === 'batch' && !selected.size); }); }
function mask(value: string) { return value.length <= 8 ? `${value.slice(0, 2)}...` : `${value.slice(0, 4)}...${value.slice(-4)}`; }
function escapeHtml(value: string) { return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]!)); }
