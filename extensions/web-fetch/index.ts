/**
 * web_fetch tool for pi - Fetches web page content and returns as markdown.
 * Based on Claude Code's WebFetchTool implementation, adapted for pi's extension API.
 *
 * Features:
 * - Fetches URL content and converts HTML to markdown
 * - Handles same-host redirects automatically (www redirects)
 * - 15-minute in-memory cache for repeated URLs
 * - Content truncated at 100K chars to avoid token overflow
 * - Supports AbortSignal for cancellation
 * - No external dependencies (built-in HTML-to-Markdown converter)
 */

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { Text } from "@earendil-works/pi-tui";
import { htmlToMarkdown } from "./html-to-markdown.js";
import { isGithubRepoUrl, cloneGithubRepo } from "./github-clone.js";
import { isPdfContentType, isPdfUrl, extractPdf } from "./pdf-extract.js";

// ============================================================
// Constants
// ============================================================

/** Max content length returned to the LLM (chars) */
const MAX_CONTENT_LENGTH = 100_000;

/** Max URL length */
const MAX_URL_LENGTH = 2_000;

/** Max HTTP response body size (10MB) */
const MAX_HTTP_CONTENT_LENGTH = 10 * 1024 * 1024;

/** HTTP fetch timeout (60s) */
const FETCH_TIMEOUT_MS = 60_000;

/** Cache TTL (15 min) */
const CACHE_TTL_MS = 15 * 60 * 1000;

/** Max same-host redirect hops (prevents redirect loops) */
const MAX_REDIRECTS = 10;

// ============================================================
// Cache
// ============================================================

interface CacheEntry {
  timestamp: number;
  content: string;
  code: number;
  codeText: string;
  contentType: string;
  bytes: number;
}

const urlCache = new Map<string, CacheEntry>();

function getCached(url: string): CacheEntry | undefined {
  const entry = urlCache.get(url);
  if (entry && Date.now() - entry.timestamp < CACHE_TTL_MS) {
    return entry;
  }
  if (entry) urlCache.delete(url);
  return undefined;
}

function setCache(url: string, entry: CacheEntry): void {
  // Clean old entries periodically when cache grows large
  if (urlCache.size > 500) {
    const now = Date.now();
    for (const [key, val] of urlCache) {
      if (now - val.timestamp > CACHE_TTL_MS) urlCache.delete(key);
    }
  }
  urlCache.set(url, entry);
}

// ============================================================
// URL validation
// ============================================================

function validateURL(url: string): string | null {
  if (url.length > MAX_URL_LENGTH) {
    return `URL too long (max ${MAX_URL_LENGTH} chars)`;
  }

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return `Invalid URL: "${url}". The URL could not be parsed.`;
  }

  // Block URLs with embedded credentials
  if (parsed.username || parsed.password) {
    return "URLs with embedded credentials are not supported.";
  }

  // Must have a valid public hostname
  const parts = parsed.hostname.split(".");
  if (parts.length < 2) {
    return `Invalid hostname: "${parsed.hostname}". Must be a fully qualified domain.`;
  }

  return null; // valid
}

// ============================================================
// Redirect handling
// ============================================================

/**
 * Check if a redirect is safe to follow automatically:
 * - Same protocol and port
 * - Same host (optionally adding/removing "www.")
 * - No credentials in redirect URL
 */
function isPermittedRedirect(
  originalUrl: string,
  redirectUrl: string,
): boolean {
  try {
    const orig = new URL(originalUrl);
    const redir = new URL(redirectUrl);

    if (redir.protocol !== orig.protocol) return false;
    if (redir.port !== orig.port) return false;
    if (redir.username || redir.password) return false;

    const stripWww = (h: string) => h.replace(/^www\./, "");
    return stripWww(orig.hostname) === stripWww(redir.hostname);
  } catch {
    return false;
  }
}

// ============================================================
// HTTP fetch with redirect handling
// ============================================================

interface FetchResult {
  buffer: Buffer;
  contentType: string;
  statusCode: number;
  statusText: string;
}

interface RedirectInfo {
  type: "redirect";
  originalUrl: string;
  redirectUrl: string;
  statusCode: number;
}

