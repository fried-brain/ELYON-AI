import type { EpistemicStatus } from './types';

const ENGLISH_STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by',
  'from', 'as', 'is', 'was', 'are', 'were', 'be', 'been', 'being', 'have', 'has', 'had',
  'do', 'does', 'did', 'will', 'would', 'shall', 'should', 'can', 'could', 'may', 'might',
  'must', 'it', 'its', 'this', 'that', 'these', 'those', 'they', 'them', 'their', 'we',
  'our', 'you', 'your', 'i', 'me', 'my', 'he', 'him', 'his', 'she', 'her', 'which', 'who',
  'whom', 'whose', 'what', 'where', 'when', 'why', 'how', 'not', 'no', 'nor', 'so', 'than',
  'too', 'very', 'just', 'about', 'into', 'over', 'after', 'before', 'between', 'under',
  'again', 'further', 'then', 'once', 'here', 'there', 'all', 'any', 'both', 'each', 'few',
  'more', 'most', 'other', 'some', 'such', 'only', 'own', 'same', 'also', 'during', 'through',
  'whether', 'across', 'although', 'though', 'whereas', 'however', 'therefore', 'thus', 'hence',
  'within', 'without', 'among', 'along', 'around', 'toward', 'towards', 'against', 'behind',
  'beyond', 'despite', 'except', 'inside', 'outside', 'since', 'until', 'upon', 'while',
  'either', 'neither', 'unless', 'because', 'above', 'below', 'already', 'still', 'even',
  'rather', 'almost', 'nearly', 'often', 'usually', 'sometimes', 'always', 'never', 'another',
  'various', 'several', 'certain', 'many', 'much', 'every', 'well', 'used', 'using', 'based',
  'known', 'called', 'often', 'including', 'includes', 'include', 'related', 'between',
]);

const HINDI_STOPWORDS = new Set([
  'का', 'के', 'की', 'को', 'में', 'से', 'पर', 'है', 'हैं', 'था', 'थे', 'थी', 'और', 'या', 'एक', 'यह', 'वह', 'इस', 'उस',
]);

export function detectLanguage(text: string): 'en' | 'hi' | 'other' {
  const devanagariMatches = text.match(/[\u0900-\u097F]/g);
  const latinMatches = text.match(/[A-Za-z]/g);
  const devCount = devanagariMatches ? devanagariMatches.length : 0;
  const latCount = latinMatches ? latinMatches.length : 0;
  if (devCount > latCount && devCount >= 2) return 'hi';
  if (latCount > 0) return 'en';
  return 'other';
}

/**
 * Tokenizes English, Hindi (Devanagari), and numeric tokens without external NLP libraries.
 */
