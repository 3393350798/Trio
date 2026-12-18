import { autoLayoutWorkflowGraph, BUILTIN_WORKFLOW_TEMPLATES, makeWorkflowNode, WORKFLOW_TIER_CATALOG, type WorkflowGraph } from './workflowGraph.ts';

const { tier1, tier2, tier3 } = WORKFLOW_TIER_CATALOG;

const direct: WorkflowGraph = autoLayoutWorkflowGraph({
  id: 'quick_edit', name: '轻改 · 单模型直达', description: '文案、样式与小范围修改，手动检查差异。',
  nodes: [makeWorkflowNode('task_input', 'task'), makeWorkflowNode('coder', 'coder', 0, 0, '直接修改',
    { modelSpecId: 'neon', customPrompt: '仅完成请求的局部修改，说明修改了什么和未验证事项。' }),
    makeWorkflowNode('delivery_output', 'delivery', 0, 0, '交付差异', { enableFinalAudit: false })],
  edges: [{ id: 'input', source: 'task', sourcePort: 'task', target: 'coder', targetPort: 'task' },
    { id: 'output', source: 'coder', sourcePort: 'workspace', target: 'delivery', targetPort: 'workspace' }],
});

function scenario(base: WorkflowGraph, id: string, name: string, description: string, brief: string, checks: string) {
  const graph = structuredClone(base);
  Object.assign(graph, { id, name, description });
  for (const node of graph.nodes) {
    if (node.kind === 'planner' || node.kind === 'coder') {
      node.config.customPrompt = [node.config.customPrompt, brief].filter(Boolean).join('\n');
    }
    if (node.kind === 'reviewer') node.config.customPrompt = [node.config.customPrompt, checks].filter(Boolean).join('\n');
    if (node.kind === 'delivery_output') node.config.requireVerification = true;
  }
  return graph;
}

const frontend = scenario(tier2.astra[0], 'frontend', '界面设计与交互', 'Opus 实现 · Carbon 与 Astra 复核',
  '围绕用户操作路径完成界面与交互，兼顾视觉层级、响应式布局、键盘操作和错误恢复。',
  '核对主要交互、加载与空态、失败重试和不同屏宽的可用性，区分实际检查与推断。');
const designer = frontend.nodes.find(node => node.kind === 'coder')!;
designer.title = 'Opus 界面与交互';
designer.config.modelSpecId = 'claude-opus-5-5';

export const SCENARIOS = [direct,
  scenario(tier2.fable[2], 'fullstack', '前后端协作', '接口契约 · 并行工作树 · 联调',
    '先约定 HTTP 契约、类型与异常格式，明确前后端文件归属，合流后执行联调测试。', '核对请求、返回值、空态及失败重试是否一致。'),
  scenario(tier2.fable[0], 'reproduce', '论文算法复现', '公式映射 · 最小样例 · 误差核对',
    '标出公式和实现对应关系，固定随机种子，用最小样例验证数值和边界。缺失数据不得伪造。', '区分论文报告值与本次实测值，核对容差及数据划分。'),
  scenario(tier2.fable[0], 'embedded', '嵌入式固件', '交叉编译 · 主机侧回放 · 资源检查',
    '确认目标平台与工具链，优先主机测试及离线编译，不自动烧录或驱动硬件。', '核对中断、内存与时序边界，区分模拟验证和实机验证。'),
  scenario(tier3[1], 'refactor', '跨模块重构', '行为基线 · 兼容性 · 分步迁移',
    '先记录原有行为和关键接口，按可回退的小步骤迁移，每步执行回归。', '检查兼容性、迁移顺序和回退路径，明确未覆盖行为。'),
  scenario(tier1[0], 'regression', '回归测试与修复', '复现问题 · 最小修复 · 回归',
    '先构造可重复的失败用例，再做最小修复，运行原用例和相邻测试，不削弱断言。', '确认失败用例能捕获原问题，核对修复后的真实测试输出。'),
  frontend,
];

