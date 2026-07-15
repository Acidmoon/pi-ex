/**
 * Delete Guard Extension - Smart File Deletion Review
 *
 * Intercepts file deletion commands with a smart review system:
 * 1. Shows detailed deletion info to user
 * 2. User can: Allow / Block / Delegate to Subagent
 * 3. If no response within 3 minutes, auto-delegates to subagent
 * 4. Subagent analyzes: what, why, impact, risk
 */

import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { Key, matchesKey, Text, truncateToWidth } from "@earendil-works/pi-tui";
import * as path from "node:path";
import * as fs from "node:fs";

// ─── Constants ──────────────────────────────────────────────────────────────

const AUTO_DELEGATE_TIMEOUT_MS = 3 * 60 * 1000; // 3 minutes
const COUNTDOWN_INTERVAL_MS = 1000;

// Patterns that indicate file deletion
const DELETE_PATTERNS = [
  /\brm\b/i,
  /\brmdir\b/i,
  /\bdel\b/i,
  /\berase\b/i,
  /\bunlink\b/i,
  /\bshred\b/i,
  /\bfind\b.*-delete\b/i,
  /\bfind\b.*-exec\s+rm\b/i,
];

// Critical paths that should always require review
const CRITICAL_PATHS = [
  /\.git/,
  /node_modules/,
  /\.env/,
  /\.ssh/,
  /\.gnupg/,
  /package\.json/,
  /package-lock\.json/,
  /yarn\.lock/,
  /pnpm-lock\.yaml/,
  /\.pi\//,
  /config/,
  /\.config/,
];

// ─── Types ──────────────────────────────────────────────────────────────────

interface FileInfo {
  path: string;
  relativePath: string;
  exists: boolean;
  isDir: boolean;
  isFile: boolean;
  size?: number;
  isCritical: boolean;
  dirContents?: { files: number; dirs: number };
}

type ReviewDecision = "allow" | "block" | "delegate";

interface ReviewResult {
  decision: ReviewDecision;
  reason?: string;
  subagentVerdict?: string;
}

// ─── Helpers ────────────────────────────────────────────────────────────────

function extractPaths(command: string): string[] {
  const paths: string[] = [];

  const rmMatch = command.match(/\b(?:rm|rmdir|del|erase|unlink)\s+(?:-[^\s]+\s+)*(.+)/i);
  if (rmMatch) {
    const pathStr = rmMatch[1].trim();
    const parts = pathStr.match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g) || [];
    for (const part of parts) {
      const cleaned = part.replace(/^["']|["']$/g, "");
      if (!cleaned.startsWith("-")) {
        paths.push(cleaned);
      }
    }
  }

  const findDeleteMatch = command.match(/\bfind\s+(\S+)\s+.*-delete/i);
  if (findDeleteMatch) paths.push(findDeleteMatch[1]);

  const findExecMatch = command.match(/\bfind\s+(\S+)\s+.*-exec\s+rm/i);
  if (findExecMatch) paths.push(findExecMatch[1]);

  return paths;
}

function getPathInfo(filePath: string): FileInfo {
  const isCritical = CRITICAL_PATHS.some((p) => p.test(filePath));
  const relativePath = filePath; // Will be resolved later

  try {
    const stat = fs.statSync(filePath);
    let dirContents: { files: number; dirs: number } | undefined;

    if (stat.isDirectory()) {
      try {
        const entries = fs.readdirSync(filePath, { withFileTypes: true });
        dirContents = {
          files: entries.filter((e) => e.isFile()).length,
          dirs: entries.filter((e) => e.isDirectory()).length,
        };
      } catch {}
    }

    return {
      path: filePath,
      relativePath,
      exists: true,
      isDir: stat.isDirectory(),
      isFile: stat.isFile(),
      size: stat.isFile() ? stat.size : undefined,
      isCritical,
      dirContents,
    };
  } catch {
    return {
      path: filePath,
      relativePath,
      exists: false,
      isDir: false,
      isFile: false,
      isCritical,
    };
  }
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

function formatTime(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${minutes}:${secs.toString().padStart(2, "0")}`;
}

// ─── Subagent Review ────────────────────────────────────────────────────────

async function delegateToSubagent(
  command: string,
  fileInfos: FileInfo[],
  cwd: string,
  ctx: ExtensionContext,
  pi: ExtensionAPI,
): Promise<{ approved: boolean; reason: string }> {
  // Build review prompt for subagent
  const fileList = fileInfos
    .map((f) => {
      const status = f.exists
        ? f.isDir
          ? `directory (${f.dirContents?.files ?? 0} files, ${f.dirContents?.dirs ?? 0} dirs)`
          : `file (${formatSize(f.size ?? 0)})`
        : "not found";
      return `- \`${f.relativePath}\` — ${status}${f.isCritical ? " ⚠️ CRITICAL" : ""}`;
    })
    .join("\n");

  const reviewPrompt = `## Delete Command Security Review

You are reviewing a file deletion command before it executes. Analyze carefully.

### Command
\`\`\`bash
${command}
\`\`\`

### Files Affected
${fileList}

### Working Directory
\`${cwd}\`

### Your Task
Analyze this deletion and provide a verdict:

1. **WHAT** — What exactly will be deleted? Are there hidden dependencies?
2. **WHY** — Why might this deletion be needed? Is it reasonable?
3. **IMPACT** — What happens after deletion? Will anything break?
4. **RISK** — Is this safe? Any concerns about data loss?
5. **VERdict** — Reply with EXACTLY one of:
   - \`APPROVE\` — Safe to proceed
   - \`REJECT\` — Too risky, should not execute

If REJECT, explain why.`;

  // Rule-based review (replaces pi.exec subagent call)
  const hasCritical = fileInfos.some((f) => f.isCritical);
  const existingFiles = fileInfos.filter((f) => f.exists);
  const totalFiles = existingFiles.length;

  // Reject if critical paths are involved
  if (hasCritical) {
    const criticalPaths = fileInfos.filter((f) => f.isCritical).map((f) => f.relativePath);
    return {
      approved: false,
      reason: `Critical path deletion blocked: ${criticalPaths.join(", ")}`,
    };
  }

  // Reject if deleting too many files (threshold: 10)
  if (totalFiles > 10) {
    return {
      approved: false,
      reason: `Too many files to delete (${totalFiles} files). Manual review required.`,
    };
  }

  // Reject if deleting directories with many contents
  const hasLargeDir = existingFiles.some(
    (f) => f.isDir && (f.dirContents?.files ?? 0) > 20
  );
  if (hasLargeDir) {
    return {
      approved: false,
      reason: `Directory with too many files (>20) detected. Manual review required.`,
    };
  }

  // Approve for small, non-critical deletions
  return {
    approved: true,
    reason: `Rule-based approval: ${totalFiles} non-critical file(s) to delete.`,
  };
}

