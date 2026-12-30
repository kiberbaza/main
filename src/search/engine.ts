import { findFuzzyMatches } from './fuzzy.ts';
import { analyzeQueryIntent, type QueryIntent } from './intent.ts';
import {
  convertMixedQueryLayout,
  convertQueryLayout,
  isTechnicalToken,
  normalizeBase,
  stemRussianWord,
  tokenizeText,
  type TokenInfo
} from './normalize.ts';
import { buildSynonymLookup, SYNONYM_DICTIONARY, type SynonymLookup } from './synonyms.ts';
import type {
  IndexedChunk,
  IndexedDoc,
  SearchCategory,
  SearchCorrection,
  SearchHit,
  SearchIndexPayload,
  SearchOptions,
  SearchResponse,
  SearchSuggestion,
  SubSectionHit
} from './types.ts';

interface DocPosting {
  docId: number;
  /** Bitmask: 1=title, 2=shortTitle, 4=breadcrumbs, 8=alias, 16=tech, 32=lead */
  fields: number;
  tf: number;
}

interface ChunkPosting {
  chunkId: number;
  docId: number;
  inHeading: boolean;
  tf: number;
}

interface ExpandedTerm {
  term: string;
  stem: string;
  weight: number;
  kind: 'exact' | 'stem' | 'prefix' | 'synonym' | 'fuzzy';
}

interface QueryGroup {
  raw: string;
  norm: string;
  stem: string;
  isTech: boolean;
  isEntity: boolean;
  entityGroupId: string | null;
  isStrictCode: boolean;
  candidates: ExpandedTerm[];
  correctedTo: string | null;
}

const F_TITLE = 1;
const F_SHORT = 2;
const F_CRUMB = 4;
const F_ALIAS = 8;
const F_TECH = 16;
const F_LEAD = 32;

const BM25_K1 = 1.2;
const BM25_B = 0.65;

function isStrictTechnicalCode(tok: string): boolean {
  if (/^0x[0-9a-f]{4,}$/i.test(tok)) return true;
  if (/^[\w.-]+\.(dll|exe|bat|ps1|msi|sys)$/i.test(tok)) return true;
  if (/^\d+\.\d+\.\d+[a-z0-9]*$/i.test(tok)) return true; // e.g. 2020.3.27f1
  return false;
}

function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

export class KiberSearchEngine {
  private docs: IndexedDoc[] = [];
  private chunks: IndexedChunk[] = [];
  private chunksByDoc = new Map<number, IndexedChunk[]>();

  private docIndex = new Map<string, DocPosting[]>();
  private chunkIndex = new Map<string, ChunkPosting[]>();
  private docDf = new Map<string, number>();
  private chunkDf = new Map<string, number>();
  private chunkLengths: number[] = [];
  private avgChunkLen = 40;

  private vocab = new Set<string>();
  private vocabList: string[] = [];
  private vocabByLength = new Map<number, string[]>();
  private synonymLookup: SynonymLookup;
  private entityTermToGroup = new Map<string, string>();
  private phraseToEntityGroup = new Map<string, string>();
  private suggestionPool: SearchSuggestion[] = [];

  constructor(payload: SearchIndexPayload) {
    this.synonymLookup = buildSynonymLookup((s) => normalizeBase(s));
    this.buildEntityMaps();
    this.buildIndex(payload);
  }

  private buildEntityMaps() {
    for (const g of SYNONYM_DICTIONARY) {
      if (!g.isEntity) continue;
      for (const raw of g.direct) {
        const norm = normalizeBase(raw);
        this.phraseToEntityGroup.set(norm, g.id);
        const toks = tokenizeText(norm);
        if (toks.length === 1) {
          this.entityTermToGroup.set(toks[0].norm, g.id);
          this.entityTermToGroup.set(toks[0].stem, g.id);
        }
      }
    }
  }

  private addVocabToken(tok: string) {
    if (!tok || tok.length < 2 || this.vocab.has(tok)) return;
    this.vocab.add(tok);
    this.vocabList.push(tok);
    const len = tok.length;
    let bucket = this.vocabByLength.get(len);
    if (!bucket) {
      bucket = [];
      this.vocabByLength.set(len, bucket);
    }
    bucket.push(tok);
  }

