import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Container, Text } from "@earendil-works/pi-tui";
import { Type } from "typebox";
import { spawn, spawnSync } from "child_process";
import { randomBytes } from "node:crypto";
import { createWriteStream } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// ── Constants ──────────────────────────────────────────────────────────────

const DEFAULT_MAX_LINES = 2000;
const DEFAULT_MAX_BYTES = 50 * 1024; // 50KB
const UPDATE_THROTTLE_MS = 100;

// ── PowerShell detection (lazy, cached) ─────────────────────────────────────

interface PwshInfo {
  path: string;
  edition: "desktop" | "core" | null; // desktop = 5.1, core = 7+
  version: string | null;
}

let _cachedPwsh: PwshInfo | null | undefined = undefined;

function detectPwsh(): PwshInfo | null {
  if (_cachedPwsh !== undefined) return _cachedPwsh;

  const isWindows = process.platform === "win32";

  // Try pwsh first (PowerShell 7+, cross-platform), then powershell (5.1, Windows-only)
  const candidates: { bin: string; edition: "core" | "desktop" }[] = [
    { bin: "pwsh", edition: "core" },
  ];
  if (isWindows) {
    candidates.push({ bin: "powershell.exe", edition: "desktop" });
  }

  for (const { bin, edition } of candidates) {
    try {
      // verify the binary exists on PATH (platform-aware)
      const whichCmd = isWindows ? "where" : "which";
      const which = spawnSync(whichCmd, [bin], {
        encoding: "utf-8",
        timeout: 5000,
        windowsHide: true,
      });
      if (which.status !== 0 || !which.stdout?.trim()) continue;
      const exePath = which.stdout.trim().split(/\r?\n/)[0];

      // get version
      const ver = spawnSync(exePath, [
        "-NoProfile",
        "-Command",
        "$PSVersionTable.PSVersion.ToString()",
      ], {
        encoding: "utf-8",
        timeout: 8000,
        windowsHide: true,
      });
      const version = ver.status === 0 ? ver.stdout.trim() : null;

      _cachedPwsh = { path: exePath, edition, version };
      return _cachedPwsh;
    } catch {
      // try next candidate
    }
  }
  _cachedPwsh = null;
  return null;
}

// ── Edition-specific prompt fragments ───────────────────────────────────────

function getEditionSection(): string {
  const pwsh = detectPwsh();
  if (!pwsh) {
    return `PowerShell edition: unknown — assume Windows PowerShell 5.1 for compatibility
  - Do NOT use \`&&\`, \`||\`, ternary \`?:\`, null-coalescing \`??\`, or null-conditional \`?.\`. These are PowerShell 7+ only and parser-error on 5.1.
  - To chain commands conditionally: \`A; if ($?) { B }\`. Unconditionally: \`A; B\`.`;
  }
  if (pwsh.edition === "desktop") {
    return `PowerShell edition: Windows PowerShell 5.1 (${pwsh.version ?? "powershell.exe"})
  - Pipeline chain operators \`&&\` and \`||\` are NOT available — they cause a parser error. To run B only if A succeeds: \`A; if ($?) { B }\`. To chain unconditionally: \`A; B\`.
  - Ternary (\`?:\`), null-coalescing (\`??\`), and null-conditional (\`?.\`) operators are NOT available. Use \`if/else\` and explicit \`$null -eq\` checks instead.
  - Avoid \`2>&1\` on native executables. In 5.1, redirecting a native command's stderr inside PowerShell wraps each line in an ErrorRecord and sets \`$?\` to \`$false\` even when the exe returned exit code 0.
  - Default file encoding is UTF-16 LE (with BOM). When writing files other tools will read, pass \`-Encoding utf8\` to \`Out-File\`/\`Set-Content\`.
  - \`ConvertFrom-Json\` returns a PSCustomObject, not a hashtable. \`-AsHashtable\` is not available.`;
  }
  return `PowerShell edition: PowerShell 7+ (${pwsh.version ?? "pwsh"})
  - Pipeline chain operators \`&&\` and \`||\` ARE available and work like bash. Prefer \`cmd1 && cmd2\` over \`cmd1; cmd2\` when cmd2 should only run if cmd1 succeeds.
  - Ternary (\`$cond ? $a : $b\`), null-coalescing (\`??\`), and null-conditional (\`?.\`) operators are available.
  - Default file encoding is UTF-8 without BOM.`;
}

// ── Output truncation helpers ───────────────────────────────────────────────

