/**
 * web_search tool for pi — dual-provider (DuckDuckGo + Exa MCP), batch query,
 * domain/time filtering, auto content fetching, and persistent result storage.
 */

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { Text } from "@earendil-works/pi-tui";
import { searchExaMcp, type ExaOutput } from "./exa-mcp.js";
import {
  storeSearchResults,
  getSearchResults,
  getResultsByQuery,
  getResultsByUrl,
  listSearchIds,
  storeFetchedContent,
} from "./shared-state.js";

// ── Constants ──────────────────────────────────────────────
const SEARCH_TIMEOUT_MS = 20_000;
const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_RESULTS = 8;
const MAX_OUTPUT_LEN = 50_000;

// ── StringEnum helper ───────────────────────────────────────
function StringEnum<T extends readonly string[]>(values: T) {
  const set = new Set(values);
  return { type: "string", enum: values } as unknown as ReturnType<typeof Type.String>;
}

// ── HTML → plain text ──────────────────────────────────────
function htmlToText(html: string): string {
  return html
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<\/div>/gi, "\n")
    .replace(/<\/li>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// ── DuckDuckGo Search ───────────────────────────────────────
interface CacheEntry { timestamp: number; content: string; }
const ddgCache = new Map<string, CacheEntry>();

async function searchDuckDuckGo(
  query: string,
  signal: AbortSignal,
): Promise<string> {
  const cacheKey = query.toLowerCase().trim();
  const cached = ddgCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) return cached.content;

  const encoded = encodeURIComponent(query);
  const url = `https://html.duckduckgo.com/html/?q=${encoded}`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), SEARCH_TIMEOUT_MS);
  signal.addEventListener("abort", () => controller.abort(), { once: true });

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        Accept: "text/html,application/xhtml+xml",
      },
    });
    const text = htmlToText(await response.text());
    ddgCache.set(cacheKey, { timestamp: Date.now(), content: text });
    if (ddgCache.size > 200) {
      const now = Date.now();
      for (const [k, v] of ddgCache) {
        if (now - v.timestamp > CACHE_TTL_MS) ddgCache.delete(k);
      }
    }
    return text;
  } finally {
    clearTimeout(timeoutId);
  }
}

// ── Extract results from DDG text ───────────────────────────
function extractDdgResults(raw: string): Array<{ title: string; url: string; snippet: string }> {
  const results: Array<{ title: string; url: string; snippet: string }> = [];
  // Simple extraction: look for URL patterns and surrounding text
  const urlRegex = /(https?:\/\/[^\s)]+)/g;
  const lines = raw.split("\n");
  let currentTitle = "";
  let currentSnippet = "";

  for (const line of lines) {
    const match = urlRegex.exec(line);
    if (match) {
      if (currentTitle && match[1]) {
        results.push({ title: currentTitle, url: match[1], snippet: currentSnippet.slice(0, 300) });
      }
      currentTitle = line.replace(match[1], "").trim().replace(/^[-–—•]\s*/, "");
      currentSnippet = "";
    } else if (line.trim()) {
      currentSnippet += line + " ";
    }
  }
  return results.slice(0, MAX_RESULTS);
}

// ── Search all providers ────────────────────────────────────
interface SearchOptions {
  numResults?: number;
  domainFilter?: string[];
  recencyFilter?: "day" | "week" | "month" | "year";
  includeContent?: boolean;
  provider?: "auto" | "exa" | "duckduckgo";
}

interface MergedResult {
  title: string;
  url: string;
  snippet: string;
  from: string[];
}

