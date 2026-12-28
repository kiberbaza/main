/**
 * Local search query history with privacy/secret protection and opt-out toggle
 * for shared school computers. Separate from recently viewed articles.
 */

const QUERY_HISTORY_KEY = 'kiberbaza-search-history';
const QUERY_HISTORY_ENABLED_KEY = 'kiberbaza-search-history-enabled';
const MAX_HISTORY_ITEMS = 10;

// Refuse storing queries that look like credentials, API keys, tokens, or PII
const SENSITIVE_PATTERNS: RegExp[] = [
  /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{12,}/,
  /\bgithub_pat_[A-Za-z0-9_]{12,}/,
  /\bsk-[A-Za-z0-9_-]{12,}/,
  /\bAIza[0-9A-Za-z_-]{16,}/,
  /\bBearer\s+[A-Za-z0-9._-]{10,}/i,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/,
  /(?:password|passwd|пароль|token|токен|secret|apikey|api_key)\s*[:=]\s*\S+/i,
  /\b[0-9a-f]{32,}\b/i,
  /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i
];

export function isSensitiveQuery(query: string): boolean {
  const trimmed = query.trim();
  if (!trimmed || trimmed.length > 100) return true;
  return SENSITIVE_PATTERNS.some((re) => re.test(trimmed));
}

export function isSearchHistoryEnabled(): boolean {
  try {
    return localStorage.getItem(QUERY_HISTORY_ENABLED_KEY) !== '0';
  } catch {
    return false;
  }
}

export function setSearchHistoryEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(QUERY_HISTORY_ENABLED_KEY, enabled ? '1' : '0');
    if (!enabled) {
      localStorage.removeItem(QUERY_HISTORY_KEY);
    }
  } catch {
    // Ignore restricted localStorage
  }
}

export function loadSearchHistory(): string[] {
  if (!isSearchHistoryEnabled()) return [];
  try {
    const raw = localStorage.getItem(QUERY_HISTORY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((x) => String(x || '').trim())
      .filter((x) => x.length >= 2 && !isSensitiveQuery(x))
      .slice(0, MAX_HISTORY_ITEMS);
  } catch {
    return [];
  }
}

export function saveSearchQuery(query: string): void {
  if (!isSearchHistoryEnabled()) return;
  const clean = query.replace(/\s+/g, ' ').trim();
  if (clean.length < 2 || isSensitiveQuery(clean)) return;

  try {
    const current = loadSearchHistory();
    const norm = clean.toLowerCase();
    const filtered = current.filter((q) => q.toLowerCase() !== norm);
    filtered.unshift(clean);
    localStorage.setItem(QUERY_HISTORY_KEY, JSON.stringify(filtered.slice(0, MAX_HISTORY_ITEMS)));
  } catch {
    // Ignore storage errors
  }
}

export function removeSearchQuery(query: string): void {
  try {
    const current = loadSearchHistory();
    const norm = query.toLowerCase();
    const next = current.filter((q) => q.toLowerCase() !== norm);
    localStorage.setItem(QUERY_HISTORY_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
}

export function clearSearchHistory(): void {
  try {
    localStorage.removeItem(QUERY_HISTORY_KEY);
  } catch {
    // Ignore storage errors
  }
}
