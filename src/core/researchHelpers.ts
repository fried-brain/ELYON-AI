/**
 * Pure, deterministic helpers for ELYON's zero-API-key public research pipeline:
 * - Concept normalization & singularization (deduplicating "Computers" vs "Computer")
 * - Topic quality filtering (rejecting stopwords, generic words, and fabricated "X principles" junk)
 * - OpenAlex abstract_inverted_index reconstruction
 * - Compound-topic fallback query generation (e.g. "Programming and Software Engineering" -> "Software engineering")
 * - HTTP 429 Retry-After parsing and bounded exponential cooldown calculation
 * - Canonical seed topics for all 15 Core Subject Interests
 */

import { CORE_SUBJECT_INTERESTS } from './types';

export const CORE_SUBJECT_SEED_TOPICS: Record<string, string[]> = {
  'Computer Science': ['Computer science', 'Algorithm', 'Data structure', 'Information theory'],
  'Programming and Software Engineering': ['Software engineering', 'Computer programming', 'Source code', 'Debugging'],
  'Artificial Intelligence': ['Artificial intelligence', 'Knowledge representation', 'Automated reasoning'],
  'Machine Learning': ['Machine learning', 'Statistical learning theory', 'Supervised learning'],
  Mathematics: ['Mathematics', 'Prime number', 'Linear algebra', 'Probability theory'],
  Physics: ['Physics', 'Gravity', 'Thermodynamics', 'Electromagnetism'],
  'The Universe and Cosmology': ['Cosmology', 'Universe', 'Solar System', 'Galaxy'],
  'World Geography': ['Geography', 'Earth', 'Continent', 'Plate tectonics'],
  'World History': ['Human history', 'Ancient history', 'Scientific Revolution'],
  Philosophy: ['Philosophy', 'Epistemology', 'Logic', 'Scientific method'],
  'Politics and Political Systems': ['Political system', 'Democracy', 'Constitution'],
  Economics: ['Economics', 'Supply and demand', 'Macroeconomics'],
  Biology: ['Biology', 'Cell (biology)', 'DNA', 'Photosynthesis'],
  Evolution: ['Evolution', 'Natural selection', 'Genetic variation'],
  'Human Civilization': ['Civilization', 'Human society', 'Writing system'],
};

const NON_CONCEPT_TERMS = new Set([
  // Function words, conjunctions, prepositions, adverbs
  'whether', 'across', 'although', 'though', 'whereas', 'however', 'therefore', 'thus', 'hence',
  'moreover', 'furthermore', 'nevertheless', 'nonetheless', 'otherwise', 'meanwhile', 'instead',
  'indeed', 'perhaps', 'probably', 'possibly', 'nearly', 'almost', 'quite', 'rather', 'really',
  'always', 'never', 'often', 'sometimes', 'usually', 'typically', 'frequently', 'mostly', 'mainly',
  'largely', 'primarily', 'especially', 'generally', 'commonly', 'specifically', 'particularly',
  'within', 'without', 'between', 'among', 'amongst', 'along', 'around', 'toward', 'towards',
  'against', 'behind', 'beyond', 'despite', 'except', 'inside', 'outside', 'since', 'until',
  'upon', 'while', 'whereby', 'wherein', 'thereby', 'herein', 'either', 'neither', 'unless',
  'because', 'before', 'after', 'above', 'below', 'under', 'over', 'through', 'during', 'again',
  'further', 'already', 'still', 'even', 'also', 'just', 'only', 'very', 'much', 'many', 'most',
  'more', 'less', 'least', 'both', 'each', 'every', 'some', 'any', 'none', 'other', 'another',
  'same', 'such', 'first', 'second', 'third', 'last', 'next', 'previous', 'following',
  // Generic nouns, verbs, adjectives that make poor encyclopedic topics on their own
  'ability', 'abilities', 'thing', 'things', 'something', 'anything', 'everything', 'nothing',
  'various', 'several', 'certain', 'different', 'similar', 'common', 'general', 'specific',
  'particular', 'example', 'examples', 'instance', 'instances', 'number', 'numbers', 'amount',
  'level', 'levels', 'degree', 'kind', 'kinds', 'type', 'types', 'form', 'forms', 'part', 'parts',
  'case', 'cases', 'way', 'ways', 'use', 'uses', 'used', 'using', 'make', 'makes', 'made',
  'take', 'takes', 'taken', 'give', 'gives', 'given', 'find', 'finds', 'found', 'know', 'knows',
  'known', 'call', 'calls', 'called', 'refer', 'refers', 'referred', 'include', 'includes',
  'included', 'including', 'involve', 'involves', 'involved', 'involving', 'consist', 'consists',
  'contain', 'contains', 'provide', 'provides', 'allow', 'allows', 'enable', 'enables',
  'require', 'requires', 'produce', 'produces', 'create', 'creates', 'develop', 'develops',
  'become', 'becomes', 'became', 'remain', 'remains', 'appear', 'appears', 'occur', 'occurs',
  'exist', 'exists', 'represent', 'represents', 'describe', 'describes', 'define', 'defines',
  'defined', 'explain', 'explains', 'study', 'studies', 'studied', 'large', 'small', 'high',
  'low', 'long', 'short', 'great', 'good', 'best', 'better', 'important', 'major', 'main',
  'primary', 'basic', 'simple', 'modern', 'early', 'late', 'often', 'well', 'abstract',
  'based', 'related', 'associated', 'connected', 'linked', 'derived', 'formed', 'composed',
  'built', 'designed', 'considered', 'regarded', 'viewed', 'understood', 'principles', 'principle',
]);