function byteLength(text: string): number {
  return Buffer.byteLength(text, "utf-8");
}

interface TruncationInfo {
  content: string;
  truncated: boolean;
  truncatedBy: "lines" | "bytes" | null;
  totalLines: number;
  totalBytes: number;
  outputLines: number;
  outputBytes: number;
  lastLinePartial: boolean;
}

function truncateTail(content: string): TruncationInfo {
  const totalBytes = byteLength(content);
  const lines = content ? content.split("\n") : [];
  // trim trailing empty element if content ends with \n
  if (content.endsWith("\n")) lines.pop();
  const totalLines = lines.length;

  if (totalLines <= DEFAULT_MAX_LINES && totalBytes <= DEFAULT_MAX_BYTES) {
    return {
      content,
      truncated: false,
      truncatedBy: null,
      totalLines,
      totalBytes,
      outputLines: totalLines,
      outputBytes: totalBytes,
      lastLinePartial: false,
    };
  }

  const outputLinesArr: string[] = [];
  let outputBytesCount = 0;
  let truncatedBy: "lines" | "bytes" = "lines";
  let lastLinePartial = false;

  for (let i = lines.length - 1; i >= 0 && outputLinesArr.length < DEFAULT_MAX_LINES; i--) {
    const line = lines[i];
    const lineBytes = byteLength(line) + (outputLinesArr.length > 0 ? 1 : 0); // +1 for \n
    if (outputBytesCount + lineBytes > DEFAULT_MAX_BYTES) {
      truncatedBy = "bytes";
      if (outputLinesArr.length === 0) {
        // Take the tail of the first line
        const buf = Buffer.from(line, "utf-8");
        const start = Math.max(0, buf.length - DEFAULT_MAX_BYTES);
        let s = start;
        while (s < buf.length && (buf[s] & 0xc0) === 0x80) s++;
        outputLinesArr.unshift(buf.slice(s).toString("utf-8"));
        outputBytesCount = byteLength(outputLinesArr[0]);
        lastLinePartial = true;
      }
      break;
    }
    outputLinesArr.unshift(line);
    outputBytesCount += lineBytes;
  }
  if (outputLinesArr.length >= DEFAULT_MAX_LINES && outputBytesCount <= DEFAULT_MAX_BYTES) {
    truncatedBy = "lines";
  }

  return {
    content: outputLinesArr.join("\n"),
    truncated: true,
    truncatedBy,
    totalLines,
    totalBytes,
    outputLines: outputLinesArr.length,
    outputBytes: outputBytesCount,
    lastLinePartial,
  };
}

// ── Temp file for large output ──────────────────────────────────────────────

function makeTempPath(): string {
  const id = randomBytes(8).toString("hex");
  return join(tmpdir(), `pi-pwsh-${id}.log`);
}

// ── Duration formatting ─────────────────────────────────────────────────────

function formatDuration(ms: number): string {
  return `${(ms / 1000).toFixed(1)}s`;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
}

// ── Exit code semantics for external commands ───────────────────────────────

function interpretExitCode(command: string, code: number): { isError: boolean; message?: string } {
  const firstToken = command.trim().split(/\s+/)[0]?.toLowerCase().replace(/\.exe$/, "") ?? "";
  // grep / rg / findstr: 0 = match, 1 = no match, 2+ = error
  if (firstToken === "grep" || firstToken === "rg" || firstToken === "findstr") {
    if (code === 1) return { isError: false, message: "No matches found" };
    if (code >= 2) return { isError: true, message: `Search error (exit code ${code})` };
    return { isError: false };
  }
  // robocopy: 0-7 = success, 8+ = error
  if (firstToken === "robocopy") {
    if (code >= 8) return { isError: true, message: `Robocopy errors (exit code ${code})` };
    return { isError: false, message: code === 0 ? "No files copied (already in sync)" : "Robocopy completed successfully" };
  }
  // default: only 0 is success
  return { isError: code !== 0 };
}

// ── Tool definition ─────────────────────────────────────────────────────────

const pwshSchema = Type.Object({
  command: Type.String({ description: "The PowerShell command to execute" }),
  timeout: Type.Optional(Type.Number({ description: "Timeout in seconds (optional, no default timeout)" })),
  description: Type.Optional(Type.String({ description: "Clear, concise description of what this command does in active voice" })),
});

