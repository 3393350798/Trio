const limits = [8, 12, 16, 24, 36, 48, 64, 96];

export function RunBudgetControl({ value, used, onChange }: {
  value: number; used?: number; onChange: (value: number) => void;
}) {
  const options = limits.includes(value) ? limits : [...limits, value].sort((a, b) => a - b);
  return (
    <label className="flex items-center justify-between gap-3 text-[12px]">
      <span>Paperclip 单任务调用熔断上限
        {used !== undefined && <span className="ml-2 text-[11px] text-zinc-400">已用 {used} 次</span>}
      </span>
      <select value={value} onChange={(event) => onChange(Number(event.target.value))}
        className="rounded-md border border-white/10 bg-[#141418] px-2 py-1 text-zinc-200">
        {options.map((limit) => <option key={limit} value={limit}>{limit} 次</option>)}
      </select>
    </label>
  );
}
