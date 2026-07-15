import * as fs from 'node:fs';
import * as path from 'node:path';
import type {
  Complexity,
  PlanStatus,
  StatusFile,
  BudgetConfig,
  BudgetUsage,
  TaskStatus,
  ValidationStatus,
  HistoryEntry,
  ValidationType,
  ValidationResult,
  ValidationCheck,
} from './types';
import { BUDGET_CONFIGS } from './types';

/**
 * Get the plans directory for the current project.
 * Plans are stored in .pi/plans/ under the working directory.
 */
export function getPlansDir(cwd: string): string {
  return path.join(cwd, '.pi', 'plans');
}

/**
 * Get the lock file path that indicates plan mode is active.
 */
export function getPlanModeLockPath(cwd: string): string {
  return path.join(getPlansDir(cwd), '.plan-mode-lock');
}

/**
 * Check if we are currently in plan mode.
 */
export function isPlanModeActive(cwd: string): boolean {
  try {
    return fs.existsSync(getPlanModeLockPath(cwd));
  } catch {
    return false;
  }
}

/**
 * Enter plan mode by creating the lock file.
 * Returns the plans directory path.
 */
export function enterPlanMode(cwd: string): string {
  const plansDir = getPlansDir(cwd);
  fs.mkdirSync(plansDir, { recursive: true });
  fs.writeFileSync(
    getPlanModeLockPath(cwd),
    JSON.stringify({
      enteredAt: new Date().toISOString(),
      cwd,
    }),
    'utf-8',
  );
  return plansDir;
}

/**
 * Exit plan mode by removing the lock file.
 */
export function exitPlanMode(cwd: string): void {
  const lockPath = getPlanModeLockPath(cwd);
  try {
    fs.unlinkSync(lockPath);
  } catch {
    // Ignore if lock file doesn't exist
  }
}

/**
 * Generate a human-readable slug from a plan description.
 */
export function generateSlug(description: string): string {
  return description
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'unnamed-plan';
}

/**
 * Get the directory for a specific plan.
 */
export function getPlanDir(cwd: string, planName: string): string {
  return path.join(getPlansDir(cwd), planName);
}

/**
 * Create the OpenSpec-compliant directory structure for a new plan.
 */
export function createPlanStructure(cwd: string, planName: string): string {
  const planDir = getPlanDir(cwd, planName);
  fs.mkdirSync(path.join(planDir, 'specs'), { recursive: true });

  // Write OpenSpec proposal template
  const proposalPath = path.join(planDir, 'proposal.md');
  if (!fs.existsSync(proposalPath)) {
    fs.writeFileSync(
      proposalPath,
      `# Proposal: ${planName.replace(/-/g, ' ')}

## Intent
<!-- 1-2 sentences on the problem or opportunity -->

## Scope

In scope:
- <!-- Bullet list of what's included -->

Out of scope:
- <!-- What's explicitly excluded -->

## Capabilities

### New Capabilities
<!-- List new capabilities being introduced (kebab-case names) -->

### Modified Capabilities
<!-- List existing capabilities whose requirements are changing -->

## Impact
<!-- Affected code, APIs, dependencies, or systems -->
`,
      'utf-8',
    );
  }

  // Write OpenSpec tasks template
  const tasksPath = path.join(planDir, 'tasks.md');
  if (!fs.existsSync(tasksPath)) {
    fs.writeFileSync(
      tasksPath,
      `# Tasks

## 1. Setup
- [ ] 1.1 <!-- Initial setup task -->

## 2. Core Implementation
- [ ] 2.1 <!-- Main implementation task -->

## 3. Testing & Verification
- [ ] 3.1 <!-- Testing task -->
`,
      'utf-8',
    );
  }

  // Write OpenSpec design template
  const designPath = path.join(planDir, 'design.md');
  if (!fs.existsSync(designPath)) {
    fs.writeFileSync(
      designPath,
      `# Design: ${planName.replace(/-/g, ' ')}

## Context
<!-- Background, current state, constraints -->

## Goals / Non-Goals
<!-- What this design achieves and explicitly excludes -->

## Decisions
<!-- Key technical choices with rationale -->

## Risks / Trade-offs
<!-- Known limitations, mitigation strategies -->

## Migration Plan
<!-- Steps to deploy, rollback strategy (if applicable) -->

## Open Questions
<!-- Outstanding decisions or unknowns -->
`,
      'utf-8',
    );
  }

  return planDir;
}