  private buildIndex(payload: SearchIndexPayload) {
    this.docs = payload.docs;
    this.chunks = payload.chunks;

    const addDocTerm = (key: string, docId: number, fieldBit: number, weightTf = 1) => {
      if (!key) return;
      let list = this.docIndex.get(key);
      if (!list) {
        list = [];
        this.docIndex.set(key, list);
      }
      const last = list[list.length - 1];
      if (last && last.docId === docId) {
        last.fields |= fieldBit;
        last.tf += weightTf;
      } else {
        list.push({ docId, fields: fieldBit, tf: weightTf });
      }
    };

    const indexDocField = (text: string, docId: number, fieldBit: number, addToVocab: boolean) => {
      const toks = tokenizeText(text);
      for (const t of toks) {
        addDocTerm(t.norm, docId, fieldBit);
        if (t.stem !== t.norm) addDocTerm(t.stem, docId, fieldBit);
        if (addToVocab && !t.isFiller) {
          this.addVocabToken(t.norm);
        }
      }
    };

    for (const doc of this.docs) {
      indexDocField(doc.title, doc.id, F_TITLE, true);
      if (doc.shortTitle && doc.shortTitle !== doc.title) {
        indexDocField(doc.shortTitle, doc.id, F_SHORT, true);
      }
      if (doc.breadcrumbs.length > 0) {
        indexDocField(doc.breadcrumbs.join(' '), doc.id, F_CRUMB, true);
      }
      for (const alias of doc.aliases) {
        indexDocField(alias, doc.id, F_ALIAS, true);
      }
      for (const tech of doc.techTerms) {
        indexDocField(tech, doc.id, F_TECH, true);
      }
      if (doc.leadText) {
        indexDocField(doc.leadText, doc.id, F_LEAD, false);
      }
    }

    // Index all synonym aliases into vocabulary so typos on Russian aliases (e.g. "фотошп", "блендр", "юнтии", "заперт") resolve cleanly
    for (const g of SYNONYM_DICTIONARY) {
      for (const raw of g.direct) {
        for (const t of tokenizeText(raw)) {
          if (!t.isFiller) this.addVocabToken(t.norm);
        }
      }
    }

    // Index section-level chunks
    let totalChunkLen = 0;
    this.chunkLengths = new Array(this.chunks.length).fill(1);

    for (const chunk of this.chunks) {
      let arr = this.chunksByDoc.get(chunk.docId);
      if (!arr) {
        arr = [];
        this.chunksByDoc.set(chunk.docId, arr);
      }
      arr.push(chunk);

      const headingToks = tokenizeText(chunk.heading);
      const bodyToks = tokenizeText(chunk.text);
      const len = Math.max(1, headingToks.length + bodyToks.length);
      this.chunkLengths[chunk.id] = len;
      totalChunkLen += len;

      const localMap = new Map<string, { inHeading: boolean; tf: number }>();

      const record = (key: string, inHeading: boolean) => {
        if (!key) return;
        const cur = localMap.get(key);
        if (cur) {
          cur.tf += 1;
          if (inHeading) cur.inHeading = true;
        } else {
          localMap.set(key, { inHeading, tf: 1 });
        }
      };

      for (const t of headingToks) {
        record(t.norm, true);
        if (t.stem !== t.norm) record(t.stem, true);
        if (!t.isFiller) this.addVocabToken(t.norm);
      }
      for (const t of bodyToks) {
        record(t.norm, false);
        if (t.stem !== t.norm) record(t.stem, false);
        if (t.isTech) this.addVocabToken(t.norm);
      }

      for (const [term, info] of localMap.entries()) {
        let list = this.chunkIndex.get(term);
        if (!list) {
          list = [];
          this.chunkIndex.set(term, list);
        }
        list.push({
          chunkId: chunk.id,
          docId: chunk.docId,
          inHeading: info.inHeading,
          tf: info.tf
        });
      }
    }

    this.avgChunkLen = this.chunks.length > 0 ? totalChunkLen / this.chunks.length : 40;

    for (const [k, list] of this.docIndex.entries()) this.docDf.set(k, list.length);
    for (const [k, list] of this.chunkIndex.entries()) this.chunkDf.set(k, list.length);

    this.buildSuggestionPool();
  }

  private buildSuggestionPool() {
    const seen = new Set<string>();
    const add = (item: SearchSuggestion) => {
      const key = normalizeBase(item.label);
      if (!key || seen.has(key)) return;
      seen.add(key);
      this.suggestionPool.push(item);
    };

    // Real programs & services first
    for (const doc of this.docs) {
      if (doc.category === 'program' || doc.category === 'service') {
        add({
          label: doc.shortTitle || doc.title,
          query: doc.shortTitle || doc.title,
          source: 'program',
          iconSlug: doc.iconSlug
        });
      }
    }
    // Real sections
    for (const doc of this.docs) {
      if (doc.category === 'section') {
        add({
          label: doc.title,
          query: doc.title,
          source: 'section',
          iconSlug: doc.iconSlug
        });
      }
    }
    // Real articles
    for (const doc of this.docs) {
      if (doc.category === 'article' || doc.category === 'program') {
        add({
          label: doc.title,
          query: doc.title,
          source: 'article',
          iconSlug: doc.iconSlug
        });
      }
    }
    // High-value H2 headings
    for (const chunk of this.chunks) {
      if (chunk.level === 2 && chunk.heading.length >= 6 && chunk.heading.length <= 52) {
        const doc = this.docs[chunk.docId];
        add({
          label: chunk.heading,
          query: chunk.heading,
          source: 'heading',
          iconSlug: doc?.iconSlug
        });
      }
    }
  }

  private hasTermInIndex(term: string): boolean {
    if (!term) return false;
    return (
      this.docIndex.has(term) ||
      this.chunkIndex.has(term) ||
      this.synonymLookup.termToExpansions.has(term)
    );
  }

  private idfChunk(term: string): number {
    const df = this.chunkDf.get(term) || this.docDf.get(term) || 0;
    const N = Math.max(1, this.chunks.length);
    return Math.log(1 + (N - df + 0.5) / (df + 0.5));
  }

  private idfDoc(term: string): number {
    const df = this.docDf.get(term) || 0;
    const N = Math.max(1, this.docs.length);
    return Math.log(1 + (N - df + 0.5) / (df + 0.5));
  }

