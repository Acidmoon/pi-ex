/**
 * GitHub URL handler — detects GitHub URLs and clones repos locally.
 * Returns file tree + README content instead of raw HTML.
 */

import { execSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmdirSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const CLONE_ROOT = join(tmpdir(), "pi-github-repos");
const CLONE_TIMEOUT_MS = 30_000;
const MAX_REPO_SIZE_MB = 350;
const MAX_TREE_DEPTH = 3;

interface GitHubResult {
  type: "github";
  localPath: string;
  readme: string | null;
  tree: string;
  repoName: string;
}

/**
 * Check if URL is a GitHub repo URL (not issues/PRs/wiki).
 */
export function isGithubRepoUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.hostname !== "github.com") return false;
    // Only match repo root, /tree/, /blob/
    const pathParts = parsed.pathname.split("/").filter(Boolean);
    if (pathParts.length < 2) return false;
    // Exclude issues, PRs, wiki, releases, etc.
    const excluded = new Set(["issues", "pull", "wiki", "releases", "actions", "projects", "settings", "discussions", "security"]);
    if (pathParts.length >= 3 && excluded.has(pathParts[2])) return false;
    return true;
  } catch {
    return false;
  }
}

/**
 * Generate safe directory name from GitHub URL.
 */
function repoDirName(url: string): string {
  const parsed = new URL(url);
  const parts = parsed.pathname.split("/").filter(Boolean);
  const org = parts[0] || "unknown";
  const repo = (parts[1] || "repo").replace(/\.git$/, "");
  return `${org}_${repo}`;
}

/**
 * Generate file tree (with depth limit).
 */
function generateTree(dir: string, prefix = "", depth = 0): string {
  if (depth > MAX_TREE_DEPTH) return "";
  const entries = existsSync(dir) ? readdirSync(dir, { withFileTypes: true }) : [];
  let result = "";
  // Sort: dirs first, then files
  entries.sort((a: { name: string }, b: { name: string }) => {
    if (a.isDirectory?.() && !b.isDirectory?.()) return -1;
    if (!a.isDirectory?.() && b.isDirectory?.()) return 1;
    return a.name.localeCompare(b.name);
  });

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const isLast = i === entries.length - 1;
    const connector = isLast ? "└── " : "├── ";
    const childPrefix = prefix + (isLast ? "    " : "│   ");

    result += prefix + connector + entry.name + "\n";
    if (entry.isDirectory?.()) {
      result += generateTree(join(dir, entry.name), childPrefix, depth + 1);
    }
  }
  return result;
}

/**
 * Clone GitHub repo and return structured result.
 */
export async function cloneGithubRepo(
  url: string,
  signal?: AbortSignal,
): Promise<GitHubResult> {
  if (!isGithubRepoUrl(url)) {
    throw new Error(`Not a GitHub repo URL: ${url}`);
  }

  const dirName = repoDirName(url);
  const localPath = join(CLONE_ROOT, dirName);

  // Check cache
  if (existsSync(localPath)) {
    const readme = findReadme(localPath);
    const tree = `GitHub Repo: ${dirName}\nLocal Path: ${localPath}\n\n` + generateTree(localPath);
    return { type: "github", localPath, readme, tree, repoName: dirName };
  }

  // Check abort
  if (signal?.aborted) throw new Error("Operation aborted");

  // Clone
  if (!existsSync(CLONE_ROOT)) mkdirSync(CLONE_ROOT, { recursive: true });

  try {
    execSync(`git clone --depth 1 "${url}" "${localPath}"`, {
      timeout: CLONE_TIMEOUT_MS,
      stdio: "pipe",
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`Failed to clone GitHub repo: ${msg}`);
  }

  if (signal?.aborted) {
    // Clean up partial clone
    try { rmdirSync(localPath, { recursive: true }); } catch { /* ignore */ }
    throw new Error("Operation aborted");
  }

  const readme = findReadme(localPath);
  const tree = `GitHub Repo: ${dirName}\nLocal Path: ${localPath}\n\n` + generateTree(localPath);

  return { type: "github", localPath, readme, tree, repoName: dirName };
}

function findReadme(dir: string): string | null {
  const files = existsSync(dir) ? readdirSync(dir) : [];
  const readmeFile = files.find((f: string) => f.toLowerCase().startsWith("readme"));
  if (readmeFile) {
    try {
      return readFileSync(join(dir, readmeFile), "utf-8").slice(0, 10_000);
    } catch {
      return null;
    }
  }
  return null;
}