async function searchAll(
  query: string,
  options: SearchOptions,
  signal: AbortSignal,
): Promise<{ results: MergedResult[]; exaResult: ExaOutput | null; ddgRaw: string }> {
  const useDdg = options.provider !== "exa";
  const useExa = options.provider !== "duckduckgo";

  const [ddgRaw, exaResult] = await Promise.all([
    useDdg ? searchDuckDuckGo(query, signal).catch(() => "") : Promise.resolve(""),
    useExa ? searchExaMcp(query, {
      numResults: options.numResults ?? 5,
      domainFilter: options.domainFilter,
      recencyFilter: options.recencyFilter,
      includeContent: options.includeContent,
    }, signal).catch(() => null) : Promise.resolve(null),
  ]);

  // Merge results, dedup by URL
  const urlMap = new Map<string, MergedResult>();

  // Exa results first (higher quality)
  if (exaResult) {
    for (const r of exaResult.results) {
      urlMap.set(r.url, { title: r.title, url: r.url, snippet: r.snippet, from: ["Exa"] });
    }
  }

  // DDG results
  if (ddgRaw) {
    const ddgResults = extractDdgResults(ddgRaw);
    for (const r of ddgResults) {
      const existing = urlMap.get(r.url);
      if (existing) {
        existing.from.push("DDG");
        if (!existing.snippet && r.snippet) existing.snippet = r.snippet;
      } else {
        urlMap.set(r.url, { title: r.title, url: r.url, snippet: r.snippet, from: ["DDG"] });
      }
    }
  }

  const results = [...urlMap.values()].slice(0, options.numResults ?? MAX_RESULTS);
  return { results, exaResult, ddgRaw };
}

// ── Format output ──────────────────────────────────────────
function formatOutput(
  query: string,
  results: MergedResult[],
  providerInfo: string,
): string {
  if (results.length === 0) {
    return `No search results found for "${query}".`;
  }

  const lines = [`Search results for "${query}" (${providerInfo}):`];
  for (let i = 0; i < results.length; i++) {
    const r = results[i];
    const fromStr = r.from.length > 1 ? `  [${r.from.join("+")}]` : "";
    lines.push(`\n${i + 1}. **${r.title}**${fromStr}`);
    lines.push(`   ${r.url}`);
    if (r.snippet) lines.push(`   ${r.snippet}`);
  }

  let output = lines.join("\n");
  if (output.length > MAX_OUTPUT_LEN) {
    output = output.slice(0, MAX_OUTPUT_LEN) +
      `\n\n... [Content truncated at ${MAX_OUTPUT_LEN.toLocaleString()} chars]`;
  }

  output += `\n\n---\nCRITICAL: You MUST include a "Sources:" section at the end of your response with markdown hyperlinks: [Title](URL)`;
  return output;
}