export function tokenize(text: string): string[] {
  const cleaned = text.toLowerCase().normalize('NFC');
  const matches = cleaned.match(/[a-z0-9]+(?:[-'][a-z0-9]+)*|[\u0900-\u097F]+/g);
  return matches ? matches : [];
}

export function extractKeywords(text: string, limit = 12): string[] {
  const tokens = tokenize(text);
  const freq = new Map<string, number>();
  for (const token of tokens) {
    if (token.length < 3 && !/[\u0900-\u097F]/.test(token)) continue;
    if (ENGLISH_STOPWORDS.has(token) || HINDI_STOPWORDS.has(token)) continue;
    if (/^\d+$/.test(token)) continue;
    freq.set(token, (freq.get(token) ?? 0) + 1);
  }
  return [...freq.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([word]) => word);
}

export function wordFrequency(text: string): Record<string, number> {
  const tokens = tokenize(text);
  const counts: Record<string, number> = {};
  for (const t of tokens) {
    counts[t] = (counts[t] ?? 0) + 1;
  }
  return counts;
}

export function extractNGrams(text: string, n = 2, topK = 10): { ngram: string; count: number }[] {
  const tokens = tokenize(text).filter(
    (t) => !ENGLISH_STOPWORDS.has(t) && !HINDI_STOPWORDS.has(t) && t.length >= 2
  );
  if (tokens.length < n) return [];
  const counts = new Map<string, number>();
  for (let i = 0; i <= tokens.length - n; i++) {
    const gram = tokens.slice(i, i + n).join(' ');
    counts.set(gram, (counts.get(gram) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, topK)
    .map(([ngram, count]) => ({ ngram, count }));
}

export function splitSentences(text: string): string[] {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return [];
  return normalized
    .split(/(?<=[.!?।])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 12);
}

/**
 * Computes TF-IDF cosine similarity between a query and a list of documents.
 */
export function rankByTfIdf<T extends { id: string; text: string }>(
  query: string,
  docs: T[],
  topK = 5
): { doc: T; score: number }[] {
  const queryTokens = tokenize(query).filter((t) => !ENGLISH_STOPWORDS.has(t) && !HINDI_STOPWORDS.has(t));
  if (queryTokens.length === 0 || docs.length === 0) return [];

  const docTokenLists = docs.map((d) =>
    tokenize(d.text).filter((t) => !ENGLISH_STOPWORDS.has(t) && !HINDI_STOPWORDS.has(t))
  );

  // Document frequency
  const df = new Map<string, number>();
  for (const tokens of docTokenLists) {
    const unique = new Set(tokens);
    for (const t of unique) {
      df.set(t, (df.get(t) ?? 0) + 1);
    }
  }

  const N = docs.length;
  const idf = (term: string) => Math.log((N + 1) / ((df.get(term) ?? 0) + 1)) + 1;

  const buildVec = (tokens: string[]) => {
    const tf = new Map<string, number>();
    for (const t of tokens) tf.set(t, (tf.get(t) ?? 0) + 1);
    const vec = new Map<string, number>();
    let normSq = 0;
    for (const [term, count] of tf.entries()) {
      const w = (count / Math.max(tokens.length, 1)) * idf(term);
      vec.set(term, w);
      normSq += w * w;
    }
    return { vec, norm: Math.sqrt(normSq) || 1 };
  };

  const qVec = buildVec(queryTokens);

  const scored = docs.map((doc, idx) => {
    const dVec = buildVec(docTokenLists[idx]);
    let dot = 0;
    for (const [term, qw] of qVec.vec.entries()) {
      const dw = dVec.vec.get(term);
      if (dw) dot += qw * dw;
    }
    const cosine = dot / (qVec.norm * dVec.norm);
    return { doc, score: Number(cosine.toFixed(4)) };
  });

  return scored
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}

export interface SemanticTriple {
  subject: string;
  predicate: string;
  object: string;
  sentence: string;
}

const RELATION_PATTERNS: { regex: RegExp; predicate: string }[] = [
  { regex: /^([A-Z][\w\s-]{1,42}?)\s+(?:is|are|was|were)\s+(?:(?:an|a|the)\s+)?([^.,;:]{3,80})/i, predicate: 'is_a' },
  { regex: /^([A-Z][\w\s-]{1,42}?)\s+(?:consists of|contains|includes|comprises)\s+([^.,;:]{3,80})/i, predicate: 'contains' },
  { regex: /^([A-Z][\w\s-]{1,42}?)\s+(?:causes|produces|generates|creates)\s+([^.,;:]{3,80})/i, predicate: 'causes' },
  { regex: /^([A-Z][\w\s-]{1,42}?)\s+(?:revolves around|orbits|depends on|uses|requires)\s+([^.,;:]{3,80})/i, predicate: 'depends_on' },
  { regex: /^([A-Z][\w\s-]{1,42}?)\s+(?:part of|belongs to|located in|found in)\s+([^.,;:]{3,80})/i, predicate: 'part_of' },
];

/**
 * Extracts structured concept relations from natural-language prose using deterministic syntactic patterns.
 */
export function extractSemanticTriples(text: string, fallbackSubject?: string): SemanticTriple[] {
  const sentences = splitSentences(text);
  const triples: SemanticTriple[] = [];
  const seen = new Set<string>();

  for (const sentence of sentences.slice(0, 12)) {
    for (const { regex, predicate } of RELATION_PATTERNS) {
      const match = sentence.match(regex);
      if (match) {
        let subject = match[1].trim();
        const object = match[2].trim().replace(/^(?:an|a|the)\s+/i, '');
        if (predicate === 'is_a' && /^not\b/i.test(object)) {
          continue;
        }
        if (subject.split(/\s+/).length > 5 && fallbackSubject) {
          subject = fallbackSubject;
        }
        if (/^(it|they|this|that|these|those|he|she)$/i.test(subject) && fallbackSubject) {
          subject = fallbackSubject;
        }
        const key = `${subject.toLowerCase()}|${predicate}|${object.toLowerCase()}`;
        if (!seen.has(key) && subject.length >= 2 && object.length >= 3) {
          seen.add(key);
          triples.push({ subject, predicate, object, sentence });
        }
        break;
      }
    }
  }
  return triples;
}

/**
 * Detects potential factual contradictions between two statements on the same concept
 * (e.g. negation polarity clash or differing numeric years/quantities).
 */
export function detectContradiction(
  statementA: string,
  statementB: string
): { hasContradiction: boolean; reason: string | null } {
  const aTokens = new Set(extractKeywords(statementA, 15));
  const bTokens = new Set(extractKeywords(statementB, 15));
  let overlap = 0;
  for (const t of aTokens) {
    if (bTokens.has(t)) overlap++;
  }
  if (overlap < 2) return { hasContradiction: false, reason: null };

  const negRegex = /\b(not|never|no longer|cannot|false|incorrect|impossible|non-)\b/i;
  const aNeg = negRegex.test(statementA);
  const bNeg = negRegex.test(statementB);
  if (aNeg !== bNeg && overlap >= 3) {
    return {
      hasContradiction: true,
      reason: 'Polarity conflict: one source affirms a claim while another negates overlapping terms.',
    };
  }

  const yearsA: string[] = statementA.match(/\b(1[0-9]{3}|20[0-2][0-9])\b/g) ?? [];
  const yearsB: string[] = statementB.match(/\b(1[0-9]{3}|20[0-2][0-9])\b/g) ?? [];
  if (yearsA.length > 0 && yearsB.length > 0) {
    const sharedYear = yearsA.some((y) => yearsB.includes(y));
    if (!sharedYear && overlap >= 3) {
      return {
        hasContradiction: true,
        reason: `Date discrepancy detected across sources (${yearsA[0]} vs ${yearsB[0]}).`,
      };
    }
  }

  return { hasContradiction: false, reason: null };
}

export function classifyEpistemicStatus(params: {
  isIdentity?: boolean;
  sourceCount: number;
  confidence: number;
  hasConflict?: boolean;
  isInferred?: boolean;
}): EpistemicStatus {
  if (params.isIdentity) return 'KNOWN';
  if (params.hasConflict) return 'UNVERIFIED';
  if (params.isInferred) return 'INFERRED';
  if (params.sourceCount >= 2 && params.confidence >= 0.78) return 'VERIFIED';
  if (params.sourceCount >= 1 && params.confidence >= 0.5) return 'LEARNED';
  if (params.confidence > 0) return 'UNVERIFIED';
  return 'UNKNOWN';
}

export function classifySubjectDomain(text: string): string {
  const lower = text.toLowerCase();
  const map: [string, RegExp][] = [
    ['Artificial Intelligence', /\b(artificial intelligence|neural|agent|cognition|reasoning|symbolic ai|turing)\b/],
    ['Machine Learning', /\b(machine learning|gradient|regression|classification|clustering|dataset|tf-idf|statistical learning)\b/],
    ['Computer Science', /\b(algorithm|computer|computation|data structure|database|sqlite|compiler|information theory|bit|byte|binary)\b/],
    ['Programming and Software Engineering', /\b(programming|software|code|function|typescript|python|sandbox|api|debugging)\b/],
    ['Mathematics', /\b(mathematics|number|prime|geometry|algebra|calculus|theorem|probability|statistics|matrix|equation|pi)\b/],
    ['Physics', /\b(physics|gravity|force|energy|quantum|relativity|orbital|velocity|thermodynamics|atom|electromagnetic)\b/],
    ['The Universe and Cosmology', /\b(universe|galaxy|star|planet|solar system|cosmology|big bang|black hole|sun|earth|astronomy)\b/],
    ['Biology', /\b(biology|cell|dna|gene|organism|photosynthesis|plant|animal|ecosystem|brain|protein)\b/],
    ['Evolution', /\b(evolution|natural selection|darwin|species|mutation|adaptation|fossil)\b/],
    ['World Geography', /\b(continent|ocean|country|river|mountain|climate|geography|capital|latitude)\b/],
    ['World History', /\b(history|empire|century|ancient|war|revolution|dynasty|civilization|renaissance)\b/],
    ['Philosophy', /\b(philosophy|epistemology|ethics|logic|knowledge|ontology|metaphysics|consciousness)\b/],
    ['Politics and Political Systems', /\b(politics|democracy|constitution|government|parliament|state|sovereignty|law)\b/],
    ['Economics', /\b(economics|market|inflation|gdp|trade|capital|currency|supply|demand)\b/],
    ['Human Civilization', /\b(civilization|culture|language|society|agriculture|writing|architecture|human)\b/],
  ];
  for (const [domain, regex] of map) {
    if (regex.test(lower)) return domain;
  }
  return 'General Inquiry';
}
