import type { DeepseekToolDelegateFn } from './sandboxTools.ts';
import type { HubDatabase } from '../db.ts';
import type { DriverUsageMetrics, ImageAttachment, RoleBinding, RoleSlotId } from '../types.ts';
import { runAntigravityBridgeDriver } from './agyBridgeDriver.ts';
import { runApiHarnessDriver } from './apiHarnessDriver.ts';
import {
  runCodexCliDriver,
  type DriverInvokeContext,
  type DriverInvokeResult,
} from './codexCliDriver.ts';
import { runClaudeCliDriver } from './claudeCliDriver.ts';
import { runDryRunSimDriver } from './dryRunSimDriver.ts';
import { runDshCliDriver } from './dshCliDriver.ts';

export type RoleUsageObserver = (usage: DriverUsageMetrics, agent: string, stage: string, startedAtMs: number) => void;

export type DeepseekToolFactory = (
  scope: Pick<RoleTurnOptions, 'cwd' | 'writable' | 'allowShellCommands' | 'allowedWritePrefixes' | 'blockedWritePrefixes'>,
) => DeepseekToolDelegateFn;

export interface RoleTurnOptions {
  invokeDeepseekTool?: DeepseekToolDelegateFn;
  workflowToolDelegates?: Record<string, DeepseekToolDelegateFn>;
  workflowToolDescriptions?: Record<string, string>;
  db: HubDatabase;
  agyBridgeScriptPath: string;
  slotId: RoleSlotId;
  binding: RoleBinding;
  purposeTag: string;
  cwd: string;
  systemPrompt: string;
  userPrompt: string;
  writable: boolean;
  allowShellCommands: boolean;
  allowedWritePrefixes?: string[];
  blockedWritePrefixes?: string[];
  ephemeralCleanRoom?: boolean;
  allowMcpTools?: boolean;
  resumeSessionId?: string;
  attachments?: ImageAttachment[];
  extraEnv?: Record<string, string>;
  enableAutoFailover?: boolean;
  onUsage?: RoleUsageObserver;
  onBeforeInvoke?: (slotId: RoleSlotId) => void;
  onFailover?: (fromDesc: string, toDesc: string, errMsg: string) => void;
  signal?: AbortSignal;
  onThought?: (text: string) => void;
  onToolCall?: (name: string, detail: string) => void;
  onDelta?: (text: string) => void;
}

const FAILOVER_ERROR_PATTERNS = [
  /\b429\b/i,
  /quota/i,
  /rate[\s_-]?limit/i,
  /exhausted/i,
  /overloaded/i,
  /\b503\b/i,
  /timeout|timed?\s*out/i,
  /未在系统\s*PATH\s*中检测到/i,
  /未找到 DeepSeek CLI/,
];

function isFailoverEligibleError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return FAILOVER_ERROR_PATTERNS.some((re) => re.test(msg));
}

async function dispatchSingleBinding(
  opts: RoleTurnOptions,
  binding: RoleBinding,
  effectiveUserPrompt: string,
  isPrimaryAttempt: boolean,
): Promise<DriverInvokeResult> {
  if (isPrimaryAttempt && effectiveUserPrompt.includes('[SIM_PRIMARY_429]')) {
    throw new Error('HTTP 429 Rate limit / quota exhausted');
  }

  const spec = opts.db.resolveModelSpec(binding.modelSpecId);
  if (binding.modelSpecId.startsWith('local:') && spec.vendor !== 'local' && binding.channel !== 'dry_run_sim') {
    throw new Error('本机模型未绑定或已移除，请在节点中重新选择本地模型。');
  }
  const cfg = opts.db.getConfig();

  const resolvedCliModel =
    binding.customModelOverride?.trim() ||
    resolveCliModelWithThinking(spec.cliModelId, binding.thinkingLevel, spec.vendor);
  const resolvedApiModel = binding.customModelOverride?.trim() || spec.apiModelId;

  const baseCtx: DriverInvokeContext = {
    cwd: opts.cwd,
    modelId: binding.channel === 'api_harness' ? resolvedApiModel : resolvedCliModel,
    thinkingLevel: binding.thinkingLevel,
    systemPrompt: opts.systemPrompt,
    userPrompt: effectiveUserPrompt,
    writable: opts.writable,
    invokeDeepseekTool: opts.slotId === 'auto_chore' ? undefined : opts.invokeDeepseekTool,
    workflowToolDelegates: opts.workflowToolDelegates,
    workflowToolDescriptions: opts.workflowToolDescriptions,
    allowShellCommands: opts.allowShellCommands,
    allowedWritePrefixes: opts.allowedWritePrefixes,
    blockedWritePrefixes: opts.blockedWritePrefixes,
    ephemeralCleanRoom: opts.ephemeralCleanRoom,
    resumeSessionId: opts.resumeSessionId,
    attachments: opts.attachments,
    credentials: cfg.credentials,
    notificationSettings: cfg.notificationSettings,
    mcpServers: opts.allowMcpTools === false ? [] : cfg.mcpServers,
    customBaseUrl: spec.customBaseUrl,
    customApiKey: spec.customApiKey,
    extraEnv: opts.extraEnv,
    signal: opts.signal,
    onThought: opts.onThought,
    onToolCall: opts.onToolCall,
    onDelta: opts.onDelta,
  };

  if (binding.channel === 'dry_run_sim') {
    return runDryRunSimDriver(opts.slotId, opts.purposeTag, baseCtx);
  }

  if (spec.vendor === 'local') {
    if (spec.localTools === false && opts.writable) throw new Error('本地模型已禁用工具，写入节点需要支持工具调用的模型。');
    return runApiHarnessDriver({ ...baseCtx, modelId: resolvedApiModel, localTools: spec.localTools }, 'openai_compatible', 'local');
  }

  if (binding.channel === 'api_harness') {
    return runApiHarnessDriver(baseCtx, spec.preferredApiProtocol, spec.vendor);
  }

  // Channel: cli_sdk
  if (spec.preferredCliDriver === 'codex_cli') {
    return runCodexCliDriver(baseCtx);
  }

  if (spec.preferredCliDriver === 'claude_cli') {
    const cliModel = binding.customModelOverride?.trim()
      || (spec.vendor === 'anthropic' ? resolvedCliModel.replace(/-(?:low|medium|high|xhigh)$/, '') : resolvedCliModel);
    const result = await runClaudeCliDriver({ ...baseCtx, modelId: cliModel });
    return result ?? runAntigravityBridgeDriver(baseCtx, opts.agyBridgeScriptPath, false);
  }

  if (spec.preferredCliDriver === 'dsh_cli') {
    return runDshCliDriver(baseCtx);
  }

  return runAntigravityBridgeDriver(
    baseCtx,
    opts.agyBridgeScriptPath,
    spec.preferredCliDriver === 'custom_cli',
  );
}