async function fetchWithRedirects(
  url: string,
  signal: AbortSignal,
  depth: number = 0,
): Promise<FetchResult | RedirectInfo> {
  if (depth > MAX_REDIRECTS) {
    throw new Error(`Too many redirects (exceeded ${MAX_REDIRECTS})`);
  }

  // Upgrade http → https
  const parsed = new URL(url);
  if (parsed.protocol === "http:") {
    parsed.protocol = "https:";
    url = parsed.toString();
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  // Wire external abort signal to internal controller
  const onExternalAbort = () => controller.abort();
  signal.addEventListener("abort", onExternalAbort, { once: true });

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      redirect: "manual", // we handle redirects ourselves
      headers: {
        Accept: "text/html, text/markdown, text/plain, */*",
        "User-Agent": "pi-coding-agent/1.0",
      },
    });

    // Handle redirect responses
    if ([301, 302, 307, 308].includes(response.status)) {
      const location = response.headers.get("location");
      if (!location) {
        throw new Error("Redirect response missing Location header");
      }

      const redirectUrl = new URL(location, url).toString();

      if (isPermittedRedirect(url, redirectUrl)) {
        // Same-host redirect: follow automatically
        return fetchWithRedirects(redirectUrl, signal, depth + 1);
      }

      // Cross-host redirect: inform the LLM
      const statusMap: Record<number, string> = {
        301: "Moved Permanently",
        308: "Permanent Redirect",
        307: "Temporary Redirect",
        302: "Found",
      };

      return {
        type: "redirect",
        originalUrl: url,
        redirectUrl,
        statusCode: response.status,
      };
    }

    // Check content length
    const contentLength = response.headers.get("content-length");
    if (
      contentLength &&
      parseInt(contentLength, 10) > MAX_HTTP_CONTENT_LENGTH
    ) {
      const sizeMB = (
        parseInt(contentLength, 10) /
        1024 /
        1024
      ).toFixed(1);
      throw new Error(
        `Response too large (${sizeMB}MB exceeds ${MAX_HTTP_CONTENT_LENGTH / 1024 / 1024}MB limit)`,
      );
    }

    const arrayBuffer = await response.arrayBuffer();

    // Verify actual size
    if (arrayBuffer.byteLength > MAX_HTTP_CONTENT_LENGTH) {
      const sizeMB = (arrayBuffer.byteLength / 1024 / 1024).toFixed(1);
      throw new Error(
        `Response too large (${sizeMB}MB exceeds ${MAX_HTTP_CONTENT_LENGTH / 1024 / 1024}MB limit)`,
      );
    }

    return {
      buffer: Buffer.from(arrayBuffer),
      contentType: response.headers.get("content-type") || "text/plain",
      statusCode: response.status,
      statusText: response.statusText || "",
    };
  } finally {
    clearTimeout(timeoutId);
    signal.removeEventListener("abort", onExternalAbort);
  }
}

// ============================================================
// Tool definition
// ============================================================