  private buildQueryGroups(query: string, forceLiteral: boolean): {
    groups: QueryGroup[];
    intent: QueryIntent;
    phraseExpansions: { term: string; weight: number }[];
    detectedEntities: Set<string>;
    strictMissingTech: string | null;
    typoReplacements: { from: string; to: string }[];
  } {
    const intent = analyzeQueryIntent(query);
    const normFull = normalizeBase(query);
    const rawTokens = tokenizeText(query);

    // Filter out redundant sub-parts if a compound like "zapret2" also emitted "zapret" + "2",
    // keeping meaningful tokens (preserving numbers attached to versions like "11", "10", "2", "3" and single "c")
    const meaningful: TokenInfo[] = [];
    for (let i = 0; i < rawTokens.length; i++) {
      const t = rawTokens[i];
      if (t.isNegation) continue; // handled semantically via intent.hasNegation
      if (t.isFiller) continue;
      // Avoid duplicating both "zapret2" AND "zapret" as separate required groups
      if (/^[a-zа-я]{3,}\d{1,2}$/i.test(t.norm) && rawTokens[i + 1]?.norm === t.norm.replace(/\d+$/, '')) {
        continue;
      }
      // Avoid duplicating both "wi-fi" AND "wifi"
      if (t.norm.includes('-') && rawTokens[i + 1]?.norm === t.norm.replace(/-/g, '')) {
        continue;
      }
      meaningful.push(t);
    }

    const activeTokens = meaningful.length > 0 ? meaningful : rawTokens;

    // Detect multi-word phrase synonyms (e.g. "visual studio code", "нет звука", "диск c", "роблокс студио")
    const phraseExpansions: { term: string; weight: number }[] = [];
    const detectedEntities = new Set<string>();

    for (const [phrase, expansions] of this.synonymLookup.termToExpansions.entries()) {
      if (phrase.includes(' ') && normFull.includes(phrase)) {
        const entityGrp = this.phraseToEntityGroup.get(phrase);
        if (entityGrp) detectedEntities.add(entityGrp);
        for (const exp of expansions) {
          if (exp.weight < 0.85) continue;
          for (const et of tokenizeText(exp.term)) {
            if (!et.isFiller && !et.isNegation) {
              phraseExpansions.push({ term: et.norm, weight: exp.weight });
            }
          }
        }
      }
    }

    const groups: QueryGroup[] = [];
    const typoReplacements: { from: string; to: string }[] = [];
    let strictMissingTech: string | null = null;

    for (let idx = 0; idx < activeTokens.length; idx++) {
      const tok = activeTokens[idx];
      const isLastToken = idx === activeTokens.length - 1;
      const isStrictCode = isStrictTechnicalCode(tok.norm);
      const candidates: ExpandedTerm[] = [];
      const seenCand = new Set<string>();

      const pushCand = (term: string, weight: number, kind: ExpandedTerm['kind']) => {
        if (!term) return;
        const st = isTechnicalToken(term) ? term : stemRussianWord(term);
        const key = `${term}|${st}`;
        if (seenCand.has(key)) return;
        seenCand.add(key);
        candidates.push({ term, stem: st, weight, kind });
      };

      pushCand(tok.norm, 1.0, 'exact');
      if (tok.stem !== tok.norm) {
        pushCand(tok.stem, 0.94, 'stem');
      }

      // Check strict technical code presence (e.g. 0xc000007b)
      if (isStrictCode && !this.hasTermInIndex(tok.norm)) {
        strictMissingTech = tok.raw;
      }

      // Check direct entity membership
      let entityGroupId =
        this.entityTermToGroup.get(tok.norm) || this.entityTermToGroup.get(tok.stem) || null;
      if (entityGroupId) detectedEntities.add(entityGroupId);

      // Prefix matching for partial typing on the last token (len >= 3, non-strict-code)
      if (isLastToken && tok.norm.length >= 3 && !isStrictCode && !tok.isTech) {
        let prefixCount = 0;
        for (const v of this.vocabList) {
          if (v.length > tok.norm.length && v.startsWith(tok.norm)) {
            pushCand(v, 0.84, 'prefix');
            const ent = this.entityTermToGroup.get(v);
            if (ent && prefixCount === 0 && !entityGroupId) {
              entityGroupId = ent;
            }
            if (++prefixCount >= 6) break;
          }
        }
      }

      // Weighted synonyms (skip when forceLiteral)
      if (!forceLiteral && !isStrictCode) {
        const directSyn =
          this.synonymLookup.termToExpansions.get(tok.norm) ||
          this.synonymLookup.termToExpansions.get(tok.stem) ||
          [];

        for (const exp of directSyn) {
          const expToks = tokenizeText(exp.term);
          for (const et of expToks) {
            if (et.isFiller || et.isNegation) continue;
            pushCand(et.norm, exp.weight, 'synonym');
          }
        }
      }

      // Adaptive fuzzy typo correction ONLY if token has no exact/stem/direct-synonym match in index
      const hasDirectHit = candidates.some(
        (c) =>
          c.kind !== 'prefix' &&
          (this.docIndex.has(c.term) ||
            this.chunkIndex.has(c.term) ||
            this.docIndex.has(c.stem) ||
            this.chunkIndex.has(c.stem))
      );

      let correctedTo: string | null = null;
      if (!forceLiteral && !hasDirectHit && !tok.isTech && !isStrictCode && tok.norm.length >= 4) {
        const fuzzyHits = findFuzzyMatches(tok.norm, this.vocabByLength, tok.isTech, 4);
        for (const fh of fuzzyHits) {
          pushCand(fh.term, fh.weight, 'fuzzy');
          // Also expand single-word direct synonyms of the corrected term (e.g. "фотошп" -> "фотошоп" -> "photoshop", "заперт" -> "запрет" -> "zapret")
          // Avoid splitting multi-word phrases like "roblox studio" into standalone "studio" (which would pull in Visual Studio Code).
          const corrSyn = this.synonymLookup.termToExpansions.get(fh.term) || [];
          for (const cs of corrSyn) {
            if (cs.weight >= 0.9 && !cs.term.includes(' ')) {
              for (const ct of tokenizeText(cs.term)) {
                if (!ct.isFiller && !ct.isNegation) {
                  pushCand(ct.norm, fh.weight * cs.weight, 'fuzzy');
                }
              }
            }
          }
          if (!correctedTo) {
            const entGrp = this.entityTermToGroup.get(fh.term);
            correctedTo = entGrp
              ? this.synonymLookup.canonicalByGroup.get(entGrp) || fh.term
              : fh.term;
            if (entGrp) {
              entityGroupId = entGrp;
              detectedEntities.add(entGrp);
            }
          }
        }
        if (correctedTo) {
          typoReplacements.push({ from: tok.raw, to: correctedTo });
        }
      }

      groups.push({
        raw: tok.raw,
        norm: tok.norm,
        stem: tok.stem,
        isTech: tok.isTech,
        isEntity: Boolean(entityGroupId),
        entityGroupId,
        isStrictCode,
        candidates,
        correctedTo
      });
    }

    return {
      groups,
      intent,
      phraseExpansions,
      detectedEntities,
      strictMissingTech,
      typoReplacements
    };
  }