/**
 * Normalizes a concept/topic into a canonical comparison key with lightweight English singularization
 * so "Computers" matches "Computer" and "Abilities" matches "Ability".
 */
export function normalizeConceptKey(term: string): string {
  const cleaned = term
    .toLowerCase()
    .normalize('NFC')
    .replace(/["""'()[\]{}.,;:!?]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return '';

  const words = cleaned.split(' ').map((w) => singularizeWord(w));
  return words.join(' ');
}

function singularizeWord(word: string): string {
  if (word.length <= 3) return word;
  // Preserve scientific/domain words ending in -s (physics, mathematics, economics, politics, species, analysis, etc.)
  if (/(ics|sis|tus|nus|pus|ous|ss|us|is)$/i.test(word)) return word;
  if (word.endsWith('ies') && word.length > 4) {
    return `${word.slice(0, -3)}y`;
  }
  if (/(ches|shes|xes|zes|sses)$/i.test(word) && word.length > 4) {
    return word.slice(0, -2);
  }
  if (word.endsWith('s') && !word.endsWith('ss')) {
    return word.slice(0, -1);
  }
  return word;
}

/**
 * Validates whether a candidate topic is a meaningful research/curiosity concept
 * (rejecting stopwords, generic single words, malformed fragments, and fabricated "X principles" strings).
 */
export function isValidResearchTopic(topic: string): boolean {
  const trimmed = topic.trim();
  if (trimmed.length < 3 || trimmed.length > 90) return false;
  if (/^\d+$/.test(trimmed)) return false;

  const lower = trimmed.toLowerCase();
  if (NON_CONCEPT_TERMS.has(lower)) return false;

  // Reject auto-fabricated "<word> principles" junk unless it's a known real phrase
  if (/\bprinciples$/i.test(trimmed) && trimmed.split(/\s+/).length <= 3) {
    return false;
  }

  const words = lower.split(/\s+/).filter(Boolean);
  if (words.length === 1) {
    const singular = singularizeWord(words[0]);
    if (NON_CONCEPT_TERMS.has(singular) || NON_CONCEPT_TERMS.has(words[0])) return false;
    if (words[0].length < 3 && !/[\u0900-\u097F]/.test(words[0])) return false;
  }

  // Reject multi-word phrases composed purely of non-concept words
  const meaningfulWords = words.filter((w) => !NON_CONCEPT_TERMS.has(w) && !NON_CONCEPT_TERMS.has(singularizeWord(w)));
  return meaningfulWords.length > 0;
}

/**
 * Reconstructs readable plain-text abstract prose from OpenAlex's `abstract_inverted_index`.
 */
export function reconstructOpenAlexAbstract(
  invertedIndex: Record<string, number[]> | null | undefined,
  maxWords = 90
): string {
  if (!invertedIndex || typeof invertedIndex !== 'object') return '';
  const positioned: [number, string][] = [];
  for (const [word, positions] of Object.entries(invertedIndex)) {
    if (!Array.isArray(positions)) continue;
    for (const pos of positions) {
      if (typeof pos === 'number' && Number.isFinite(pos) && pos >= 0 && pos < 1500) {
        positioned.push([pos, word]);
      }
    }
  }
  if (positioned.length === 0) return '';
  positioned.sort((a, b) => a[0] - b[0]);
  return positioned
    .slice(0, maxWords)
    .map(([, w]) => w)
    .join(' ')
    .replace(/\s+([.,;:!?])/g, '$1')
    .trim();
}

/**
 * Produces ordered search query candidates for a research topic so compound topics
 * like "Programming and Software Engineering" resolve cleanly on Wikipedia & Wikidata.
 */
export function buildSearchFallbackQueries(topic: string): string[] {
  const clean = topic.trim();
  const candidates: string[] = [];
  const seen = new Set<string>();

  const push = (q: string) => {
    const trimmed = q.trim();
    const key = trimmed.toLowerCase();
    if (trimmed.length >= 2 && !seen.has(key)) {
      seen.add(key);
      candidates.push(trimmed);
    }
  };

  // If topic matches a Core Subject name directly, prefer its canonical encyclopedic title first
  const seedList = CORE_SUBJECT_SEED_TOPICS[clean];
  if (seedList && seedList.length > 0) {
    push(seedList[0]);
  }

  push(clean);

  // Strip trailing "principles" if someone explicitly queued an old phrase
  if (/\s+principles$/i.test(clean)) {
    push(clean.replace(/\s+principles$/i, ''));
  }

  // Split compound "A and B" / "A & B" phrases — prefer the more specific right-hand phrase then left-hand
  const compound = clean.split(/\s+(?:and|&|\/)\s+/i).map((p) => p.trim()).filter((p) => p.length >= 3);
  if (compound.length >= 2) {
    // Prefer longer/more specific sub-phrase first (e.g. "Software Engineering" before "Programming")
    const sorted = [...compound].sort((a, b) => b.length - a.length);
    for (const part of sorted) {
      push(part);
    }
  }

  return candidates.slice(0, 4);
}

/**
 * Parses an HTTP Retry-After header (seconds or HTTP date) into milliseconds, clamped safely.
 * Falls back to bounded exponential backoff based on consecutive 429 count.
 */
export function parseRetryAfterMs(retryAfterHeader: string | null | undefined, consecutive429s = 1): number {
  const minMs = 10_000;
  const maxMs = 120_000;
  if (retryAfterHeader) {
    const trimmed = retryAfterHeader.trim();
    if (/^\d+$/.test(trimmed)) {
      const sec = Number(trimmed);
      return Math.min(maxMs, Math.max(minMs, sec * 1000));
    }
    const dateMs = Date.parse(trimmed);
    if (!Number.isNaN(dateMs)) {
      const delta = dateMs - Date.now();
      if (delta > 0) return Math.min(maxMs, Math.max(minMs, delta));
    }
  }
  const expMs = 15_000 * Math.pow(2, Math.max(0, Math.min(3, consecutive429s - 1)));
  return Math.min(maxMs, Math.max(minMs, expMs));
}

/**
 * Selects the next meaningful, non-duplicate, non-blocked research topic for an autonomous learning cycle.
 * Never gets stuck re-selecting a previously failed/blocked topic in a loop.
 */
export function pickNextAutonomousTopic(params: {
  coreSubjects: { name: string; recordsCount: number; status: string }[];
  knownConceptKeys: Set<string>;
  attemptedQueueKeys: Set<string>;
  queuedCuriosityTopics: string[];
}): { topic: string; reason: string; domainHint?: string } | null {
  // 1. Prefer an unexplored or developing core subject using its canonical seed topics
  const orderedSubjects = [
    ...params.coreSubjects.filter((s) => s.status === 'UNEXPLORED'),
    ...params.coreSubjects.filter((s) => s.status === 'BEGINNING'),
    ...params.coreSubjects.filter((s) => s.status === 'DEVELOPING'),
    ...params.coreSubjects.filter((s) => s.status === 'ESTABLISHED'),
  ];

  for (const subject of orderedSubjects) {
    const seeds = CORE_SUBJECT_SEED_TOPICS[subject.name] ?? [subject.name];
    for (const seed of seeds) {
      const key = normalizeConceptKey(seed);
      if (!key) continue;
      if (params.knownConceptKeys.has(key) || params.attemptedQueueKeys.has(key)) continue;
      return {
        topic: seed,
        domainHint: subject.name,
        reason: `Autonomous active learning selected canonical topic "${seed}" for under-explored domain: ${subject.name}.`,
      };
    }
  }

  // 2. Fall back to valid unattempted curiosity questions
  for (const rawTopic of params.queuedCuriosityTopics) {
    if (!isValidResearchTopic(rawTopic)) continue;
    const key = normalizeConceptKey(rawTopic);
    if (!key || params.knownConceptKeys.has(key) || params.attemptedQueueKeys.has(key)) continue;
    return {
      topic: rawTopic.trim(),
      reason: `Autonomous active learning selected curiosity topic "${rawTopic.trim()}".`,
    };
  }

  // 3. Final fallback: first canonical seed across all core subjects not yet known
  for (const subject of CORE_SUBJECT_INTERESTS) {
    const seeds = CORE_SUBJECT_SEED_TOPICS[subject] ?? [subject];
    for (const seed of seeds) {
      const key = normalizeConceptKey(seed);
      if (!params.knownConceptKeys.has(key)) {
        return {
          topic: seed,
          domainHint: subject,
          reason: `Autonomous active learning revisited domain "${subject}" via "${seed}".`,
        };
      }
    }
  }

  return null;
}
