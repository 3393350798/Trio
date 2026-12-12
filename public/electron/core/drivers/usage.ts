import type { DriverUsageMetrics, RunUsageMetrics, StageLatencyItem } from '../types.ts';

export const DEFAULT_CONTEXT_WINDOW = 200_000;
const TOKEN_KEYS = ['inputTokens', 'cachedInputTokens', 'outputTokens', 'reasoningTokens', 'totalTokens'] as const;
type TokenCounts = Pick<DriverUsageMetrics, typeof TOKEN_KEYS[number]>;
const emptyCounts: TokenCounts = {
  inputTokens: 0, cachedInputTokens: 0, outputTokens: 0, reasoningTokens: 0, totalTokens: 0,
};

export function tokenCount(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

export function estimateTokens(text: string): number {
  // Roughly one token per CJK character or four remaining UTF-16 code units.
  const nonAscii = (text.match(/[^\x00-\x7f]/g) ?? []).length;
  return Math.ceil(nonAscii + (text.length - nonAscii) / 4);
}

function ratio(part: number, whole: number): number | null {
  return whole > 0 ? Math.min(100, (part / whole) * 100) : null;
}

function speed(tokens: number, durationMs: number): number | null {
  return durationMs > 0 ? tokens * 1000 / durationMs : null;
}

function mergeSource(previous: DriverUsageMetrics['tokenSource'], next: DriverUsageMetrics['tokenSource']) {
  return previous && previous !== next ? 'mixed' : next;
}

export class UsageTracker {
  private readonly startedAt = performance.now();
  private readonly counts = { ...emptyCounts };
  private firstTextMs: number | null = null;
  private reasoningChars = '';
  private latestContext = 0;
  private tokenSource: DriverUsageMetrics['tokenSource'];

  text(chunk: string, thought = false): void {
    if (!chunk.length) return;
    this.firstTextMs ??= Math.round(performance.now() - this.startedAt);
    if (thought) this.reasoningChars += chunk;
  }

  record(counts: Omit<TokenCounts, 'totalTokens'> & { totalTokens?: number }, source: 'reported' | 'estimated'): void {
    this.counts.inputTokens += counts.inputTokens;
    this.counts.cachedInputTokens += Math.min(counts.inputTokens, counts.cachedInputTokens);
    this.counts.outputTokens += counts.outputTokens;
    this.counts.reasoningTokens += counts.reasoningTokens;
    this.latestContext = counts.totalTokens || counts.inputTokens + counts.outputTokens;
    this.counts.totalTokens += this.latestContext;
    this.tokenSource = mergeSource(this.tokenSource, source);
  }

  estimate(prompt: string, response: string, reasoning = this.reasoningChars): void {
    const inputTokens = estimateTokens(prompt);
    const outputTokens = estimateTokens(response);
    const reasoningTokens = estimateTokens(reasoning);
    this.record({
      inputTokens, cachedInputTokens: 0, outputTokens, reasoningTokens,
      totalTokens: inputTokens + outputTokens + reasoningTokens,
    }, 'estimated');
  }

  finish(): DriverUsageMetrics {
    const durationMs = Math.max(1, Math.round(performance.now() - this.startedAt));
    return {
      ...this.counts,
      ttftMs: this.firstTextMs,
      durationMs,
      tokPerSec: speed(this.counts.outputTokens, durationMs),
      cacheHitPct: this.tokenSource === 'estimated' ? null : ratio(this.counts.cachedInputTokens, this.counts.inputTokens),
      contextUsedPct: ratio(this.latestContext, DEFAULT_CONTEXT_WINDOW),
      contextWindowTokens: DEFAULT_CONTEXT_WINDOW,
      tokenSource: this.tokenSource,
    };
  }
}

export function aggregateRunUsage(
  prev: RunUsageMetrics | undefined, usage: DriverUsageMetrics, stage: StageLatencyItem,
): RunUsageMetrics {
  const counts = { ...emptyCounts };
  for (const key of TOKEN_KEYS) counts[key] = (prev?.[key] ?? 0) + usage[key];
  const stages = [...(prev?.stages ?? []), stage];
  const durationMs = (prev?.durationMs ?? 0) + stage.durationMs;
  const measuredTtfts = stages.flatMap((item) => item.ttftMs == null ? [] : [item.ttftMs]);
  const tokenSource = mergeSource(prev?.tokenSource, usage.tokenSource);
  return {
    ...counts, durationMs, stages, tokenSource,
    ttftMs: measuredTtfts.length ? Math.round(measuredTtfts.reduce((a, b) => a + b, 0) / measuredTtfts.length) : null,
    tokPerSec: speed(counts.outputTokens, durationMs),
    cacheHitPct: tokenSource === 'estimated' ? null : ratio(counts.cachedInputTokens, counts.inputTokens),
    contextWindowTokens: usage.contextWindowTokens ?? prev?.contextWindowTokens ?? DEFAULT_CONTEXT_WINDOW,
    contextUsedPct: usage.contextUsedPct ?? prev?.contextUsedPct ?? null,
    updatedAt: new Date().toISOString(),
  };
}
