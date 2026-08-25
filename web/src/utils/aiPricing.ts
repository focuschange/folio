// #104: AI token pricing + monthly usage persistence.
// Prices are estimates (USD per million tokens) hard-coded from public price
// pages; unknown models count tokens but contribute $0.

import type { AiUsageState } from '../types';

/** [input $/MTok, output $/MTok] — matched by longest prefix of the model id. */
const MODEL_PRICES: [prefix: string, input: number, output: number][] = [
  // Anthropic
  ['claude-opus-4', 15, 75],
  ['claude-sonnet-4', 3, 15],
  ['claude-3-7-sonnet', 3, 15],
  ['claude-3-5-sonnet', 3, 15],
  ['claude-3-5-haiku', 0.8, 4],
  ['claude-haiku-4', 1, 5],
  ['claude-3-opus', 15, 75],
  ['claude-3-haiku', 0.25, 1.25],
  // OpenAI
  ['gpt-4o-mini', 0.15, 0.6],
  ['gpt-4o', 2.5, 10],
  ['gpt-4.1-mini', 0.4, 1.6],
  ['gpt-4.1-nano', 0.1, 0.4],
  ['gpt-4.1', 2, 8],
  ['o3-mini', 1.1, 4.4],
  ['o4-mini', 1.1, 4.4],
];

/** Estimated USD cost of one request. 0 when the model isn't in the table. */
export function estimateCostUsd(model: string, inputTokens: number, outputTokens: number): number {
  const m = model.toLowerCase();
  // Longest matching prefix wins (e.g. gpt-4o-mini before gpt-4o).
  let best: [string, number, number] | null = null;
  for (const row of MODEL_PRICES) {
    if (m.startsWith(row[0]) && (!best || row[0].length > best[0].length)) best = row;
  }
  if (!best) return 0;
  return (inputTokens * best[1] + outputTokens * best[2]) / 1_000_000;
}

const STORAGE_KEY = 'folio-ai-usage';

export function currentMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function emptyUsage(): AiUsageState {
  return {
    month: currentMonth(),
    inputTokens: 0,
    outputTokens: 0,
    costUsd: 0,
    lastInputTokens: 0,
    lastOutputTokens: 0,
  };
}

/** Load persisted usage; resets automatically when the month rolled over. */
export function loadAiUsage(): AiUsageState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyUsage();
    const parsed = JSON.parse(raw) as AiUsageState;
    if (parsed.month !== currentMonth()) return emptyUsage();
    return { ...emptyUsage(), ...parsed };
  } catch {
    return emptyUsage();
  }
}

export function saveAiUsage(usage: AiUsageState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(usage));
  } catch {
    /* best-effort */
  }
}

/** Compact token formatting for the status bar: 950 → "950", 12345 → "12.3k". */
export function formatTokens(n: number): string {
  if (n < 1000) return String(n);
  if (n < 1_000_000) return `${(n / 1000).toFixed(1)}k`;
  return `${(n / 1_000_000).toFixed(2)}M`;
}
