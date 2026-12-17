import React, { useEffect, useState } from 'react';
import { BookOpen, FileText, Loader2, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { getRepoBasename } from '../constants/ui';
import type { RepoMemoryRule } from '../types/ipc';
import type { FailurePolicy } from '../../electron/core/deliveryFailure';

function ProjectFailurePolicy({ repoPath }: { repoPath: string }) {
  const [policy, setPolicy] = useState<FailurePolicy>();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => {
    let disposed = false;
    window.aiHub.getFailurePolicy(repoPath).then(value => {
      if (!disposed) setPolicy(value);
    }).catch(() => { if (!disposed) setMessage('暂时无法读取项目设置，请重新打开。'); });
    return () => { disposed = true; };
  }, [repoPath]);
  const save = async (next: FailurePolicy) => {
    setPending(true);
    try {
      setPolicy(await window.aiHub.setFailurePolicy(repoPath, next));
      setMessage('已保存，仅对本项目之后的失败生效。');
    } catch {
      setMessage('未能保存，原设置不变。');
    } finally { setPending(false); }
  };
  return (
    <section className="rounded-xl border border-white/10 bg-[#0e0e11] p-3.5 text-xs space-y-2">
      <label className="flex justify-between items-center gap-3 text-zinc-200">
        模型交付失败时
        <select aria-label="模型交付失败时" value={policy ?? 'ask'} disabled={!policy || pending} onChange={event => void save(event.target.value as FailurePolicy)}
          className="bg-zinc-900 border border-white/10 rounded-md px-2 py-1.5 disabled:opacity-50">
          <option value="ask">每次询问（默认）</option>
          <option value="pause">暂停任务</option>
          <option value="retry">重试原模型一次</option>
          <option value="auto">自动判断</option>
        </select>
      </label>
      <p className="leading-relaxed text-zinc-400">自动判断可按原因重试、启用已配置的备选、转入 SOP 排障或暂停。再次调用可能产生费用。重复失败或涉及不可逆操作时会重新询问。</p>
      <div role="status" className="text-zinc-300">{message || '只保存在本机。选“每次询问”可清除本项目默认选项。'}</div>
    </section>
  );
}

interface ProjectMemoryModalProps {
  repoPath: string;
  onClose: () => void;
}

