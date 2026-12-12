import React, { useEffect, useId, useRef, useState } from 'react';
import { Clock, Database, Gauge } from 'lucide-react';
import type { RunUsageMetrics } from '../types/ipc';

const fmt = new Intl.NumberFormat('zh-CN');
const RING_LENGTH = 2 * Math.PI * 6;

function time(ms?: number | null): string {
  return ms == null ? '--' : (ms / 1000).toFixed(2) + 's';
}
function rate(value?: number | null): string {
  return (value == null ? '--' : fmt.format(Math.round(value))) + ' tok/s';
}

export function TokenTelemetryBar({ metrics }: { metrics?: RunUsageMetrics }) {
  const [hover, setHover] = useState(false);
  const [pinned, setPinned] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const open = hover || pinned;
  const context = Math.min(100, Math.max(0, metrics?.contextUsedPct ?? 0));
  const tokens = [
    ['输入', metrics?.inputTokens], ['缓存', metrics?.cachedInputTokens],
    ['推理', metrics?.reasoningTokens], ['输出', metrics?.outputTokens], ['合计', metrics?.totalTokens],
  ] as const;
  const source = { reported: '服务端用量', estimated: '按文本长度估算', simulated: '演练用量', mixed: '含估算或演练用量' };
  const stages = metrics?.stages ?? [];
  const starts = stages.flatMap((item) => item.startedAtMs == null ? [] : [item.startedAtMs]);
  const firstStart = starts.length && metrics?.tokenSource !== 'simulated' ? Math.min(...starts) : undefined;
  let previousEnd = 0;
  const waterfall = stages.map((item) => {
    const offset = firstStart !== undefined && item.startedAtMs !== undefined
      ? item.startedAtMs - firstStart : previousEnd;
    previousEnd = Math.max(previousEnd, offset + item.durationMs);
    return { item, offset };
  });
  const windowMs = Math.max(1, previousEnd);

  useEffect(() => {
    if (!pinned) return;
    const dismiss = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setPinned(false);
    };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [pinned]);

  return (
    <div
      ref={root}
      className="relative w-fit max-w-full mx-auto"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          setPinned(false);
          setHover(false);
        }
      }}
    >
      {open && (
        <div id={panelId} className="absolute bottom-full left-1/2 -translate-x-1/2 z-40 w-[min(395px,78vw)] pb-2">
          <div className="rounded-xl border border-white/[0.1] bg-[#19191c] p-3 text-[11px] text-zinc-300 shadow-xl shadow-black/50">
            <div className="flex items-center justify-between gap-3 font-medium">
              <span>Token 用量</span>
              {metrics?.tokenSource && <span className="text-zinc-500">{source[metrics.tokenSource]}</span>}
            </div>
            <dl className="mt-2 grid grid-cols-5 gap-2 tabular-nums">
              {tokens.map(([label, count]) => (
                <div key={label}>
                  <dt className="text-zinc-500">{label}</dt>
                  <dd>{count == null ? '--' : fmt.format(count)}</dd>
                </div>
              ))}
            </dl>
            <div className="my-3">
              <div className="mb-1 flex justify-between text-zinc-400">
                <span>上下文窗口</span>
                <span className="tabular-nums">
                  {metrics?.contextWindowTokens ? fmt.format(metrics.contextWindowTokens) + ' tokens · ' : ''}
                  {Math.round(context)}%
                </span>
              </div>
              <div className="h-1 rounded-full bg-white/[0.08]">
                <div className="h-full rounded-full bg-zinc-400" style={{ width: context + '%' }} />
              </div>
            </div>
            {!!metrics?.stages?.length && (
              <div className="max-h-56 space-y-2 overflow-y-auto border-t border-white/[0.08] pt-2">
                {waterfall.map(({ item, offset }, index) => (
                  <div key={index} className="space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="min-w-0 truncate" title={item.stage + ' · ' + item.agent}>
                        {item.stage} <span className="text-zinc-500">· {item.agent}</span>
                      </span>
                      <span title="首 token / 耗时 / 速度" className="whitespace-nowrap text-zinc-400 tabular-nums">
                        {time(item.ttftMs)} / {time(item.durationMs)} / {rate(item.tokPerSec)}
                      </span>
                    </div>
                    <div className="h-1 rounded-full bg-white/[0.05]">
                      <div className="h-full overflow-hidden rounded-full bg-zinc-500" style={{ marginLeft: offset / windowMs * 100 + '%', width: item.durationMs / windowMs * 100 + '%' }}>
                        <div className="h-full bg-zinc-700" style={{ width: Math.min(100, (item.ttftMs ?? 0) / Math.max(1, item.durationMs) * 100) + '%' }} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
      <button
        type="button"
        aria-label="查看 Token 用量与阶段耗时"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => {
          if (pinned) setHover(false);
          setPinned(!pinned);
        }}
        className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-[11.5px] text-zinc-400 select-none tabular-nums"
      >
        <span className="inline-flex items-center gap-1.5 text-zinc-400">
          <Gauge className="w-3.5 h-3.5 text-zinc-500" />{rate(metrics?.tokPerSec)}
        </span>
        <span className="inline-flex items-center gap-1.5 text-zinc-300 font-medium">
          <Clock className="w-3.5 h-3.5 text-zinc-400" />首 token {time(metrics?.ttftMs)}
        </span>
        <span className="inline-flex items-center gap-1.5 text-zinc-300 font-medium">
          <Database className="w-3.5 h-3.5 text-zinc-400" />
          缓存命中 {metrics?.cacheHitPct == null ? '--' : metrics.cacheHitPct.toFixed(1) + '%'}
        </span>
        <span className="inline-flex items-center gap-1.5 text-zinc-300 font-medium">
          <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none">
            <circle cx="8" cy="8" r="6" stroke="rgba(255,255,255,0.14)" strokeWidth="1.75" />
            {context > 0 && <circle cx="8" cy="8" r="6" stroke="#d4d4d8" strokeWidth="1.75"
              strokeLinecap="round" strokeDasharray={RING_LENGTH} strokeDashoffset={RING_LENGTH * (1 - context / 100)}
              transform="rotate(-90 8 8)" />}
          </svg>
          {Math.round(context)}%
        </span>
      </button>
    </div>
  );
}