export const CATALOG = [...SCENARIOS, ...BUILTIN_WORKFLOW_TEMPLATES];
export type RoutingMode = 'auto' | 'manual';

export function routeWorkflow(input: { instruction: string; pinnedFiles?: string[]; fileCount?: number;
  attachments?: number; budget?: number }) {
  const text = input.instruction.trim();
  const files = input.pinnedFiles ?? [];
  const risk = /权限|鉴权|认证|授权|登录|支付|密钥|加密|数据库迁移|数据迁移|清库|生产环境|破坏性|并发|高可靠|安全审计|全审|全量重构|跨模块重构|架构重构|\b(auth\w*|payments?|crypto|migration[s]?|production|concurrency)\b/i.test([text, ...files].join(' '));
  const parallel = /前后端|全栈|full.?stack/i.test(text) || (/前端|frontend/i.test(text) && /后端|backend/i.test(text));
  const wide = files.length >= 5 || text.length > 450 || /跨模块|多模块|大规模|全仓|全项目|重构|refactor/i.test(text);
  const feature = /新建|新增|实现|开发|集成|接入|功能|模块|接口|feature|implement|\bapi\b/i.test(text);
  const small = /文案|错别字|拼写|注释|颜色|字号|样式|标点|排版|typo|readme|\bcss\b|wording/i.test(text);
  const largeRepo = (input.fileCount ?? 0) >= 500;
  const design = /前端|界面|页面|交互设计|视觉设计|响应式布局|frontend|\b(?:ui|ux)\b/i.test(text)
    && !/后端|服务端|数据库|算法|接口|backend|\bapi\b/i.test(text);
  const cap = input.budget && input.budget > 0 ? input.budget : Infinity;
  let graph: WorkflowGraph;
  let reason: string;
  if (risk || wide && (parallel || largeRepo || files.length >= 8)) {
    graph = tier3[parallel && cap >= 12 ? 2 : cap >= 11 ? 1 : 0];
    reason = risk ? '涉及高风险变更，保留三方审查' : '改动范围较大，保留三方审查';
  } else if (design && !parallel && !wide && (feature || !small || input.attachments)) {
    graph = frontend;
    reason = '界面与交互由 Opus 实现，保留双审';
  } else if (parallel || wide || feature || (largeRepo && files.length >= 2)) {
    graph = tier2.fable[parallel && cap >= 10 ? 2 : wide && cap >= 9 ? 1 : 0];
    reason = parallel ? '前后端联动' : wide ? '跨模块或长任务' : feature ? '功能开发' : '大型项目多文件改动';
  } else if (small && text.length < 120 && files.length <= 1 && !input.attachments && !/逻辑|测试|bug|修复.*异常/i.test(text)) {
    graph = direct;
    reason = '局部文字或样式修改';
  } else {
    graph = tier1[0];
    reason = text ? '常规任务，保留独立复核' : '等待任务描述';
  }
  const minimum = graph.nodes.filter(node => ['planner', 'coder', 'commander', 'reviewer'].includes(node.kind)
    || node.kind === 'delivery_output' && node.config.enableFinalAudit).length;
  const selected = structuredClone(graph);
  if (tier3.includes(graph)) selected.nodes.find(node => node.kind === 'delivery_output')!.config.requireVerification = true;
  const gate = selected.nodes.find(node => node.kind === 'code_consensus_gate');
  if (gate && Number.isFinite(cap)) gate.config.maxReworkLoops = Math.min(3, Math.max(1, Math.floor((cap - minimum) / 4)));
  const label = graph === direct ? '单模型' : tier3.includes(graph) ? '三方全审' : tier2.fable.includes(graph) || graph === frontend ? '双审' : '独立复核';
  const warning = cap < minimum ? `预算 ${cap} 次，低于预计最低 ${minimum} 次，可能暂停` : '';
  return { graph: selected, label, reason, minimum, warning };
}