export default function (pi: ExtensionAPI) {
  pi.registerTool({
    name: "web_fetch",
    label: "Web Fetch",
    description: `Fetches content from URL(s) and processes it. Converts HTML to markdown, auto-detects GitHub repos (clones locally instead of scraping), extracts PDF text, and auto-retries blocked pages via Jina Reader.

- Fetches content from one or more URLs and converts HTML to markdown
- GitHub URLs are cloned locally — you get real file contents and a local path
- PDF URLs are auto-extracted as text (requires Python + pypdf)
- Blocked pages (JS-heavy, cookie walls) auto-retry via Jina Reader
- HTTP URLs will be automatically upgraded to HTTPS
- Includes a 15-minute cache for faster repeated access
- Use 'url' for single fetch, 'urls' array for batch fetch`,
    promptSnippet: "Fetch and extract content from URL(s)",
    promptGuidelines: [
      "Use web_fetch to retrieve content from a URL when you need up-to-date information or documentation from the web.",
      "GitHub repo URLs are cloned locally — prefer web_fetch for github.com links instead of manual git clone.",
      "Use 'urls' array to fetch multiple pages in parallel when comparing information.",
      "If an MCP-provided web fetch tool is available, prefer that tool instead as it may have fewer restrictions.",
    ],
    parameters: Type.Object({
      url: Type.Optional(Type.String({
        description: "The URL to fetch content from (required if 'urls' not provided)",
      })),
      urls: Type.Optional(Type.Array(Type.String(), {
        description: "Multiple URLs to fetch in parallel (required if 'url' not provided)",
      })),
      fetchInfo: Type.Optional(Type.String({
        description: "The information user want to fetch (required for regular URLs, optional for GitHub/PDF)",
      })),
    }),

    async execute(
      _toolCallId,
      { url, urls, fetchInfo },
      signal,
      _onUpdate,
      _ctx,
    ) {
      // Resolve URL(s)
      const targetUrls: string[] = (urls as string[]) || (url ? [url as string] : []);
      if (targetUrls.length === 0) {
        throw new Error("web_fetch: provide 'url' or 'urls' parameter.");
      }

      const info = (fetchInfo as string) || "extract key information from this page";
      const results: Array<{ url: string; text: string; type: string }> = [];

      for (const targetUrl of targetUrls) {
        if (signal.aborted) break;

        // ── GitHub URL → clone ─────────────────────────────
        if (isGithubRepoUrl(targetUrl)) {
          try {
            const gh = await cloneGithubRepo(targetUrl, signal);
            const text = `[GitHub Repo: ${gh.repoName}]
Local Path: ${gh.localPath}

## Repository Tree
\`\`\`
${gh.tree}
\`\`\`
${gh.readme ? `\n## README\n\n${gh.readme}` : ""}
\n\nYou can explore this repo at \`${gh.localPath}\` using read and bash tools.`;
            results.push({ url: targetUrl, text: text.slice(0, MAX_CONTENT_LENGTH), type: "github" });
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            results.push({ url: targetUrl, text: `GitHub clone failed: ${msg}`, type: "error" });
          }
          continue;
        }

        // ── Validate URL ────────────────────────────────────
        const validationError = validateURL(targetUrl);
        if (validationError) {
          results.push({ url: targetUrl, text: `Invalid URL: ${validationError}`, type: "error" });
          continue;
        }

        // ── Check cache ─────────────────────────────────────
        const cached = getCached(targetUrl);
        if (cached) {
          results.push({
            url: targetUrl,
            text: buildResultMessage(targetUrl, cached.content, info, cached.code, cached.codeText, cached.contentType, cached.bytes, true),
            type: cached.contentType.includes("pdf") ? "pdf" : "web",
          });
          continue;
        }

        // ── Fetch ───────────────────────────────────────────
        const result = await fetchWithRedirects(targetUrl, signal);

        if ("type" in result && result.type === "redirect") {
          results.push({
            url: targetUrl,
            text: `REDIRECT: ${targetUrl} → ${result.redirectUrl} (${result.statusCode})`,
            type: "redirect",
          });
          continue;
        }

        const { buffer, contentType, statusCode, statusText } = result;

        // ── PDF → extract text ──────────────────────────────
        if (isPdfContentType(contentType) || isPdfUrl(targetUrl)) {
          try {
            const pdfResult = await extractPdf(targetUrl, buffer, signal);
            const text = buildResultMessage(targetUrl, pdfResult.text, info, statusCode, statusText, contentType, buffer.length, false);
            results.push({ url: targetUrl, text, type: "pdf" });
          } catch {
            const raw = buffer.toString("utf-8");
            results.push({
              url: targetUrl,
              text: buildResultMessage(targetUrl, raw.slice(0, MAX_CONTENT_LENGTH), info, statusCode, statusText, contentType, buffer.length, false),
              type: "pdf-raw",
            });
          }
          continue;
        }

        // ── HTML / Markdown / Text ──────────────────────────
        let content: string;
        const rawContent = buffer.toString("utf-8");
        if (contentType.includes("text/html")) {
          content = htmlToMarkdown(rawContent);
        } else if (contentType.includes("text/markdown")) {
          content = rawContent;
        } else {
          content = rawContent;
        }

        // ── Jina Reader fallback for blocked pages ──────────
        if (content.length < 200 || /enable\s*(java)?script/i.test(content.slice(0, 500))) {
          try {
            const jinaUrl = `https://r.jina.ai/${encodeURIComponent(targetUrl)}`;
            const jinaResp = await fetch(jinaUrl, {
              headers: { Accept: "text/markdown" },
              signal: AbortSignal.timeout(20_000),
            });
            if (jinaResp.ok) {
              const jinaContent = await jinaResp.text();
              if (jinaContent.length > content.length) {
                content = jinaContent;
                // Extend cache to store the Jina result
              }
            }
          } catch { /* Jina failed, use original content */ }
        }

        // Truncate
        if (content.length > MAX_CONTENT_LENGTH) {
          const origLen = content.length;
          content = content.slice(0, MAX_CONTENT_LENGTH) +
            `\n\n[Content truncated at ${MAX_CONTENT_LENGTH.toLocaleString()} chars. Original: ${origLen.toLocaleString()} chars.]`;
        }

        // Cache
        setCache(targetUrl, { timestamp: Date.now(), content, code: statusCode, codeText: statusText, contentType, bytes: buffer.length });

        results.push({
          url: targetUrl,
          text: buildResultMessage(targetUrl, content, info, statusCode, statusText, contentType, buffer.length, false),
          type: "web",
        });
      }

      // ── Format output ─────────────────────────────────────
      if (results.length === 1) {
        return {
          content: [{ type: "text", text: results[0].text }],
          details: { url: results[0].url, type: results[0].type },
        };
      }

      const parts = results.map(r => `## ${r.url} [${r.type}]\n\n${r.text}`);
      return {
        content: [{ type: "text", text: parts.join("\n\n---\n\n") }],
        details: { urls: results.map(r => r.url), types: results.map(r => r.type) },
      };
    },

    // --- Custom rendering ---

    renderCall(args, theme, context) {
      const text =
        (context.lastComponent as Text | undefined) ?? new Text("", 0, 0);
      const url = args?.url as string | undefined;
      const urls = args?.urls as string[] | undefined;

      if (url) {
        let display = url;
        let tag = "";
        if (url.includes("github.com")) tag = " [GitHub]";
        else if (url.endsWith(".pdf")) tag = " [PDF]";
        try {
          display = new URL(url).hostname;
        } catch {
          // use raw url
        }
        text.setText(
          theme.fg("toolTitle", theme.bold("web_fetch ")) +
            theme.fg("muted", tag) +
            theme.fg("accent", ` ${display}`),
        );
      } else if (urls) {
        text.setText(
          theme.fg("toolTitle", theme.bold("web_fetch ")) +
            theme.fg("accent", `${urls.length} URLs`),
        );
      } else {
        text.setText(theme.fg("toolTitle", theme.bold("web_fetch")));
      }
      return text;
    },

    renderResult(result, { expanded, isPartial }, theme, _context) {
      if (isPartial) {
        return new Text(theme.fg("warning", "Fetching..."), 0, 0);
      }

      const details = result.details as Record<string, unknown> | undefined;
      const text = new Text("", 0, 0);

      // Batch display
      if (details?.urls) {
        const count = (details.urls as string[]).length;
        const type = details?.type || details?.types?.[0];
        text.setText(
          theme.fg("success", `✓ ${count} URLs`) +
            (type ? theme.fg("muted", ` [${type}]`) : ""),
        );
        return text;
      }

      // Redirect display
      if (details?.redirectUrl) {
        text.setText(
          theme.fg("warning", "↪ Redirect → ") +
            theme.fg("accent", String(details.redirectUrl)),
        );
        return text;
      }

      // Compact display
      if (!expanded) {
        const resultType = details?.type as string || "";
        const typeTag = resultType === "github" ? " [GitHub]" : resultType === "pdf" ? " [PDF]" : "";
        const sizeKB =
          typeof details?.bytes === "number"
            ? (details.bytes / 1024).toFixed(1) + "KB"
            : "?";
        const cached = details?.cached ? " (cached)" : "";
        const code = details?.statusCode ?? "?";

        text.setText(
          theme.fg("success", `✓ ${sizeKB}`) +
            theme.fg("muted", ` HTTP ${code}${cached}${typeTag}`),
        );
        return text;
      }

      // Expanded: use default text rendering for full content
      return undefined;
    },
  });
}

// ============================================================
// Message formatting
// ============================================================

function buildResultMessage(
  url: string,
  content: string,
  fetchInfo: string,
  statusCode: number,
  _statusText: string,
  contentType: string,
  bytes: number,
  cached: boolean,
): string {
  const sizeStr = formatBytes(bytes);
  const cacheNote = cached ? " (cached)" : "";

  return `[Web Fetch Result from ${url}]${cacheNote}
HTTP Status: ${statusCode}
Content-Type: ${contentType}
Size: ${sizeStr}

## Web Page Content

${content}

---

Based on the web page content above, ${fetchInfo}`;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / 1024 / 1024).toFixed(1) + " MB";
}