export default function (pi: ExtensionAPI) {
  const pwshInfo = detectPwsh();
  const editionSection = getEditionSection();

  const hasPwsh = pwshInfo !== null;
  const availabilityNote = hasPwsh
    ? `Detected: ${pwshInfo.path} (${pwshInfo.edition === "core" ? "PowerShell 7+" : "Windows PowerShell 5.1"}, ${pwshInfo.version})`
    : "PowerShell not detected on this system. Install PowerShell 7+ (winget install Microsoft.PowerShell) or enable Windows PowerShell 5.1.";

  pi.registerTool({
    name: "pwsh",
    label: "pwsh",
    description: `Execute a PowerShell command in the current working directory. Returns stdout and stderr. Output is truncated to last ${DEFAULT_MAX_LINES} lines or ${DEFAULT_MAX_BYTES / 1024}KB (whichever is hit first). If truncated, full output is saved to a temp file. Optionally provide a timeout in seconds.

${availabilityNote}

IMPORTANT: This tool is for terminal operations via PowerShell: git, npm, docker, and PS cmdlets. DO NOT use it for file operations (reading, writing, editing, searching, finding files) - use the specialized tools for this instead.

On Windows, prefer pwsh over bash. pwsh handles Windows paths (C:\\...) natively, while bash requires fragile path translation. Use pwsh for all terminal commands on Windows unless you specifically need a bash-only feature.

${editionSection}`,

    promptSnippet: "Execute PowerShell commands",

    promptGuidelines: [
      "Use pwsh when you need to run PowerShell cmdlets or Windows-native commands",
      "PowerShell Syntax Notes:",
      "  - Variables use $ prefix: $myVar = \"value\"",
      "  - Escape character is backtick (`), not backslash",
      "  - Use Verb-Noun cmdlet naming: Get-ChildItem, Set-Location, New-Item, Remove-Item",
      "  - Common aliases: ls (Get-ChildItem), cd (Set-Location), cat (Get-Content), rm (Remove-Item)",
      "  - Pipe operator | works similarly to bash but passes objects, not text",
      "  - String interpolation: \"Hello $name\" or \"Hello $($obj.Property)\"",
      "  - Registry access uses PSDrive prefixes: HKLM:\\SOFTWARE\\..., HKCU:\\... — NOT raw HKEY_LOCAL_MACHINE\\...",
      "  - Environment variables: read with $env:NAME, set with $env:NAME = \"value\"",
      "  - Call native exe with spaces in path via call operator: & \"C:\\Program Files\\App\\app.exe\" arg1 arg2",
      "Interactive and blocking commands (will hang — this tool runs with -NonInteractive):",
      "  - NEVER use Read-Host, Get-Credential, Out-GridView, $Host.UI.PromptForChoice, or pause",
      "  - Destructive cmdlets (Remove-Item, Stop-Process, Clear-Content, etc.) may prompt. Add -Confirm:$false when you intend the action to proceed. Use -Force for read-only/hidden items.",
      "  - Never use git rebase -i, git add -i, or commands that open an interactive editor",
      "Passing multiline strings to native executables (commit messages, file content):",
      "  - Use a single-quoted here-string so PowerShell does not expand $ or backticks:",
      "    git commit -m @'",
      "    Commit message here.",
      "    '@",
      "  - The closing '@ MUST be at column 0 (no leading whitespace) on its own line.",
      "  - For arguments containing -, @, or other characters PowerShell parses as operators, use the stop-parsing token: git log --% --format=%H",
      "When issuing multiple commands:",
      "  - If the commands are independent and can run in parallel, make multiple pwsh tool calls in a single message.",
      "  - If the commands depend on each other and must run sequentially, chain them in a single pwsh call using ; (or &&/|| on PowerShell 7+).",
      "  - Use ; only when you need to run commands sequentially but don't care if earlier commands fail.",
      "  - DO NOT use newlines to separate commands (newlines are ok in quoted strings and here-strings)",
      "Avoid using PowerShell for operations that have dedicated tools:",
      "  - File search: Use find (NOT Get-ChildItem -Recurse)",
      "  - Content search: Use grep (NOT Select-String)",
      "  - Read files: Use read (NOT Get-Content)",
      "  - Edit files: Use edit",
      "  - Write files: Use write (NOT Set-Content/Out-File)",
      "  - Communication: Output text directly (NOT Write-Output/Write-Host)",
      "For git commands:",
      "  - Prefer to create a new commit rather than amending an existing commit.",
      "  - Before running destructive operations (git reset --hard, git push --force, git checkout --), consider safer alternatives.",
      "  - Never skip hooks (--no-verify) or bypass signing unless explicitly asked.",
      "Do NOT prefix commands with cd or Set-Location — the working directory is already set automatically.",
      "Avoid unnecessary Start-Sleep commands — if a command is long-running, just run it. Do not sleep between independent commands.",
    ],

    parameters: pwshSchema,

    async execute(_toolCallId, params, signal, onUpdate, ctx) {
      const cwd = ctx.cwd ?? process.cwd();

      // ── Detect PowerShell ──────────────────────────────────────────────
      const pwsh = detectPwsh();
      if (!pwsh) {
        throw new Error(
          "PowerShell is not available on this system.\n\n" +
          "Install PowerShell 7+:\n" +
          "  winget install Microsoft.PowerShell\n" +
          "Or enable Windows PowerShell 5.1 via Windows Features."
        );
      }

      const { command, timeout, description: _desc } = params;

      // ── Abort check ────────────────────────────────────────────────────
      if (signal?.aborted) throw new Error("aborted");

      // ── Build the PS command ───────────────────────────────────────────
      // Use UTF-8 encoding + stop on first error (like bash -e)
      const psScript = [
        "$OutputEncoding = [Console]::OutputEncoding = [Text.Encoding]::UTF8",
        "$ErrorActionPreference = 'Continue'",
        command,
      ].join("\n");

      // ── Spawn ──────────────────────────────────────────────────────────
      const child = spawn(pwsh.path, [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        psScript,
      ], {
        cwd,
        env: { ...process.env },
        stdio: ["ignore", "pipe", "pipe"],
        windowsHide: true,
      });

      // ── Output accumulation ────────────────────────────────────────────
      let rawChunks: Buffer[] = [];
      let fullText = "";
      let tempFilePath: string | undefined;
      let tempStream: ReturnType<typeof createWriteStream> | undefined;
      let totalRawBytes = 0;

      const ensureTempFile = () => {
        if (tempFilePath) return;
        tempFilePath = makeTempPath();
        tempStream = createWriteStream(tempFilePath);
        for (const chunk of rawChunks) tempStream.write(chunk);
        rawChunks = [];
      };

      let updateTimer: ReturnType<typeof setTimeout> | undefined;
      let updateDirty = false;
      let lastUpdateAt = 0;

      const emitUpdate = () => {
        if (!onUpdate || !updateDirty) return;
        updateDirty = false;
        lastUpdateAt = Date.now();

        const trunc = truncateTail(fullText);
        if (trunc.truncated) ensureTempFile();

        onUpdate({
          content: [{ type: "text", text: trunc.content || "" }],
          details: {
            truncation: trunc.truncated ? trunc : undefined,
            fullOutputPath: tempFilePath,
          },
        });
      };

      const scheduleUpdate = () => {
        if (!onUpdate) return;
        updateDirty = true;
        const delay = UPDATE_THROTTLE_MS - (Date.now() - lastUpdateAt);
        if (delay <= 0) {
          if (updateTimer) { clearTimeout(updateTimer); updateTimer = undefined; }
          emitUpdate();
          return;
        }
        if (!updateTimer) {
          updateTimer = setTimeout(() => {
            updateTimer = undefined;
            emitUpdate();
          }, delay);
        }
      };

      const handleData = (data: Buffer) => {
        totalRawBytes += data.length;
        fullText += data.toString("utf-8");

        if (tempStream) {
          tempStream.write(data);
        } else if (totalRawBytes > DEFAULT_MAX_BYTES || (fullText.match(/\n/g) || []).length > DEFAULT_MAX_LINES) {
          ensureTempFile();
        } else {
          rawChunks.push(data);
        }

        scheduleUpdate();
      };

      child.stdout?.on("data", handleData);
      child.stderr?.on("data", handleData);

      // ── Abort handling ─────────────────────────────────────────────────
      const onAbort = () => {
        if (child.pid) {
          try {
            // Kill the process tree on Windows
            spawn("taskkill", ["/F", "/T", "/PID", String(child.pid)], {
              stdio: "ignore",
              detached: true,
              windowsHide: true,
            });
          } catch { /* best effort */ }
        }
      };

      if (signal) {
        if (signal.aborted) onAbort();
        else signal.addEventListener("abort", onAbort, { once: true });
      }

      // ── Timeout ────────────────────────────────────────────────────────
      let timedOut = false;
      let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
      if (timeout !== undefined && timeout > 0) {
        timeoutHandle = setTimeout(() => {
          timedOut = true;
          onAbort();
        }, timeout * 1000);
      }

      // ── Wait for completion ────────────────────────────────────────────
      const startedAt = Date.now();

      try {
        const exitCode: number | null = await new Promise((resolve, reject) => {
          child.on("close", (code) => resolve(code));
          child.on("error", (err) => reject(err));
        });

        // Clear timers
        if (updateTimer) clearTimeout(updateTimer);
        if (timeoutHandle) clearTimeout(timeoutHandle);
        if (signal) signal.removeEventListener("abort", onAbort);

        // Check abort/timeout
        if (signal?.aborted) {
          throw new Error(
            (fullText ? fullText.trim() + "\n\n" : "") + "Command aborted"
          );
        }
        if (timedOut) {
          throw new Error(
            (fullText ? fullText.trim() + "\n\n" : "") + `Command timed out after ${timeout} seconds`
          );
        }

        // Close temp file stream
        if (tempStream) {
          await new Promise<void>((res, rej) => {
            tempStream!.once("finish", res);
            tempStream!.once("error", rej);
            tempStream!.end();
          });
        }

        // Build final output
        const trunc = truncateTail(fullText);
        let text = trunc.content || "(no output)";
        let details: Record<string, unknown> = {};

        if (trunc.truncated) {
          details = { truncation: trunc, fullOutputPath: tempFilePath };
          const startLine = trunc.totalLines - trunc.outputLines + 1;
          const endLine = trunc.totalLines;
          if (trunc.lastLinePartial) {
            text += `\n\n[Showing last ${formatSize(trunc.outputBytes)} of line ${endLine}. Full output: ${tempFilePath}]`;
          } else if (trunc.truncatedBy === "lines") {
            text += `\n\n[Showing lines ${startLine}-${endLine} of ${trunc.totalLines}. Full output: ${tempFilePath}]`;
          } else {
            text += `\n\n[Showing lines ${startLine}-${endLine} of ${trunc.totalLines} (${formatSize(DEFAULT_MAX_BYTES)} limit). Full output: ${tempFilePath}]`;
          }
        }

        // Exit code interpretation
        const elapsed = Date.now() - startedAt;
        if (exitCode !== 0 && exitCode !== null) {
          const semantic = interpretExitCode(command, exitCode);
          const prefix = semantic.message ? `${semantic.message} (exit code ${exitCode}). ` : `Command exited with code ${exitCode}. `;
          const suffix = `Took ${formatDuration(elapsed)}.`;
          if (semantic.isError) {
            throw new Error((text ? text + "\n\n" : "") + prefix + suffix);
          }
          // Non-error non-zero (e.g. grep no match): include as info
          text = text ? text + "\n\n" + prefix + suffix : prefix + suffix;
        }

        return {
          content: [{ type: "text", text }],
          details,
        };

      } finally {
        if (updateTimer) clearTimeout(updateTimer);
        if (timeoutHandle) clearTimeout(timeoutHandle);
        if (signal) signal.removeEventListener("abort", onAbort);
      }
    },

    renderCall(args: any, theme, context) {
      const state = context.state;
      if (context.executionStarted && state.startedAt === undefined) {
        state.startedAt = Date.now();
      }
      const cmd = args?.command ?? "";
      const timeout = args?.timeout;
      const timeoutSuffix = timeout ? theme.fg("muted", ` (timeout ${timeout}s)`) : "";
      const text = context.lastComponent ?? new Text("", 0, 0);
      text.setText(theme.fg("toolTitle", theme.bold(`PS> ${cmd}`)) + timeoutSuffix);
      return text;
    },

    renderResult(result, options, theme, context) {
      const component = (context.lastComponent as any) ?? new Container();

      if (!options.isPartial) {
        component.clear();
        const output = result.content?.[0]?.text ?? "";
        if (output && options.expanded) {
          component.addChild(new Text("\n" + output, 0, 0));
        } else if (output) {
          // Compact view: show last 5 lines
          const lines = output.split("\n");
          const preview = lines.slice(-5).join("\n");
          if (lines.length > 5) {
            component.addChild(new Text(`\n... (${lines.length - 5} earlier lines, expand to view)\n${preview}`, 0, 0));
          } else {
            component.addChild(new Text("\n" + preview, 0, 0));
          }
        }
        if (result.details?.fullOutputPath) {
          component.addChild(new Text(`\n[Full output: ${result.details.fullOutputPath}]`, 0, 0));
        }
      }
      component.invalidate();
      return component;
    },
  });
}
