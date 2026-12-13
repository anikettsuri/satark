import { PLAYBOOKS, type Playbook } from '../knowledge/playbooks';

/**
 * search_scam_patterns: agentic RAG over the fraud playbooks.
 *
 * Why BM25 and not embeddings + a vector DB? The knowledge base has ~16 short,
 * keyword-heavy documents. BM25 runs in-process in microseconds, costs nothing,
 * needs no extra API key, and its scores are explainable. The "agentic" part
 * is that the model writes the query, reads `sufficient`, and re-queries with
 * different words when the match is weak.
 */

const tokenize = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9₹\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1);

// Everyday words that say nothing about a scam; ignored in the search query.
const STOP = new Set(
  'the an is are was were be been being has have had your you yours to of and or in on at for by it its this that these those here there our we us me my as if so do does did get got see just all any can will with from into about please hi hey hello ok okay https http www com in co'.split(' '),
);

const docs = PLAYBOOKS.map((p) => {
  // Keywords are weighted x3: they are the most discriminative text we have.
  const text = [p.title, p.howItWorks, ...p.telltaleSigns, ...Array(3).fill(p.keywords.join(' '))].join(' ');
  return { playbook: p, tokens: tokenize(text) };
});
const avgLen = docs.reduce((n, d) => n + d.tokens.length, 0) / docs.length;
const docFreq = new Map<string, number>();
for (const d of docs) for (const t of new Set(d.tokens)) docFreq.set(t, (docFreq.get(t) ?? 0) + 1);

function bm25(queryTokens: string[], tokens: string[], k1 = 1.4, b = 0.75): number {
  let score = 0;
  for (const q of new Set(queryTokens)) {
    const tf = tokens.filter((t) => t === q).length;
    if (!tf) continue;
    const df = docFreq.get(q) ?? 0;
    const idf = Math.log(1 + (docs.length - df + 0.5) / (df + 0.5));
    score += idf * ((tf * (k1 + 1)) / (tf + k1 * (1 - b + (b * tokens.length) / avgLen)));
  }
  return score;
}

export interface PatternMatch {
  id: string;
  title: string;
  score: number;
  /** how many different words the message shares with this playbook */
  sharedWords: number;
  howItWorks: string;
  telltaleSigns: string[];
  whatToDo: string[];
  source: Playbook['source'];
}

export function searchScamPatterns(query: string, topK = 2) {
  const q = tokenize(query).filter((t) => !STOP.has(t));
  const ranked = docs
    .map((d) => ({ d, score: bm25(q, d.tokens), shared: new Set(q.filter((t) => d.tokens.includes(t))).size }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.min(Math.max(topK, 1), 3));

  const matches: PatternMatch[] = ranked.map(({ d, score, shared }) => ({
    id: d.playbook.id,
    title: d.playbook.title,
    score: Math.round(score * 100) / 100,
    sharedWords: shared,
    howItWorks: d.playbook.howItWorks,
    telltaleSigns: d.playbook.telltaleSigns,
    whatToDo: d.playbook.whatToDo,
    source: d.playbook.source,
  }));

  // A simple, explainable sufficiency signal the agent uses to decide whether to re-query.
  const top = matches[0]?.score ?? 0;
  const second = matches[1]?.score ?? 0;
  // One rare shared word (e.g. "tonight") can score high in BM25, so a real
  // match must also share at least 3 different words with the playbook.
  const sufficient = top >= 6 && top - second >= 1 && (matches[0]?.sharedWords ?? 0) >= 3;
  return {
    query,
    matches,
    sufficient,
    hint: sufficient
      ? 'Strong, unambiguous match.'
      : matches.length === 0
        ? 'No match. Retry with different keywords describing what the message asks the victim to do.'
        : 'Weak or ambiguous match. Consider refining the query with more specific details from the message.',
  };
}
