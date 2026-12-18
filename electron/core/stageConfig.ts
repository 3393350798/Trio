import type { AutomationSwitches, ExecutionStyle, SessionStageConfig, StagePresetId } from './types.ts';

export type NamedStagePresetId = Exclude<StagePresetId, 'custom'>;

export interface StagePresetDefinition {
  id: NamedStagePresetId;
  name: string;
  shortTag: string;
  description: string;
  config: SessionStageConfig;
}

export const STAGE_PRESETS: Record<NamedStagePresetId, StagePresetDefinition> = {
  full_rigor: {
    id: 'full_rigor',
    name: '全流程严审',
    shortTag: '全流程',
    description: 'Carbon 规划 + Gemini×GPT×Claude 三方方案共审 → Neon 指挥 Astra 执行（可随时触发 DeepSeek 工具） → Gemini×GPT×Claude 三盲会审 → Astra 终局审计',
    config: {
      presetId: 'full_rigor',
      enablePlanning: true,
      enablePlanAudit: true,
      enableAutoChore: false,
      enableMainExecution: true,
      executionStyle: 'collaborative',
      enableArchReview: true,
      enableAlgoReview: true,
      enableClaudeReview: true,
      enableFinalAudit: true,
    },
  },
  standard_dev: {
    id: 'standard_dev',
    name: '标准研发',
    shortTag: '标准',
    description: 'Carbon 规划 → Neon/Astra 协同编码 → Gemini×GPT×Claude 三盲会审',
    config: {
      presetId: 'standard_dev',
      enablePlanning: true,
      enablePlanAudit: false,
      enableAutoChore: false,
      enableMainExecution: true,
      executionStyle: 'collaborative',
      enableArchReview: true,
      enableAlgoReview: true,
      enableClaudeReview: true,
      enableFinalAudit: false,
    },
  },
  fast_single: {
    id: 'fast_single',
    name: '轻量快跑',
    shortTag: '轻量',
    description: '跳过规划，仅 Neon 直出编码 → Astra 核心算法单盲审',
    config: {
      presetId: 'fast_single',
      enablePlanning: false,
      enablePlanAudit: false,
      enableAutoChore: false,
      enableMainExecution: true,
      executionStyle: 'lead_only',
      enableArchReview: false,
      enableAlgoReview: true,
      enableClaudeReview: false,
      enableFinalAudit: false,
    },
  },
  express_direct: {
    id: 'express_direct',
    name: '极速直出',
    shortTag: '极速',
    description: '仅 1 步 Neon 直出代码，跳过规划、会审与终局审计，极致省流',
    config: {
      presetId: 'express_direct',
      enablePlanning: false,
      enablePlanAudit: false,
      enableAutoChore: false,
      enableMainExecution: true,
      executionStyle: 'lead_only',
      enableArchReview: false,
      enableAlgoReview: false,
      enableClaudeReview: false,
      enableFinalAudit: false,
    },
  },
};

export const STAGE_PRESET_LIST: StagePresetDefinition[] = [
  STAGE_PRESETS.full_rigor,
  STAGE_PRESETS.standard_dev,
  STAGE_PRESETS.fast_single,
  STAGE_PRESETS.express_direct,
];

export const DEFAULT_STAGE_CONFIG: SessionStageConfig = {
  ...STAGE_PRESETS.full_rigor.config,
};

type CodeReviewSlot = 'reviewer_arch' | 'auditor_algo_core' | 'reviewer_claude';

export function activeCodeReviewSlots(cfg: Pick<SessionStageConfig, 'enableArchReview' | 'enableAlgoReview' | 'enableClaudeReview'>): CodeReviewSlot[] {
  const slots: CodeReviewSlot[] = [];
  if (cfg.enableArchReview) slots.push('reviewer_arch');
  if (cfg.enableAlgoReview) slots.push('auditor_algo_core');
  if (cfg.enableClaudeReview) slots.push('reviewer_claude');
  return slots;
}

const CODE_REVIEW_NAMES: Record<CodeReviewSlot, string> = {
  reviewer_arch: 'Carbon 架构盲审',
  auditor_algo_core: 'Astra 核心算法盲审',
  reviewer_claude: 'Claude 工程与安全盲审',
};

export function codeReviewLabel(slots: CodeReviewSlot[]): string {
  if (slots.length === 3) return '三方盲审';
  if (slots.length === 2) return '双盲会审';
  return slots[0] ? CODE_REVIEW_NAMES[slots[0]] : '交叉审计';
}

export function countEnabledStages(cfg: SessionStageConfig): number {
  let count = 0;
  if (cfg.enablePlanning) count += 1;
  if (cfg.enablePlanning && cfg.enablePlanAudit) count += 1;
  if (cfg.enableMainExecution) count += 1;
  if (cfg.enableArchReview) count += 1;
  if (cfg.enableAlgoReview) count += 1;
  if (cfg.enableClaudeReview) count += 1;
  if (cfg.enableFinalAudit) count += 1;
  return count;
}

