import type { HubDatabase } from './db.ts';
import { invokeRoleAgent, type DeepseekToolFactory, type RoleUsageObserver } from './drivers/index.ts';
import type { GitWorktreeManager } from './gitWorktree.ts';
import {
  buildSchemeANeonGeneralPrompts,
  buildSchemeANeonIntegratePrompts,
  buildSchemeASolBackendPrompts,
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
  const solBinding = run.roleBindings.backend_builder;
  const neonSpec = db.resolveModelSpec(neonBinding.modelSpecId);
  const solSpec = db.resolveModelSpec(solBinding.modelSpecId);

  const currentHeadSha = await gitMgr.commitAll(
    run.worktreePath,
    `chore(round-${round.roundIndex}): pre-parallel baseline`,
  );

  // Create isolated Git worktree for Sol Backend Specialist
  const solWt = await gitMgr.createChildWorktree(
    run.repoPath,
    run.id,
    `r${round.roundIndex}-sol`,
    currentHeadSha,
  );

  params.emitLog(
    'executor_lead',
    'phase',
    `方案 B 双核分治启动 (${round.title})`,
    `[${neonSpec.displayName}] 主执行工作区 ∥ [${solSpec.displayName}] 独立后端沙箱 (${solWt.branchName}) 并行施工中...`,
  );

  try {
    const solScope = {
      cwd: solWt.worktreePath,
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
    const solTool = params.createOnDemandDeepseekTool?.(solScope);
    const neonTool = params.createOnDemandDeepseekTool?.(neonScope);
    const integrationTool = params.createOnDemandDeepseekTool?.(integrationScope);

    const solPrompts = buildSchemeASolBackendPrompts({
      instruction: run.instruction,
      plan,
      round,
      reworkFindings,
      projectMemoryBlock: params.projectMemoryBlock,
      enableDeepseekTool: Boolean(solTool),
    });

    const neonGeneralPrompts = buildSchemeANeonGeneralPrompts({
      instruction: run.instruction,
      plan,
      round,
      reworkFindings,
      projectMemoryBlock: params.projectMemoryBlock,
      enableDeepseekTool: Boolean(neonTool),
    });

    const runSolTrack = round.solBackendTasks.length > 0 || Boolean(reworkFindings?.length);
    const runNeonTrack = round.neonTasks.length > 0 || Boolean(reworkFindings?.length);

    const [solTurn, neonTurn] = await Promise.allSettled([
      runSolTrack
        ? invokeRoleAgent({
            db,
            agyBridgeScriptPath,
            slotId: 'backend_builder',
            binding: solBinding,
            purposeTag: 'scheme_a_sol_backend',
            ...solScope,
            systemPrompt: solPrompts.systemPrompt,
            userPrompt: solPrompts.userPrompt,
            invokeDeepseekTool: solTool,
            attachments: params.attachments,
            enableAutoFailover: run.switches.enableAutoFailover !== false,
            onUsage: params.onUsage,
            onDeliveryFailure: params.onDeliveryFailure,
            onBeforeInvoke: params.onBeforeInvoke,
            onFailover: (fromDesc, toDesc, errMsg) =>
              params.onFailover?.('backend_builder', fromDesc, toDesc, errMsg),
            signal: params.signal,
            onThought: (t) =>
              params.emitLog('backend_builder', 'thought', `${solSpec.displayName} 后端思考`, t),
            onToolCall: (n, d) =>
              params.emitLog('backend_builder', 'tool_call', `${solSpec.displayName} 工具: ${n}`, d),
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
    if (solTurn.status === 'rejected') throw solTurn.reason;
    if (neonTurn.status === 'rejected') throw neonTurn.reason;
    const solResult = solTurn.value;
    const neonGeneralResult = neonTurn.value;

    // Commit Sol's isolated backend worktree and merge into Neon's integration worktree
    await gitMgr.commitAll(
      solWt.worktreePath,
      `feat(round-${round.roundIndex}-backend): Sol backend module delivery`,
    );

    const mergeOutcome = await gitMgr.mergeBranchIntoWorktree(
      run.worktreePath,
      solWt.branchName,
      `merge(round-${round.roundIndex}): integrate Sol backend module into main worktree`,
    );

    params.emitLog(
      'executor_lead',
      mergeOutcome.conflicted ? 'warning' : 'phase',
      mergeOutcome.conflicted
        ? '合流检测到代码冲突，交由 Neon 自动消解联调'
        : `Sol 后端分支已合入主工作区，由 ${neonSpec.displayName} 执行联调合流`,
      mergeOutcome.conflictSummary || solResult.finalText.slice(0, 500),
    );

    // Neon Integration & Seam Alignment Pass (Skip redundant extra LLM call in dry_run_sim if already clean)
    let integrationSummary = '前后端模块无冲突无缝合流。';
    if (mergeOutcome.conflicted || neonBinding.channel !== 'dry_run_sim') {
      const integratePrompts = buildSchemeANeonIntegratePrompts({
        round,
        plan,
        solSummary: solResult.finalText,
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
      solBackendSummary: solResult.finalText,
      neonGeneralSummary: neonGeneralResult.finalText,
      neonIntegrationSummary: integrationSummary,
    };
  } finally {
    await gitMgr.removeChildWorktree(run.repoPath, solWt.worktreePath, solWt.branchName);
  }
}
