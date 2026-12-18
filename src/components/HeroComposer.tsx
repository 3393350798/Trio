import { TokenTelemetryBar } from './TokenTelemetryBar';
import { WorkflowSwitchMenu, type WorkflowSwitchProps } from './WorkflowSwitchMenu';
import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  AtSign,
  BookOpen,
  FolderOpen,
  ImagePlus,
  Plus,
  X,
  Zap,
} from 'lucide-react';
import { getRepoBasename } from '../constants/ui';
import type {
  ImageAttachment,
  RunUsageMetrics,
} from '../types/ipc';
import {
  AtFileAutocompletePopover,
  ComposerChipsRow,
  useComposerContext,
} from './ComposerContextBar';

interface HeroComposerProps {
  workflow: WorkflowSwitchProps;
  usageMetrics?: RunUsageMetrics;
  repoPath: string;
  instruction: string;
  attachments: ImageAttachment[];
  pinnedFiles: string[];
  authorizedSopCount: number;
  launching: boolean;
  onChangeRepoPath: (path: string) => void;
  onPickRepo: () => void;
  onChangeInstruction: (text: string) => void;
  onChangeAttachments: (next: ImageAttachment[]) => void;
  onChangePinnedFiles: (next: string[]) => void;
  onOpenSops: () => void;
  onOpenMemory: () => void;
  onLaunch: () => void;
}

type ComposerPopover = 'assets' | 'repo' | null;

