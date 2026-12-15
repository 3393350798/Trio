import React, { useState } from 'react';
import { ArrowUpCircle, ExternalLink } from 'lucide-react';
import type { UpdateAction, UpdateState } from '../../electron/core/updater.ts';

export function UpdatePanel({ state }: { state: UpdateState }) {
  const [error, setError] = useState('');
  const { phase, mode, latest, notes, progress, message } = state;
  const run = (action: UpdateAction) => {
    setError('');
    void window.aiHub.updateApp(action).catch(() => setError('操作失败，请稍后重试。'));
  };
  const labels = {
    idle: '检查 GitHub 上的正式版本', checking: '正在检查更新…', current: '已是最新版本',
    available: `发现新版本 v${latest}`, downloading: `正在下载 v${latest} · ${progress}%`,
    ready: `v${latest} 已通过 SHA-256 校验`, installing: '正在准备更新…', error: '检查未完成',
  };
  const button = 'rounded-lg border border-white/10 px-3 py-1.5 text-zinc-200 hover:bg-white/10 disabled:opacity-50';
  return (
    <section aria-label="应用更新" className="space-y-3 rounded-xl border border-violet-300/20 bg-[#15131d] p-3.5 text-[12px] text-zinc-300">
      <div className="flex items-center gap-2">
        <ArrowUpCircle size={16} className="text-violet-300" />
        <h3 className="font-semibold text-zinc-100">应用更新</h3>
        <span className="text-zinc-400">Trio v{state.current} · {{ installed: '安装版', portable: '便携版', manual: '手动安装', source: '手动更新' }[mode]}</span>
        <button type="button" className="ml-auto flex items-center gap-1 text-violet-200 hover:underline" onClick={() => run('releases')}>
          GitHub 发布页 <ExternalLink size={12} />
        </button>
      </div>
      {mode !== 'source' && <label className="flex items-center justify-between gap-2">
        启动后及每 6 小时自动检查更新
        <input type="checkbox" className="accent-violet-300" checked={state.automatic}
          onChange={event => run(event.target.checked ? 'enable' : 'disable')} />
      </label>}
      <div className="flex items-center gap-2">
        <span className="flex-1" role="status">{labels[phase]}</span>
        {['idle', 'current', 'checking', 'error', 'available'].includes(phase) &&
          <button type="button" className={button} disabled={phase === 'checking'} onClick={() => run('check')}>检查更新</button>}
        {mode !== 'source' && (phase === 'available' || phase === 'ready') &&
          <button type="button" className={`${button} bg-violet-500/25`} onClick={() => run(phase === 'ready' ? 'install' : 'download')}>
            {phase !== 'ready' ? '下载更新' : mode === 'manual' ? '显示安装包' : '更新并重启'}
          </button>}
      </div>
      {phase === 'downloading' && <progress aria-label="更新下载进度" className="w-full accent-violet-300" value={progress} max={100} />}
      {(error || message) && <p role="alert" className="text-amber-200">{error || message}</p>}
      {notes && <p className="max-h-32 overflow-auto whitespace-pre-wrap break-words border-t border-white/10 pt-2 leading-5 text-zinc-400">{notes}</p>}
    </section>
  );
}
