import React, { useEffect, useRef, useState } from 'react';
import { Activity, ChevronDown, KeyRound, Loader2, Play, RotateCw, Square, Terminal } from 'lucide-react';
import { CHANNEL_GROUPS, CHANNEL_TEST_CONCURRENCY, type ChannelId, type ChannelTestResult } from '../../electron/core/channelTests';
import type { GlobalCredentials, ModelSpec } from '../types/ipc';

type Row = ChannelTestResult | { status: 'queued' | 'running' };
type Results = Partial<Record<ChannelId, Row>>;
const channels = CHANNEL_GROUPS.flatMap(group => [group.api, group.cli]);
const columns = [
  { kind: 'api', name: 'API 直连', icon: KeyRound },
  { kind: 'cli', name: '本地 CLI / SDK', icon: Terminal },
] as const;
const styles = {
  idle: ['测试', 'text-zinc-400'], queued: ['排队中', 'text-zinc-400'], running: ['测试中', 'text-sky-300'],
  passed: ['通过', 'text-emerald-300'], failed: ['失败', 'text-rose-300'],
  skipped: ['跳过', 'text-amber-300'], cancelled: ['已取消', 'text-zinc-400'],
};

function duration(ms: number) {
  return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`;
}

export function ChannelTestPanel({ credentials, models }: { credentials: GlobalCredentials; models: ModelSpec[] }) {
  const [expanded, setExpanded] = useState(false);
  const [results, setResults] = useState<Results>({});
  const [batchSize, setBatchSize] = useState(0);
  const current = useRef<AbortController | null>(null);
  const rows = Object.values(results);
  const pending = rows.filter(row => row.status === 'running' || row.status === 'queued').length;
  const count = (status: Row['status']) => rows.filter(row => row.status === status).length;

  const stop = () => {
    if (!current.current) return;
    current.current.abort();
    current.current = null;
    void window.aiHub.cancelChannelTests().catch(() => {});
  };

  useEffect(() => {
    setResults({});
    return stop;
  }, [credentials]);

  const cancel = () => {
    stop();
    setResults(previous => {
      const next = { ...previous };
      for (const id of channels) {
        if (next[id]?.status === 'running' || next[id]?.status === 'queued') {
          next[id] = { status: 'cancelled', message: '已取消', elapsedMs: 0 };
        }
      }
      return next;
    });
  };

  const start = async (ids: ChannelId[]) => {
    if (current.current) return;
    const batch = new AbortController();
    current.current = batch;
    setBatchSize(ids.length);
    setExpanded(true);
    setResults(previous => {
      const next = { ...previous };
      for (const id of ids) next[id] = { status: 'queued' };
      return next;
    });
    const queue = [...ids];
    const worker = async () => {
      while (!batch.signal.aborted) {
        const id = queue.shift();
        if (!id) return;
        setResults(previous => ({ ...previous, [id]: { status: 'running' } }));
        let result: ChannelTestResult;
        try {
          result = await window.aiHub.testChannel(id, credentials);
        } catch {
          result = { status: 'failed', message: '无法启动测试，请重试', elapsedMs: 0 };
        }
        if (!batch.signal.aborted) setResults(previous => ({ ...previous, [id]: result }));
      }
    };
    await Promise.all(Array.from({ length: Math.min(ids.length, CHANNEL_TEST_CONCURRENCY) }, worker));
    if (current.current === batch) current.current = null;
  };

  return (
    <section aria-label="通道测试" className="rounded-xl border border-white/[0.09] bg-white/[0.02] px-3.5 py-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}
          className="inline-flex items-center gap-2 font-semibold text-zinc-100 hover:text-white">
          <Activity size={15} className="text-zinc-400" />通道测试
          <span className="text-[11px] font-normal text-zinc-400">{expanded ? '收起' : '逐项测试'}</span>
          <ChevronDown size={13} className={expanded ? 'rotate-180' : ''} />
        </button>
        <div className="flex flex-wrap items-center gap-2.5">
          <span role="status" className="text-[11px] tabular-nums text-zinc-400">
            {pending ? `已完成 ${batchSize - pending} / ${batchSize}` : rows.length > 0 &&
              `通过 ${count('passed')} · 失败 ${count('failed')} · 跳过 ${count('skipped')}` +
              (count('cancelled') ? ` · 取消 ${count('cancelled')}` : '')}
          </span>
          {pending ? (
            <button type="button" onClick={cancel} className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-zinc-100 hover:bg-white/15">
              <Square size={11} fill="currentColor" />停止测试
            </button>
          ) : (
            <button type="button" onClick={() => void start(channels)} className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 px-3 py-1.5 font-medium text-zinc-950 hover:bg-white">
              <Play size={11} fill="currentColor" />一键测试全部通道
            </button>
          )}
        </div>
      </div>
      <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-400">使用当前输入发送真实测试短句，可能产生费用。每项限时 60 秒，不会自动保存设置。</p>
      {expanded && <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {columns.map(({ kind, name, icon: Icon }) => (
          <div key={kind} role="group" aria-label={name}>
            <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium text-zinc-300"><Icon size={12} />{name}</div>
            <div className="divide-y divide-white/[0.06] overflow-hidden rounded-lg border border-white/[0.07] bg-[#101013]">
              {CHANNEL_GROUPS.map(group => {
                const id = group[kind];
                const label = kind === 'api' ? `${group.name} API` : group.launcher;
                const model = models.find(item => item.id === group.model);
                const detail = kind === 'api' ? model?.apiModelId : id === 'dsh' ? 'Harness 配置的模型'
                  : id === 'codex' ? `${model?.displayName} · CLI 登录配置` : model?.displayName;
                const row = results[id];
                const status = row?.status ?? 'idle';
                const [text, color] = styles[status];
                const message = row && 'message' in row && (status === 'failed' || status === 'skipped') ? row.message : detail;
                return (
                  <button type="button" key={id} disabled={pending > 0} data-channel={id} data-result={status}
                    aria-label={`${row ? '重新测试' : '测试'} ${label}`} title={`${label} · ${detail} · ${text}`}
                    onClick={() => void start([id])} className="block w-full px-3 py-2 text-left enabled:hover:bg-white/5 focus-visible:outline-offset-[-2px]">
                    <span className="flex items-center gap-1.5">
                      <span className="mr-auto font-medium text-zinc-200">{label}</span>
                      {row && 'elapsedMs' in row && (status === 'passed' || status === 'failed') &&
                        <span className="text-[11px] tabular-nums text-zinc-400">{duration(row.elapsedMs)}</span>}
                      <span className={`inline-flex items-center gap-1 text-[11px] ${color}`}>
                        {status === 'running' && <Loader2 size={12} className="animate-spin" />}{text}
                      </span>
                      {!pending && (row ? <RotateCw size={11} className="text-zinc-500" /> : <Play size={10} className="text-zinc-500" />)}
                    </span>
                    <span className={`mt-0.5 block break-words text-[11px] leading-4 ${status === 'failed' ? 'text-rose-300/90' : 'text-zinc-400'}`}>{message}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>}
    </section>
  );
}
