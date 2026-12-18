import type { DeepseekToolDelegateFn } from './drivers/sandboxTools.ts';
import type { HubDatabase } from './db.ts';
import { invokeRoleAgent, type RoleUsageObserver } from './drivers/index.ts';
import type { GitWorktreeManager } from './gitWorktree.ts';
import { extractJsonObject } from './jsonExtract.ts';
import { buildSchemeBCommanderPrompts, buildSchemeBWorkerPrompts } from './prompts.ts';
import type {
  ImageAttachment,
  ReviewFinding,
  RoleSlotId,
  RoundExecutionRecord,
  RoundSpec,
  TaskRun,
} from './types.ts';

const MAX_COMMANDER_STEPS = 4;

export async function executeTopologyBRound(params: {
  run: TaskRun;
  round: RoundSpec;
  roundRecord: RoundExecutionRecord;
  reworkFindings?: ReviewFinding[];
  projectMemoryBlock?: string;
  attachments?: ImageAttachment[];
  db: HubDatabase;
  gitMgr: GitWorktreeManager;
  agyBridgeScriptPath: string;
  onUsage?: RoleUsageObserver;
  onDeliveryFailure?: import('./deliveryFailure.ts').FailureHandler;
  invokeDeepseekTool?: DeepseekToolDelegateFn;
  onBeforeInvoke?: (slotId: RoleSlotId) => void;
  onFailover?: (slotId: RoleSlotId, fromDesc: string, toDesc: string, errMsg: string) => void;
  signal?: AbortSignal;
  emitLog: (
    slotId: RoleSlotId,
    kind: 'phase' | 'thought' | 'tool_call' | 'delta' | 'command' | 'warning',
    title: string,
    content: string,
  ) => void;
}): Promise<void> {
  const { run, round, roundRecord, reworkFindings, db, gitMgr, agyBridgeScriptPath } = params;
  const plan = run.plan!;

  const commanderBinding = run.roleBindings.executor_lead;
  const workerBinding = run.roleBindings.backend_builder;
  const commanderSpec = db.resolveModelSpec(commanderBinding.modelSpecId);
  const workerSpec = db.resolveModelSpec(workerBinding.modelSpecId);

  params.emitLog(
    'executor_lead',
    'phase',
    `方案 A 主从指挥启动 (${round.title})`,
    `[${commanderSpec.displayName}] (Tech Lead 指挥官) 将拆解任务并调度 [${workerSpec.displayName}] 完成全部代码实现。`,
  );

  const localHistory: Array<{
    step: number;
    neonDirective: string;
    solSummary: string;
    approvedByCommander: boolean;
  }> = [];

  const deepseekToolHistory = roundRecord.autoChoreSummary ? [roundRecord.autoChoreSummary] : [];
  let workerSessionId: string | undefined;
  const delegate = params.invokeDeepseekTool;
  const invokeDeepseekTool: DeepseekToolDelegateFn | undefined = delegate && (async (args) => {
    const summary = await delegate(args);
    deepseekToolHistory.push(summary);
    return summary;
  });

  for (let step = 1; step <= MAX_COMMANDER_STEPS; step++) {
    const { changedFiles } = await gitMgr.captureDiffAgainst(
      run.worktreePath,
      roundRecord.baseCommitSha,
    );

    const cmdPrompts = buildSchemeBCommanderPrompts({
      instruction: run.instruction,
      plan,
      round,
      dispatchHistory: localHistory,
      currentDiffFiles: changedFiles,
      reworkFindings,
      projectMemoryBlock: params.projectMemoryBlock,
      enableDeepseekTool: Boolean(invokeDeepseekTool),
      deepseekToolHistory,
    });

    const cmdRes = await invokeRoleAgent({
      db,
      agyBridgeScriptPath,
      slotId: 'executor_lead',
      binding: commanderBinding,
      purposeTag: 'scheme_b_neon_commander',
      cwd: run.worktreePath,
      systemPrompt: cmdPrompts.systemPrompt,
      userPrompt: cmdPrompts.userPrompt,
      writable: false,
      allowShellCommands: false,
      attachments: params.attachments,
      invokeDeepseekTool,
      enableAutoFailover: run.switches.enableAutoFailover !== false,
      onUsage: params.onUsage,
      onDeliveryFailure: params.onDeliveryFailure,
      onBeforeInvoke: params.onBeforeInvoke,
      onFailover: (fromDesc, toDesc, errMsg) =>
        params.onFailover?.('executor_lead', fromDesc, toDesc, errMsg),
      signal: params.signal,
      onThought: (t) =>
        params.emitLog('executor_lead', 'thought', `${commanderSpec.displayName} 指挥推演`, t),
      onToolCall: (n, d) =>
        params.emitLog('executor_lead', 'tool_call', `${commanderSpec.displayName} 审阅代码: ${n}`, d),
    });

    const decision = extractJsonObject<{
      action?: 'dispatch_to_worker' | 'trigger_deepseek_chore' | 'approve_round';
      deepseekChoreTasks?: string[];
      directive?: string;
      summary?: string;
    }>(cmdRes.finalText, {
      action: step === 1 ? 'dispatch_to_worker' : 'approve_round',
      directive: cmdRes.finalText,
      summary: '指挥官指令',
    });

    const choreTasks = Array.isArray(decision.deepseekChoreTasks)
      ? decision.deepseekChoreTasks.filter((task): task is string => typeof task === 'string' && Boolean(task.trim()))
      : [];
    const directive = typeof decision.directive === 'string' ? decision.directive.trim() : '';
    if (decision.action === 'trigger_deepseek_chore' && choreTasks.length === 0 && directive) {
      choreTasks.push(directive);
    }
    if (invokeDeepseekTool && choreTasks.length > 0) {
      await invokeDeepseekTool({ task: choreTasks.join('\n') });
    }
    if (decision.action === 'trigger_deepseek_chore' && invokeDeepseekTool) {
      continue;
    }

    if (decision.action === 'approve_round' && (localHistory.length > 0 || changedFiles.length > 0)) {
      params.emitLog(
        'executor_lead',
        'phase',
        `${commanderSpec.displayName} 指挥官签字准予提审`,
        decision.summary || '本轮施工全部达标，移交双盲交叉审核门禁。',
      );
      break;
    }

    const directiveText =
      directive ||
      `请完成本轮 (${round.title}) 全部前后端任务：${[...round.solBackendTasks, ...round.neonTasks].join('；')}`;

    params.emitLog(
      'executor_lead',
      'command',
      `${commanderSpec.displayName} 下达第 ${step} 道施工指令 → ${workerSpec.displayName}`,
      directiveText,
    );

    const workerPrompts = buildSchemeBWorkerPrompts({
      instruction: run.instruction,
      plan,
      round,
      neonDirective: directiveText,
      projectMemoryBlock: params.projectMemoryBlock,
      enableDeepseekTool: Boolean(invokeDeepseekTool),
      deepseekToolHistory,
    });

    const workerRes = await invokeRoleAgent({
      db,
      agyBridgeScriptPath,
      slotId: 'backend_builder',
      binding: workerBinding,
      purposeTag: 'scheme_b_worker',
      cwd: run.worktreePath,
      systemPrompt: workerPrompts.systemPrompt,
      userPrompt: workerPrompts.userPrompt,
      writable: true,
      allowShellCommands: true,
      resumeSessionId: workerSessionId,
      attachments: params.attachments,
      invokeDeepseekTool,
      enableAutoFailover: run.switches.enableAutoFailover !== false,
      onUsage: params.onUsage,
      onDeliveryFailure: params.onDeliveryFailure,
      onBeforeInvoke: params.onBeforeInvoke,
      onFailover: (fromDesc, toDesc, errMsg) =>
        params.onFailover?.('backend_builder', fromDesc, toDesc, errMsg),
      signal: params.signal,
      onThought: (t) =>
        params.emitLog('backend_builder', 'thought', `${workerSpec.displayName} 施工思考`, t),
      onToolCall: (n, d) =>
        params.emitLog('backend_builder', 'tool_call', `${workerSpec.displayName} 施工操作: ${n}`, d),
    });

    workerSessionId = workerRes.sessionId || workerSessionId;

    localHistory.push({
      step,
      neonDirective: directiveText,
      solSummary: workerRes.finalText,
      approvedByCommander: step === MAX_COMMANDER_STEPS,
    });
    roundRecord.commanderDispatches = [
      ...(roundRecord.commanderDispatches || []),
      localHistory[localHistory.length - 1],
    ];
  }
}
