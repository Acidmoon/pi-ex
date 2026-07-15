/**
 * Plan-Work 一体化流程类型定义
 */

/** 复杂度级别 */
export type Complexity = 'quick' | 'standard' | 'deep';

/** 计划状态 */
export type PlanStatus =
  | 'planning'
  | 'approved'
  | 'executing'
  | 'validating'
  | 'completed'
  | 'blocked'
  | 'paused';

/** 验证类型 */
export type ValidationType = 'syntax' | 'logic' | 'integration';

/** 预算配置 */
export interface BudgetConfig {
  maxMinutes: number;
  maxTokens: number;
}

/** 预算使用情况 */
export interface BudgetUsage {
  maxMinutes: number;
  elapsedMinutes: number;
  maxTokens: number;
  usedTokens: number;
}

/** 任务状态 */
export interface TaskStatus {
  total: number;
  completed: number;
  failed: number;
  skipped: number;
}

/** 验证状态 */
export interface ValidationStatus {
  lastValidatedAt: string | null;
  passCount: number;
  failCount: number;
  autoValidate: boolean;
}

/** 历史记录条目 */
export interface HistoryEntry {
  timestamp: string;
  event: string;
  details: Record<string, unknown>;
}

/** 状态文件结构 */
export interface StatusFile {
  version: '1.0';
  planName: string;
  status: PlanStatus;
  complexity: Complexity;
  budget: BudgetUsage;
  tasks: TaskStatus;
  validation: ValidationStatus;
  history: HistoryEntry[];
}

/** 验证检查项 */
export interface ValidationCheck {
  name: string;
  passed: boolean;
  message: string;
}

/** 验证结果 */
export interface ValidationResult {
  taskId: string;
  validationType: ValidationType;
  passed: boolean;
  checks: ValidationCheck[];
  timestamp: string;
}

/** 文件条目 */
export interface FileEntry {
  path: string;
  role: 'reference' | 'read' | 'modified' | 'created' | 'deleted' | 'test';
  description?: string;
  snippet?: string;
  ranges?: Array<{
    start: number;
    end: number;
    label?: string;
  }>;
}

/** 未完成工作条目 */
export interface NotDoneItem {
  item: string;
  reason: string;
  blocker?: string;
  nextStep?: string;
}

/** Plan-Work 输出结构 */
export interface PlanWorkOutput {
  version: '1.0';
  planName: string;
  status: 'complete' | 'partial' | 'blocked' | 'failed';
  summary: string;
  tasks: Array<{
    id: string;
    title: string;
    status: 'completed' | 'failed' | 'skipped';
    files: FileEntry[];
    duration: string;
    validation: {
      passed: boolean;
      checks: string[];
    };
  }>;
  files: FileEntry[];
  notDone: NotDoneItem[];
  nextSteps: string[];
  budget: {
    allocated: { minutes: number; tokens: number };
    used: { minutes: number; tokens: number };
    remaining: { minutes: number; tokens: number };
  };
}

/** 预算配置映射 */
export const BUDGET_CONFIGS: Record<Complexity, BudgetConfig> = {
  quick: { maxMinutes: 5, maxTokens: 20000 },
  standard: { maxMinutes: 20, maxTokens: 50000 },
  deep: { maxMinutes: 60, maxTokens: 150000 },
};