export function inferStagePresetId(
  cfg: Omit<SessionStageConfig, 'presetId'>,
): StagePresetId {
  for (const preset of STAGE_PRESET_LIST) {
    const p = preset.config;
    const styleMatch = !p.enableMainExecution || p.executionStyle === cfg.executionStyle;
    if (
      p.enablePlanning === cfg.enablePlanning &&
      p.enablePlanAudit === (cfg.enablePlanning && Boolean(cfg.enablePlanAudit)) &&
      p.enableMainExecution === cfg.enableMainExecution &&
      styleMatch &&
      p.enableArchReview === cfg.enableArchReview &&
      p.enableAlgoReview === cfg.enableAlgoReview &&
      p.enableClaudeReview === cfg.enableClaudeReview &&
      p.enableFinalAudit === cfg.enableFinalAudit
    ) {
      return preset.id;
    }
  }
  return 'custom';
}

function isValidExecutionStyle(val: unknown): val is ExecutionStyle {
  return val === 'collaborative' || val === 'lead_only' || val === 'builder_only';
}

export function normalizeStageConfig(
  raw?: Partial<SessionStageConfig> | null,
  _switches?: Partial<AutomationSwitches> | null,
): SessionStageConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_STAGE_CONFIG };
  }
  if (raw.presetId === 'full_rigor' && typeof raw.enablePlanAudit !== 'boolean') {
    return {
      ...STAGE_PRESETS.full_rigor.config,
      enableClaudeReview: typeof raw.enableClaudeReview === 'boolean' ? raw.enableClaudeReview : true,
    };
  }
  if ((raw as { presetId?: string }).presetId === 'deepseek_quick') {
    return { ...STAGE_PRESETS.express_direct.config };
  }

  const presetBase =
    raw.presetId && raw.presetId !== 'custom' && Object.hasOwn(STAGE_PRESETS, raw.presetId)
      ? STAGE_PRESETS[raw.presetId as NamedStagePresetId].config
      : DEFAULT_STAGE_CONFIG;

  const normalized: Omit<SessionStageConfig, 'presetId'> = {
    enablePlanning:
      typeof raw.enablePlanning === 'boolean' ? raw.enablePlanning : presetBase.enablePlanning,
    enablePlanAudit:
      typeof raw.enablePlanAudit === 'boolean' ? raw.enablePlanAudit : presetBase.enablePlanAudit,
    enableAutoChore: false,
    enableMainExecution:
      typeof raw.enableMainExecution === 'boolean'
        ? raw.enableMainExecution
        : presetBase.enableMainExecution,
    executionStyle: isValidExecutionStyle(raw.executionStyle)
      ? raw.executionStyle
      : presetBase.executionStyle,
    enableArchReview:
      typeof raw.enableArchReview === 'boolean'
        ? raw.enableArchReview
        : presetBase.enableArchReview,
    enableAlgoReview:
      typeof raw.enableAlgoReview === 'boolean'
        ? raw.enableAlgoReview
        : presetBase.enableAlgoReview,
    enableClaudeReview: typeof raw.enableClaudeReview === 'boolean'
      ? raw.enableClaudeReview
      : (raw.presetId === 'full_rigor' || raw.presetId === 'standard_dev' ||
        (!raw.presetId && raw.enableArchReview !== false && raw.enableAlgoReview !== false)) ||
        presetBase.enableClaudeReview,
    enableFinalAudit:
      typeof raw.enableFinalAudit === 'boolean'
        ? raw.enableFinalAudit
        : presetBase.enableFinalAudit,
  };

  if (!normalized.enablePlanning) normalized.enablePlanAudit = false;

  if (
    !normalized.enablePlanning &&
    !normalized.enableMainExecution &&
    !normalized.enableArchReview &&
    !normalized.enableAlgoReview &&
    !normalized.enableClaudeReview &&
    !normalized.enableFinalAudit
  ) {
    normalized.enableMainExecution = true;
  }

  return {
    ...normalized,
    presetId: inferStagePresetId(normalized),
  };
}

export function applyStageConfigPatch(
  current: SessionStageConfig,
  patch: Partial<SessionStageConfig>,
): SessionStageConfig {
  const base = patch.presetId && patch.presetId !== 'custom' && Object.hasOwn(STAGE_PRESETS, patch.presetId)
    ? STAGE_PRESETS[patch.presetId].config
    : current;
  const candidate = { ...base, ...patch, presetId: 'custom' as const };
  return countEnabledStages(candidate) > 0 ? normalizeStageConfig(candidate) : current;
}