/**
 * Read a plan file. Returns null if it doesn't exist.
 */
export function readPlanFile(filePath: string): string | null {
  try {
    return fs.readFileSync(filePath, 'utf-8');
  } catch {
    return null;
  }
}

// ─── Status File Functions ────────────────────────────────────────

/**
 * Get the status file path for a plan.
 */
export function getStatusFilePath(cwd: string, planName: string): string {
  return path.join(getPlanDir(cwd, planName), 'status.json');
}

/**
 * Create a new status file for a plan.
 */
export function createStatusFile(
  cwd: string,
  planName: string,
  complexity: Complexity = 'standard',
): StatusFile {
  const statusPath = getStatusFilePath(cwd, planName);
  const budgetConfig = BUDGET_CONFIGS[complexity];

  const status: StatusFile = {
    version: '1.0',
    planName,
    status: 'planning',
    complexity,
    budget: {
      maxMinutes: budgetConfig.maxMinutes,
      elapsedMinutes: 0,
      maxTokens: budgetConfig.maxTokens,
      usedTokens: 0,
    },
    tasks: {
      total: 0,
      completed: 0,
      failed: 0,
      skipped: 0,
    },
    validation: {
      lastValidatedAt: null,
      passCount: 0,
      failCount: 0,
      autoValidate: true,
    },
    history: [
      {
        timestamp: new Date().toISOString(),
        event: 'status_created',
        details: { complexity },
      },
    ],
  };

  fs.writeFileSync(statusPath, JSON.stringify(status, null, 2), 'utf-8');
  return status;
}

/**
 * Read the status file for a plan. Returns null if it doesn't exist.
 */
export function readStatusFile(cwd: string, planName: string): StatusFile | null {
  const statusPath = getStatusFilePath(cwd, planName);
  try {
    const content = fs.readFileSync(statusPath, 'utf-8');
    return JSON.parse(content) as StatusFile;
  } catch {
    return null;
  }
}

/**
 * Update the status file for a plan.
 */
export function updateStatusFile(
  cwd: string,
  planName: string,
  updates: Partial<StatusFile>,
): StatusFile {
  const statusPath = getStatusFilePath(cwd, planName);
  const existing = readStatusFile(cwd, planName);

  if (!existing) {
    throw new Error(`Status file not found for plan "${planName}"`);
  }

  const updated: StatusFile = {
    ...existing,
    ...updates,
    history: [
      ...existing.history,
      {
        timestamp: new Date().toISOString(),
        event: 'status_updated',
        details: updates,
      },
    ],
  };

  fs.writeFileSync(statusPath, JSON.stringify(updated, null, 2), 'utf-8');
  return updated;
}

/**
 * Add a history entry to the status file.
 */
export function addStatusHistory(
  cwd: string,
  planName: string,
  event: string,
  details: Record<string, unknown> = {},
): StatusFile {
  const statusPath = getStatusFilePath(cwd, planName);
  const existing = readStatusFile(cwd, planName);

  if (!existing) {
    throw new Error(`Status file not found for plan "${planName}"`);
  }

  const updated: StatusFile = {
    ...existing,
    history: [
      ...existing.history,
      {
        timestamp: new Date().toISOString(),
        event,
        details,
      },
    ],
  };

  fs.writeFileSync(statusPath, JSON.stringify(updated, null, 2), 'utf-8');
  return updated;
}

// ─── Budget Management Functions ─────────────────────────────────

/**
 * Get budget configuration for a complexity level.
 */
export function getBudgetConfig(complexity: Complexity): BudgetConfig {
  return BUDGET_CONFIGS[complexity];
}

/**
 * Check if budget is sufficient for a task.
 */