export const HeroComposer: React.FC<HeroComposerProps> = ({
  workflow,
  usageMetrics,
  repoPath,
  instruction,
  attachments,
  pinnedFiles,
  authorizedSopCount,
  launching,
  onChangeRepoPath,
  onPickRepo,
  onChangeInstruction,
  onChangeAttachments,
  onChangePinnedFiles,
  onOpenSops,
  onOpenMemory,
  onLaunch,
}) => {
  const [openPopover, setOpenPopover] = useState<ComposerPopover>(null);
  const toolbarRef = useRef<HTMLDivElement | null>(null);

  const ctx = useComposerContext({
    repoPath,
    text: instruction,
    onChangeText: onChangeInstruction,
    attachments,
    onChangeAttachments,
    pinnedFiles,
    onChangePinnedFiles,
  });

  useEffect(() => {
    if (!openPopover) return;
    const onDown = (e: MouseEvent) => {
      if (toolbarRef.current && !toolbarRef.current.contains(e.target as Node)) {
        setOpenPopover(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenPopover(null);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [openPopover]);

  const togglePopover = (id: Exclude<ComposerPopover, null>) => {
    setOpenPopover((prev) => (prev === id ? null : id));
  };

  const hasRepo = Boolean(repoPath.trim());
  const repoName = getRepoBasename(repoPath);
  const assetCount = attachments.length + pinnedFiles.length;

  const canSend = !launching && Boolean(instruction.trim());

  return (
    <div className="h-full w-full flex flex-col items-center justify-center px-6 py-10 overflow-y-auto">
      <div className="max-w-2xl w-full mx-auto">
        {/* Minimal Hero Title */}
        <div className="text-center mb-7">
          <h1 className="text-[24px] font-semibold tracking-tight text-zinc-100">
            交给 Trio，今天想一起做点什么？
          </h1>
          <p className="text-[13px] text-zinc-500 mt-2">
            {workflow.automatic ? '选好项目，说说想改什么。Trio 会自动安排开发和检查。' : `本次按「${workflow.graph.name}」执行`}
          </p>
        </div>

        {/* Single Floating Composer Card */}
        <div className="relative rounded-2xl bg-[#18181c] border border-white/[0.09] focus-within:border-white/20 shadow-2xl shadow-black/40 p-3.5 transition-colors">
          {/* Keep file input mounted outside conditional popover so file selection always fires */}
          <input
            ref={ctx.fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => void ctx.handleFileInputChange(e)}
          />

          <AtFileAutocompletePopover
            open={ctx.isAutocompleteOpen}
            query={ctx.activeQuery}
            candidates={ctx.candidates}
            loading={ctx.loadingFiles}
            activeIndex={ctx.activeIndex}
            placement="top"
            onHoverIndex={ctx.setActiveIndex}
            onSelect={ctx.handleSelectFile}
            onClose={ctx.closeAutocomplete}
          />

          <ComposerChipsRow
            attachments={attachments}
            pinnedFiles={pinnedFiles}
            onRemoveAttachment={ctx.removeAttachment}
            onRemovePinnedFile={ctx.removePinnedFile}
          />

          <textarea
            ref={ctx.textareaRef}
            aria-label="任务指令"
            rows={3}
            value={instruction}
            onChange={ctx.handleTextChange}
            onPaste={(e) => void ctx.handlePaste(e)}
            onClick={(e) => ctx.syncAtFromElement(instruction, e.currentTarget.selectionStart)}
            onKeyDown={(e) => ctx.handleKeyDown(e, onLaunch, canSend)}
            placeholder="描述你要实现的研发需求、模块边界或重构目标…（支持 Ctrl+V 粘贴截图与 @文件 锚定，Enter 启动）"
            className="w-full bg-transparent text-[13.5px] leading-relaxed text-zinc-100 placeholder-zinc-500 resize-none focus:outline-none px-1 py-0.5"
          />

          {/* Single-Row Borderless Composer Footer */}
          <div className="mt-2.5 pt-2.5 border-t border-white/[0.06] flex items-center justify-between gap-2">
            <div
              ref={toolbarRef}
              className="flex items-center gap-1 min-w-0 overflow-visible"
            >
              {/* 1. [ + ] Context & Assets Menu */}
              <div className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => togglePopover('assets')}
                  title="添加图片、@仓库文件、项目记忆或 SOP 剧本"
                  className={`relative w-7 h-7 rounded-lg inline-flex items-center justify-center transition-colors ${
                    openPopover === 'assets'
                      ? 'bg-white/[0.09] text-zinc-100'
                      : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.07]'
                  }`}
                >
                  <Plus className="w-4 h-4" />
                  {assetCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] px-1 rounded-full bg-zinc-200 text-zinc-950 text-[9px] font-mono-code font-semibold flex items-center justify-center leading-none">
                      {assetCount}
                    </span>
                  )}
                </button>

                {openPopover === 'assets' && (
                  <div className="absolute left-0 bottom-[calc(100%+10px)] z-40 w-52 rounded-xl bg-[#16161a] border border-white/[0.1] shadow-2xl p-1.5 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setOpenPopover(null);
                        ctx.openImagePicker();
                      }}
                      className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-[12px] text-zinc-200 hover:bg-white/[0.07] transition-colors text-left"
                    >
                      <span className="inline-flex items-center gap-2 min-w-0">
                        <ImagePlus className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                        <span className="truncate">上传图片 / 截图</span>
                      </span>
                      {attachments.length > 0 && (
                        <span className="text-[10px] font-mono-code text-zinc-400 shrink-0">
                          {attachments.length}
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={!hasRepo}
                      onClick={() => {
                        setOpenPopover(null);
                        ctx.triggerAtButton();
                      }}
                      title={
                        hasRepo
                          ? '模糊搜索并锚定仓库文件进入上下文'
                          : '请先选择本地仓库目录后再引用文件'
                      }
                      className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-[12px] text-zinc-200 hover:bg-white/[0.07] disabled:opacity-40 disabled:cursor-not-allowed transition-colors text-left"
                    >
                      <span className="inline-flex items-center gap-2 min-w-0">
                        <AtSign className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                        <span className="truncate">@引用仓库文件</span>
                      </span>
                      {!hasRepo ? (
                        <span className="text-[10px] text-zinc-500 shrink-0">需选仓库</span>
                      ) : pinnedFiles.length > 0 ? (
                        <span className="text-[10px] font-mono-code text-zinc-400 shrink-0">
                          {pinnedFiles.length}
                        </span>
                      ) : null}
                    </button>

                    <button
                      type="button"
                      disabled={!hasRepo}
                      onClick={() => {
                        setOpenPopover(null);
                        onOpenMemory();
                      }}
                      title={
                        hasRepo
                          ? '管理项目级长期记忆与红线（自动融合 AGENTS.md / CLAUDE.md / .cursorrules）'
                          : '请先选择本地仓库目录以管理项目记忆'
                      }
                      className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-[12px] text-zinc-200 hover:bg-white/[0.07] disabled:opacity-40 disabled:cursor-not-allowed transition-colors text-left"
                    >
                      <span className="inline-flex items-center gap-2 min-w-0">
                        <BookOpen className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                        <span className="truncate">项目规范与红线记忆</span>
                      </span>
                      {!hasRepo && (
                        <span className="text-[10px] text-zinc-500 shrink-0">需选仓库</span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setOpenPopover(null);
                        onOpenSops();
                      }}
                      className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-[12px] text-zinc-200 hover:bg-white/[0.07] transition-colors text-left"
                    >
                      <span className="inline-flex items-center gap-2 min-w-0">
                        <Zap className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                        <span className="truncate">SOP 自动化剧本库</span>
                      </span>
                      {authorizedSopCount > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-white/[0.08] text-[10px] font-mono-code text-zinc-300 shrink-0">
                          {authorizedSopCount}
                        </span>
                      )}
                    </button>
                  </div>
                )}
              </div>

              {/* 2. Unified Repo Popover Trigger */}
              <div className="relative min-w-0">
                <button
                  type="button"
                  onClick={() => togglePopover('repo')}
                  title={repoPath || '可选：选择或粘贴本地 Git 仓库目录（留空可跑纯远程/通用任务）'}
                  className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg text-[12px] transition-colors max-w-[145px] ${
                    openPopover === 'repo'
                      ? 'bg-white/[0.08] text-zinc-100'
                      : hasRepo
                        ? 'text-zinc-300 hover:text-zinc-100 hover:bg-white/[0.06]'
                        : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06]'
                  }`}
                >
                  <FolderOpen className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{repoName || '选择仓库'}</span>
                </button>

                {openPopover === 'repo' && (
                  <div className="absolute left-0 bottom-[calc(100%+10px)] z-40 w-[320px] rounded-xl bg-[#16161a] border border-white/[0.1] shadow-2xl p-3 space-y-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setOpenPopover(null);
                        onPickRepo();
                      }}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-medium bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.08] text-zinc-100 transition-colors"
                    >
                      <FolderOpen className="w-3.5 h-3.5 text-zinc-300" />
                      <span>浏览选择本地文件夹...</span>
                    </button>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] text-zinc-500">
                        <span>或直接输入本地仓库路径</span>
                        {hasRepo && (
                          <button
                            type="button"
                            onClick={() => onChangeRepoPath('')}
                            className="inline-flex items-center gap-0.5 text-zinc-400 hover:text-zinc-100 transition-colors"
                          >
                            <X className="w-3 h-3" />
                            <span>清空</span>
                          </button>
                        )}
                      </div>
                      <input
                        type="text"
                        value={repoPath}
                        onChange={(e) => onChangeRepoPath(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') setOpenPopover(null);
                        }}
                        placeholder="粘贴或输入仓库路径，留空可跑纯远程任务"
                        autoFocus
                        className="w-full px-2.5 py-1.5 rounded-lg text-[12px] font-mono-code bg-[#0d0d0f] border border-white/[0.09] text-zinc-200 placeholder-zinc-600 focus:outline-none focus:border-white/25"
                      />
                    </div>
                  </div>
                )}
              </div>

              <WorkflowSwitchMenu {...workflow} />
            </div>
            {/* Crisp Circular White Send Button */}
            <button
              type="button"
              onClick={onLaunch}
              data-launch-draft-workflow
              disabled={!canSend}
              title={!instruction.trim() ? '请输入研发或自动化任务指令' : '启动任务流水线 (Enter)'}
              className="w-8 h-8 rounded-full bg-zinc-100 text-zinc-950 hover:bg-white disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center transition-all shrink-0"
            >
              <ArrowUp className="w-4 h-4 stroke-[2.25]" />
            </button>
          </div>
        </div>
        {workflow.automatic && instruction.trim() && <div data-route-preview className="flex flex-wrap items-center gap-x-2 gap-y-1 px-2 pt-2 text-[11px] text-zinc-400">
          <span className="text-emerald-300">{workflow.graph.name}</span>
          <span>{workflow.route.reason} · 预计至少 {workflow.route.minimum} 次调用</span>
          {workflow.route.warning && <span role="status" className="text-amber-300">{workflow.route.warning}</span>}
          <button type="button" className="ml-auto text-zinc-300 hover:underline" onClick={() => workflow.onSelect(workflow.graph)}>固定当前流程</button>
        </div>}
        <div className="px-2 pt-2.5 flex justify-center">
          <TokenTelemetryBar metrics={usageMetrics} />
        </div>
      </div>
    </div>
  );
};
