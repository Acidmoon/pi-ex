import * as path from 'node:path';
import * as fs from 'node:fs';
import { execFile } from 'node:child_process';

/**
 * Resolve the path to a Python script bundled with this extension.
 * The scripts live in the `scripts/` directory next to index.ts.
 */
export function getScriptPath(extDir: string, scriptName: string): string {
  return path.join(extDir, 'scripts', scriptName);
}

/**
 * Run a Python script and return stdout.
 * Times out after `timeoutMs` and rejects on non-zero exit.
 */
export function runPython(
  extDir: string,
  scriptName: string,
  args: string[],
  timeoutMs: number = 30000,
  signal?: AbortSignal,
): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const scriptPath = getScriptPath(extDir, scriptName);

    // Find python in PATH
    const pythonCmd = process.platform === 'win32' ? 'python' : 'python3';

    const child = execFile(pythonCmd, [scriptPath, ...args], {
      timeout: timeoutMs,
      maxBuffer: 512 * 1024, // 512KB
      windowsHide: true,
      signal,
      env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
    });

    let stdout = '';
    let stderr = '';

    child.stdout?.on('data', (data: Buffer) => {
      stdout += data.toString('utf-8');
    });

    child.stderr?.on('data', (data: Buffer) => {
      stderr += data.toString('utf-8');
    });

    child.on('close', (code) => {
      if (code !== 0) {
        reject(new Error(stderr.trim() || stdout.trim() || `Python script exited with code ${code}`));
      } else {
        resolve({ stdout, stderr });
      }
    });

    child.on('error', (err) => {
      reject(new Error(`Failed to run python: ${err.message}. Is Python installed?`));
    });
  });
}

/**
 * Generate a temp directory path for unpack operations.
 */
export function getTempDir(cwd: string, base: string): string {
  return path.join(cwd, '.pi', 'tmp', `${base}-${Date.now().toString(36)}`);
}

/**
 * Ensure .pi/tmp exists.
 */
export function ensureTmpDir(cwd: string): string {
  const tmp = path.join(cwd, '.pi', 'tmp');
  fs.mkdirSync(tmp, { recursive: true });
  return tmp;
}