export function checkBudget(
  cwd: string,
  planName: string,
  estimatedMinutes: number = 5,
  estimatedTokens: number = 5000,
): { sufficient: boolean; message: string } {
  const status = readStatusFile(cwd, planName);
  if (!status) {
    return { sufficient: false, message: 'Status file not found' };
  }

  const remainingMinutes = status.budget.maxMinutes - status.budget.elapsedMinutes;
  const remainingTokens = status.budget.maxTokens - status.budget.usedTokens;

  if (remainingMinutes < estimatedMinutes) {
    return {
      sufficient: false,
      message: `Insufficient time budget: ${remainingMinutes}min remaining, ${estimatedMinutes}min estimated`,
    };
  }

  if (remainingTokens < estimatedTokens) {
    return {
      sufficient: false,
      message: `Insufficient token budget: ${remainingTokens} tokens remaining, ${estimatedTokens} estimated`,
    };
  }

  return {
    sufficient: true,
    message: `Budget sufficient: ${remainingMinutes}min, ${remainingTokens} tokens remaining`,
  };
}

/**
 * Update budget usage after task completion.
 */
export function updateBudgetUsage(
  cwd: string,
  planName: string,
  minutesUsed: number,
  tokensUsed: number,
): StatusFile {
  const status = readStatusFile(cwd, planName);
  if (!status) {
    throw new Error(`Status file not found for plan "${planName}"`);
  }

  const updatedBudget: BudgetUsage = {
    ...status.budget,
    elapsedMinutes: status.budget.elapsedMinutes + minutesUsed,
    usedTokens: status.budget.usedTokens + tokensUsed,
  };

  return updateStatusFile(cwd, planName, { budget: updatedBudget });
}

// ─── Validation Functions ────────────────────────────────────────

/**
 * Run syntax validation on a file.
 */
export function validateSyntax(filePath: string): ValidationCheck {
  try {
    const content = fs.readFileSync(filePath, 'utf-8');
    const lines = content.split('\n');
    const issues: string[] = [];

    // Check for common syntax issues
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      // Unclosed brackets
      const openBrackets = (line.match(/[{\[(]/g) || []).length;
      const closeBrackets = (line.match(/[}\])]/g) || []).length;
      if (openBrackets !== closeBrackets) {
        issues.push(`Line ${i + 1}: Potential bracket mismatch`);
      }
    }

    return {
      name: 'syntax-check',
      passed: issues.length === 0,
      message: issues.length === 0 ? 'Syntax check passed' : issues.join('; '),
    };
  } catch (error) {
    return {
      name: 'syntax-check',
      passed: false,
      message: `Failed to read file: ${error instanceof Error ? error.message : 'Unknown error'}`,
    };
  }
}

/**
 * Run logic validation on a file (basic checks).
 */
