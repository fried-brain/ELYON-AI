import type {
  ActiveLearningGap,
  ActiveLearningGapType,
  CuriosityQuestion,
  GraphEdge,
  KnowledgeRecord,
  ResearchQueueItem,
} from './types';
import { CORE_SUBJECT_SEED_TOPICS, isValidResearchTopic, normalizeConceptKey } from './researchHelpers';

export interface UncertaintyScanInput {
  records: KnowledgeRecord[];
  edges: GraphEdge[];
  curiosityQuestions: CuriosityQuestion[];
  researchQueue: ResearchQueueItem[];
  coreSubjects: { name: string; recordsCount: number }[];
  nowMs?: number;
  maxItems?: number;
}

/**
 * Computes a deterministic, multi-factor uncertainty prioritization queue across ELYON's
 * semantic memory, Knowledge Graph, open curiosity questions, and unexplored core domains.
 *
 * Scoring factors (clamped 0..100):
 *  - Contradiction / CONFLICTED / UNVERIFIED status: +45
 *  - Low confidence: round((1 - confidence) * 40)
 *  - Uncorroborated / single-source (PENDING or LEARNED): +20
 *  - Sparse Knowledge Graph connectivity (degree <= 1): +15
 *  - Unanswered open curiosity gap: 55 + priority bonus
 *  - Unexplored core domain seed: 48
 *  - Staleness (unreviewed > 24h): up to +8
 */
