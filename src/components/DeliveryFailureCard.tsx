import React, { useState } from 'react';
import { AlertTriangle, Pause, RotateCw } from 'lucide-react';
import type { DeliveryFailure, FailureAction } from '../../electron/core/deliveryFailure';

interface Props {
  runId: string;
  failure: DeliveryFailure;
  onSettings: () => void;
}

export function DeliveryFailureCard({ runId, failure, onSettings }: Props) {
  const [remember, setRemember] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const automatic = {
    fallback: `切换至 ${failure.fallback}`,
    diagnose: '转入 SOP 排障',
    retry: '重试原模型一次',
    pause: '暂停任务',
  }[failure.automatic];
  const decide = async (action: FailureAction) => {
    if (busy) return;
    setBusy(true);
    try {
      await window.aiHub.resolveDeliveryFailure(runId, failure.id, action, remember);
    } catch {
      setRemember(false);
      setError('请求已结束或项目设置已变更。请检查后重新选择。');
      setBusy(false);
    }
  };
  return (
    <section className="border-b border-amber-300/15 bg-amber-300/[0.055] px-4 py-3 text-xs text-zinc-300 space-y-2">
      <div role="alert" className="flex items-center gap-2 text-amber-200">
        <AlertTriangle className="h-4 w-4 shrink-0" />
        <strong className="break-all">{failure.model} {failure.repeated ? '再次交付失败' : '交付失败'}</strong>
        <button type="button" className="ml-auto shrink-0 text-zinc-400 hover:text-white" onClick={onSettings}>项目设置</button>
      </div>
      <p className="leading-relaxed">{failure.reason}。本次自动判断将{automatic}。再次调用可能产生费用。</p>
      {failure.irreversible && <p className="text-amber-200">操作可能已部分完成，重试可能重复执行不可逆步骤。建议先暂停核实。</p>}
      <fieldset className="flex flex-wrap items-center gap-2 disabled:opacity-60" disabled={busy}>
        <button type="button" onClick={() => void decide('pause')} className="inline-flex items-center gap-1 rounded-md px-3 py-1.5 bg-zinc-200 text-zinc-900 hover:bg-white"><Pause size={13} />暂停任务</button>
        <button type="button" onClick={() => void decide('retry')} className="inline-flex items-center gap-1 rounded-md px-3 py-1.5 border border-white/15 hover:bg-white/10"><RotateCw size={13} />重试原模型</button>
        <button type="button" onClick={() => void decide('auto')} className="rounded-md px-3 py-1.5 border border-white/15 hover:bg-white/10">自动判断</button>
        {failure.canRemember && <label className="inline-flex items-center gap-1.5 cursor-pointer ml-1">
          <input type="checkbox" checked={remember} onChange={event => setRemember(event.target.checked)} className="accent-violet-300" />设为本项目默认选项
        </label>}
      </fieldset>
      {error && <p role="alert" className="text-rose-300">{error}</p>}
    </section>
  );
}