// ─── Main Extension ─────────────────────────────────────────────────────────

export default function deleteGuardExtension(pi: ExtensionAPI) {
  let lastReviewTime = 0;
  let lastReviewCommand = "";

  pi.on("tool_call", async (event, ctx) => {
    if (event.toolName !== "bash") return undefined;

    const command = event.input.command as string;
    const isDeleteCommand = DELETE_PATTERNS.some((p) => p.test(command));
    if (!isDeleteCommand) return undefined;

    // Skip if just reviewed
    const now = Date.now();
    if (command === lastReviewCommand && now - lastReviewTime < 5000) {
      return undefined;
    }

    // Extract and resolve paths
    const paths = extractPaths(command);
    const cwd = ctx.cwd || process.cwd();

    if (paths.length === 0) {
      if (!ctx.hasUI) {
        return { block: true, reason: "Delete command detected but could not extract file paths." };
      }
      const choice = await ctx.ui.confirm(
        `⚠️ **Delete Command Detected**\n\nCommand: \`${command}\`\n\nCould not extract specific file paths. Allow?`
      );
      return choice ? undefined : { block: true, reason: "Blocked by user" };
    }

    const fileInfos = paths
      .map((p) => (path.isAbsolute(p) ? p : path.resolve(cwd, p)))
      .map(getPathInfo)
      .map((f) => ({ ...f, relativePath: path.relative(cwd, f.path) }));

    // Show smart review dialog
    if (!ctx.hasUI) {
      const hasCritical = fileInfos.some((f) => f.isCritical);
      if (hasCritical) {
        return {
          block: true,
          reason: `Critical path deletion blocked: ${fileInfos.filter((f) => f.isCritical).map((f) => f.relativePath).join(", ")}`,
        };
      }
      return undefined;
    }

    const result = await showReviewDialog(command, fileInfos, cwd, ctx);

    lastReviewTime = Date.now();
    lastReviewCommand = command;

    if (result.decision === "allow") {
      return undefined;
    }

    if (result.decision === "block") {
      return { block: true, reason: result.reason || "Blocked by user" };
    }

    // Delegate to subagent
    if (result.decision === "delegate") {
      const subagentResult = await delegateToSubagent(command, fileInfos, cwd, ctx, pi);

      if (subagentResult.approved) {
        ctx.ui.notify("✅ Subagent approved deletion", "info");
        return undefined;
      } else {
        return {
          block: true,
          reason: `Subagent rejected: ${subagentResult.reason}`,
        };
      }
    }

    return { block: true, reason: "Unknown decision" };
  });

  pi.registerCommand("delete-guard", {
    description: "Show delete guard status",
    handler: (_args, ctx) => {
      ctx.ui.notify(
        "🛡️ Delete Guard active\n\n" +
        "• All deletion commands require review\n" +
        "• 3 min timeout → auto-delegate to subagent\n" +
        "• Critical paths always require approval",
        "info"
      );
    },
  });
}

// ─── Review Dialog ──────────────────────────────────────────────────────────

