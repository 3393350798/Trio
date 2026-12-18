import type { HubDatabase } from './db.ts';
import { invokeRoleAgent, type DeepseekToolFactory, type RoleUsageObserver } from './drivers/index.ts';
import type { GitWorktreeManager } from './gitWorktree.ts';
import {
  buildSchemeANeonGeneralPrompts,
  buildSchemeANeonIntegratePrompts,
  buildSchemeABackendPrompts,
} from './prompts.ts';
import type {
  ImageAttachment,
  ReviewFinding,
  RoleSlotId,
  RoundExecutionRecord,
  RoundSpec,
  TaskRun,
} from './types.ts';

export async function executeTopologyARound(params: {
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
  createOnDemandDeepseekTool?: DeepseekToolFactory;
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

  const neonBinding = run.roleBindings.executor_lead;
  const backendBinding = run.roleBindings.backend_builder;
  const neonSpec = db.resolveModelSpec(neonBinding.modelSpecId);
  const backendSpec = db.resolveModelSpec(backendBinding.modelSpecId);

  const currentHeadSha = await gitMgr.commitAll(
    run.worktreePath,
    `chore(round-${round.roundIndex}): pre-parallel baseline`,
  );

  // Create isolated Git worktree for Astra Backend Specialist
  const backendWt = await gitMgr.createChildWorktree(
    run.repoPath,
    run.id,
    `r${round.roundIndex}-backend`,
    currentHeadSha,
  );

  params.emitLog(
    'executor_lead',
    'phase',
    `方案 B 双核分治启动 (${round.title})`,
    `[${neonSpec.displayName}] 主执行工作区 ∥ [${backendSpec.displayName}] 独立后端沙箱 (${backendWt.branchName}) 并行施工中...`,
  );

  try {
    const backendScope = {
      cwd: backendWt.worktreePath,
      writable: true,
      allowShellCommands: true,
      allowedWritePrefixes: plan.scopeBoundaries.backendPaths,
    };
    const neonScope = {
      cwd: run.worktreePath,
      writable: true,
      allowShellCommands: true,
      blockedWritePrefixes: plan.scopeBoundaries.backendPaths,
    };
    const integrationScope = { cwd: run.worktreePath, writable: true, allowShellCommands: true };
    const backendTool = params.createOnDemandDeepseekTool?.(backendScope);
    const neonTool = params.createOnDemandDeepseekTool?.(neonScope);
    const integrationTool = params.createOnDemandDeepseekTool?.(integrationScope);

    const backendPrompts = buildSchemeABackendPrompts({
      instruction: run.instruction,
      plan,
      round,
      reworkFindings,
      projectMemoryBlock: params.projectMemoryBlock,
      enableDeepseekTool: Boolean(backendTool),
    });

    const neonGeneralPrompts = buildSchemeANeonGeneralPrompts({
      instruction: run.instruction,
      plan,
      round,
      reworkFindings,
      projectMemoryBlock: params.projectMemoryBlock,
      enableDeepseekTool: Boolean(neonTool),
    });

    const runBackendTrack = round.solBackendTasks.length > 0 || Boolean(reworkFindings?.length);
    const runNeonTrack = round.neonTasks.length > 0 || Boolean(reworkFindings?.length);

    const [backendTurn, neonTurn] = await Promise.allSettled([
      runBackendTrack
        ? invokeRoleAgent({
            db,
            agyBridgeScriptPath,
            slotId: 'backend_builder',
            binding: backendBinding,
            purposeTag: 'scheme_a_backend',
            ...backendScope,
            systemPrompt: backendPrompts.systemPrompt,
            userPrompt: backendPrompts.userPrompt,
            invokeDeepseekTool: backendTool,
            attachments: params.attachments,
            enableAutoFailover: run.switches.enableAutoFailover !== false,
            onUsage: params.onUsage,
            onDeliveryFailure: params.onDeliveryFailure,
            onBeforeInvoke: params.onBeforeInvoke,
            onFailover: (fromDesc, toDesc, errMsg) =>
              params.onFailover?.('backend_builder', fromDesc, toDesc, errMsg),
            signal: params.signal,
            onThought: (t) =>
              params.emitLog('backend_builder', 'thought', `${backendSpec.displayName} 后端思考`, t),
            onToolCall: (n, d) =>
              params.emitLog('backend_builder', 'tool_call', `${backendSpec.displayName} 工具: ${n}`, d),
          })
        : Promise.resolve({ finalText: '（本轮无独立后端子项，跳过）' }),
      runNeonTrack
        ? invokeRoleAgent({
            db,
            agyBridgeScriptPath,
            slotId: 'executor_lead',
            binding: neonBinding,
            purposeTag: 'scheme_a_neon_general',
            ...neonScope,
            systemPrompt: neonGeneralPrompts.systemPrompt,
            userPrompt: neonGeneralPrompts.userPrompt,
            invokeDeepseekTool: neonTool,
            attachments: params.attachments,
            enableAutoFailover: run.switches.enableAutoFailover !== false,
            onUsage: params.onUsage,
            onDeliveryFailure: params.onDeliveryFailure,
            onBeforeInvoke: params.onBeforeInvoke,
            onFailover: (fromDesc, toDesc, errMsg) =>
              params.onFailover?.('executor_lead', fromDesc, toDesc, errMsg),
            signal: params.signal,
            onThought: (t) =>
              params.emitLog('executor_lead', 'thought', `${neonSpec.displayName} 主执行思考`, t),
            onToolCall: (n, d) =>
              params.emitLog('executor_lead', 'tool_call', `${neonSpec.displayName} 工具: ${n}`, d),
          })
        : Promise.resolve({ finalText: '（本轮无非后端子项，跳过）' }),
    ]);
    if (backendTurn.status === 'rejected') throw backendTurn.reason;
    if (neonTurn.status === 'rejected') throw neonTurn.reason;
    const workerResult = backendTurn.value;
    const neonGeneralResult = neonTurn.value;

    // Commit Astra's isolated backend worktree and merge into Neon's integration worktree
    await gitMgr.commitAll(
      backendWt.worktreePath,
      `feat(round-${round.roundIndex}-backend): 交付后端模块`,
    );

    const mergeOutcome = await gitMgr.mergeBranchIntoWorktree(
      run.worktreePath,
      backendWt.branchName,
      `merge(round-${round.roundIndex}): 集成后端模块至主工作区`,
    );

    params.emitLog(
      'executor_lead',
      mergeOutcome.conflicted ? 'warning' : 'phase',
      mergeOutcome.conflicted
        ? '合流检测到代码冲突，交由 Neon 自动消解联调'
        : `${backendSpec.displayName} 后端分支已合入主工作区，由 ${neonSpec.displayName} 执行联调合流`,
      mergeOutcome.conflictSummary || workerResult.finalText.slice(0, 500),
    );

    // Neon Integration & Seam Alignment Pass (Skip redundant extra LLM call in dry_run_sim if already clean)
    let integrationSummary = '前后端模块无冲突无缝合流。';
    if (mergeOutcome.conflicted || neonBinding.channel !== 'dry_run_sim') {
      const integratePrompts = buildSchemeANeonIntegratePrompts({
        round,
        plan,
        solSummary: workerResult.finalText,
        mergeConflictInfo: mergeOutcome.conflictSummary,
        enableDeepseekTool: Boolean(integrationTool),
        projectMemoryBlock: params.projectMemoryBlock,
      });

      const intRes = await invokeRoleAgent({
        db,
        agyBridgeScriptPath,
        slotId: 'executor_lead',
        binding: neonBinding,
        purposeTag: 'scheme_a_neon_integrate',
        ...integrationScope,
        systemPrompt: integratePrompts.systemPrompt,
        userPrompt: integratePrompts.userPrompt,
        invokeDeepseekTool: integrationTool,
        attachments: params.attachments,
        enableAutoFailover: run.switches.enableAutoFailover !== false,
        onUsage: params.onUsage,
        onDeliveryFailure: params.onDeliveryFailure,
        onBeforeInvoke: params.onBeforeInvoke,
        onFailover: (fromDesc, toDesc, errMsg) =>
          params.onFailover?.('executor_lead', fromDesc, toDesc, errMsg),
        signal: params.signal,
        onThought: (t) =>
          params.emitLog('executor_lead', 'thought', `${neonSpec.displayName} 合流联调思考`, t),
        onToolCall: (n, d) =>
          params.emitLog('executor_lead', 'tool_call', `${neonSpec.displayName} 联调工具: ${n}`, d),
      });
      integrationSummary = intRes.finalText;
    }

    roundRecord.schemeASummaries = {
      solBackendSummary: workerResult.finalText,
      neonGeneralSummary: neonGeneralResult.finalText,
      neonIntegrationSummary: integrationSummary,
    };
  } finally {
    await gitMgr.removeChildWorktree(run.repoPath, backendWt.worktreePath, backendWt.branchName);
  }
}