export async function invokeRoleAgent(opts: RoleTurnOptions): Promise<DriverInvokeResult> {
  opts.signal?.throwIfAborted();
  opts.onBeforeInvoke?.(opts.slotId);
  const invoke = async (binding: RoleBinding, prompt: string, isPrimary: boolean) => {
    opts.signal?.throwIfAborted();
    const startedAtMs = Date.now();
    const result = await dispatchSingleBinding(opts, binding, prompt, isPrimary);
    opts.signal?.throwIfAborted();
    if (result.usage && opts.onUsage) {
      const agent = opts.db.resolveModelSpec(binding.modelSpecId).displayName;
      opts.onUsage(result.usage, agent, opts.purposeTag, startedAtMs);
    }
    return result;
  };

  try {
    return await invoke(opts.binding, opts.userPrompt, true);
  } catch (err: unknown) {
    if (opts.signal?.aborted) {
      throw err;
    }

    const hasFallback = Boolean(
      opts.binding.fallbackModelSpecId?.trim() || opts.binding.fallbackChannel,
    );
    if (opts.binding.modelSpecId.startsWith('local:') || opts.db.resolveModelSpec(opts.binding.modelSpecId).vendor === 'local'
      || opts.enableAutoFailover === false || !hasFallback || !isFailoverEligibleError(err)) {
      throw err;
    }

    const fallbackBinding: RoleBinding = {
      ...opts.binding,
      modelSpecId: opts.binding.fallbackModelSpecId?.trim() || opts.binding.modelSpecId,
      channel: opts.binding.fallbackChannel || opts.binding.channel,
      customModelOverride: opts.binding.fallbackModelSpecId?.trim()
        ? undefined
        : opts.binding.customModelOverride,
      fallbackModelSpecId: undefined,
      fallbackChannel: undefined,
    };

    const primarySpec = opts.db.resolveModelSpec(opts.binding.modelSpecId);
    const fallbackSpec = opts.db.resolveModelSpec(fallbackBinding.modelSpecId);
    const fromDesc = `${primarySpec.displayName} (${opts.binding.channel})`;
    const toDesc = `${fallbackSpec.displayName} (${fallbackBinding.channel})`;
    const errMsg = err instanceof Error ? err.message : String(err);

    opts.onFailover?.(fromDesc, toDesc, errMsg);

    const sanitizedPrompt = opts.userPrompt.replace(/\[SIM_PRIMARY_429\]/g, '').trim();
    return invoke(fallbackBinding, sanitizedPrompt, false);
  }
}

export function resolveCliModelWithThinking(
  baseCliId: string,
  thinking: string,
  vendor: string,
): string {
  // For Antigravity periodic-table models (e.g. gemini-4-carbon-high -> gemini-4-carbon-<tier>)
  if (vendor === 'google' && /-(low|medium|high|xhigh)$/.test(baseCliId)) {
    const stem = baseCliId.replace(/-(low|medium|high|xhigh)$/, '');
    const t = (thinking || '').trim().toLowerCase();
    let mapped = 'high';
    if (t === 'none' || t === 'minimal' || t === 'low') {
      mapped = 'low';
    } else if (t === 'medium') {
      mapped = 'medium';
    } else if (t === 'high') {
      mapped = 'high';
    } else if (t === 'xhigh' || t === 'max' || t === 'ultra') {
      mapped = stem.includes('carbon') ? 'high' : 'xhigh';
    }
    return `${stem}-${mapped}`;
  }
  return baseCliId;
}