export function computeUncertaintyGapQueue(input: UncertaintyScanInput): ActiveLearningGap[] {
  const nowMs = input.nowMs ?? Date.now();
  const maxItems = input.maxItems ?? 15;

  // Compute Knowledge Graph degree per normalized concept
  const degreeMap = new Map<string, number>();
  for (const e of input.edges) {
    const srcKey = normalizeConceptKey(e.sourceConcept);
    const tgtKey = normalizeConceptKey(e.targetConcept);
    if (srcKey) degreeMap.set(srcKey, (degreeMap.get(srcKey) ?? 0) + 1);
    if (tgtKey) degreeMap.set(tgtKey, (degreeMap.get(tgtKey) ?? 0) + 1);
  }

  // Index existing research queue status by normalized topic
  const queueStatusByKey = new Map<string, ResearchQueueItem>();
  for (const q of input.researchQueue) {
    const key = normalizeConceptKey(q.topic);
    if (!key) continue;
    const prev = queueStatusByKey.get(key);
    // Prefer active/pending over completed/blocked if multiple entries exist
    if (!prev || q.status === 'RUNNING' || q.status === 'PENDING') {
      queueStatusByKey.set(key, q);
    }
  }

  const candidateByKey = new Map<string, ActiveLearningGap>();

  const consider = (gap: ActiveLearningGap) => {
    const key = normalizeConceptKey(gap.topic);
    if (!key || !isValidResearchTopic(gap.topic)) return;
    const existing = candidateByKey.get(key);
    if (!existing || gap.uncertaintyScore > existing.uncertaintyScore) {
      candidateByKey.set(key, gap);
    }
  };

  // 1. Scan Semantic Memory records (excluding immutable foundational identity records)
  for (const rec of input.records) {
    if (rec.sourceType === 'IDENTITY') continue;
    const key = normalizeConceptKey(rec.concept);
    if (!key || !isValidResearchTopic(rec.concept)) continue;

    const degree = degreeMap.get(key) ?? 0;
    const hasConflict =
      rec.contradictions.length > 0 ||
      rec.verificationStatus === 'CONFLICTED' ||
      rec.epistemicStatus === 'UNVERIFIED';
    const isLowConfidence = rec.confidence < 0.72;
    const isUncorroborated =
      rec.verificationStatus === 'PENDING' ||
      rec.verificationStatus === 'UNVERIFIED' ||
      rec.epistemicStatus === 'LEARNED' ||
      rec.epistemicStatus === 'INFERRED';
    const isSparseGraph = degree <= 1;

    // Skip already strong, well-verified, well-connected concepts
    if (!hasConflict && !isLowConfidence && !isUncorroborated && !isSparseGraph) {
      continue;
    }

    let score = 0;
    const reasons: string[] = [];
    let gapType: ActiveLearningGapType = 'SPARSE_GRAPH';

    if (hasConflict) {
      score += 48;
      gapType = 'CONTRADICTION';
      reasons.push(
        rec.contradictions.length > 0
          ? `Contradiction flagged (${rec.contradictions[0].slice(0, 80)})`
          : 'Unverified or conflicted record needs independent cross-check'
      );
    }

    if (isLowConfidence) {
      const confPenalty = Math.round((1 - Math.max(0, Math.min(1, rec.confidence))) * 40);
      score += confPenalty;
      if (!hasConflict) gapType = 'LOW_CONFIDENCE';
      reasons.push(`Low confidence (${Math.round(rec.confidence * 100)}%)`);
    }

    if (isUncorroborated) {
      score += 22;
      if (!hasConflict && !isLowConfidence) gapType = 'UNCORROBORATED';
      reasons.push(`Single-source ${rec.epistemicStatus} record awaiting independent corroboration`);
    }

    if (isSparseGraph) {
      score += 16;
      reasons.push(`Sparse Knowledge Graph links (${degree} edge${degree === 1 ? '' : 's'})`);
    }

    // Staleness bonus (up to +8 for older unreviewed records)
    const reviewedMs = Date.parse(rec.lastReviewedDate || rec.acquisitionDate);
    if (!Number.isNaN(reviewedMs)) {
      const ageHours = Math.max(0, (nowMs - reviewedMs) / (1000 * 60 * 60));
      if (ageHours > 24) {
        score += Math.min(8, Math.floor(ageHours / 24) * 2);
      }
    }

    const qItem = queueStatusByKey.get(key);
    // Gently deprioritize recently BLOCKED/FAILED topics so the active learner moves to solvable gaps first
    if (qItem && (qItem.status === 'BLOCKED' || qItem.status === 'FAILED')) {
      score = Math.max(15, score - 25);
    }

    const clamped = Math.max(10, Math.min(100, Math.round(score)));
    consider({
      id: `gap_rec_${rec.id}`,
      topic: rec.concept,
      domain: rec.domain,
      gapType,
      uncertaintyScore: clamped,
      confidence: Number(rec.confidence.toFixed(2)),
      graphDegree: degree,
      reason: reasons.join(' · '),
      queuedStatus: qItem?.status ?? 'UNQUEUED',
      targetRecordId: rec.id,
    });
  }

  // 2. Scan Open Unanswered Curiosity Questions
  const knownConceptKeys = new Set(input.records.map((r) => normalizeConceptKey(r.concept)));
  for (const cq of input.curiosityQuestions) {
    if (cq.status !== 'QUEUED') continue;
    const key = normalizeConceptKey(cq.topic);
    if (!key || !isValidResearchTopic(cq.topic)) continue;
    const qItem = queueStatusByKey.get(key);
    if (qItem && (qItem.status === 'BLOCKED' || qItem.status === 'FAILED')) continue;

    const alreadyKnown = knownConceptKeys.has(key);
    const baseScore = alreadyKnown ? 42 : 56;
    const priorityBonus = Math.round(Math.max(0, Math.min(100, cq.priority)) * 0.22);
    const score = Math.min(92, baseScore + priorityBonus);

    consider({
      id: `gap_cur_${cq.id}`,
      topic: cq.topic,
      domain: 'Active Inquiry',
      gapType: 'OPEN_CURIOSITY',
      uncertaintyScore: score,
      confidence: 0,
      graphDegree: degreeMap.get(key) ?? 0,
      reason: cq.question,
      queuedStatus: qItem?.status ?? 'UNQUEUED',
      targetRecordId: null,
    });
  }

  // 3. Scan Unexplored Core Subject Domains (only canonical verified seeds)
  for (const subj of input.coreSubjects) {
    if (subj.recordsCount > 0) continue;
    const seeds = CORE_SUBJECT_SEED_TOPICS[subj.name] ?? [subj.name];
    for (const seed of seeds) {
      const key = normalizeConceptKey(seed);
      if (!key || knownConceptKeys.has(key)) continue;
      const qItem = queueStatusByKey.get(key);
      if (qItem && (qItem.status === 'COMPLETED' || qItem.status === 'BLOCKED' || qItem.status === 'FAILED')) {
        continue;
      }
      consider({
        id: `gap_dom_${key}`,
        topic: seed,
        domain: subj.name,
        gapType: 'UNEXPLORED_DOMAIN',
        uncertaintyScore: 52,
        confidence: 0,
        graphDegree: 0,
        reason: `Unexplored core subject "${subj.name}" has 0 acquired records.`,
        queuedStatus: qItem?.status ?? 'UNQUEUED',
        targetRecordId: null,
      });
      break; // One highest-signal canonical seed per unexplored domain
    }
  }

  return [...candidateByKey.values()]
    .sort((a, b) => {
      if (b.uncertaintyScore !== a.uncertaintyScore) return b.uncertaintyScore - a.uncertaintyScore;
      return a.topic.localeCompare(b.topic);
    })
    .slice(0, maxItems);
}

/**
 * Picks the single best eligible gap for immediate automatic background research
 * (skipping items currently RUNNING or recently BLOCKED/FAILED).
 */
export function selectTopActionableGap(gaps: ActiveLearningGap[]): ActiveLearningGap | null {
  return (
    gaps.find(
      (g) => g.queuedStatus !== 'RUNNING' && g.queuedStatus !== 'BLOCKED' && g.queuedStatus !== 'FAILED'
    ) ?? null
  );
}
