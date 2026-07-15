/**
 * Exa MCP client — zero-config web search via Exa's public MCP endpoint.
 *
 * Protocol: JSON-RPC 2.0 over HTTP POST to https://mcp.exa.ai/mcp
 * Returns SSE (data: lines), parsed into Title:/URL:/Text: blocks.
 * No API key required.
 */

const EXA_MCP_URL = "https://mcp.exa.ai/mcp";
const EXA_TIMEOUT_MS = 25_000;

interface ExaSearchResult {
  title: string;
  url: string;
  content: string;
}

interface ExaMcpResponse {
  result?: {
    content?: Array<{ type?: string; text?: string }>;
    isError?: boolean;
  };
  error?: {
    code?: number;
    message?: string;
  };
}

// ── Build enriched query ─────────────────────────────────────

function buildQuery(query: string, options: {
  domainFilter?: string[];
  recencyFilter?: string;
}): string {
  const parts = [query];
  if (options.domainFilter?.length) {
    for (const d of options.domainFilter) {
      parts.push(d.startsWith("-") ? `-site:${d.slice(1)}` : `site:${d}`);
    }
  }
  if (options.recencyFilter) {
    const now = new Date();
    switch (options.recencyFilter) {
      case "day": parts.push("past 24 hours"); break;
      case "week": parts.push("past week"); break;
      case "month": parts.push(`${now.toLocaleString("en", { month: "long" })} ${now.getFullYear()}`); break;
      case "year": parts.push(String(now.getFullYear())); break;
    }
  }
  return parts.join(" ");
}

// ── Parse SSE-style response ─────────────────────────────────

function parseMcpText(text: string): ExaSearchResult[] {
  const blocks = text.split(/(?=^Title: )/m).filter(b => b.trim().length > 0);
  const parsed: ExaSearchResult[] = [];

  for (const block of blocks) {
    const title = block.match(/^Title: (.+)/m)?.[1]?.trim() ?? "";
    const url = block.match(/^URL: (.+)/m)?.[1]?.trim() ?? "";
    if (!url) continue;
    let content = "";
    const textStart = block.indexOf("\nText: ");
    if (textStart >= 0) {
      content = block.slice(textStart + 7).trim();
    }
    content = content.replace(/\n---\s*$/, "").trim();
    parsed.push({ title, url, content });
  }

  return parsed;
}

function parseMcpResponse(body: string): ExaMcpResponse | null {
  // SSE format: data:{...}\n\ndata:{...}
  const dataLines = body.split("\n").filter(line => line.startsWith("data:"));
  for (const line of dataLines) {
    const payload = line.slice(5).trim();
    if (!payload) continue;
    try {
      const candidate = JSON.parse(payload) as ExaMcpResponse;
      if (candidate?.result || candidate?.error) return candidate;
    } catch { /* skip */ }
  }
  // Fallback: try parsing whole body as JSON
  try {
    const candidate = JSON.parse(body) as ExaMcpResponse;
    if (candidate?.result || candidate?.error) return candidate;
  } catch { /* skip */ }
  return null;
}

// ── Main search function ─────────────────────────────────────

export interface ExaOptions {
  numResults?: number;
  domainFilter?: string[];
  recencyFilter?: "day" | "week" | "month" | "year";
  includeContent?: boolean;
}

export interface ExaOutput {
  results: Array<{ title: string; url: string; snippet: string }>;
  contentItems?: Array<{ url: string; title: string; content: string }>; // only when includeContent=true
}

export async function searchExaMcp(
  query: string,
  options: ExaOptions = {},
  signal?: AbortSignal,
): Promise<ExaOutput> {
  const enriched = buildQuery(query, {
    domainFilter: options.domainFilter,
    recencyFilter: options.recencyFilter,
  });

  const abortController = new AbortController();
  const timeoutId = setTimeout(() => abortController.abort(), EXA_TIMEOUT_MS);
  const onExternalAbort = () => abortController.abort();
  signal?.addEventListener("abort", onExternalAbort, { once: true });

  try {
    const response = await fetch(EXA_MCP_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: {
          name: "web_search_exa",
          arguments: {
            query: enriched,
            numResults: options.numResults ?? 5,
            livecrawl: "fallback",
            type: "auto",
            contextMaxCharacters: options.includeContent ? 50000 : 3000,
          },
        },
      }),
      signal: abortController.signal,
    });

    if (!response.ok) {
      throw new Error(`Exa MCP returned HTTP ${response.status}`);
    }

    const body = await response.text();
    const parsed = parseMcpResponse(body);

    if (!parsed) {
      throw new Error("Exa MCP returned empty response");
    }

    if (parsed.error) {
      throw new Error(`Exa MCP error: ${parsed.error.message || "Unknown"}`);
    }

    if (parsed.result?.isError) {
      const msg = parsed.result.content?.find(c => c.type === "text")?.text?.trim();
      throw new Error(msg || "Exa MCP returned an error");
    }

    const text = parsed.result?.content?.find(c => c.type === "text")?.text;
    if (!text) {
      throw new Error("Exa MCP returned empty content");
    }

    const parsedResults = parseMcpText(text);

    const output: ExaOutput = {
      results: parsedResults.map((r, i) => ({
        title: r.title || `Source ${i + 1}`,
        url: r.url,
        snippet: r.content.replace(/\s+/g, " ").trim().slice(0, 300),
      })),
    };

    if (options.includeContent) {
      output.contentItems = parsedResults
        .filter(r => r.content.length > 0)
        .map(r => ({
          url: r.url,
          title: r.title,
          content: r.content,
        }));
    }

    return output;
  } finally {
    clearTimeout(timeoutId);
    signal?.removeEventListener("abort", onExternalAbort);
  }
}
