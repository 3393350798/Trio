import React from 'react';
import { SandboxOpenMenu } from './SandboxOpenMenu';
import {
  FolderGit2,
  GitMerge,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRight,
  Pause,
  Play,
  Sparkles,
  Undo2,
} from 'lucide-react';
import { getRepoBasename } from '../constants/ui';
import type { TaskRun } from '../types/ipc';
interface TopTitlebarProps {
  sidebarOpen: boolean;
  inspectorOpen: boolean;
  activeRun: TaskRun | null;
  draftRepoPath: string;
  onToggleSidebar: () => void;
  onToggleInspector: () => void;
  onOpenBudgetInspector: () => void;
  onPauseRun: () => void;
  onResumeRun: () => void;
  onMergeRun: () => void;
  onRevertRun: () => void;
}

export const TopTitlebar: React.FC<TopTitlebarProps> = ({
  sidebarOpen,
  inspectorOpen,
  activeRun,
  draftRepoPath,
  onToggleSidebar,
  onToggleInspector,
  onOpenBudgetInspector,
  onPauseRun,
  onResumeRun,
  onMergeRun,
  onRevertRun,
}) => {
  const repoLabel = getRepoBasename(activeRun ? activeRun.repoPath : draftRepoPath);
  const isRunning =
    activeRun !== null &&
    ['queued', 'planning', 'executing_round', 'cross_reviewing', 'final_auditing'].includes(
      activeRun.status,
    );
  const canResume =
    activeRun !== null && (activeRun.status === 'paused' || activeRun.status === 'failed');
  const canMerge = activeRun !== null && activeRun.status === 'ready_to_merge';
  const canRevert =
    activeRun !== null &&
    activeRun.status === 'completed_merged' &&
    Boolean(activeRun.mergedCommitSha) &&
    !activeRun.revertedCommitSha;
  const hasAttention =
    activeRun !== null &&
    (activeRun.status === 'waiting_plan_approval' ||
      activeRun.status === 'waiting_human_arbitration' ||
      activeRun.status === 'ready_to_merge');

  return (
    <header className="h-[38px] shrink-0 bg-[#0d0d0f] border-b border-white/[0.06] flex items-center justify-between px-2.5 pr-[142px] select-none app-drag">
      {/* Left: Sidebar toggle + App brand + Repo badge */}
      <div className="flex items-center gap-2 min-w-0 app-no-drag">
        <button
          type="button"
          onClick={onToggleSidebar}
          title={sidebarOpen ? '收起侧边栏' : '展开侧边栏'}
          className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] transition-colors"
        >
          {sidebarOpen ? (
            <PanelLeftClose className="w-3.5 h-3.5" />
          ) : (
            <PanelLeftOpen className="w-3.5 h-3.5" />
          )}
        </button>

        <div className="flex items-center gap-1.5 text-[12px] font-semibold tracking-tight text-zinc-200">
          <span className="w-4 h-4 rounded-[5px] bg-white/[0.08] border border-white/[0.1] flex items-center justify-center">
            <Sparkles className="w-2.5 h-2.5 text-zinc-200" />
          </span>
          <span>Trio</span>
          <span className="hidden sm:inline whitespace-nowrap text-[10px] font-normal text-zinc-500">三重奏</span>
        </div>

        {repoLabel && (
          <div
            title={activeRun ? activeRun.repoPath : draftRepoPath}
            className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/[0.04] border border-white/[0.06] text-[11px] text-zinc-400 max-w-[160px]"
          >
            <FolderGit2 className="w-3 h-3 text-zinc-500 shrink-0" />
            <span className="truncate font-mono-code">{repoLabel}</span>
          </div>
        )}
      </div>

      {/* Right: Call Budget Capsule + Contextual Run Control + Inspector Drawer Toggle */}
      <div className="flex items-center gap-1.5 shrink-0 app-no-drag">
        {activeRun?.worktreePath && <SandboxOpenMenu key={activeRun.id} targetPath={activeRun.worktreePath} />}
        {activeRun && (
          <button
            type="button"
            onClick={onOpenBudgetInspector}
            title="Paperclip 单任务调用预算计量（点击调整熔断上限）"
            className={`hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-mono-code border transition-colors ${
              (activeRun.agentCallCount ?? 0) >=
              Math.floor((activeRun.switches.maxAgentCallsPerRun ?? 36) * 0.85)
                ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                : 'bg-white/[0.03] hover:bg-white/[0.07] border-white/[0.06] text-zinc-400 hover:text-zinc-200'
            }`}
          >
            调用 {activeRun.agentCallCount ?? 0}/{activeRun.switches.maxAgentCallsPerRun ?? 36}
          </button>
        )}

        {isRunning && (
          <button
            type="button"
            onClick={onPauseRun}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium bg-white/[0.05] hover:bg-white/[0.1] text-zinc-200 border border-white/[0.08] transition-colors"
          >
            <Pause className="w-3 h-3" />
            暂停
          </button>
        )}

        {canResume && (
          <button
            type="button"
            onClick={onResumeRun}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium bg-zinc-100 hover:bg-white text-zinc-950 transition-colors"
          >
            <Play className="w-3 h-3" />
            继续
          </button>
        )}

        {canMerge && (
          <button
            type="button"
            onClick={onMergeRun}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-emerald-500/90 hover:bg-emerald-400 text-zinc-950 transition-colors"
          >
            <GitMerge className="w-3 h-3" />
            合并回主分支
          </button>
        )}

        {canRevert && (
          <button
            type="button"
            onClick={onRevertRun}
            title="使用安全的 git revert 撤销此次合并提交"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium bg-white/[0.05] hover:bg-amber-500/15 text-zinc-300 hover:text-amber-200 border border-white/[0.08] hover:border-amber-500/30 transition-colors"
          >
            <Undo2 className="w-3 h-3" />
            撤销合并 (Revert)
          </button>
        )}

        <button
          type="button"
          onClick={onToggleInspector}
          title={inspectorOpen ? '收起详情面板' : '打开详情面板'}
          className={`relative inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors ${
            inspectorOpen
              ? 'bg-white/[0.09] border-white/[0.14] text-zinc-100'
              : 'bg-transparent border-transparent text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05]'
          }`}
        >
          <PanelRight className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">详情面板</span>
          {!inspectorOpen && hasAttention && (
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
          )}
        </button>
      </div>
    </header>
  );
};