export const ProjectMemoryModal: React.FC<ProjectMemoryModalProps> = ({ repoPath, onClose }) => {
  const [rules, setRules] = useState<RepoMemoryRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);

  const repoName = getRepoBasename(repoPath);

  useEffect(() => {
    if (!repoPath.trim() || !window.aiHub?.getRepoMemory) {
      setRules([]);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    void window.aiHub
      .getRepoMemory(repoPath)
      .then((list) => {
        if (!cancelled) setRules(list || []);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [repoPath]);

  const handleAdd = async () => {
    const content = draft.trim();
    if (!content || !repoPath.trim() || saving || !window.aiHub?.addRepoMemory) return;
    setSaving(true);
    try {
      const updated = await window.aiHub.addRepoMemory(repoPath, content, 'manual');
      setRules(updated);
      setDraft('');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (ruleId: string) => {
    if (!repoPath.trim() || !window.aiHub?.removeRepoMemory) return;
    const updated = await window.aiHub.removeRepoMemory(repoPath, ruleId);
    setRules(updated);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl bg-[#141418] border border-white/[0.1] shadow-2xl overflow-hidden flex flex-col max-h-[84vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/[0.07] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-zinc-200 shrink-0" />
              <h2 className="text-[14px] font-semibold text-zinc-100 truncate">
                项目设置与记忆 · {repoName}
              </h2>
              <span className="px-2 py-0.5 rounded-md bg-white/[0.06] text-[10.5px] font-mono-code text-zinc-400 shrink-0">
                {rules.length} 条
              </span>
            </div>
            <p className="text-[11px] font-mono-code text-zinc-500 mt-0.5 truncate" title={repoPath}>
              {repoPath}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-100 hover:bg-white/[0.06] shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <ProjectFailurePolicy key={repoPath} repoPath={repoPath} />
          {/* Auto-loaded Repo Instruction Files Banner */}
          <div className="rounded-xl bg-[#0e0e11] border border-white/[0.07] p-3.5 flex items-start gap-2.5">
            <FileText className="w-4 h-4 text-zinc-400 shrink-0 mt-0.5" />
            <div className="text-[11.5px] text-zinc-400 leading-relaxed">
              <span className="text-zinc-200 font-medium">自动加载仓库规范文件：</span>
              每次调度规划、编码、交叉审计与 SOP 时，Trio 会自动读取目标仓库根目录下的{' '}
              <span className="font-mono-code text-zinc-300">AGENTS.md</span>、
              <span className="font-mono-code text-zinc-300">CLAUDE.md</span>、
              <span className="font-mono-code text-zinc-300">.cursorrules</span> 及{' '}
              <span className="font-mono-code text-zinc-300">.github/copilot-instructions.md</span>
              ，并与下方持久化的项目红线合并注入模型上下文。
            </div>
          </div>

          {/* Add New Rule Box */}
          <div className="rounded-xl bg-[#0e0e11] border border-white/[0.08] p-3 space-y-2">
            <label className="block text-[11.5px] font-medium text-zinc-300">
              新增持久化项目红线 / 架构约定
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    void handleAdd();
                  }
                }}
                placeholder="例如：所有数据库写操作必须走事务封装；严禁在前端硬编码 API Key..."
                className="flex-1 px-3 py-1.5 rounded-lg text-[12px] bg-[#0a0a0c] border border-white/[0.08] text-zinc-200 placeholder-zinc-600 focus:outline-none focus:border-white/[0.22]"
              />
              <button
                type="button"
                disabled={!draft.trim() || saving}
                onClick={() => void handleAdd()}
                className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg text-[12px] font-medium bg-zinc-100 hover:bg-white disabled:opacity-35 text-zinc-950 transition-colors shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                {saving ? '添加中...' : '添加红线'}
              </button>
            </div>
          </div>

          {/* Persisted Rules List */}
          <div className="space-y-2">
            <div className="text-[11.5px] font-medium text-zinc-400">
              已持久化的项目记忆 ({rules.length})
            </div>

            {loading ? (
              <div className="py-10 flex items-center justify-center gap-2 text-[12px] text-zinc-500">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>读取项目记忆中...</span>
              </div>
            ) : rules.length === 0 ? (
              <div className="py-10 text-center text-[12px] text-zinc-500 rounded-xl border border-dashed border-white/[0.07]">
                当前仓库暂无持久化项目红线；可在上方手动录入，或在交叉审计中点击「📌 沉淀为项目红线」自动沉淀。
              </div>
            ) : (
              <div className="space-y-2">
                {rules.map((rule) => (
                  <div
                    key={rule.id}
                    className="group rounded-xl bg-[#0f0f13] border border-white/[0.07] px-3.5 py-2.5 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] border ${
                            rule.source === 'audit_promoted'
                              ? 'bg-sky-500/10 border-sky-500/25 text-sky-300'
                              : 'bg-white/[0.05] border-white/[0.08] text-zinc-400'
                          }`}
                        >
                          {rule.source === 'audit_promoted' && <Sparkles className="w-2.5 h-2.5" />}
                          {rule.source === 'audit_promoted' ? '审计沉淀' : '人工录入'}
                        </span>
                        <span className="text-[10px] font-mono-code text-zinc-600">
                          {new Date(rule.createdAt).toLocaleString('zh-CN', { hour12: false })}
                        </span>
                      </div>
                      <p className="text-[12px] text-zinc-200 leading-relaxed whitespace-pre-wrap break-words">
                        {rule.content}
                      </p>
                    </div>

                    <button
                      type="button"
                      title="删除此条红线"
                      onClick={() => void handleDelete(rule.id)}
                      className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-white/[0.06] shrink-0 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-white/[0.06] flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg text-[12px] font-medium bg-white/[0.08] hover:bg-white/[0.14] text-zinc-100"
          >
            关闭
          </button>
        </div>
      </div>
    </div>
  );
};