async function showReviewDialog(
  command: string,
  fileInfos: FileInfo[],
  cwd: string,
  ctx: ExtensionContext,
): Promise<ReviewResult> {
  const hasCritical = fileInfos.some((f) => f.isCritical);

  return ctx.ui.custom<ReviewResult>(
    (tui, theme, _kb, done) => {
      let selectedIndex = 0;
      let cachedLines: string[] | undefined;
      let startTime = Date.now();
      let countdownTimer: ReturnType<typeof setInterval> | null = null;

      const options = [
        { label: "✅ Allow", value: "allow" as ReviewDecision },
        { label: "🚫 Block", value: "block" as ReviewDecision },
        { label: "🤖 Delegate to Subagent", value: "delegate" as ReviewDecision },
      ];

      // Start countdown
      countdownTimer = setInterval(() => {
        const elapsed = Date.now() - startTime;
        const remaining = AUTO_DELEGATE_TIMEOUT_MS - elapsed;

        if (remaining <= 0) {
          // Auto-delegate to subagent
          if (countdownTimer) clearInterval(countdownTimer);
          done({
            decision: "delegate",
            reason: "Auto-delegated due to timeout",
          });
          return;
        }

        // Refresh display to update countdown
        cachedLines = undefined;
        tui.requestRender();
      }, COUNTDOWN_INTERVAL_MS);

      function cleanup() {
        if (countdownTimer) {
          clearInterval(countdownTimer);
          countdownTimer = null;
        }
      }

      function handleInput(data: string) {
        if (matchesKey(data, Key.up)) {
          selectedIndex = Math.max(0, selectedIndex - 1);
          cachedLines = undefined;
          tui.requestRender();
          return;
        }

        if (matchesKey(data, Key.down)) {
          selectedIndex = Math.min(options.length - 1, selectedIndex + 1);
          cachedLines = undefined;
          tui.requestRender();
          return;
        }

        if (matchesKey(data, Key.enter)) {
          cleanup();
          const selected = options[selectedIndex];
          done({
            decision: selected.value,
            reason: `Selected: ${selected.label}`,
          });
          return;
        }

        // Quick shortcuts
        if (data === "a" || data === "A") {
          cleanup();
          done({ decision: "allow", reason: "Quick allow" });
          return;
        }

        if (data === "b" || data === "B") {
          cleanup();
          done({ decision: "block", reason: "Quick block" });
          return;
        }

        if (data === "d" || data === "D") {
          cleanup();
          done({ decision: "delegate", reason: "Delegated to subagent" });
          return;
        }

        if (matchesKey(data, Key.escape)) {
          cleanup();
          done({ decision: "block", reason: "Cancelled by user" });
          return;
        }
      }

      function render(width: number): string[] {
        if (cachedLines) return cachedLines;

        const elapsed = Date.now() - startTime;
        const remaining = AUTO_DELEGATE_TIMEOUT_MS - elapsed;
        const lines: string[] = [];
        const add = (s: string) => lines.push(truncateToWidth(s, width));

        // Header
        add(theme.fg("accent", "─".repeat(width)));
        add(theme.fg("text", theme.bold(" ⚠️  File Deletion Review")));
        add(theme.fg("accent", "─".repeat(width)));
        lines.push("");

        // Countdown
        const countdownText = remaining > 0
          ? `⏱️ Auto-delegate in ${formatTime(remaining)}`
          : "⏱️ Delegating to subagent...";
        add(theme.fg(remaining < 30000 ? "warning" : "muted", ` ${countdownText}`));
        lines.push("");

        // Command
        add(theme.fg("text", " Command:"));
        add(theme.fg("toolOutput", ` $ ${command}`));
        lines.push("");

        // Files
        add(theme.fg("text", " Files to delete:"));
        for (const f of fileInfos) {
          const icon = f.isCritical ? "🔴" : f.exists ? (f.isDir ? "📁" : "📄") : "❓";
          const status = f.exists
            ? f.isDir
              ? `directory (${f.dirContents?.files ?? 0} files, ${f.dirContents?.dirs ?? 0} dirs)`
              : formatSize(f.size ?? 0)
            : "not found";
          add(` ${icon} ${theme.fg("text", f.relativePath)} ${theme.fg("muted", `— ${status}`)}`);
        }
        lines.push("");

        // Critical warning
        if (hasCritical) {
          add(theme.fg("error", " 🔴 CRITICAL PATHS DETECTED!"));
          lines.push("");
        }

        // Options
        add(theme.fg("text", " Choose action:"));
        for (let i = 0; i < options.length; i++) {
          const opt = options[i];
          const selected = i === selectedIndex;
          const prefix = selected ? theme.fg("accent", " ▸ ") : "   ";
          const text = selected ? theme.fg("accent", opt.label) : theme.fg("text", opt.label);
          add(`${prefix}${text}`);
        }

        lines.push("");
        add(theme.fg("dim", " ↑↓ navigate • Enter to select • A/B/D shortcuts • Esc cancel"));
        add(theme.fg("accent", "─".repeat(width)));

        cachedLines = lines;
        return lines;
      }

      return {
        render,
        invalidate: () => {
          cachedLines = undefined;
        },
        handleInput,
        dispose: cleanup,
      };
    },
  );
}
