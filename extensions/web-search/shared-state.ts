/**
 * Shared state for web_search and web_fetch extensions.
 * Stores search results for cross-call retrieval via get_search_content.
 */

interface SearchResultItem {
  title: string;
  url: string;
  snippet: string;
}

interface StoredSearch {
  responseId: string;
  query: string;
  timestamp: number;
  provider: string;
  results: SearchResultItem[];
}

interface StoredFetch {
  url: string;
  content: string;
  contentType: string;
  timestamp: number;
}

const searchStore = new Map<string, StoredSearch>();
const fetchStore = new Map<string, string>();
const MAX_STORE_SIZE = 500;
const MAX_AGE_MS = 30 * 60 * 1000; // 30 min

function cleanOld(): void {
  const now = Date.now();
  for (const [key, val] of searchStore) {
    if (now - val.timestamp > MAX_AGE_MS) searchStore.delete(key);
  }
  for (const [key, val] of fetchStore) {
    try {
      const parsed = JSON.parse(val) as StoredFetch;
      if (now - parsed.timestamp > MAX_AGE_MS) fetchStore.delete(key);
    } catch {
      fetchStore.delete(key); // malformed entry, clean it up
    }
  }
}

// ── Search results ──────────────────────────────────────────

export function storeSearchResults(
  responseId: string,
  query: string,
  provider: string,
  results: SearchResultItem[],
): void {
  if (searchStore.size > MAX_STORE_SIZE) cleanOld();
  searchStore.set(responseId, { responseId, query, timestamp: Date.now(), provider, results });
}

export function getSearchResults(responseId: string): StoredSearch | undefined {
  return searchStore.get(responseId);
}

export function getResultsByQuery(query: string): StoredSearch[] {
  const normalized = query.toLowerCase().trim();
  const results: StoredSearch[] = [];
  for (const stored of searchStore.values()) {
    if (stored.query.toLowerCase().includes(normalized)) {
      results.push(stored);
    }
  }
  return results;
}

export function getResultsByUrl(url: string): StoredSearch[] {
  const normalized = url.toLowerCase().trim();
  const results: StoredSearch[] = [];
  for (const stored of searchStore.values()) {
    if (stored.results.some(r => r.url.toLowerCase().includes(normalized))) {
      results.push(stored);
    }
  }
  return results;
}

export function listSearchIds(): Array<{ responseId: string; query: string }> {
  return [...searchStore.values()].map(s => ({ responseId: s.responseId, query: s.query }));
}

// ── Fetch content ────────────────────────────────────────────

export function storeFetchedContent(url: string, content: string, contentType: string): void {
  if (fetchStore.size > MAX_STORE_SIZE) cleanOld();
  fetchStore.set(url, JSON.stringify({ url, content, contentType, timestamp: Date.now() }));
}

export function getFetchedContent(url: string): StoredFetch | undefined {
  const raw = fetchStore.get(url);
  if (!raw) return undefined;
  try {
    return JSON.parse(raw) as StoredFetch;
  } catch {
    return undefined;
  }
}