// ── Generate response ID ────────────────────────────────────
function generateResponseId(): string {
  return `search_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

// ── Extension ───────────────────────────────────────────────
export default function (pi: ExtensionAPI) {
  // ── web_search ──────────────────────────────────────────

  pi.registerTool({
    name: "web_search",
    label: "Web Search",
    description: `Search the web for current information using DuckDuckGo and Exa MCP (dual-provider, zero config).

- Dual-provider: searches both DuckDuckGo and Exa MCP simultaneously, merges results
- Supports batch queries, domain filtering, time filtering, and auto content fetching
- Results are persisted for later retrieval via get_search_content
- Use this tool for accessing current events, recent docs, and real-time information
- Results limited to ${MAX_RESULTS} entries per search by default
- Includes a 5-minute cache for faster repeated queries
- CRITICAL: After using this tool, you MUST include a "Sources:" section with markdown hyperlinks`,
    promptSnippet: "Search the web with DuckDuckGo + Exa dual-provider",
    promptGuidelines: [
      "Use web_search to find up-to-date information beyond the model's knowledge cutoff.",
      "After using web_search, ALWAYS include a Sources section with markdown hyperlinks.",
      "Use queries array for batch searching multiple topics at once.",
      "Use domainFilter to limit results to specific domains (or -domain to exclude).",
      "Use recencyFilter for time-sensitive queries (day/week/month/year).",
      "Use includeContent: true to automatically fetch full content from search results.",
    ],
    parameters: Type.Object({
      query: Type.Optional(Type.String({
        description: "The search query to find information about. Be specific and include relevant keywords.",
      })),
      queries: Type.Optional(Type.Array(Type.String(), {
        description: "Multiple search queries to run in parallel. Use when researching multiple aspects of a topic.",
      })),
      numResults: Type.Optional(Type.Number({
        description: `Maximum number of results per query (default: ${MAX_RESULTS}, max: 20)`,
      })),
      num: Type.Optional(Type.Number({
        description: `[Deprecated] Use numResults instead. Maximum number of results (default: ${MAX_RESULTS})`,
      })),
      domainFilter: Type.Optional(Type.Array(Type.String(), {
        description: "Limit results to specific domains (e.g. ['github.com']) or exclude (e.g. ['-pinterest.com'])",
      })),
      recencyFilter: Type.Optional(StringEnum(["day", "week", "month", "year"])),
      includeContent: Type.Optional(Type.Boolean({
        description: "Automatically fetch full page content from search result URLs",
      })),
      provider: Type.Optional(StringEnum(["auto", "exa", "duckduckgo"])),
    }),

    async execute(_id, params, signal, _onUpdate, _ctx) {
      const query = (params.query as string) || (params.queries as string[])?.[0];
      if (!query || query.trim().length < 2) {
        throw new Error("web_search: query must be at least 2 characters. Use 'query' or 'queries' parameter.");
      }

      const numResults = (params.numResults as number) || (params.num as number) || MAX_RESULTS;
      const provider = (params.provider as SearchOptions["provider"]) || "auto";
      const queries: string[] = (params.queries as string[]) || [query as string];

      // Batch: run all queries in parallel
      const allResults: Array<{ query: string; results: MergedResult[]; exaResult: ExaOutput | null }> = [];
      const responseIds: string[] = [];

      for (const q of queries) {
        const { results, exaResult } = await searchAll(q, {
          numResults,
          domainFilter: params.domainFilter as string[] | undefined,
          recencyFilter: params.recencyFilter as SearchOptions["recencyFilter"],
          includeContent: Boolean(params.includeContent),
          provider,
        }, signal);

        allResults.push({ query: q, results, exaResult });

        // Store for later retrieval
        const responseId = generateResponseId();
        responseIds.push(responseId);
        storeSearchResults(responseId, q, provider, results.map(r => ({
          title: r.title,
          url: r.url,
          snippet: r.snippet,
        })));

        // If includeContent and Exa provided full content, store it
        if (params.includeContent && exaResult?.contentItems) {
          for (const item of exaResult.contentItems) {
            storeFetchedContent(item.url, item.content, "text/markdown");
          }
        }

        if (signal.aborted) break;
      }

      // Format output
      const providerInfo = provider === "auto" ? "DuckDuckGo + Exa" : provider;
      if (queries.length === 1) {
        const { results } = allResults[0];
        const text = formatOutput(queries[0], results, providerInfo);
        return {
          content: [{ type: "text", text }],
          details: {
            query: queries[0],
            resultCount: results.length,
            provider: providerInfo,
            responseIds,
          },
        };
      }

      // Multi-query output
      const parts: string[] = [];
      for (const { query: q, results } of allResults) {
        parts.push(formatOutput(q, results, providerInfo));
      }
      const text = parts.join("\n\n---\n\n");
      return {
        content: [{ type: "text", text }],
        details: {
          queries,
          resultCounts: allResults.map(a => a.results.length),
          provider: providerInfo,
          responseIds,
        },
      };
    },

    renderCall(args, theme, context) {
      const text = (context.lastComponent as Text | undefined) ?? new Text("", 0, 0);
      const q = (args?.query as string) || (args?.queries as string[])?.[0];
      const provider = (args?.provider as string) || "auto";
      const label = provider === "auto" ? "DDG+Exa" : provider;
      text.setText(
        theme.fg("toolTitle", theme.bold(`web_search `)) +
        theme.fg("muted", `[${label}] `) +
        (q ? theme.fg("accent", `"${q.slice(0, 50)}${q.length > 50 ? "..." : ""}"`) : ""),
      );
      return text;
    },

    renderResult(result, { expanded }, theme, _context) {
      if (!expanded) {
        const text = new Text("", 0, 0);
        const details = result.details as Record<string, unknown> | undefined;
        const count = details?.resultCount ?? (details?.resultCounts as number[])?.[0] ?? "?";
        const provider = details?.provider ?? "";
        text.setText(
          theme.fg("success", `✓ ${count} results`) +
          theme.fg("muted", ` via ${provider}`),
        );
        return text;
      }
      return undefined;
    },
  });

  // ── get_search_content ──────────────────────────────────

  pi.registerTool({
    name: "get_search_content",
    label: "Get Search Content",
    description: `Retrieve stored content from previous searches or fetches. Content is stored in full for retrieval here.

Use this when you need to:
- Revisit a previous search's results
- Get full content from a specific URL that was previously fetched
- List all recent search sessions`,
    promptSnippet: "Retrieve previously stored search results",
    promptGuidelines: [
      "Use get_search_content after web_search to retrieve full content without re-fetching.",
      "Pass a responseId to get specific search session results.",
      "Pass a query to find all searches matching that topic.",
      "Pass a url to find all searches that returned that URL.",
    ],
    parameters: Type.Object({
      responseId: Type.Optional(Type.String({
        description: "The response ID from a previous web_search call",
      })),
      query: Type.Optional(Type.String({
        description: "Find all stored searches matching this query text",
      })),
      url: Type.Optional(Type.String({
        description: "Find all stored searches that returned this URL",
      })),
      urlIndex: Type.Optional(Type.Number({
        description: "Index into the results array to retrieve a specific result's content",
      })),
    }),

    async execute(_id, params, _signal, _onUpdate, _ctx) {
      const responseId = params.responseId as string | undefined;
      const query = params.query as string | undefined;
      const url = params.url as string | undefined;

      // List all if no filter
      if (!responseId && !query && !url) {
        const ids = listSearchIds();
        if (ids.length === 0) {
          return {
            content: [{ type: "text", text: "No stored searches found in this session." }],
            details: { count: 0 },
          };
        }
        const lines = ["Stored search sessions:"];
        for (const s of ids) {
          lines.push(`  ${s.responseId} — "${s.query}"`);
        }
        return {
          content: [{ type: "text", text: lines.join("\n") }],
          details: { count: ids.length },
        };
      }

      // By responseId
      if (responseId) {
        const stored = getSearchResults(responseId);
        if (!stored) {
          return {
            content: [{ type: "text", text: `No stored search found for responseId: ${responseId}` }],
            details: { found: false },
          };
        }
        const lines = [`Search: "${stored.query}" (via ${stored.provider})`];
        for (let i = 0; i < stored.results.length; i++) {
          const r = stored.results[i];
          lines.push(`\n${i + 1}. **${r.title}**`);
          lines.push(`   ${r.url}`);
          lines.push(`   ${r.snippet}`);
        }
        return {
          content: [{ type: "text", text: lines.join("\n") }],
          details: { found: true, responseId, resultCount: stored.results.length },
        };
      }

      // By query
      if (query) {
        const matches = getResultsByQuery(query);
        if (matches.length === 0) {
          return {
            content: [{ type: "text", text: `No stored searches matching query: "${query}"` }],
            details: { found: false },
          };
        }
        const lines = [`Searches matching "${query}" (${matches.length} found):`];
        for (const s of matches) {
          lines.push(`\n  ${s.responseId} — "${s.query}" (${s.results.length} results)`);
        }
        return {
          content: [{ type: "text", text: lines.join("\n") }],
          details: { found: true, count: matches.length },
        };
      }

      // By URL
      if (url) {
        const matches = getResultsByUrl(url);
        if (matches.length === 0) {
          return {
            content: [{ type: "text", text: `No stored searches containing URL: "${url}"` }],
            details: { found: false },
          };
        }
        const lines = [`Searches containing "${url}" (${matches.length} found):`];
        for (const s of matches) {
          for (const r of s.results) {
            if (r.url.toLowerCase().includes(url.toLowerCase())) {
              lines.push(`\n  ${r.title} — ${r.url}`);
            }
          }
        }
        return {
          content: [{ type: "text", text: lines.join("\n") }],
          details: { found: true, count: matches.length },
        };
      }

      return {
        content: [{ type: "text", text: "No search criteria provided." }],
        details: {},
      };
    },

    renderCall(_args, theme, context) {
      const text = (context.lastComponent as Text | undefined) ?? new Text("", 0, 0);
      text.setText(theme.fg("toolTitle", theme.bold("get_search_content")));
      return text;
    },
  });
}
