import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AtSign, FileCode2, ImagePlus, Loader2, X } from 'lucide-react';
import type { ImageAttachment } from '../types/ipc';

const MAX_IMAGES = 6;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

export async function readImageFilesAsAttachments(
  files: File[],
  existingCount: number,
): Promise<ImageAttachment[]> {
  const remaining = Math.max(0, MAX_IMAGES - existingCount);
  if (remaining === 0) return [];

  const valid = files
    .filter((f) => f.type.startsWith('image/') && f.size <= MAX_IMAGE_BYTES)
    .slice(0, remaining);

  const results = await Promise.all(
    valid.map(
      (file, idx) =>
        new Promise<ImageAttachment | null>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result !== 'string') {
              resolve(null);
              return;
            }
            const ext = file.type.split('/')[1]?.replace(/[^a-z0-9]/gi, '') || 'png';
            const fallbackName = `screenshot-${Date.now()}-${idx + 1}.${ext}`;
            resolve({
              id: `img-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
              name: file.name?.trim() || fallbackName,
              mimeType: file.type || 'image/png',
              dataUrl: reader.result,
            });
          };
          reader.onerror = () => resolve(null);
          reader.readAsDataURL(file);
        }),
    ),
  );

  return results.filter((item): item is ImageAttachment => item !== null);
}

interface AtMatch {
  start: number;
  end: number;
  query: string;
}

function detectAtMention(text: string, caretPos: number): AtMatch | null {
  const before = text.slice(0, caretPos);
  const match = before.match(/(?:^|\s)@([^\s@]*)$/);
  if (!match) return null;
  const query = match[1] ?? '';
  const atIndex = before.lastIndexOf('@');
  if (atIndex < 0) return null;
  return {
    start: atIndex,
    end: caretPos,
    query,
  };
}

export interface UseComposerContextOptions {
  repoPath: string;
  text: string;
  onChangeText: (next: string) => void;
  attachments: ImageAttachment[];
  onChangeAttachments: (next: ImageAttachment[]) => void;
  pinnedFiles: string[];
  onChangePinnedFiles: (next: string[]) => void;
}

export function useComposerContext({
  repoPath,
  text,
  onChangeText,
  attachments,
  onChangeAttachments,
  pinnedFiles,
  onChangePinnedFiles,
}: UseComposerContextOptions) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [atMatch, setAtMatch] = useState<AtMatch | null>(null);
  const [manualAtOpen, setManualAtOpen] = useState(false);
  const [candidates, setCandidates] = useState<string[]>([]);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const trimmedRepo = repoPath.trim();
  const isAutocompleteOpen = Boolean(trimmedRepo) && (atMatch !== null || manualAtOpen);
  const activeQuery = atMatch ? atMatch.query : '';

  const closeAutocomplete = useCallback(() => {
    setAtMatch(null);
    setManualAtOpen(false);
    setActiveIndex(0);
  }, []);

  // Fetch repo files when autocomplete is open
  useEffect(() => {
    if (!isAutocompleteOpen || !window.aiHub?.listRepoFiles) {
      setCandidates([]);
      setLoadingFiles(false);
      return;
    }

    let cancelled = false;
    setLoadingFiles(true);
    const timer = window.setTimeout(() => {
      void window.aiHub
        .listRepoFiles(trimmedRepo, activeQuery, 25)
        .then((files) => {
          if (cancelled) return;
          const pinnedSet = new Set(pinnedFiles);
          const filtered = files.filter((f) => !pinnedSet.has(f));
          setCandidates(filtered);
          setActiveIndex(0);
        })
        .catch(() => {
          if (!cancelled) setCandidates([]);
        })
        .finally(() => {
          if (!cancelled) setLoadingFiles(false);
        });
    }, 80);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isAutocompleteOpen, trimmedRepo, activeQuery, pinnedFiles]);

  const syncAtFromElement = useCallback(
    (value: string, selectionStart: number | null) => {
      if (!trimmedRepo) {
        setAtMatch(null);
        return;
      }
      const pos = selectionStart ?? value.length;
      const found = detectAtMention(value, pos);
      setAtMatch(found);
      if (found) {
        setManualAtOpen(false);
      }
    },
    [trimmedRepo],
  );

  const handleTextChange = useCallback(
    (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      const nextVal = e.target.value;
      onChangeText(nextVal);
      syncAtFromElement(nextVal, e.target.selectionStart);
    },
    [onChangeText, syncAtFromElement],
  );

  const handleSelectFile = useCallback(
    (filePath: string) => {
      if (!pinnedFiles.includes(filePath)) {
        onChangePinnedFiles([...pinnedFiles, filePath]);
      }

      if (atMatch) {
        const prefix = text.slice(0, atMatch.start);
        const suffix = text.slice(atMatch.end);
        const nextText = `${prefix}${suffix}`.replace(/\s{2,}/g, ' ');
        onChangeText(nextText);
        window.requestAnimationFrame(() => {
          const el = textareaRef.current;
          if (el) {
            el.focus();
            const pos = Math.min(prefix.length, nextText.length);
            el.setSelectionRange(pos, pos);
          }
        });
      } else {
        textareaRef.current?.focus();
      }
      closeAutocomplete();
    },
    [atMatch, closeAutocomplete, onChangePinnedFiles, onChangeText, pinnedFiles, text],
  );

  const handleKeyDown = useCallback(
    (
      e: React.KeyboardEvent<HTMLTextAreaElement>,
      onSubmit: () => void,
      canSend: boolean,
      onSteerSubmit?: () => void,
    ) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'Enter' && !e.nativeEvent.isComposing) {
        e.preventDefault();
        if (canSend) (onSteerSubmit ?? onSubmit)();
        return;
      }
      if (isAutocompleteOpen) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          setActiveIndex((prev) =>
            candidates.length > 0 ? (prev + 1) % candidates.length : 0,
          );
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          setActiveIndex((prev) =>
            candidates.length > 0 ? (prev - 1 + candidates.length) % candidates.length : 0,
          );
          return;
        }
        if ((e.key === 'Enter' || e.key === 'Tab') && candidates.length > 0 && !e.nativeEvent.isComposing) {
          e.preventDefault();
          const chosen = candidates[Math.min(activeIndex, candidates.length - 1)];
          if (chosen) handleSelectFile(chosen);
          return;
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          closeAutocomplete();
          return;
        }
      }

      if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
        e.preventDefault();
        if (canSend) onSubmit();
      }
    },
    [activeIndex, candidates, closeAutocomplete, handleSelectFile, isAutocompleteOpen],
  );

  const handlePaste = useCallback(
    async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
      const items = Array.from(e.clipboardData?.items || []);
      const imageFiles = items
        .filter((item) => item.type.startsWith('image/'))
        .map((item) => item.getAsFile())
        .filter((f): f is File => f !== null);

      if (imageFiles.length === 0) return;

      const hasText = Boolean(e.clipboardData?.getData('text/plain'));
      if (!hasText) {
        e.preventDefault();
      }
      const added = await readImageFilesAsAttachments(imageFiles, attachments.length);
      if (added.length > 0) {
        onChangeAttachments([...attachments, ...added]);
      }
    },
    [attachments, onChangeAttachments],
  );

  const handleFileInputChange = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(e.target.files || []);
      e.target.value = '';
      if (files.length === 0) return;
      const added = await readImageFilesAsAttachments(files, attachments.length);
      if (added.length > 0) {
        onChangeAttachments([...attachments, ...added]);
      }
    },
    [attachments, onChangeAttachments],
  );

  const openImagePicker = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const triggerAtButton = useCallback(() => {
    if (!trimmedRepo) return;
    if (manualAtOpen || atMatch) {
      closeAutocomplete();
      return;
    }
    const el = textareaRef.current;
    if (el) {
      const pos = el.selectionStart ?? text.length;
      const before = text.slice(0, pos);
      const needsSpace = before.length > 0 && !/\s$/.test(before);
      const insert = needsSpace ? ' @' : '@';
      const nextText = `${before}${insert}${text.slice(pos)}`;
      const nextCaret = before.length + insert.length;
      onChangeText(nextText);
      setAtMatch({ start: nextCaret - 1, end: nextCaret, query: '' });
      window.requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange(nextCaret, nextCaret);
      });
    } else {
      setManualAtOpen(true);
    }
  }, [atMatch, closeAutocomplete, manualAtOpen, onChangeText, text, trimmedRepo]);

  const removeAttachment = useCallback(
    (id: string) => {
      onChangeAttachments(attachments.filter((a) => a.id !== id));
    },
    [attachments, onChangeAttachments],
  );

  const removePinnedFile = useCallback(
    (filePath: string) => {
      onChangePinnedFiles(pinnedFiles.filter((f) => f !== filePath));
    },
    [onChangePinnedFiles, pinnedFiles],
  );

  return {
    textareaRef,
    fileInputRef,
    isAutocompleteOpen,
    activeQuery,
    candidates,
    loadingFiles,
    activeIndex,
    setActiveIndex,
    closeAutocomplete,
    handleTextChange,
    handleKeyDown,
    handlePaste,
    handleFileInputChange,
    handleSelectFile,
    openImagePicker,
    triggerAtButton,
    removeAttachment,
    removePinnedFile,
    syncAtFromElement,
  };
}

export const ComposerChipsRow: React.FC<{
  attachments: ImageAttachment[];
  pinnedFiles: string[];
  onRemoveAttachment: (id: string) => void;
  onRemovePinnedFile: (filePath: string) => void;
}> = ({ attachments, pinnedFiles, onRemoveAttachment, onRemovePinnedFile }) => {
  if (attachments.length === 0 && pinnedFiles.length === 0) return null;

  return (
    <div className="flex items-center gap-1.5 flex-wrap pb-2.5 mb-2 border-b border-white/[0.06]">
      {attachments.map((img) => (
        <div
          key={img.id}
          title={img.name}
          className="group relative h-10 rounded-lg border border-white/10 bg-[#0d0d0f] overflow-hidden flex items-center pr-6 pl-1 gap-1.5 max-w-[170px]"
        >
          <img
            src={img.dataUrl}
            alt={img.name}
            className="h-8 w-8 rounded object-cover shrink-0 bg-black/40"
          />
          <span className="text-[10.5px] font-mono-code text-zinc-300 truncate">{img.name}</span>
          <button
            type="button"
            onClick={() => onRemoveAttachment(img.id)}
            title="移除图片"
            className="absolute right-1 top-1/2 -translate-y-1/2 p-0.5 rounded bg-black/50 text-zinc-400 hover:text-zinc-100 hover:bg-white/15 transition-colors"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      ))}

      {pinnedFiles.map((filePath) => (
        <span
          key={filePath}
          title={`已锚定上下文文件：${filePath}`}
          className="inline-flex items-center gap-1 pl-2 pr-1 py-1 rounded-lg bg-white/[0.045] border border-white/[0.09] text-[11px] font-mono-code text-zinc-200 max-w-[240px]"
        >
          <FileCode2 className="w-3 h-3 text-zinc-400 shrink-0" />
          <span className="truncate">@{filePath}</span>
          <button
            type="button"
            onClick={() => onRemovePinnedFile(filePath)}
            title="取消锚定此文件"
            className="p-0.5 rounded text-zinc-500 hover:text-zinc-100 hover:bg-white/10 transition-colors shrink-0"
          >
            <X className="w-3 h-3" />
          </button>
        </span>
      ))}
    </div>
  );
};

export const AtFileAutocompletePopover: React.FC<{
  open: boolean;
  query: string;
  candidates: string[];
  loading: boolean;
  activeIndex: number;
  placement?: 'top' | 'bottom';
  onHoverIndex: (idx: number) => void;
  onSelect: (filePath: string) => void;
  onClose: () => void;
}> = ({
  open,
  query,
  candidates,
  loading,
  activeIndex,
  placement = 'top',
  onHoverIndex,
  onSelect,
  onClose,
}) => {
  if (!open) return null;

  const posClass =
    placement === 'top' ? 'bottom-[calc(100%+8px)]' : 'top-[calc(100%+8px)]';

  return (
    <div
      className={`absolute left-0 right-0 ${posClass} z-50 rounded-xl bg-[#16161a] border border-white/[0.12] shadow-2xl shadow-black/60 overflow-hidden`}
    >
      <div className="px-3 py-1.5 border-b border-white/[0.06] flex items-center justify-between text-[10.5px] text-zinc-500">
        <span className="flex items-center gap-1.5">
          <AtSign className="w-3 h-3 text-zinc-400" />
          <span>
            锚定仓库文件上下文{query ? ` · 筛选 "${query}"` : ''}
          </span>
        </span>
        <span className="font-mono-code text-[10px] text-zinc-600">↑↓ 选择 · Enter 确认 · Esc 关闭</span>
      </div>

      <div className="max-h-52 overflow-y-auto p-1">
        {loading ? (
          <div className="py-4 flex items-center justify-center gap-1.5 text-[11.5px] text-zinc-500">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>索引仓库文件中...</span>
          </div>
        ) : candidates.length === 0 ? (
          <div className="py-4 text-center text-[11.5px] text-zinc-500">
            未匹配到可选文件
          </div>
        ) : (
          candidates.map((filePath, idx) => {
            const active = idx === activeIndex;
            return (
              <button
                key={filePath}
                type="button"
                onMouseEnter={() => onHoverIndex(idx)}
                onMouseDown={(e) => {
                  e.preventDefault();
                  onSelect(filePath);
                }}
                className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left font-mono-code text-[11.5px] transition-colors ${
                  active
                    ? 'bg-white/[0.1] text-zinc-100'
                    : 'text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-200'
                }`}
              >
                <FileCode2 className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                <span className="truncate">{filePath}</span>
              </button>
            );
          })
        )}
      </div>

      <div className="sr-only">
        <button type="button" onClick={onClose}>
          关闭
        </button>
      </div>
    </div>
  );
};

export const ComposerAttachActions: React.FC<{
  hasRepo: boolean;
  imageCount: number;
  pinnedCount: number;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onFileInputChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onOpenImagePicker: () => void;
  onTriggerAt: () => void;
}> = ({
  hasRepo,
  imageCount,
  pinnedCount,
  fileInputRef,
  onFileInputChange,
  onOpenImagePicker,
  onTriggerAt,
}) => (
  <>
    <input
      ref={fileInputRef}
      type="file"
      accept="image/*"
      multiple
      className="hidden"
      onChange={onFileInputChange}
    />
    <button
      type="button"
      onClick={onOpenImagePicker}
      title="上传图片或直接 Ctrl+V 粘贴 UI 报错截图（最多 6 张）"
      className="relative inline-flex items-center gap-1 p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] transition-colors"
    >
      <ImagePlus className="w-4 h-4" />
      {imageCount > 0 && (
        <span className="text-[10px] font-mono-code text-zinc-300 leading-none">{imageCount}</span>
      )}
    </button>
    <button
      type="button"
      disabled={!hasRepo}
      onClick={onTriggerAt}
      title={
        hasRepo
          ? '输入 @ 或点击此处模糊搜索并锚定仓库文件进入上下文'
          : '请先选择本地仓库目录后再使用 @文件 锚定'
      }
      className="relative inline-flex items-center gap-1 p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
    >
      <AtSign className="w-4 h-4" />
      {pinnedCount > 0 && (
        <span className="text-[10px] font-mono-code text-zinc-300 leading-none">{pinnedCount}</span>
      )}
    </button>
  </>
);
