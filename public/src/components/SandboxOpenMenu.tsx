import React, { useState } from 'react';
import { ChevronDown, Code2, FolderOpen, Terminal } from 'lucide-react';
import type { SandboxOpenMode } from '../types/ipc';

const options = [
  { mode: 'vscode', label: 'VS Code', icon: Code2 },
  { mode: 'explorer', label: '资源管理器', icon: FolderOpen },
  { mode: 'terminal', label: '终端 (PowerShell)', icon: Terminal },
] as const;

export function SandboxOpenMenu({ targetPath, compact = false }: { targetPath: string; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const launch = async (mode: SandboxOpenMode) => {
    setBusy(true);
    setError('');
    try {
      await window.aiHub.openSandbox(targetPath, mode);
      setOpen(false);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative shrink-0" onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }} onKeyDown={(event) => {
      if (event.key === 'Escape') setOpen(false);
    }}>
      <button type="button" title="打开沙箱" aria-label="打开沙箱" aria-expanded={open}
        onClick={() => { setOpen(!open); setError(''); }}
        className="flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] text-zinc-400 hover:bg-white/[0.07] hover:text-zinc-100">
        {compact ? <FolderOpen className="h-3.5 w-3.5" /> : '打开沙箱'}
        <ChevronDown className="h-3 w-3" />
      </button>
      {open && (
        <div className="absolute right-0 top-full z-40 mt-1 w-44 rounded-lg border border-white/[0.1] bg-[#19191d] p-1 shadow-lg">
          {options.map(({ mode, label, icon: Icon }) => (
            <button type="button" key={mode} disabled={busy} onClick={() => void launch(mode)}
              className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-zinc-300 hover:bg-white/[0.07] disabled:opacity-40">
              <Icon className="h-3.5 w-3.5 text-zinc-400" />{label}
            </button>
          ))}
          {error && <div role="alert" className="break-words px-2 py-1 text-[10.5px] text-rose-300">{error}</div>}
        </div>
      )}
    </div>
  );
}
