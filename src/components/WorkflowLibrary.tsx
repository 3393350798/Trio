import { useState } from 'react';
import { CopyPlus, FileUp, GitFork, Search, Share2, Trash2, X } from 'lucide-react';
import { SCENARIOS } from '../../electron/core/workflowCatalog.ts';
import { BUILTIN_WORKFLOW_TEMPLATES, type WorkflowGraph } from '../../electron/core/workflowGraph.ts';

interface Props {
  saved: WorkflowGraph[];
  onClose: () => void;
  onUse: (graph: WorkflowGraph, edit: boolean) => void;
  onDelete: (id: string) => void;
  onShare: (graph: WorkflowGraph) => void;
  onImport: () => void;
}

export function WorkflowLibrary({ saved, onClose, onUse, onDelete, onShare, onImport }: Props) {
  const [group, setGroup] = useState(0);
  const [query, setQuery] = useState('');
  const [removing, setRemoving] = useState<string>();
  const groups = [SCENARIOS, BUILTIN_WORKFLOW_TEMPLATES, saved];
  const visible = groups[group].filter(graph => [graph.name, graph.description, ...graph.nodes.map(node => node.title)]
    .join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  const action = 'inline-flex shrink-0 items-center gap-1 rounded-md p-2 text-zinc-300 hover:bg-white/10 hover:text-white';
  return <div className="wf-modal-backdrop" onClick={onClose}>
    <section role="dialog" aria-label="工作流库" aria-modal="true" data-workflow-catalog
      className="flex max-h-[80vh] w-[min(780px,94vw)] flex-col rounded-xl border border-white/10 bg-[#17171b] text-xs text-zinc-200 shadow-2xl"
      onClick={event => event.stopPropagation()} onKeyDown={event => { if (event.key === 'Escape') onClose(); event.stopPropagation(); }}>
      <div className="flex items-center gap-2 px-4 pt-3">
        <h2 className="flex-1 text-sm font-semibold">工作流库</h2>
        <button className={action} onClick={onImport}><FileUp size={15} />导入</button>
        <button className={action} title="关闭" aria-label="关闭" onClick={onClose}><X size={16} /></button>
      </div>
      <div className="flex flex-wrap items-center gap-1 border-b border-white/10 px-4 py-3">
        {['场景模板', '分级流程', '我的工作流'].map((title, index) => <button key={title} aria-pressed={index === group}
          className={action + ' aria-pressed:bg-white/10 aria-pressed:text-white'}
          onClick={() => { setGroup(index); setRemoving(undefined); }}>{title} · {groups[index].length}</button>)}
        <label className="ml-auto flex items-center gap-2 rounded-md border border-white/10 bg-black/20 px-2 py-1.5">
          <Search size={14} /><input autoFocus aria-label="搜索工作流" placeholder="搜索名称、说明、节点" value={query}
            className="w-44 bg-transparent outline-none" onChange={event => setQuery(event.target.value)} /></label>
      </div>
      <div className="min-h-[220px] overflow-y-auto px-4 pb-3">
        {!visible.length && <p className="py-16 text-center text-zinc-400">{query ? '没有匹配的工作流' : '暂无已保存的工作流'}</p>}
        {visible.map(graph => <div key={graph.id} data-library-entry={graph.id}
          className="flex flex-wrap items-center gap-2 border-b border-white/[0.06] py-3 last:border-0">
          <div className="min-w-0 flex-[1_1_240px]">
            <h3 className="break-words font-medium text-zinc-100">{graph.name}</h3>
            <p className="mt-1 break-words text-[11px] leading-5 text-zinc-400">{graph.nodes.length} 个节点 · {graph.edges.length} 条连线 {graph.description}</p>
          </div>
          <div className="ml-auto flex items-center gap-1">
            {group === 2 && (removing === graph.id ? <>
              <button className="text-rose-300" onClick={() => { onDelete(graph.id); setRemoving(undefined); }}>确认移除</button>
              <button className={action} onClick={() => setRemoving(undefined)}>取消</button></>
              : <button className={action} title="从库中移除" onClick={() => setRemoving(graph.id)}><Trash2 size={14} /></button>)}
            <button title="分享" aria-label="分享" className={action} onClick={() => onShare(graph)}><Share2 size={14} /></button>
            <button className={action} onClick={() => onUse(graph, true)}><CopyPlus size={14} />复制编辑</button>
            <button className={action + ' bg-white/[0.06]'} onClick={() => onUse(graph, false)}><GitFork size={14} />使用</button>
          </div>
        </div>)}
      </div>
    </section>
  </div>;
}
