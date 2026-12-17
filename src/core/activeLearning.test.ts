import test from 'node:test';
import assert from 'node:assert/strict';
import { computeUncertaintyGapQueue, selectTopActionableGap } from './activeLearning';
import type { CuriosityQuestion, GraphEdge, KnowledgeRecord, ResearchQueueItem } from './types';

function makeRecord(overrides: Partial<KnowledgeRecord>): KnowledgeRecord {
  const now = new Date().toISOString();
  return {
    id: 'rec_1',
    concept: 'Gravity',
    summary: 'Gravity is a fundamental interaction.',
    information: 'Gravity is a fundamental interaction.',
    source: 'Wikipedia',
    sourceUrl: 'https://en.wikipedia.org/wiki/Gravity',
    sourceType: 'PUBLIC_WEB',
    acquisitionDate: now,
    confidence: 0.9,
    epistemicStatus: 'VERIFIED',
    verificationStatus: 'VERIFIED',
    relatedConcepts: [],
    contradictions: [],
    lastReviewedDate: now,
    domain: 'Physics',
    ...overrides,
  };
}

test('computeUncertaintyGapQueue ranks contradictions and low-confidence records above verified concepts', () => {
  const records: KnowledgeRecord[] = [
    makeRecord({
      id: 'rec_identity',
      concept: 'ELYON',
      sourceType: 'IDENTITY',
      confidence: 1,
      epistemicStatus: 'KNOWN',
      verificationStatus: 'FOUNDATIONAL',
    }),
    makeRecord({
      id: 'rec_strong',
      concept: 'Photosynthesis',
      confidence: 0.92,
      epistemicStatus: 'VERIFIED',
      verificationStatus: 'VERIFIED',
    }),
    makeRecord({
      id: 'rec_low',
      concept: 'Dark matter',
      confidence: 0.45,
      epistemicStatus: 'LEARNED',
      verificationStatus: 'PENDING',
    }),
    makeRecord({
      id: 'rec_conflict',
      concept: 'Pluto',
      confidence: 0.55,
      epistemicStatus: 'UNVERIFIED',
      verificationStatus: 'CONFLICTED',
      contradictions: ['Conflicting classification claims detected.'],
    }),
  ];

  const edges: GraphEdge[] = [
    { id: 'e1', sourceConcept: 'Photosynthesis', targetConcept: 'Biology', relation: 'belongs_to_domain', weight: 0.8, sourceRecordId: 'rec_strong', createdAt: '' },
    { id: 'e2', sourceConcept: 'Photosynthesis', targetConcept: 'Sunlight', relation: 'associated_with', weight: 0.7, sourceRecordId: 'rec_strong', createdAt: '' },
  ];

  const queue = computeUncertaintyGapQueue({
    records,
    edges,
    curiosityQuestions: [],
    researchQueue: [],
    coreSubjects: [{ name: 'Physics', recordsCount: 1 }],
  });

  // Identity and strong verified multi-edge record should not be flagged as gaps
  assert.equal(queue.some((g) => g.topic === 'ELYON'), false);
  assert.equal(queue.some((g) => g.topic === 'Photosynthesis'), false);

  // Conflicted record should rank #1, followed by low-confidence uncorroborated record
  assert.equal(queue[0]?.topic, 'Pluto');
  assert.equal(queue[0]?.gapType, 'CONTRADICTION');
  assert.ok((queue[0]?.uncertaintyScore ?? 0) > (queue[1]?.uncertaintyScore ?? 0));
  assert.equal(queue[1]?.topic, 'Dark matter');
});

test('computeUncertaintyGapQueue includes unanswered curiosity questions and unexplored core subjects', () => {
  const curiosity: CuriosityQuestion[] = [
    {
      id: 'cur_1',
      question: 'How does DNA store genetic information?',
      topic: 'DNA',
      whyItMatters: 'Core biology question',
      existingKnowledge: 'None',
      missingKnowledge: 'Structure of DNA',
      priority: 90,
      status: 'QUEUED',
      resultSummary: null,
      createdAt: '',
      updatedAt: '',
    },
  ];

  const queue = computeUncertaintyGapQueue({
    records: [],
    edges: [],
    curiosityQuestions: curiosity,
    researchQueue: [],
    coreSubjects: [{ name: 'Biology', recordsCount: 0 }],
  });

  assert.equal(queue[0]?.topic, 'DNA');
  assert.equal(queue[0]?.gapType, 'OPEN_CURIOSITY');
  assert.equal(queue.some((g) => g.gapType === 'UNEXPLORED_DOMAIN'), true);
});

test('selectTopActionableGap skips blocked and running items', () => {
  const rq: ResearchQueueItem[] = [
    {
      id: 'rq_1',
      topic: 'Pluto',
      targetUrl: null,
      reason: 'test',
      priority: 90,
      status: 'BLOCKED',
      sourcesChecked: 1,
      factsExtracted: 0,
      conflictsFound: 0,
      limitationNote: '429',
      createdAt: '',
      completedAt: null,
    },
  ];
  const queue = computeUncertaintyGapQueue({
    records: [
      makeRecord({
        id: 'rec_conflict',
        concept: 'Pluto',
        confidence: 0.5,
        epistemicStatus: 'UNVERIFIED',
        verificationStatus: 'CONFLICTED',
        contradictions: ['Conflict'],
      }),
      makeRecord({
        id: 'rec_low',
        concept: 'Entropy',
        confidence: 0.55,
        epistemicStatus: 'LEARNED',
        verificationStatus: 'PENDING',
      }),
    ],
    edges: [],
    curiosityQuestions: [],
    researchQueue: rq,
    coreSubjects: [],
  });

  const actionable = selectTopActionableGap(queue);
  assert.equal(actionable?.topic, 'Entropy');
});