  private evaluateQuery(
    query: string,
    forceLiteral: boolean
  ): {
    hits: SearchHit[];
    topScore: number;
    strictMissingTech: string | null;
    typoReplacements: { from: string; to: string }[];
  } {
    const {
      groups,
      intent,
      phraseExpansions,
      detectedEntities,
      strictMissingTech,
      typoReplacements
    } = this.buildQueryGroups(query, forceLiteral);

    if (groups.length === 0) {
      return { hits: [], topScore: 0, strictMissingTech: null, typoReplacements: [] };
    }

    // Strict technical code not found anywhere in corpus -> honest empty result!
    if (strictMissingTech) {
      return { hits: [], topScore: 0, strictMissingTech, typoReplacements: [] };
    }

    const normFull = normalizeBase(query);
    const hasEntities = detectedEntities.size > 0;

    // Accumulate doc-level and chunk-level signals via inverted index
    const docScoreMap = new Map<
      number,
      {
        docFieldScore: number;
        titleMatchedGroups: Set<number>;
        matchedGroupIndices: Set<number>;
        matchedEntityGroups: Set<string>;
        exactTitleBonus: number;
        highlightTerms: Set<string>;
        chunkScores: Map<
          number,
          {
            score: number;
            headingScore: number;
            matchedGroups: Set<number>;
            headingGroups: Map<number, number>;
            matchedTerms: Set<string>;
          }
        >;
      }
    >();

    const getDocAcc = (docId: number) => {
      let acc = docScoreMap.get(docId);
      if (!acc) {
        acc = {
          docFieldScore: 0,
          titleMatchedGroups: new Set(),
          matchedGroupIndices: new Set(),
          matchedEntityGroups: new Set(),
          exactTitleBonus: 0,
          highlightTerms: new Set(),
          chunkScores: new Map()
        };
        docScoreMap.set(docId, acc);
      }
      return acc;
    };

    const getChunkAcc = (
      docAcc: ReturnType<typeof getDocAcc>,
      chunkId: number
    ) => {
      let c = docAcc.chunkScores.get(chunkId);
      if (!c) {
        c = {
          score: 0,
          headingScore: 0,
          matchedGroups: new Set(),
          headingGroups: new Map(),
          matchedTerms: new Set()
        };
        docAcc.chunkScores.set(chunkId, c);
      }
      return c;
    };

    for (let gIdx = 0; gIdx < groups.length; gIdx++) {
      const grp = groups[gIdx];
      const isModifierDigit = /^\d{1,2}$/.test(grp.norm);
      const bestDocForGroup = new Map<number, number>();
      const bestChunkForGroup = new Map<number, { score: number; inHeading: boolean; headingWeight: number; term: string; isModifier: boolean }>();

      for (const cand of grp.candidates) {
        const lookupKeys = cand.stem !== cand.term ? [cand.term, cand.stem] : [cand.term];
        const techMultiplier = grp.isTech ? 2.4 : isModifierDigit ? 0.45 : grp.isEntity ? 1.65 : 1.0;

        for (const key of lookupKeys) {
          const isStemKey = key === cand.stem && key !== cand.term;
          const keyFactor = isStemKey ? 0.94 : 1.0;

          // 1. Doc-level postings (main subject of the article/section carries highest authority)
          const dPostings = this.docIndex.get(key);
          if (dPostings) {
            const idf = Math.max(0.8, this.idfDoc(key));
            for (const p of dPostings) {
              let fieldPts = 0;
              if (p.fields & F_TITLE) fieldPts = Math.max(fieldPts, 68);
              if (p.fields & F_SHORT) fieldPts = Math.max(fieldPts, 62);
              if (p.fields & F_TECH) fieldPts = Math.max(fieldPts, 34);
              if (p.fields & F_ALIAS) fieldPts = Math.max(fieldPts, 36);
              if (p.fields & F_CRUMB) fieldPts = Math.max(fieldPts, 20);
              if (p.fields & F_LEAD) fieldPts = Math.max(fieldPts, 11);

              const pts = fieldPts * cand.weight * keyFactor * techMultiplier * (0.65 + 0.35 * Math.min(idf, 3.5));
              const prev = bestDocForGroup.get(p.docId) || 0;
              if (pts > prev) {
                bestDocForGroup.set(p.docId, pts);
              }
              const acc = getDocAcc(p.docId);
              if (p.fields & (F_TITLE | F_SHORT)) {
                acc.titleMatchedGroups.add(gIdx);
              }
              acc.highlightTerms.add(cand.term);
            }
          }

          // 2. Section chunk-level postings (BM25 length-normalized)
          const cPostings = this.chunkIndex.get(key);
          if (cPostings) {
            const idf = Math.max(0.7, this.idfChunk(key));
            for (const p of cPostings) {
              const cLen = this.chunkLengths[p.chunkId] || this.avgChunkLen;
              const bm25Tf =
                (p.tf * (BM25_K1 + 1)) /
                (p.tf + BM25_K1 * (1 - BM25_B + BM25_B * (cLen / this.avgChunkLen)));
              const headingBoost = p.inHeading ? (isModifierDigit ? 6 : 26) : 0;
              const pts =
                (bm25Tf * 10 * Math.min(idf, 4.0) + headingBoost * Math.min(idf, 3.4)) *
                cand.weight *
                keyFactor *
                techMultiplier;

              const prev = bestChunkForGroup.get(p.chunkId);
              const hWeight = p.inHeading && !isModifierDigit ? cand.weight * keyFactor : 0;
              if (!prev || pts > prev.score) {
                bestChunkForGroup.set(p.chunkId, {
                  score: pts,
                  inHeading: p.inHeading && !isModifierDigit,
                  headingWeight: Math.max(prev?.headingWeight || 0, hWeight),
                  term: cand.term,
                  isModifier: isModifierDigit
                });
              } else if (hWeight > prev.headingWeight) {
                prev.headingWeight = hWeight;
                prev.inHeading = true;
              }
            }
          }
        }
      }

      for (const [docId, pts] of bestDocForGroup.entries()) {
        const acc = getDocAcc(docId);
        acc.docFieldScore += pts;
        acc.matchedGroupIndices.add(gIdx);
        if (grp.entityGroupId) acc.matchedEntityGroups.add(grp.entityGroupId);
      }

      for (const [chunkId, info] of bestChunkForGroup.entries()) {
        const chunk = this.chunks[chunkId];
        if (!chunk) continue;
        const acc = getDocAcc(chunk.docId);
        acc.matchedGroupIndices.add(gIdx);
        if (grp.entityGroupId) acc.matchedEntityGroups.add(grp.entityGroupId);
        acc.highlightTerms.add(info.term);

        const cAcc = getChunkAcc(acc, chunkId);
        cAcc.score += info.score;
        if (info.inHeading) {
          cAcc.headingScore += info.score;
          const prevW = cAcc.headingGroups.get(gIdx) || 0;
          if (info.headingWeight > prevW) cAcc.headingGroups.set(gIdx, info.headingWeight);
        }
        if (!info.isModifier) cAcc.matchedGroups.add(gIdx);
        cAcc.matchedTerms.add(info.term);
      }
    }

    // Apply phrase & intent extra hint boosts (only to docs already matching OR for conversational problem queries!)
    const extraHints = [
      ...phraseExpansions,
      ...intent.extraHintTerms.map((term) => ({ term, weight: 0.72 }))
    ];
    for (const hint of extraHints) {
      const st = stemRussianWord(hint.term);
      const keys = st !== hint.term ? [hint.term, st] : [hint.term];
      for (const key of keys) {
        const dPosts = this.docIndex.get(key);
        if (dPosts) {
          for (const p of dPosts) {
            const acc = getDocAcc(p.docId);
            if (p.fields & (F_TITLE | F_SHORT | F_ALIAS)) {
              acc.docFieldScore += 20 * hint.weight;
            }
            acc.highlightTerms.add(hint.term);
          }
        }
        const cPosts = this.chunkIndex.get(key);
        if (cPosts) {
          for (const p of cPosts) {
            const acc = docScoreMap.get(p.docId);
            if (!acc) continue;
            const cAcc = getChunkAcc(acc, p.chunkId);
            cAcc.score += (p.inHeading ? 16 : 6) * hint.weight;
          }
        }
      }
    }

    // Score & rank candidate documents
    const results: SearchHit[] = [];

    for (const [docId, acc] of docScoreMap.entries()) {
      const doc = this.docs[docId];
      if (!doc) continue;

      const coverage = acc.matchedGroupIndices.size / groups.length;

      // Strict Entity Gate: if user named a specific program/entity (e.g. "zapret скачать"),
      // NEVER rank unrelated docs that failed to match the named entity!
      if (hasEntities && acc.matchedEntityGroups.size === 0) {
        continue;
      }

      // Require minimum coverage for multi-word queries unless strong intent hit
      if (groups.length >= 2 && coverage < 0.5 && acc.matchedEntityGroups.size === 0) {
        continue;
      }

      // Exact & precision-weighted phrase bonuses on title / shortTitle
      const titleNorm = normalizeBase(doc.title);
      const shortNorm = normalizeBase(doc.shortTitle);
      let phraseBonus = 0;
      if (titleNorm === normFull || shortNorm === normFull) phraseBonus += 135;
      else if (titleNorm.startsWith(normFull) || shortNorm.startsWith(normFull)) phraseBonus += 78;
      else if (normFull.length >= 4 && titleNorm.includes(normFull)) phraseBonus += 45;

      // Primary-subject precision bonus: if doc's shortTitle starts with the matched entity term (e.g. "Roblox Studio", "Unity 2020.3.27f1", "Blender", "Python")
      if (acc.titleMatchedGroups.size > 0 && shortNorm.length > 0) {
        for (const gIdx of acc.titleMatchedGroups) {
          const g = groups[gIdx];
          if (g && g.isEntity) {
            const matchesStart = g.candidates.some(
              (c) => shortNorm === c.term || shortNorm.startsWith(`${c.term} `) || titleNorm.startsWith(`${c.term} `) || titleNorm.startsWith(`${c.term}:`)
            );
            if (matchesStart) phraseBonus += 42;
          }
        }
      }

      // Version precision guard (Windows 10 vs Windows 11, Python 2 vs 3)
      let versionAdjust = 0;
      const numMatch = /\b(10|11|2|3|4)\b/.exec(normFull);
      if (numMatch && hasEntities) {
        const ver = numMatch[1];
        const hasVerInTitle = new RegExp(`\\b${ver}\\b`).test(titleNorm);
        const hasVerInDoc = hasVerInTitle || new RegExp(`\\b${ver}\\b`).test(normalizeBase(doc.leadText));
        if (hasVerInTitle) versionAdjust += 24;
        else if (hasVerInDoc) versionAdjust += 8;
      }

      // Evaluate section chunks for this document (prioritizing differentiating query terms inside a matched doc!)
      const rankedChunks: {
        chunk: IndexedChunk;
        totalChunkScore: number;
        selectionScore: number;
        headingMatched: boolean;
        exactHeadingMatch: boolean;
        matchedGroupCount: number;
      }[] = [];

      // Differentiating groups = non-digit query groups NOT already dominant in the doc's shortTitle
      const nonDigitGroups = groups.map((g, i) => ({ g, i })).filter(({ g }) => !/^\d{1,2}$/.test(g.norm));

      for (const [chunkId, cAcc] of acc.chunkScores.entries()) {
        const chunk = this.chunks[chunkId];
        if (!chunk) continue;
        const hNorm = normalizeBase(chunk.heading);
        let cScore = cAcc.score;

        if (nonDigitGroups.length >= 2 && cAcc.matchedGroups.size >= nonDigitGroups.length) {
          cScore += 54;
        } else if (cAcc.matchedGroups.size >= 2) {
          cScore += cAcc.matchedGroups.size * 18;
        }

        let exactHeadingMatch = false;
        if (normFull.length >= 3 && (hNorm === normFull || groups.some((g) => g.candidates.some((c) => hNorm === c.term)))) {
          cScore += 24;
          exactHeadingMatch = true;
        } else if (normFull.length >= 4 && hNorm.includes(normFull)) {
          cScore += 28;
        }

        if (cAcc.matchedTerms.size >= 2) {
          const proxBonus = computeProximityBonus(
            normalizeBase(`${chunk.heading} ${chunk.text}`),
            [...cAcc.matchedTerms]
          );
          cScore += proxBonus;
        }

        const posFactor = 1 / (1 + chunk.level * 0.04);
        cScore *= posFactor;

        // Selection score prioritizes chunks whose HEADING explicitly names the differentiating sub-topic
        // (e.g. "Telegram Proxy" for "запрет 2 телеграм", "Настройка DNS" for "zapret dns", "Где скачать" for "zapret скачать")
        let selectionScore = cScore;
        if (exactHeadingMatch) selectionScore += 80;
        if (nonDigitGroups.length >= 2) {
          for (const [gIdx, hWeight] of cAcc.headingGroups.entries()) {
            const g = groups[gIdx];
            if (!g || /^\d{1,2}$/.test(g.norm)) continue;
            const alreadyMainSubject = g.candidates.some((c) => shortNorm.startsWith(c.term));
            if (!alreadyMainSubject) {
              // Strong direct/exact heading matches strongly outrank weak related-synonym heading matches
              selectionScore += hWeight >= 0.85 ? 280 * hWeight : 45 * hWeight;
            }
          }
        }

        const hasStrongHeadingMatch = [...cAcc.headingGroups.values()].some((w) => w >= 0.85);
        rankedChunks.push({
          chunk,
          totalChunkScore: cScore,
          selectionScore,
          headingMatched: hasStrongHeadingMatch,
          exactHeadingMatch,
          matchedGroupCount: cAcc.matchedGroups.size
        });
      }

      rankedChunks.sort((a, b) => b.selectionScore - a.selectionScore || b.totalChunkScore - a.totalChunkScore);
      const bestChunkInfo = rankedChunks[0] || null;

      // Intent alignment boost
      let intentBonus = 0;
      const inBoostedSection = intent.boostedSections.includes(doc.sectionSlug);
      const inBoostedSubgroup = intent.boostedSubgroups.includes(doc.subgroupSlug);
      const inPenalizedSection = intent.penalizedSections.includes(doc.sectionSlug);

      if (inBoostedSubgroup) intentBonus += 74;
      else if (inBoostedSection) intentBonus += 34;
      if (inPenalizedSection) intentBonus -= 44;

      // Broad positive entity query: prefer dedicated program/article guide whose title explicitly names the entity!
      if (
        hasEntities &&
        !intent.hasNegation &&
        intent.primary !== 'launch_problem' &&
        intent.primary !== 'install_error' &&
        acc.titleMatchedGroups.size > 0
      ) {
        // A single broad subject can refer to a whole category (e.g. Windows).
        if (doc.category === 'section' && groups.length === 1 && phraseBonus >= 42) intentBonus += 55;
        else if (doc.category === 'program' && phraseBonus >= 42) intentBonus += 125;
        else if (doc.category !== 'section' && phraseBonus >= 42) intentBonus += 55;
        else if (doc.category !== 'section') intentBonus += 20;
      }

      // Negated install error ("не устанавливается программа") penalizes positive installer/updater apps when no program was named
      if (intent.primary === 'install_error' && !hasEntities && doc.category === 'program') {
        intentBonus -= 55;
      }

      if (intent.primary === 'new_tutor' && doc.slug === 'novomu-tyutoru') {
        intentBonus += 95;
      }
      if (intent.primary === 'launch_problem' && /не открывается|не запускается|проблемы|ошибки dll/i.test(titleNorm)) {
        intentBonus += 65;
      }
      if (intent.primary === 'install_error' && /ошибки установки|установщик|ошибка доступа|несовместима|зависает/i.test(titleNorm)) {
        intentBonus += 58;
      }
      if (intent.primary === 'audio_problem' && /звук|наушник|микрофон/i.test(titleNorm)) {
        intentBonus += 50;
      }
      if (intent.primary === 'projector_problem' && /проектор|монитор/i.test(titleNorm)) {
        intentBonus += 50;
      }
      if (intent.primary === 'network_problem' && /интернет|wi-fi|сайт/i.test(titleNorm)) {
        intentBonus += 42;
      }
      if (intent.primary === 'disk_cleanup' && /диске c|место|очистка|временных файлов/i.test(titleNorm)) {
        intentBonus += 56;
      }
      if (intent.primary === 'performance' && /слабых ноутбуков|оптимизац|зависает|память|автозагрузка/i.test(titleNorm)) {
        intentBonus += 46;
      }
      if (intent.primary === 'class_management' && (/veyon|удаленное управление/i.test(titleNorm) || doc.subgroupSlug === 'udalyonnoe-upravlenie')) {
        intentBonus += 190;
      }
      if (intent.primary === 'lesson_prep' && /подготовка к занятиям|подготовка рабочего места|проверка готовности|чек-лист/i.test(titleNorm)) {
        intentBonus += 56;
      }

      const completenessMultiplier =
        coverage === 1 ? 1.35 : 0.62 + coverage * 0.55;

      const bestChunkScore = bestChunkInfo ? bestChunkInfo.totalChunkScore : 0;
      const isExactSectionTitleMatch =
        doc.category === 'section' &&
        nonDigitGroups.length > 0 &&
        acc.titleMatchedGroups.size >= nonDigitGroups.length;
      const chunkContribution =
        doc.category === 'section'
          ? Math.max(bestChunkScore * 0.72, acc.docFieldScore * (isExactSectionTitleMatch ? 1.15 : 0.45))
          : bestChunkScore * 0.72;
      const totalScore =
        (acc.docFieldScore + chunkContribution + phraseBonus + versionAdjust + intentBonus) *
        completenessMultiplier;

      if (totalScore <= 12) continue;

      // Promote best matching H2/H3 section when query targets a sub-topic/action OR exactly matches a subsection heading (like "BlockCheck")!
      const nonDigitGroupCount = nonDigitGroups.length;
      const isBroadSingleEntity =
        nonDigitGroupCount === 1 &&
        hasEntities &&
        !bestChunkInfo?.exactHeadingMatch &&
        (titleNorm.includes(normFull) || shortNorm === normFull || phraseBonus >= 42);

      const promoteSection =
        Boolean(bestChunkInfo) &&
        doc.category !== 'section' &&
        !isBroadSingleEntity &&
        (bestChunkInfo!.exactHeadingMatch ||
          bestChunkInfo!.headingMatched ||
          (nonDigitGroupCount >= 2 && bestChunkInfo!.matchedGroupCount >= 2 && bestChunkScore > acc.docFieldScore * 0.5)) &&
        normalizeBase(bestChunkInfo!.chunk.heading) !== titleNorm;

      const primaryAnchor = promoteSection ? bestChunkInfo!.chunk.anchorId : null;
      const primaryRoute = primaryAnchor ? `${doc.route}?s=${primaryAnchor}` : doc.route;
      const displayTitle = promoteSection ? bestChunkInfo!.chunk.heading : doc.title;

      // Build grouped secondary sub-section hits (up to 2 additional matching sections of same article)
      const subHits: SubSectionHit[] = [];
      for (const rc of rankedChunks) {
        if (subHits.length >= 2) break;
        if (primaryAnchor && rc.chunk.anchorId === primaryAnchor) continue;
        if (rc.headingMatched || rc.totalChunkScore >= bestChunkScore * 0.65) {
          subHits.push({
            heading: rc.chunk.heading,
            anchorId: rc.chunk.anchorId,
            route: `${doc.route}?s=${rc.chunk.anchorId}`
          });
        }
      }

      const highlightList = [...acc.highlightTerms].filter((t) => t.length >= 2);
      const snippetSource = bestChunkInfo ? bestChunkInfo.chunk.text : doc.leadText;
      const snippet = buildContextSnippet(snippetSource, highlightList);

      const hitBreadcrumbs = promoteSection
        ? [...doc.breadcrumbs, doc.shortTitle || doc.title]
        : doc.breadcrumbs;

      results.push({
        docId: doc.id,
        slug: doc.slug,
        route: primaryRoute,
        category: doc.category,
        displayTitle,
        articleTitle: doc.title,
        isSectionHit: promoteSection,
        anchorId: primaryAnchor,
        breadcrumbs: hitBreadcrumbs,
        iconSlug: doc.iconSlug,
        snippet,
        score: Math.round(totalScore * 10) / 10,
        matchTier: 'confident',
        subHits,
        highlightTerms: highlightList
      });
    }

    results.sort((a, b) => b.score - a.score || a.displayTitle.localeCompare(b.displayTitle, 'ru'));

    // Split into confident primary hits vs weaker "Возможно, пригодится"
    const topScore = results[0]?.score || 0;
    for (let i = 0; i < results.length; i++) {
      const hit = results[i];
      if (i > 0 && topScore > 80 && hit.score < topScore * 0.32) {
        hit.matchTier = 'related';
      }
    }

    return {
      hits: results,
      topScore,
      strictMissingTech: null,
      typoReplacements
    };
  }