export function validateLogic(filePath: string): ValidationCheck {
  try {
    const content = fs.readFileSync(filePath, 'utf-8');
    const issues: string[] = [];

    // Check for TODO/FIXME/HACK comments
    const todoMatches = content.match(/(TODO|FIXME|HACK|XXX):/g);
    if (todoMatches) {
      issues.push(`Found ${todoMatches.length} TODO/FIXME/HACK comments`);
    }

    // Check for console.log (should use proper logging)
    const consoleMatches = content.match(/console\.log\(/g);
    if (consoleMatches) {
      issues.push(`Found ${consoleMatches.length} console.log statements`);
    }

    return {
      name: 'logic-check',
      passed: issues.length === 0,
      message: issues.length === 0 ? 'Logic check passed' : issues.join('; '),
    };
  } catch (error) {
    return {
      name: 'logic-check',
      passed: false,
      message: `Failed to read file: ${error instanceof Error ? error.message : 'Unknown error'}`,
    };
  }
}

/**
 * Run validation on a task.
 */
export function runValidation(
  cwd: string,
  planName: string,
  taskId: string,
  validationType: ValidationType,
  filePaths: string[] = [],
): ValidationResult {
  const checks: ValidationCheck[] = [];

  for (const filePath of filePaths) {
    const fullPath = path.resolve(cwd, filePath);

    if (validationType === 'syntax' || validationType === 'integration') {
      checks.push(validateSyntax(fullPath));
    }

    if (validationType === 'logic' || validationType === 'integration') {
      checks.push(validateLogic(fullPath));
    }
  }

  const passed = checks.every((c) => c.passed);
  const result: ValidationResult = {
    taskId,
    validationType,
    passed,
    checks,
    timestamp: new Date().toISOString(),
  };

  // Update validation status
  const status = readStatusFile(cwd, planName);
  if (status) {
    updateStatusFile(cwd, planName, {
      validation: {
        ...status.validation,
        lastValidatedAt: result.timestamp,
        passCount: status.validation.passCount + (passed ? 1 : 0),
        failCount: status.validation.failCount + (passed ? 0 : 1),
      },
    });
  }

  return result;
}

/**
 * Update tasks status in status file based on tasks.md.
 */
export function syncTasksStatus(cwd: string, planName: string): TaskStatus {
  const tasksPath = path.join(getPlanDir(cwd, planName), 'tasks.md');
  const content = readPlanFile(tasksPath);

  if (!content) {
    return { total: 0, completed: 0, failed: 0, skipped: 0 };
  }

  const { total, completed } = countTasks(content);
  const taskStatus: TaskStatus = {
    total,
    completed,
    failed: 0,
    skipped: 0,
  };

  updateStatusFile(cwd, planName, { tasks: taskStatus });
  return taskStatus;
}

/**
 * List all plans in the plans directory.
 */
export function listPlans(cwd: string): string[] {
  const plansDir = getPlansDir(cwd);
  try {
    return fs
      .readdirSync(plansDir, { withFileTypes: true })
      .filter(d => d.isDirectory())
      .map(d => d.name);
  } catch {
    return [];
  }
}

/**
 * Count completed and total tasks from a tasks.md file.
 */
export function countTasks(tasksContent: string): {
  total: number;
  completed: number;
} {
  const lines = tasksContent.split('\n');
  let total = 0;
  let completed = 0;
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('- [x]') || trimmed.startsWith('- [X]')) {
      total++;
      completed++;
    } else if (trimmed.startsWith('- [ ]')) {
      total++;
    }
  }
  return { total, completed };
}

/**
 * Mark a task as done in tasks.md
 */
export function markTaskDone(
  cwd: string,
  planName: string,
  taskId: string,
): {
  success: boolean;
  total: number;
  completed: number;
  message: string;
} {
  const planDir = getPlanDir(cwd, planName);
  const tasksPath = path.join(planDir, 'tasks.md');

  if (!fs.existsSync(tasksPath)) {
    return { success: false, total: 0, completed: 0, message: `tasks.md not found for plan "${planName}"` };
  }

  const content = fs.readFileSync(tasksPath, 'utf-8');
  const lines = content.split('\n');
  let found = false;

  // Try exact match first: "- [ ] <taskId> "
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (trimmed.startsWith(`- [ ] ${taskId} `) || trimmed === `- [ ] ${taskId}`) {
      lines[i] = lines[i].replace('- [ ]', '- [x]');
      found = true;
      break;
    }
  }

  // Fallback: fuzzy match (line contains taskId)
  if (!found) {
    for (let i = 0; i < lines.length; i++) {
      const trimmed = lines[i].trim();
      if (trimmed.startsWith('- [ ]') && trimmed.includes(taskId)) {
        lines[i] = lines[i].replace('- [ ]', '- [x]');
        found = true;
        break;
      }
    }
  }

  if (!found) {
    return { success: false, total: 0, completed: 0, message: `Task "${taskId}" not found in tasks.md` };
  }

  fs.writeFileSync(tasksPath, lines.join('\n'), 'utf-8');

  const { total, completed } = countTasks(lines.join('\n'));
  const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
  return {
    success: true,
    total,
    completed,
    message: `Task ${taskId} marked done. Progress: ${completed}/${total} (${pct}%)`,
  };
}
