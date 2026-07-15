import type { ExtensionAPI } from '@earendil-works/pi-coding-agent';
import { Type } from 'typebox';
import * as path from 'node:path';
import {
  enterPlanMode,
  exitPlanMode,
  isPlanModeActive,
  createPlanStructure,
  getPlanDir,
  readPlanFile,
  listPlans,
  countTasks,
  generateSlug,
  markTaskDone,
  createStatusFile,
  readStatusFile,
  updateStatusFile,
  addStatusHistory,
  checkBudget,
  updateBudgetUsage,
  runValidation,
  syncTasksStatus,
} from './utils';
import type { Complexity, PlanStatus } from './types';

import { BUDGET_CONFIGS } from './types';

export default function (pi: ExtensionAPI) {
  // ─── /plan command ────────────────────────────────────────────
  pi.registerCommand('plan', {
    description: 'Enter plan mode — design before coding (OpenSpec format)',
    async handler(args, ctx) {
      const cwd = ctx.cwd ?? process.cwd();

      if (isPlanModeActive(cwd)) {
        ctx.ui.notify('Already in plan mode', 'warning');
        return;
      }

      const description = args?.trim() || 'new-plan';
      const planName = generateSlug(description);
      const planDir = createPlanStructure(cwd, planName);
      enterPlanMode(cwd);

      ctx.ui.notify(`Plan mode: .pi/plans/${planName}/`, 'info');

      pi.sendUserMessage(
        `[Plan mode activated]

You are now in **plan mode**. Your task: design a plan for the following, then request approval before writing any code.

**User request:** ${description}

## What to do:
1. Explore the codebase with read/grep/find tools
2. Write your proposal in \`.pi/plans/${planName}/proposal.md\`
3. Design the approach in \`.pi/plans/${planName}/design.md\`
4. Break down implementation into \`.pi/plans/${planName}/tasks.md\`
5. Call **exit_plan_mode** when ready for approval

**Rules:**
- 🔒 DO NOT write or edit any project files — only plan files
- ✍️ You MAY write to \`.pi/plans/${planName}/*.md\`
- 📖 Use read/grep/find to explore the codebase`,
      );
    },
  });

  // ─── enter_plan_mode ───────────────────────────────────────────
  pi.registerTool({
    name: 'enter_plan_mode',
    label: 'Enter Plan Mode',
    description: `Enter plan mode to design an implementation approach before writing code. In plan mode, you should explore the codebase, understand existing patterns, and design a concrete plan. When ready, use exit_plan_mode to present your plan for approval.

**When to use:** For non-trivial implementation tasks where:
1. Multiple valid approaches exist
2. The task will affect multiple files or systems
3. Architectural decisions need user approval
4. Requirements need clarification through exploration

**When NOT to use:** Simple fixes (typos, obvious bugs, single-line changes), research/exploration tasks, or when the user gives very specific instructions.`,
    promptSnippet: 'Enter plan mode to design an approach before coding (use for non-trivial tasks)',
    promptGuidelines: [
      'Use enter_plan_mode proactively for non-trivial implementation tasks',
      'In plan mode, explore the codebase with read/grep/find — do NOT write or edit files',
      'Write your plan to the plan files using the write tool (proposal.md, tasks.md, design.md)',
      'Use exit_plan_mode when ready to present the plan for approval',
      'Skip plan mode for simple fixes like typos, single-line changes, or trivial tasks',
    ],

    parameters: Type.Object({
      plan_name: Type.Optional(
        Type.String({
          description:
            'Optional: A short name for the plan (will be used as the folder name). Auto-generated if not provided.',
        }),
      ),
      description: Type.Optional(
        Type.String({
          description:
            'Optional: Brief description of what you plan to build. Used to generate a plan name.',
        }),
      ),
    }),

    async execute(toolCallId, params, signal, _onUpdate, ctx) {
      const cwd = ctx.cwd ?? process.cwd();

      if (signal?.aborted) throw new Error('Operation aborted');

      if (isPlanModeActive(cwd)) {
        const plans = listPlans(cwd);
        return {
          content: [
            {
              type: 'text',
              text:
                `Already in plan mode. Existing plans: ${plans.length > 0 ? plans.join(', ') : '(none)'}\n\n` +
                `Continue exploring and designing. Use exit_plan_mode when ready for approval.`,
            },
          ],
          details: { alreadyInPlanMode: true },
        };
      }

      const planName =
        params.plan_name ||
        (params.description ? generateSlug(params.description) : generateSlug(`plan-${Date.now().toString(36)}`));

      if (signal?.aborted) throw new Error('Operation aborted');

      const plansDir = enterPlanMode(cwd);
      const planDir = createPlanStructure(cwd, planName);

      return {
        content: [
          {
            type: 'text',
            text:
              `# Plan Mode Entered ✅\n\n` +
              `**Plan folder:** \`.pi/plans/${planName}/\`\n\n` +
              `## What to do now:\n\n` +
              `1. **Explore the codebase** — Use read, grep, find to understand existing patterns\n` +
              `2. **Write your proposal** — Edit \`.pi/plans/${planName}/proposal.md\` with intent and scope\n` +
              `3. **Design the approach** — Edit \`.pi/plans/${planName}/design.md\` with technical decisions\n` +
              `4. **Break down tasks** — Edit \`.pi/plans/${planName}/tasks.md\` with implementation checklist\n` +
              `5. **Write delta specs** — Add spec files under \`.pi/plans/${planName}/specs/\` if needed\n\n` +
              `## Important Rules:\n` +
              `- 🔒 **DO NOT write or edit any project files** — you are in read-only planning mode\n` +
              `- ✍️ You MAY write to the plan files (\`.pi/plans/${planName}/*.md\`)\n` +
              `- 📖 Use read/grep/find to explore the codebase\n` +
              `- 🤔 Consider multiple approaches and trade-offs\n` +
              `- ✅ When ready, use **exit_plan_mode** to present your plan for approval\n\n` +
              `## Plan Structure (OpenSpec format):\n` +
              `\`\`\`\n` +
              `.pi/plans/${planName}/\n` +
              `├── proposal.md    # Why and what\n` +
              `├── design.md      # Technical approach\n` +
              `├── tasks.md       # Implementation checklist\n` +
              `└── specs/         # Delta specifications\n` +
              `\`\`\``,
          },
        ],
        details: {
          planName,
          planDir,
          plansDir,
        },
      };
    },
  });

  // ─── exit_plan_mode ────────────────────────────────────────────
  pi.registerTool({
    name: 'exit_plan_mode',
    label: 'Exit Plan Mode',
    description: `Exit plan mode and present your plan for user approval. This tool reads the plan files you've written and presents them for review. After approval, you can start implementing.

**Before using:** Ensure you've completed writing all plan artifacts:
- \`proposal.md\` — Intent, scope, and approach
- \`tasks.md\` — Implementation checklist with checkboxes
- \`design.md\` — Technical approach (if needed)
- \`specs/\` — Delta specs (if needed)`,
    promptSnippet: 'Present your plan for approval and exit plan mode',
    promptGuidelines: [
      'Only use exit_plan_mode when your plan is complete and unambiguous',
      'Ensure proposal.md and tasks.md are filled out before calling this tool',
      'Do NOT use AskUserQuestion to ask "is this plan okay?" — that is what exit_plan_mode does',
      'If you have unresolved questions, resolve them before exiting',
    ],

    parameters: Type.Object({
      plan_name: Type.Optional(
        Type.String({
          description:
            'Name of the plan to submit. If not provided, the most recent plan is used.',
        }),
      ),
    }),

    async execute(toolCallId, params, signal, _onUpdate, ctx) {
      const cwd = ctx.cwd ?? process.cwd();

      if (signal?.aborted) throw new Error('Operation aborted');

      if (!isPlanModeActive(cwd)) {
        return {
          content: [
            {
              type: 'text',
              text: 'Not currently in plan mode. Use enter_plan_mode first if you want to plan before coding.',
            },
          ],
          details: { notInPlanMode: true },
        };
      }

      const plans = listPlans(cwd);
      let planName = params.plan_name ?? (plans.length > 0 ? plans[plans.length - 1] : null);

      if (!planName) {
        return {
          content: [
            {
              type: 'text',
              text: 'No plans found. Create a plan first by writing to the plan files, then use exit_plan_mode.',
            },
          ],
          details: { noPlansFound: true },
        };
      }

      const planDir = getPlanDir(cwd, planName);

      if (signal?.aborted) throw new Error('Operation aborted');

      const proposal = readPlanFile(path.join(planDir, 'proposal.md'));
      const tasks = readPlanFile(path.join(planDir, 'tasks.md'));
      const design = readPlanFile(path.join(planDir, 'design.md'));

      const issues: string[] = [];
      if (!proposal || proposal.trim().length < 20) issues.push('proposal.md is empty or too brief');
      if (!tasks || tasks.trim().length < 20) issues.push('tasks.md is empty or too brief');

      const taskCounts = tasks ? countTasks(tasks) : { total: 0, completed: 0 };

      exitPlanMode(cwd);

      const parts: string[] = [];
      parts.push(`# Plan Submitted: ${planName.replace(/-/g, ' ')}\n`);

      if (issues.length > 0) {
        parts.push(`## ⚠️ Warnings\n${issues.map(i => `- ${i}`).join('\n')}\n`);
      }

      if (proposal) parts.push(`## Proposal\n${proposal}\n`);

      if (design && design.trim().length > 30) {
        if (!design.includes('<!-- Background') || design.length > 500) {
          parts.push(`## Design\n${design}\n`);
        }
      }

      if (taskCounts.total > 0) {
        parts.push(`## Tasks (${taskCounts.completed}/${taskCounts.total} pre-checked)\n${tasks}\n`);
      } else if (tasks) {
        parts.push(`## Tasks\n${tasks}\n`);
      }

      parts.push(
        `---\n` +
          `**Plan folder:** \`.pi/plans/${planName}/\`\n\n` +
          `**Next step:** If the plan is approved, you can start implementing the tasks in order. ` +
          `Use verify_plan_execution later to check your progress against the plan.`,
      );

      return {
        content: [{ type: 'text', text: parts.join('\n') }],
        details: { planName, planDir, hasProposal: !!proposal, hasDesign: !!design && design.trim().length > 30, hasTasks: !!tasks, taskCounts, issues },
      };
    },
  });

  // ─── mark_task_done ──────────────────────────────────────────
  pi.registerTool({
    name: 'mark_task_done',
    label: 'Mark Task Done',
    description: `Mark a plan task as complete in tasks.md. Call this IMMEDIATELY after finishing a task — do not leave tasks unchecked or the user cannot track progress.

- Accepts task_id (e.g. "1.1.1", "2.3") and optional plan_name
- Automatically toggles "- [ ]" → "- [x]" in tasks.md
- Returns updated progress (completed/total + percentage)
- After marking, consider calling verify_plan_execution to confirm overall progress`,
    promptSnippet: 'Mark a plan task as done (MUST call after each completed task)',
    promptGuidelines: [
      'Call mark_task_done IMMEDIATELY after completing each task. Do NOT batch multiple tasks.',
      'The task_id must match exactly what appears in tasks.md (e.g. "1.1.1", "2.2.3")',
      'After marking all tasks for a section, call verify_plan_execution to show the user progress',
      'If a task involved subagent verification, pass verified_by: "subagent"',
    ],

    parameters: Type.Object({
      task_id: Type.String({ description: 'Task ID from tasks.md (e.g. "1.1.1", "2.3")' }),
      plan_name: Type.Optional(Type.String({ description: 'Plan name. If omitted, the most recent plan is used.' })),
      result: Type.Optional(Type.String({ description: 'Optional: brief description of what was done' })),
      verified_by: Type.Optional(Type.String({ description: 'Optional: "manual", "subagent", or "review"' })),
    }),

    async execute(_toolCallId, params, signal, _onUpdate, ctx) {
      const cwd = ctx.cwd ?? process.cwd();
      if (signal?.aborted) throw new Error('Operation aborted');

      const plans = listPlans(cwd);
      const planName = params.plan_name ?? (plans.length > 0 ? plans[plans.length - 1] : null);

      if (!planName) {
        return { content: [{ type: 'text', text: 'No plans found.' }], details: { success: false } };
      }

      const result = markTaskDone(cwd, planName, params.task_id as string);

      // Update status.json if it exists
      const status = readStatusFile(cwd, planName);
      if (status) {
        syncTasksStatus(cwd, planName);
        addStatusHistory(cwd, planName, 'task_completed', {
          taskId: params.task_id,
          result: params.result,
          verifiedBy: params.verified_by,
        });
      }

      return { content: [{ type: 'text', text: result.message }], details: result };
    },
  });

  // ─── test_with_subagent ────────────────────────────────────
  pi.registerTool({
    name: 'test_with_subagent',
    label: 'Test with Subagent',
    description: `Generate a subagent call template for testing a plan task. Use this before invoking the subagent tool.

- test_type="simple" → code review, syntax check (uses openai/gpt-4.1-nano, agent: "reviewer")
- test_type="complex" → logic review, integration test (uses current model, agent: "reviewer")
- Returns a structured subagent invocation — you must then call the subagent tool yourself
- After subagent confirms success, call mark_task_done to check off the task`,
    promptSnippet: 'Generate subagent test call for a plan task',
    promptGuidelines: [
      'Use test_with_subagent BEFORE calling subagent for testing — it generates the correct invocation',
      'simple → openai/gpt-4.1-nano via reviewer. complex → current model via reviewer.',
      'After subagent returns: if pass → mark_task_done. If fail → fix → retest.',
    ],

    parameters: Type.Object({
      task_id: Type.String({ description: 'Task ID to test (e.g. "3.1", "2.2.3")' }),
      test_type: Type.String({ description: '"simple" for syntax checks, "complex" for logic tests' }),
      test_instruction: Type.String({ description: 'What to test — describe files and checks needed' }),
      plan_name: Type.Optional(Type.String({ description: 'Plan name. If omitted, most recent is used.' })),
    }),

    async execute(_toolCallId, params, signal, _onUpdate, ctx) {
      const cwd = ctx.cwd ?? process.cwd();
      if (signal?.aborted) throw new Error('Operation aborted');

      const testType = (params.test_type as string) || 'simple';
      const isSimple = testType === 'simple';
      const model = isSimple ? 'openai/gpt-4.1-nano' : '(current model)';
      const agent = 'reviewer';

      const template = `## Subagent Test: Task ${params.task_id}

**Type:** ${testType} | **Model:** ${model} | **Agent:** ${agent}

### Instruction for subagent:
${params.test_instruction}

### How to invoke:
\`\`\`
subagent({
  agent: "${agent}",
  task: "${(params.test_instruction as string).replace(/"/g, '\\"').replace(/\n/g, ' ')}"${isSimple ? `,
  model: "${model}"` : ''}
})
\`\`\`

### After subagent returns:
- If all checks pass → call \`mark_task_done({ task_id: "${params.task_id}" })\`
- If issues found → fix them, then re-test, then mark_task_done`;

      return {
        content: [{ type: 'text', text: template }],
        details: { task_id: params.task_id, test_type: testType, model, agent },
      };
    },
  });

  // ─── verify_plan_execution ─────────────────────────────────────
  pi.registerTool({
    name: 'verify_plan_execution',
    label: 'Verify Plan Execution',
    description: `Verify that the implementation matches the approved plan. Reads the plan's tasks.md and checks which tasks are complete. Use this tool to:
1. Check progress against the plan mid-implementation
2. Confirm all tasks are done before declaring completion
3. Identify any missed tasks or deviations from the plan`,
    promptSnippet: 'Verify implementation progress against the plan',
    promptGuidelines: [
      'Use verify_plan_execution after implementing to confirm all tasks are done',
      'Use it mid-implementation to check progress',
      'If tasks are not checked off, use mark_task_done to update tasks.md',
    ],

    parameters: Type.Object({
      plan_name: Type.Optional(
        Type.String({ description: 'Name of the plan to verify. If not provided, the most recent plan is used.' }),
      ),
    }),

    async execute(toolCallId, params, signal, _onUpdate, ctx) {
      const cwd = ctx.cwd ?? process.cwd();
      if (signal?.aborted) throw new Error('Operation aborted');

      const plans = listPlans(cwd);
      let planName = params.plan_name ?? (plans.length > 0 ? plans[plans.length - 1] : null);

      if (!planName) {
        return { content: [{ type: 'text', text: 'No plans found.' }], details: { noPlansFound: true } };
      }

      const planDir = getPlanDir(cwd, planName);
      if (signal?.aborted) throw new Error('Operation aborted');

      const proposal = readPlanFile(path.join(planDir, 'proposal.md'));
      const tasks = readPlanFile(path.join(planDir, 'tasks.md'));

      if (!tasks) {
        return { content: [{ type: 'text', text: `Plan "${planName}" has no tasks.md.` }], details: { noTasks: true } };
      }

      const { total, completed } = countTasks(tasks);
      const lines = tasks.split('\n');
      const taskLines: { text: string; done: boolean }[] = [];
      let currentSection = '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed.startsWith('## ')) currentSection = trimmed.replace('## ', '');
        if (trimmed.startsWith('- [x]') || trimmed.startsWith('- [X]')) {
          taskLines.push({ text: `✅ ${trimmed.replace(/^- \[[xX]\] /, '')} (${currentSection})`, done: true });
        } else if (trimmed.startsWith('- [ ]')) {
          taskLines.push({ text: `⬜ ${trimmed.replace(/^- \[ \] /, '')} (${currentSection})`, done: false });
        }
      }

      const percentage = total > 0 ? Math.round((completed / total) * 100) : 0;
      const barLength = 20;
      const filledLength = total > 0 ? Math.round((completed / total) * barLength) : 0;
      const progressBar = '█'.repeat(filledLength) + '░'.repeat(barLength - filledLength);

      const parts: string[] = [];
      parts.push(`# Plan Verification: ${planName.replace(/-/g, ' ')}\n`);
      parts.push(`**Progress:** ${progressBar} ${percentage}% (${completed}/${total} tasks)\n`);

      // Add status.json info if available
      const status = readStatusFile(cwd, planName);
      if (status) {
        parts.push(`**Status:** ${status.status} | **Complexity:** ${status.complexity}\n`);
        parts.push(`**Budget:** ${status.budget.elapsedMinutes}/${status.budget.maxMinutes} min, ${status.budget.usedTokens}/${status.budget.maxTokens} tokens\n`);
      }

      if (proposal) {
        const intentMatch = proposal.match(/## Intent\n(.*?)(?:\n##|\n$)/s);
        if (intentMatch) parts.push(`**Goal:** ${intentMatch[1].trim()}\n`);
      }

      parts.push(`## Task Breakdown\n`);
      if (taskLines.length > 0) {
        for (const t of taskLines) parts.push(`- ${t.text}`);
      } else {
        parts.push('_(No checkbox tasks found)_\n');
      }

      if (completed === total && total > 0) {
        parts.push(`\n## ✅ All tasks complete!\n`);
        parts.push('The plan has been fully implemented.');
        if (status) {
          updateStatusFile(cwd, planName, { status: 'completed' });
        }
      } else if (completed > 0) {
        parts.push(`\n## 🔄 In Progress\n`);
        parts.push(`${total - completed} task${total - completed > 1 ? 's' : ''} remaining.`);
      } else {
        parts.push(`\n## 🚀 Not Started\n`);
        parts.push('No tasks completed yet.');
      }

      return {
        content: [{ type: 'text', text: parts.join('\n') }],
        details: { planName, total, completed, percentage, taskLines: taskLines.map(t => ({ text: t.text.substring(2), done: t.done })) },
      };
    },
  });

  // ─── /work command ─────────────────────────────────────────────
  pi.registerCommand('work', {
    description: 'Enter work mode — start implementing tasks from a plan',
    async handler(args, ctx) {
      const cwd = ctx.cwd ?? process.cwd();

      const plans = listPlans(cwd);
      const planName = args?.trim() || (plans.length > 0 ? plans[plans.length - 1] : null);

      if (!planName) {
        ctx.ui.notify('No plans found. Create a plan first with /plan.', 'warning');
        return;
      }

      const tasksPath = path.join(getPlanDir(cwd, planName), 'tasks.md');
      const tasksContent = readPlanFile(tasksPath);

      if (!tasksContent) {
        ctx.ui.notify(`Plan "${planName}" has no tasks.md.`, 'warning');
        return;
      }

      // Create status file if it doesn't exist
      let status = readStatusFile(cwd, planName);
      if (!status) {
        status = createStatusFile(cwd, planName, 'standard');
      }

      // Sync tasks
      const taskStatus = syncTasksStatus(cwd, planName);
      addStatusHistory(cwd, planName, 'work_started_via_command', {});

      // Update status to executing
      updateStatusFile(cwd, planName, { status: 'executing' });

      // Find next task
      const lines = tasksContent.split('\n');
      let nextTask: string | null = null;
      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed.startsWith('- [ ]')) {
          nextTask = trimmed.replace(/^- \[ \] /, '');
          break;
        }
      }

      ctx.ui.notify(`Work mode: ${planName} (${taskStatus.completed}/${taskStatus.total} tasks)`, 'info');

      pi.sendUserMessage(
        `[Work mode activated]

` +
        `**Plan:** ${planName}
` +
        `**Progress:** ${taskStatus.completed}/${taskStatus.total} tasks completed
` +
        `**Budget:** ${status.complexity} (${status.budget.maxMinutes}min)

` +
        (nextTask ? `**Next task:** ${nextTask}

` : '') +
        `## What to do:
` +
        `1. Implement the current task
` +
        `2. Call **mark_task_done** with the task_id when complete
` +
        `3. Continue to the next task
` +
        `4. Call **verify_plan_execution** when all tasks are done

` +
        `## Available tools:
` +
        `- mark_task_done — Mark task as complete
` +
        `- validate_task — Validate task quality
` +
        `- pause_work — Pause execution
` +
        `- verify_plan_execution — Check overall progress`,
      );
    },
  });

  // ─── /plan-work command ─────────────────────────────────────────
  pi.registerCommand('plan-work', {
    description: 'Plan-Work integrated flow — plan first, then execute automatically',
    async handler(args, ctx) {
      const cwd = ctx.cwd ?? process.cwd();

      if (isPlanModeActive(cwd)) {
        ctx.ui.notify('Already in plan mode. Use exit_plan_mode to submit plan.', 'warning');
        return;
      }

      const description = args?.trim() || 'new-plan';
      const planName = generateSlug(description);
      const planDir = createPlanStructure(cwd, planName);
      enterPlanMode(cwd);

      ctx.ui.notify(`Plan-Work flow: .pi/plans/${planName}/`, 'info');

      pi.sendUserMessage(
        `[Plan-Work integrated flow activated]

` +
        `**Plan:** ${planName}

` +
        `## Phase 1: Planning (current)
` +
        `You are now in **plan mode**. Design your plan:

` +
        `1. Explore the codebase with read/grep/find tools
` +
        `2. Write your proposal in \`.pi/plans/${planName}/proposal.md\`
` +
        `3. Design the approach in \`.pi/plans/${planName}/design.md\`
` +
        `4. Break down implementation into \`.pi/plans/${planName}/tasks.md\`
` +
        `5. Call **exit_plan_mode** when ready for approval

` +
        `## Phase 2: Execution (after approval)
` +
        `After plan approval, you will automatically enter work mode:
` +
        `- Status tracking via status.json
` +
        `- Budget management (quick/standard/deep)
` +
        `- Automatic validation

` +
        `## Rules:
` +
        `- 🔒 DO NOT write or edit any project files — only plan files
` +
        `- ✍️ You MAY write to \`.pi/plans/${planName}/*.md\`
` +
        `- 📖 Use read/grep/find to explore the codebase`,
      );
    },
  });

  // ─── start_work ────────────────────────────────────────────────
  pi.registerTool({
    name: 'start_work',
    label: 'Start Work',
    description: `Enter execution mode from a plan. Reads tasks.md and starts implementing tasks in order.

**When to use:**
- After plan approval to begin implementation
- To resume work on a paused plan
- To switch from planning to execution mode

**What it does:**
- Creates or reads status.json for progress tracking
- Sets complexity budget (quick/standard/deep)
- Returns current task list and next action`,
    promptSnippet: 'Enter execution mode and start implementing tasks',
    promptGuidelines: [
      'Use start_work after plan approval to begin implementation',
      'Set complexity based on task scope: quick (5min), standard (20min), deep (60min)',
      'Follow the task order in tasks.md',
      'Call mark_task_done after each task completion',
    ],

    parameters: Type.Object({
      plan_name: Type.Optional(
        Type.String({
          description: 'Name of the plan to execute. If not provided, the most recent plan is used.',
        }),
      ),
      complexity: Type.Optional(
        Type.Union(
          [Type.Literal('quick'), Type.Literal('standard'), Type.Literal('deep')],
          {
            description: 'Complexity level: quick (5min/20k tokens), standard (20min/50k), deep (60min/150k)',
          },
        ),
      ),
    }),

    async execute(toolCallId, params, signal, _onUpdate, ctx) {
      const cwd = ctx.cwd ?? process.cwd();
      if (signal?.aborted) throw new Error('Operation aborted');

      const plans = listPlans(cwd);
      const planName = params.plan_name ?? (plans.length > 0 ? plans[plans.length - 1] : null);

      if (!planName) {
        return {
          content: [{ type: 'text', text: 'No plans found. Create a plan first with /plan.' }],
          details: { noPlansFound: true },
        };
      }

      const complexity = (params.complexity as Complexity) || 'standard';
      const planDir = getPlanDir(cwd, planName);

      if (signal?.aborted) throw new Error('Operation aborted');

      // Create or read status file
      let status = readStatusFile(cwd, planName);
      if (!status) {
        status = createStatusFile(cwd, planName, complexity);
        addStatusHistory(cwd, planName, 'work_started', { complexity });
      } else {
        // Update status to executing
        updateStatusFile(cwd, planName, {
          status: 'executing',
          complexity,
        });
        addStatusHistory(cwd, planName, 'work_resumed', { complexity });
      }

      // Sync tasks status
      const tasksPath = path.join(planDir, 'tasks.md');
      const tasksContent = readPlanFile(tasksPath);
      if (!tasksContent) {
        return {
          content: [{ type: 'text', text: `Plan "${planName}" has no tasks.md.` }],
          details: { noTasks: true },
        };
      }

      const taskStatus = syncTasksStatus(cwd, planName);
      const { total, completed } = countTasks(tasksContent);

      // Find next incomplete task
      const lines = tasksContent.split('\n');
      let nextTask: string | null = null;
      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed.startsWith('- [ ]')) {
          nextTask = trimmed.replace(/^- \[ \] /, '');
          break;
        }
      }

      const percentage = total > 0 ? Math.round((completed / total) * 100) : 0;
      const budgetConfig = BUDGET_CONFIGS[complexity];

      const parts: string[] = [];
      parts.push(`# 🚀 Work Started: ${planName.replace(/-/g, ' ')}\n`);
      parts.push(`**Complexity:** ${complexity} (${budgetConfig.maxMinutes}min / ${budgetConfig.maxTokens} tokens)\n`);
      parts.push(`**Progress:** ${percentage}% (${completed}/${total} tasks)\n\n`);

      if (nextTask) {
        parts.push(`## Next Task\n`);
        parts.push(`${nextTask}\n\n`);
      } else if (completed === total) {
        parts.push(`## ✅ All tasks already complete!\n`);
        parts.push('Run verify_plan_execution to confirm.\n');
      }

      parts.push(`## Rules\n`);
      parts.push(`- Implement tasks in order\n`);
      parts.push(`- Call mark_task_done after each task\n`);
      parts.push(`- Budget will be checked automatically\n`);
      parts.push(`- Use pause_work if you need to stop\n`);

      return {
        content: [{ type: 'text', text: parts.join('\n') }],
        details: {
          planName,
          complexity,
          total,
          completed,
          percentage,
          nextTask,
          budget: budgetConfig,
        },
      };
    },
  });

  // ─── pause_work ────────────────────────────────────────────────
  pi.registerTool({
    name: 'pause_work',
    label: 'Pause Work',
    description: `Pause the current work execution and save progress.

**When to use:**
- When you need to stop working temporarily
- When budget is running low
- When switching to a different task

**What it does:**
- Updates status.json to 'paused'
- Saves current progress
- Records pause reason in history`,
    promptSnippet: 'Pause work execution and save progress',
    promptGuidelines: [
      'Use pause_work when you need to stop working',
      'Progress is automatically saved',
      'Use resume_work to continue later',
    ],

    parameters: Type.Object({
      reason: Type.Optional(
        Type.String({ description: 'Optional reason for pausing' }),
      ),
    }),

    async execute(toolCallId, params, signal, _onUpdate, ctx) {
      const cwd = ctx.cwd ?? process.cwd();
      if (signal?.aborted) throw new Error('Operation aborted');

      const plans = listPlans(cwd);
      const planName = plans.length > 0 ? plans[plans.length - 1] : null;

      if (!planName) {
        return {
          content: [{ type: 'text', text: 'No plans found.' }],
          details: { noPlansFound: true },
        };
      }

      const status = readStatusFile(cwd, planName);
      if (!status) {
        return {
          content: [{ type: 'text', text: `No status file found for plan "${planName}". Use start_work first.` }],
          details: { noStatus: true },
        };
      }

      updateStatusFile(cwd, planName, { status: 'paused' });
      addStatusHistory(cwd, planName, 'work_paused', { reason: params.reason || 'User requested' });

      // Sync tasks
      const taskStatus = syncTasksStatus(cwd, planName);

      return {
        content: [
          {
            type: 'text',
            text:
              `# ⏸️ Work Paused: ${planName.replace(/-/g, ' ')}\n\n` +
              `**Progress:** ${taskStatus.completed}/${taskStatus.total} tasks completed\n` +
              `**Reason:** ${params.reason || 'User requested'}\n\n` +
              `Use \`resume_work\` to continue later.`,
          },
        ],
        details: {
          planName,
          taskStatus,
          reason: params.reason,
        },
      };
    },
  });

  // ─── resume_work ───────────────────────────────────────────────
  pi.registerTool({
    name: 'resume_work',
    label: 'Resume Work',
    description: `Resume work execution from a paused state.

**When to use:**
- After pausing work
- To continue a previously started plan
- To check progress and continue implementation

**What it does:**
- Reads status.json to restore progress
- Updates status to 'executing'
- Returns current task list and next action`,
    promptSnippet: 'Resume work execution from paused state',
    promptGuidelines: [
      'Use resume_work to continue after pause_work',
      'Progress is automatically restored from status.json',
      'Continue implementing tasks in order',
    ],

    parameters: Type.Object({
      plan_name: Type.Optional(
        Type.String({ description: 'Name of the plan to resume. If not provided, the most recent plan is used.' }),
      ),
    }),

    async execute(toolCallId, params, signal, _onUpdate, ctx) {
      const cwd = ctx.cwd ?? process.cwd();
      if (signal?.aborted) throw new Error('Operation aborted');

      const plans = listPlans(cwd);
      const planName = params.plan_name ?? (plans.length > 0 ? plans[plans.length - 1] : null);

      if (!planName) {
        return {
          content: [{ type: 'text', text: 'No plans found.' }],
          details: { noPlansFound: true },
        };
      }

      const status = readStatusFile(cwd, planName);
      if (!status) {
        return {
          content: [{ type: 'text', text: `No status file found for plan "${planName}". Use start_work first.` }],
          details: { noStatus: true },
        };
      }

      if (status.status !== 'paused' && status.status !== 'blocked') {
        return {
          content: [
            {
              type: 'text',
              text: `Plan "${planName}" is not paused (current status: ${status.status}). Use start_work to begin execution.`,
            },
          ],
          details: { notPaused: true, currentStatus: status.status },
        };
      }

      updateStatusFile(cwd, planName, { status: 'executing' });
      addStatusHistory(cwd, planName, 'work_resumed', {});

      // Sync tasks
      const taskStatus = syncTasksStatus(cwd, planName);

      // Find next incomplete task
      const tasksPath = path.join(getPlanDir(cwd, planName), 'tasks.md');
      const tasksContent = readPlanFile(tasksPath);
      let nextTask: string | null = null;
      if (tasksContent) {
        const lines = tasksContent.split('\n');
        for (const line of lines) {
          const trimmed = line.trim();
          if (trimmed.startsWith('- [ ]')) {
            nextTask = trimmed.replace(/^- \[ \] /, '');
            break;
          }
        }
      }

      const percentage = taskStatus.total > 0 ? Math.round((taskStatus.completed / taskStatus.total) * 100) : 0;

      const parts: string[] = [];
      parts.push(`# ▶️ Work Resumed: ${planName.replace(/-/g, ' ')}\n`);
      parts.push(`**Progress:** ${percentage}% (${taskStatus.completed}/${taskStatus.total} tasks)\n`);
      parts.push(`**Budget:** ${status.budget.elapsedMinutes}/${status.budget.maxMinutes} min used\n\n`);

      if (nextTask) {
        parts.push(`## Next Task\n`);
        parts.push(`${nextTask}\n`);
      } else {
        parts.push(`## ✅ All tasks complete!\n`);
        parts.push('Run verify_plan_execution to confirm.\n');
      }

      return {
        content: [{ type: 'text', text: parts.join('\n') }],
        details: {
          planName,
          taskStatus,
          percentage,
          nextTask,
          budget: status.budget,
        },
      };
    },
  });

  // ─── validate_task ─────────────────────────────────────────────
  pi.registerTool({
    name: 'validate_task',
    label: 'Validate Task',
    description: `Validate a specific task's completion quality.

**When to use:**
- After completing a task to verify quality
- To run syntax, logic, or integration checks
- To update validation status in status.json

**Validation types:**
- syntax: Basic syntax checks (brackets, quotes)
- logic: Code quality checks (TODOs, console.log)
- integration: Both syntax and logic checks`,
    promptSnippet: 'Validate task completion quality',
    promptGuidelines: [
      'Use validate_task after mark_task_done to verify quality',
      'syntax: fast checks, logic: quality checks, integration: both',
      'If validation fails, fix issues and re-validate',
    ],

    parameters: Type.Object({
      task_id: Type.String({ description: 'Task ID to validate (e.g. "1.1", "2.3")' }),
      validation_type: Type.Optional(
        Type.Union(
          [Type.Literal('syntax'), Type.Literal('logic'), Type.Literal('integration')],
          { description: 'Validation type: syntax, logic, or integration (default: integration)' },
        ),
      ),
      file_paths: Type.Optional(
        Type.Array(Type.String(), { description: 'Files to validate (relative to cwd)' }),
      ),
    }),

    async execute(toolCallId, params, signal, _onUpdate, ctx) {
      const cwd = ctx.cwd ?? process.cwd();
      if (signal?.aborted) throw new Error('Operation aborted');

      const plans = listPlans(cwd);
      const planName = plans.length > 0 ? plans[plans.length - 1] : null;

      if (!planName) {
        return {
          content: [{ type: 'text', text: 'No plans found.' }],
          details: { noPlansFound: true },
        };
      }

      const validationType = (params.validation_type as ValidationType) || 'integration';
      const filePaths = (params.file_paths as string[]) || [];

      if (filePaths.length === 0) {
        return {
          content: [
            {
              type: 'text',
              text: 'No files specified for validation. Provide file_paths parameter.',
            },
          ],
          details: { noFiles: true },
        };
      }

      const result = runValidation(cwd, planName, params.task_id as string, validationType, filePaths);

      const parts: string[] = [];
      parts.push(`# Validation: Task ${params.task_id}\n\n`);
      parts.push(`**Type:** ${validationType} | **Result:** ${result.passed ? '✅ PASSED' : '❌ FAILED'}\n\n`);

      if (result.checks.length > 0) {
        parts.push(`## Checks\n`);
        for (const check of result.checks) {
          parts.push(`- ${check.passed ? '✅' : '❌'} **${check.name}:** ${check.message}`);
        }
      }

      if (!result.passed) {
        parts.push(`\n## ⚠️ Action Required\n`);
        parts.push('Fix the issues above and re-validate.\n');
      }

      return {
        content: [{ type: 'text', text: parts.join('\n') }],
        details: result,
      };
    },
  });
}
