import { activeCodeReviewSlots, codeReviewLabel } from './stageConfig.ts';
import type { HubDatabase } from './db.ts';
import { invokeRoleAgent, type RoleUsageObserver } from './drivers/index.ts';
import type { GitWorktreeManager } from './gitWorktree.ts';
import { extractJsonObject } from './jsonExtract.ts';
import {
  buildAstraAlgoAuditPrompts,
  buildCarbonArchReviewPrompts,
  buildClaudeEngAuditPrompts,
  buildCrossRebuttalPrompt,
} from './prompts.ts';
import type {
  DualCrossReviewResult,
  FindingSeverity,
  ReviewFinding,
  RoleSlotId,
  RoundSpec,
  SingleReviewerReport,
  TaskRun,
} from './types.ts';

const SKIPPED_SUMMARY = '（本会话已按配置跳过该评审环节）';

interface RawReviewPayload {
  approved?: boolean;
  summary?: string;
  complexityAndBoundsAnalysis?: string;
  findings?: Array<{
    severity?: FindingSeverity;
    category?: ReviewFinding['category'];
    file?: string;
    lineHint?: string;
    title?: string;
    detail?: string;
    suggestedFix?: string;
  }>;
}

export async function runCleanRoomDualCrossReview(params: {
  run: TaskRun;
  round: RoundSpec;
  attempt: number;
  baseSha: string;
  verificationOutput: string;
  projectMemoryBlock?: string;
  enableArchReview?: boolean;
  enableAlgoReview?: boolean;
  enableClaudeReview?: boolean;
  db: HubDatabase;
  gitMgr: GitWorktreeManager;
  agyBridgeScriptPath: string;
  onUsage?: RoleUsageObserver;
  onDeliveryFailure?: import('./deliveryFailure.ts').FailureHandler;
  onBeforeInvoke?: (slotId: RoleSlotId) => void;
  onFailover?: (slotId: RoleSlotId, fromDesc: string, toDesc: string, errMsg: string) => void;
  signal?: AbortSignal;
  emitLog: (
    slotId: RoleSlotId,
    kind: 'phase' | 'thought' | 'tool_call' | 'delta' | 'audit' | 'warning',
    title: string,
    content: string,
  ) => void;
}): Promise<DualCrossReviewResult> {
  const { run, round, attempt, baseSha, verificationOutput, db, gitMgr, agyBridgeScriptPath } =
    params;
  const slots = activeCodeReviewSlots({
    enableArchReview: params.enableArchReview ?? true,
    enableAlgoReview: params.enableAlgoReview ?? true,
    enableClaudeReview: params.enableClaudeReview ?? true,
  });
  const reviewModeLabel = slots.length === 3
    ? '三方盲审 (Claude × Gemini × GPT)'
    : codeReviewLabel(slots);
  const { diffPatch, changedFiles } = await gitMgr.captureDiffAgainst(run.worktreePath, baseSha);
  const effectiveDiff = diffPatch.trim() || '(警告：本轮未检测到代码文件变更。)';
  const promptInputs = {
    instruction: run.instruction,
    plan: run.plan!,
    round,
    diffPatch: effectiveDiff,
    fileSnapshots: gitMgr.readChangedFileSnapshots(run.worktreePath, changedFiles),
    verificationOutput,
    projectMemoryBlock: params.projectMemoryBlock,
  };
  const reviewers = {
    reviewer_arch: { reviewer: 'carbon_arch', tag: 'carbon', category: 'architecture',
      label: '架构', prompts: buildCarbonArchReviewPrompts },
    auditor_algo_core: { reviewer: 'astra_algo', tag: 'astra', category: 'edge_case',
      label: '核心与算法', prompts: buildAstraAlgoAuditPrompts },
    reviewer_claude: { reviewer: 'claude_eng', tag: 'claude', category: 'correctness',
      label: '工程与安全', prompts: buildClaudeEngAuditPrompts },
  } as const;
  const blockingSeverities = new Set<FindingSeverity>(run.switches.strictMajorBlock
    ? ['blocker', 'major'] : ['blocker']);
  const leadSlot = slots.includes('auditor_algo_core') ? 'auditor_algo_core' : slots[0] ?? 'reviewer_arch';
  const invokeReviewer = (
    slotId: SingleReviewerReport['reviewerRole'],
    purposeTag: string,
    prompts: { systemPrompt: string; userPrompt: string },
  ) => invokeRoleAgent({
    db,
    agyBridgeScriptPath,
    slotId,
    binding: run.roleBindings[slotId],
    purposeTag,
    cwd: run.worktreePath,
    ...prompts,
    writable: false,
    allowShellCommands: false,
    allowMcpTools: false,
    ephemeralCleanRoom: true,
    enableAutoFailover: run.switches.enableAutoFailover !== false,
    onUsage: params.onUsage,
    onDeliveryFailure: params.onDeliveryFailure,
    onBeforeInvoke: params.onBeforeInvoke,
    onFailover: (fromDesc, toDesc, error) => params.onFailover?.(slotId, fromDesc, toDesc, error),
    signal: params.signal,
    onThought: (thought) => params.emitLog(slotId, 'thought', '净室审阅思考', thought),
    onToolCall: (name, detail) => params.emitLog(slotId, 'tool_call', '只读探查: ' + name, detail),
  });

  const review = async (slotId: SingleReviewerReport['reviewerRole']): Promise<SingleReviewerReport> => {
    const reviewer = reviewers[slotId];
    const { tag, label } = reviewer;
    const binding = run.roleBindings[slotId];
    const modelDisplayName = db.resolveModelSpec(binding.modelSpecId).displayName;
    const report = { reviewerRole: slotId, modelDisplayName, channelUsed: binding.channel };
    if (!slots.includes(slotId)) {
      return { ...report, approved: true, skipped: true, summary: SKIPPED_SUMMARY, findings: [] };
    }

    const result = await invokeReviewer(slotId, 'cross_review_' + tag, reviewer.prompts(promptInputs));
    const parsed = extractJsonObject<RawReviewPayload | null>(result.finalText, null);
    const valid = typeof parsed?.approved === 'boolean' && Array.isArray(parsed.findings)
      && parsed.findings.every((finding) => finding && typeof finding === 'object');
    const findings: ReviewFinding[] = valid
      ? parsed.findings!.map((finding, index) => ({
          id: `${tag}-${attempt}-${index + 1}`,
          reviewer: reviewer.reviewer,
          severity: normalizeSeverity(finding.severity),
          category: finding.category ?? reviewer.category,
          file: finding.file || '(global)',
          lineHint: finding.lineHint,
          title: finding.title || label + '审计问题',
          detail: finding.detail || '',
          suggestedFix: finding.suggestedFix || '',
        }))
      : [];
    const summary = parsed?.summary || label + '审计未返回有效结论。';
    if (!valid || (parsed.approved === false && findings.length === 0)) {
      findings.push({
        id: `${tag}-${attempt}-verdict`,
        reviewer: reviewer.reviewer,
        severity: 'blocker',
        category: 'correctness',
        file: '(review)',
        title: label + '审计缺少可执行的放行结论',
        detail: summary,
        suggestedFix: '重新获取结构化审核结论及完整发现项。',
      });
    }
    if (changedFiles.length === 0 && slotId === leadSlot) {
      findings.push({
        id: `${tag}-${attempt}-empty`,
        reviewer: reviewer.reviewer,
        severity: 'blocker',
        category: 'correctness',
        file: '(workspace)',
        title: '本轮未产生任何代码文件变更',
        detail: 'Git Diff 为空，执行层未将代码实际写入工作区文件。',
        suggestedFix: '将实现落地至工作区并重新送审。',
      });
    }
    return {
      ...report, summary, findings,
      approved: !findings.some((finding) => blockingSeverities.has(finding.severity)),
      complexityAndBoundsAnalysis: parsed?.complexityAndBoundsAnalysis,
      rawText: result.finalText,
    };
  };

  params.emitLog(leadSlot, 'phase', `第 ${attempt} 轮净室${reviewModeLabel}启动`,
    `${slots.map((slot) => db.resolveModelSpec(run.roleBindings[slot].modelSpecId).displayName).join(' × ')} · ${changedFiles.length} 个变更文件`);
  const carbonPromise = review('reviewer_arch');
  const astraPromise = review('auditor_algo_core');
  const claudePromise = review('reviewer_claude');
  const turns = await Promise.allSettled([carbonPromise, astraPromise, claudePromise]);
  params.signal?.throwIfAborted();
  const [carbonReport, astraReport, claudeReport] = turns.map((turn) => {
    if (turn.status === 'rejected') throw turn.reason;
    return turn.value;
  });
  const findings = [...astraReport.findings, ...carbonReport.findings, ...claudeReport.findings];
  const byFile = new Map<string, ReviewFinding['reviewer']>();
  const overlappingFiles = findings.some((finding) => {
    if (finding.file.startsWith('(')) return false;
    const file = finding.file.replaceAll('\\', '/').replace(/^\.\//, '');
    const previous = byFile.get(file);
    byFile.set(file, finding.reviewer);
    return previous !== undefined && previous !== finding.reviewer;
  });
  let consolidated = findings;
  let conflictResolutionNote: string | undefined;
  if (overlappingFiles && run.switches.enableCrossRebuttal && run.roleBindings[leadSlot].channel !== 'dry_run_sim') {
    params.emitLog(leadSlot, 'audit', '触发交叉复核对齐 (Cross-Rebuttal)',
      '至少两位审核员对同一文件提出发现项，正在对齐整改建议。');
    const result = await invokeReviewer(leadSlot, 'cross_rebuttal', buildCrossRebuttalPrompt(findings));
    const parsed = extractJsonObject<{
      conflictResolutionNote?: string;
      consolidatedFindings?: ReviewFinding[];
    }>(result.finalText, {});
    conflictResolutionNote = parsed.conflictResolutionNote;
    if (Array.isArray(parsed.consolidatedFindings)) {
      const updates = new Map(parsed.consolidatedFindings.filter((finding) => finding?.id)
        .map((finding) => [finding.id, finding]));
      consolidated = findings.map((finding) => ({
        ...finding,
        suggestedFix: updates.get(finding.id)?.suggestedFix || finding.suggestedFix,
      }));
    }
  } else if (overlappingFiles && run.switches.enableCrossRebuttal) {
    conflictResolutionNote = '多位审核员命中同一模块，发现项已汇总至整改清单。';
  }
  const blockingCount = consolidated.filter((finding) => blockingSeverities.has(finding.severity)).length;
  const gatePassed = blockingCount === 0;
  params.emitLog(
    leadSlot, gatePassed ? 'audit' : 'warning',
    gatePassed ? `第 ${attempt} 轮${reviewModeLabel}通过 (PASS)`
      : `第 ${attempt} 轮${reviewModeLabel}拦截 (${blockingCount} 项阻断问题打回返工)`,
    [carbonReport, astraReport, claudeReport].filter((report) => !report.skipped)
      .map((report) => `[${report.modelDisplayName}]: ${report.summary}`).join('\n'),
  );

  return {
    attempt,
    timestamp: new Date().toISOString(),
    diffPatch: effectiveDiff,
    changedFiles,
    verificationOutput,
    carbonReport,
    astraReport,
    claudeReport,
    conflictResolutionNote,
    consolidatedActionItems: consolidated,
    gatePassed,
    blockingCount,
  };
}

function normalizeSeverity(sev?: string): FindingSeverity {
  const s = (sev || 'minor').toLowerCase();
  if (s === 'blocker' || s === 'critical' || s === 'high') return 'blocker';
  if (s === 'major' || s === 'medium') return 'major';
  if (s === 'nit' || s === 'style') return 'nit';
  return 'minor';
}
