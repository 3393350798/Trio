import { extractJsonObject } from './jsonExtract.ts';
import type { ArchitecturePlan } from './types.ts';

export function normalizeArchitecturePlan(rawText: string, instruction: string): ArchitecturePlan {
  type InputRound = Partial<ArchitecturePlan['rounds'][number]> & { generalTasks?: string[]; backendTasks?: string[] };
  type Plan = Omit<Partial<ArchitecturePlan>, 'rounds'> & { rounds?: InputRound[] };
  const parsed = extractJsonObject<Plan>(rawText, {});
  const rounds =
    Array.isArray(parsed.rounds) && parsed.rounds.length > 0
      ? parsed.rounds.map((r, i) => ({
          roundIndex: r.roundIndex || i + 1,
          title: r.title || `Round ${i + 1} · 核心功能实现`,
          objective: r.objective || instruction,
          deepseekAutoTasks: Array.isArray(r.deepseekAutoTasks) ? r.deepseekAutoTasks : [],
          neonTasks: Array.isArray(r.generalTasks) ? r.generalTasks : Array.isArray(r.neonTasks) ? r.neonTasks : [instruction],
          solBackendTasks: Array.isArray(r.backendTasks) ? r.backendTasks : Array.isArray(r.solBackendTasks) ? r.solBackendTasks : [instruction],
          algorithmAuditFocus: Array.isArray(r.algorithmAuditFocus)
            ? r.algorithmAuditFocus
            : ['核心逻辑正确性、时间与空间复杂度、极端空值与越界防护'],
          verificationCommands: Array.isArray(r.verificationCommands) ? r.verificationCommands : [],
          acceptanceChecklist: Array.isArray(r.acceptanceChecklist)
            ? r.acceptanceChecklist
            : ['所有变更文件无 TODO/FIXME/Not implemented 占位存根且通过验证命令'],
        }))
      : [
          {
            roundIndex: 1,
            title: 'Round 1 · 按用户要求执行',
            objective: instruction,
            deepseekAutoTasks: [],
            neonTasks: [instruction],
            solBackendTasks: [instruction],
            algorithmAuditFocus: ['时间/空间复杂度、异常空输入边界、并发状态一致性'],
            verificationCommands: [],
            acceptanceChecklist: ['所有变更文件无未实现占位存根且符合接口契约'],
          },
        ];

  return {
    summary: parsed.summary || `针对「${instruction.slice(0, 60)}」的模块化分层实施方案`,
    architectureMarkdown: parsed.architectureMarkdown || rawText || '按契约分阶段推进研发与交叉验证。',
    interfaceContract:
      parsed.interfaceContract || '各模块遵循统一强类型数据结构与清晰错误返回约定。',
    scopeBoundaries: {
      backendPaths: parsed.scopeBoundaries?.backendPaths || ['backend', 'server', 'api'],
      generalPaths: parsed.scopeBoundaries?.generalPaths || ['frontend', 'client', 'src'],
      sharedReadOnlyPaths: parsed.scopeBoundaries?.sharedReadOnlyPaths || [],
    },
    rounds,
    globalRisksAndInvariants: Array.isArray(parsed.globalRisksAndInvariants)
      ? parsed.globalRisksAndInvariants
      : ['严格遵循接口契约，禁止静默吞掉异常，关键路径需做空输入与越界校验'],
  };
}
