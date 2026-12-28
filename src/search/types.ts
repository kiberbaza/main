export type SearchCategory = 'all' | 'article' | 'program' | 'section' | 'service';

export interface IndexedDoc {
  id: number;
  slug: string;
  route: string;
  category: Exclude<SearchCategory, 'all'>;
  title: string;
  shortTitle: string;
  sectionSlug: string;
  subgroupSlug: string;
  breadcrumbs: string[];
  iconSlug: string;
  aliases: string[];
  techTerms: string[];
  leadText: string;
}

export interface IndexedChunk {
  id: number;
  docId: number;
  heading: string;
  anchorId: string;
  level: 2 | 3 | 4;
  text: string;
}

export interface SearchIndexPayload {
  version: number;
  generatedAt: string;
  docs: IndexedDoc[];
  chunks: IndexedChunk[];
}

export interface SubSectionHit {
  heading: string;
  anchorId: string;
  route: string;
}

export interface SearchHit {
  docId: number;
  slug: string;
  route: string;
  category: Exclude<SearchCategory, 'all'>;
  /** Displayed primary title (section heading when deep-matching a specific section, else doc title) */
  displayTitle: string;
  /** Parent article title when displayTitle is a section heading */
  articleTitle: string;
  isSectionHit: boolean;
  anchorId: string | null;
  breadcrumbs: string[];
  iconSlug: string;
  snippet: string;
  score: number;
  matchTier: 'confident' | 'related';
  subHits: SubSectionHit[];
  highlightTerms: string[];
}

export interface SearchSuggestion {
  label: string;
  query: string;
  source: 'program' | 'article' | 'heading' | 'section' | 'history';
  iconSlug?: string;
}

export interface SearchCorrection {
  kind: 'layout' | 'typo';
  suggestedQuery: string;
  displayLabel: string;
  originalQuery: string;
}

export interface SearchResponse {
  query: string;
  effectiveQuery: string;
  durationMs: number;
  primaryHits: SearchHit[];
  relatedHits: SearchHit[];
  countsByCategory: Record<SearchCategory, number>;
  correction: SearchCorrection | null;
  suggestions: SearchSuggestion[];
  exactTechMissing: string | null;
}

export interface SearchOptions {
  category?: SearchCategory;
  forceLiteral?: boolean;
  historyQueries?: string[];
  limit?: number;
}