  public getSuggestions(rawQuery: string, historyQueries: string[] = []): SearchSuggestion[] {
    const q = normalizeBase(rawQuery);
    if (q.length < 2) return [];

    const out: SearchSuggestion[] = [];
    const seen = new Set<string>();

    const pushUnique = (item: SearchSuggestion) => {
      const k = normalizeBase(item.label);
      if (seen.has(k) || out.length >= 5) return;
      seen.add(k);
      out.push(item);
    };

    // 1. User local history prefix matches
    for (const hq of historyQueries) {
      if (normalizeBase(hq).startsWith(q) && normalizeBase(hq) !== q) {
        pushUnique({ label: hq, query: hq, source: 'history' });
      }
    }

    // 2. Direct synonym canonical expansion (e.g. "роб" -> "Roblox Studio")
    for (const g of SYNONYM_DICTIONARY) {
      if (!g.isEntity) continue;
      if (g.direct.some((d) => normalizeBase(d).startsWith(q))) {
        pushUnique({ label: g.canonical, query: g.canonical, source: 'program' });
      }
    }

    // 3. Real corpus programs, sections, articles, headings
    for (const item of this.suggestionPool) {
      const nl = normalizeBase(item.label);
      if (nl.startsWith(q) || nl.includes(` ${q}`)) {
        pushUnique(item);
      }
      if (out.length >= 5) break;
    }

    return out;
  }

