import { useState } from 'react';
import { HardDrive, Plus, RefreshCw } from 'lucide-react';
import { LOCAL_PROVIDERS, makeLocalModel } from '../../electron/core/localModels.ts';
import type { ModelSpec } from '../types/ipc';

export function LocalModelSettings({ models, onChange }: { models: ModelSpec[]; onChange: (next: ModelSpec[]) => void }) {
  const [url, setUrl] = useState(LOCAL_PROVIDERS[0].url);
  const [key, setKey] = useState('');
  const [slug, setSlug] = useState('');
  const [tools, setTools] = useState(true);
  const [options, setOptions] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const changeUrl = (value: string) => {
    setUrl(value); setOptions([]); setSlug(''); setKey(''); setNotice('');
  };
  const discover = async () => {
    setBusy(true);
    try {
      const list = await window.aiHub.listLocalModels(url, key);
      setOptions(list);
      setSlug(previous => list.includes(previous) ? previous : list[0] ?? '');
      setNotice(list.length ? `发现 ${list.length} 个模型` : '没有可用模型');
    } catch (error) { setNotice(`读取失败，请确认本机服务已启动。${String(error)}`); }
    finally { setBusy(false); }
  };
  const add = () => {
    try {
      const spec = makeLocalModel(url, slug, key, tools);
      const existing = models.find(model => model.vendor === 'local' && model.customBaseUrl === spec.customBaseUrl && model.apiModelId === spec.apiModelId);
      onChange(existing ? models.map(item => item === existing ? { ...spec, id: existing.id } : item) : [...models, spec]);
      setNotice(`${existing ? '已更新' : '已添加'} ${spec.apiModelId}，待保存设置`);
    } catch (error) { setNotice(String(error)); }
  };
  const field = 'min-w-0 rounded-lg border border-white/10 bg-[#0d0d0f] px-2.5 py-2 text-zinc-200 outline-none focus:border-white/30';
  const button = 'inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-2 text-zinc-300 hover:bg-white/10 disabled:opacity-40';
  return <fieldset disabled={busy} data-local-settings className="space-y-2 text-xs">
    <div className="flex flex-wrap items-center gap-1">
      <span className="mr-auto inline-flex items-center gap-2 font-semibold text-zinc-200"><HardDrive size={15} />本地模型</span>
      {LOCAL_PROVIDERS.map(item => <button key={item.name} type="button" aria-pressed={url === item.url}
        className={button + ' aria-pressed:bg-white/10'} onClick={() => changeUrl(item.url)}>{item.name}</button>)}
    </div>
    <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto] gap-2">
      <input className={field} aria-label="本地服务地址" value={url} onChange={event => changeUrl(event.target.value)} />
      <input className={field} type="password" aria-label="本地服务密钥" autoComplete="off" placeholder="独立密钥（可选）" value={key} onChange={event => setKey(event.target.value)} />
      <button type="button" className={button + ' bg-white/5'} onClick={() => void discover()}><RefreshCw size={13} className={busy ? 'animate-spin' : ''} />读取列表</button>
      <input list="local-model-options" className={field} aria-label="本地模型 ID" placeholder="模型 ID" value={slug} onChange={event => setSlug(event.target.value)} />
      <datalist id="local-model-options">{options.map(item => <option key={item} value={item} />)}</datalist>
      <label className="inline-flex items-center gap-2 text-zinc-300"><input type="checkbox" checked={tools} onChange={event => setTools(event.target.checked)} />工具调用</label>
      <button type="button" className={button + ' bg-white/5'} disabled={!slug.trim()} onClick={add}><Plus size={14} />添加模型</button>
    </div>
    {notice && <p role="status" className="break-words text-zinc-400">{notice}</p>}
  </fieldset>;
}