  public search(rawQuery: string, options: SearchOptions = {}): SearchResponse {
    const t0 = nowMs();
    const safeQuery = String(rawQuery || '').slice(0, 180).trim();
    const category = options.category || 'all';
    const forceLiteral = Boolean(options.forceLiteral);
    const limit = options.limit ?? 20;

    const emptyCounts: Record<SearchCategory, number> = {
      all: 0,
      article: 0,
      program: 0,
      section: 0,
      service: 0
    };

    if (!safeQuery) {
      return {
        query: '',
        effectiveQuery: '',
        durationMs: Math.round((nowMs() - t0) * 100) / 100,
        primaryHits: [],
        relatedHits: [],
        countsByCategory: emptyCounts,
        correction: null,
        suggestions: [],
        exactTechMissing: null
      };
    }

    // 1. Evaluate original query
    let chosen = this.evaluateQuery(safeQuery, forceLiteral);
    let effectiveQuery = safeQuery;
    let correction: SearchCorrection | null = null;

    // 2. Evaluate bidirectional keyboard layout conversion (full & mixed-word) simultaneously
    // Trigger when original query has weak results OR contains any unknown non-filler word (like "яфзкуе скачать")!
    const rawWords = safeQuery.trim().split(/\s+/).filter(Boolean);
    const hasUnknownWord = rawWords.some((w) => {
      const c = normalizeBase(w);
      return c.length >= 3 && !isTechnicalToken(c) && !this.hasTermInIndex(c) && !this.hasTermInIndex(stemRussianWord(c));
    });

    if (!forceLiteral && !chosen.strictMissingTech && (chosen.hits.length === 0 || chosen.topScore < 85 || hasUnknownWord)) {
      const mixedAlt = convertMixedQueryLayout(safeQuery, (w) => this.hasTermInIndex(w));
      const fullAlt = convertQueryLayout(safeQuery);
      const layoutCandidates = [...new Set([mixedAlt, fullAlt].filter((x): x is string => Boolean(x && x !== safeQuery)))];

      for (const altQ of layoutCandidates) {
        const altRes = this.evaluateQuery(altQ, false);
        if (altRes.hits.length > 0 && altRes.topScore > chosen.topScore * 1.12 + 15) {
          chosen = altRes;
          effectiveQuery = altQ;
          correction = {
            kind: 'layout',
            suggestedQuery: altQ,
            displayLabel: altQ,
            originalQuery: safeQuery
          };
          break;
        }
      }
    }

    // 3. If typo correction occurred on original query, surface gentle "Возможно, вы имели в виду ...?" hint
    if (!correction && !forceLiteral && chosen.typoReplacements.length > 0 && chosen.hits.length > 0) {
      let suggested = safeQuery;
      for (const rep of chosen.typoReplacements) {
        const re = new RegExp(rep.from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
        suggested = suggested.replace(re, rep.to);
      }
      if (normalizeBase(suggested) !== normalizeBase(safeQuery)) {
        correction = {
          kind: 'typo',
          suggestedQuery: suggested,
          displayLabel: suggested,
          originalQuery: safeQuery
        };
      }
    }

    // 4. Compute category counts across ALL matched results before applying active filter
    const countsByCategory: Record<SearchCategory, number> = { ...emptyCounts };
    for (const h of chosen.hits) {
      countsByCategory.all++;
      countsByCategory[h.category]++;
    }

    // Filter by selected category
    const filtered =
      category === 'all' ? chosen.hits : chosen.hits.filter((h) => h.category === category);

    const primaryHits = filtered.filter((h) => h.matchTier === 'confident').slice(0, limit);
    const relatedHits = filtered.filter((h) => h.matchTier === 'related').slice(0, 5);

    // Build dynamic autocomplete suggestions, filtering out duplicates already in top 3 results
    const rawSuggestions = this.getSuggestions(safeQuery, options.historyQueries || []);
    const topTitles = new Set(primaryHits.slice(0, 4).map((h) => normalizeBase(h.displayTitle)));
    const suggestions = rawSuggestions.filter((s) => !topTitles.has(normalizeBase(s.label))).slice(0, 4);

    return {
      query: safeQuery,
      effectiveQuery,
      durationMs: Math.round((nowMs() - t0) * 100) / 100,
      primaryHits,
      relatedHits,
      countsByCategory,
      correction,
      suggestions,
      exactTechMissing: chosen.strictMissingTech
    };
  }
}

function computeProximityBonus(text: string, terms: string[]): number {
  if (terms.length < 2 || !text) return 0;
  const positions: number[] = [];
  for (const t of terms.slice(0, 4)) {
    const pos = text.indexOf(t);
    if (pos !== -1) positions.push(pos);
  }
  if (positions.length < 2) return 0;
  positions.sort((a, b) => a - b);
  const span = positions[positions.length - 1] - positions[0];
  if (span <= 28) return 26;
  if (span <= 80) return 16;
  if (span <= 180) return 8;
  return 0;
}

function buildContextSnippet(rawText: string, highlightTerms: string[]): string {
  const clean = String(rawText || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';

  const lower = clean.toLowerCase().replace(/ё/g, 'е');
  let bestPos = -1;

  for (const term of highlightTerms) {
    if (term.length < 2) continue;
    const idx = lower.indexOf(term.replace(/ё/g, 'е'));
    if (idx !== -1 && (bestPos === -1 || idx < bestPos)) {
      bestPos = idx;
    }
  }

  let start = 0;
  let end = Math.min(clean.length, 168);

  if (bestPos !== -1) {
    if (bestPos <= 76) {
      start = 0;
    } else {
      const lookback = Math.max(0, bestPos - 96);
      const sliceBefore = clean.slice(lookback, bestPos);
      const sentBoundary = Math.max(
        sliceBefore.lastIndexOf('. '),
        sliceBefore.lastIndexOf('! '),
        sliceBefore.lastIndexOf('? ')
      );
      if (sentBoundary !== -1 && lookback + sentBoundary + 2 <= bestPos) {
        start = lookback + sentBoundary + 2;
      } else {
        const wordLookback = Math.max(0, bestPos - 44);
        const spaceIdx = clean.indexOf(' ', wordLookback);
        start = spaceIdx !== -1 && spaceIdx < bestPos ? spaceIdx + 1 : wordLookback;
      }
    }

    const rawEnd = Math.min(clean.length, start + 172);
    if (rawEnd < clean.length) {
      const lastSpace = clean.lastIndexOf(' ', rawEnd);
      end = lastSpace > bestPos + 14 ? lastSpace : rawEnd;
    } else {
      end = clean.length;
    }
  } else if (end < clean.length) {
    const lastSpace = clean.lastIndexOf(' ', end);
    if (lastSpace > 40) end = lastSpace;
  }

  const prefix = start > 0 ? '…' : '';
  const suffix = end < clean.length ? '…' : '';
  return `${prefix}${clean.slice(start, end).trim()}${suffix}`;
}
