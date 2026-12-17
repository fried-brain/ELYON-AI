import type { DevelopmentalStage, DevelopmentalStageId } from './types';
import { extractKeywords } from './nlp';
import { isValidResearchTopic, normalizeConceptKey } from './researchHelpers';

export interface CapabilityStats {
  totalKnowledgeRecords: number;
  verifiedKnowledgeRecords: number;
  graphEdges: number;
  vocabularySize: number;
  distinctDomains: number;
  questionsAnswered: number;
  experimentsConducted: number;
  skillsMastered: number;
  agentRunsCompleted: number;
  latestEvaluationScore: number | null;
  improvementsDeployed: number;
  visualObservations: number;
}

/**
 * Evaluates ELYON's measurable developmental stage (0 through 5).
 * Advancement strictly depends on demonstrated, verifiable capabilities—never simulated age or clocks.
 */
export function evaluateDevelopmentalStages(stats: CapabilityStats): {
  currentStage: DevelopmentalStage;
  stages: DevelopmentalStage[];
} {
  const stage0: DevelopmentalStage = {
    id: 0,
    code: 'STAGE 0',
    name: 'Birth',
    objective: 'Initialize core identity, empty memory layers, and discover how to acquire information.',
    criteria: [
      {
        id: 'identity',
        label: 'Foundational identity initialized (ELYON / Aman Verma)',
        current: 2,
        target: 2,
        met: true,
      },
    ],
    unlocked: true,
  };

  const s1Criteria = [
    {
      id: 'vocab',
      label: 'Vocabulary database entries learned',
      current: stats.vocabularySize,
      target: 15,
      met: stats.vocabularySize >= 15,
    },
    {
      id: 'records',
      label: 'Acquired knowledge records (beyond birth identity)',
      current: Math.max(0, stats.totalKnowledgeRecords - 2),
      target: 3,
      met: Math.max(0, stats.totalKnowledgeRecords - 2) >= 3,
    },
    {
      id: 'edges',
      label: 'Concept relationships formed in Knowledge Graph',
      current: stats.graphEdges,
      target: 4,
      met: stats.graphEdges >= 4,
    },
  ];
  const stage1Unlocked = s1Criteria.every((c) => c.met);
  const stage1: DevelopmentalStage = {
    id: 1,
    code: 'STAGE 1',
    name: 'Early Learning',
    objective: 'Develop foundational vocabulary, concept links, visual observation, and basic question formation.',
    criteria: s1Criteria,
    unlocked: stage1Unlocked,
  };

  const s2Criteria = [
    {
      id: 'domains',
      label: 'Distinct knowledge domains explored',
      current: stats.distinctDomains,
      target: 3,
      met: stats.distinctDomains >= 3,
    },
    {
      id: 'verified',
      label: 'Verified or corroborated knowledge records',
      current: stats.verifiedKnowledgeRecords,
      target: 5,
      met: stats.verifiedKnowledgeRecords >= 5,
    },
    {
      id: 'questions',
      label: 'Curiosity questions investigated and answered',
      current: stats.questionsAnswered,
      target: 3,
      met: stats.questionsAnswered >= 3,
    },
  ];
  const stage2Unlocked = stage1Unlocked && s2Criteria.every((c) => c.met);
  const stage2: DevelopmentalStage = {
    id: 2,
    code: 'STAGE 2',
    name: 'Exploration',
    objective: 'Build a cross-domain world model using verified public sources and structured graph links.',
    criteria: s2Criteria,
    unlocked: stage2Unlocked,
  };

  const evalScore = stats.latestEvaluationScore ?? 0;
  const s3Criteria = [
    {
      id: 'eval',
      label: 'Unseen capability evaluation score (%)',
      current: Math.round(evalScore),
      target: 70,
      met: evalScore >= 70,
    },
    {
      id: 'edges3',
      label: 'Interconnected graph relationships',
      current: stats.graphEdges,
      target: 18,
      met: stats.graphEdges >= 18,
    },
    {
      id: 'visual',
      label: 'Visual perception observations recorded',
      current: stats.visualObservations,
      target: 1,
      met: stats.visualObservations >= 1,
    },
  ];
  const stage3Unlocked = stage2Unlocked && s3Criteria.every((c) => c.met);
  const stage3: DevelopmentalStage = {
    id: 3,
    code: 'STAGE 3',
    name: 'Understanding',
    objective: 'Connect concepts, detect contradictions, explain provenance, and pass unseen assessments.',
    criteria: s3Criteria,
    unlocked: stage3Unlocked,
  };

  const s4Criteria = [
    {
      id: 'experiments',
      label: 'Safe hypothesis-driven experiments completed',
      current: stats.experimentsConducted,
      target: 2,
      met: stats.experimentsConducted >= 2,
    },
    {
      id: 'skills4',
      label: 'Self-created skills tested & mastered',
      current: stats.skillsMastered,
      target: 1,
      met: stats.skillsMastered >= 1,
    },
  ];
  const stage4Unlocked = stage3Unlocked && s4Criteria.every((c) => c.met);
  const stage4: DevelopmentalStage = {
    id: 4,
    code: 'STAGE 4',
    name: 'Experimentation',
    objective: 'Form hypotheses, run controlled simulations, compare predictions to evidence, and update models.',
    criteria: s4Criteria,
    unlocked: stage4Unlocked,
  };

  const s5Criteria = [
    {
      id: 'agents',
      label: 'Multi-agent collaborative runs completed',
      current: stats.agentRunsCompleted,
      target: 2,
      met: stats.agentRunsCompleted >= 2,
    },
    {
      id: 'skills5',
      label: 'Mastered sandboxed skills in registry',
      current: stats.skillsMastered,
      target: 3,
      met: stats.skillsMastered >= 3,
    },
    {
      id: 'improve',
      label: 'Benchmarked self-improvements approved & deployed',
      current: stats.improvementsDeployed,
      target: 1,
      met: stats.improvementsDeployed >= 1,
    },
  ];
  const stage5Unlocked = stage4Unlocked && s5Criteria.every((c) => c.met);
  const stage5: DevelopmentalStage = {
    id: 5,
    code: 'STAGE 5',
    name: 'Autonomous Development',
    objective: 'Identify gaps, delegate multi-agent research, synthesize skills, and benchmark optimizations safely.',
    criteria: s5Criteria,
    unlocked: stage5Unlocked,
  };

  const stages = [stage0, stage1, stage2, stage3, stage4, stage5];
  let currentStage: DevelopmentalStage = stage0;
  for (const s of stages) {
    if (s.unlocked) currentStage = s;
  }

  return { currentStage, stages };
}

export interface ReinforcementEvent {
  type:
    | 'VERIFIED_KNOWLEDGE'
    | 'CORRECT_PREDICTION'
    | 'SKILL_PASSED'
    | 'EVALUATION_PASSED'
    | 'CONTRADICTION_DETECTED'
    | 'INCORRECT_PREDICTION'
    | 'UNSUPPORTED_CLAIM_BLOCKED'
    | 'SKILL_FAILED'
    | 'SOURCE_BLOCKED';
}

export function computeReinforcementDelta(event: ReinforcementEvent['type']): number {
  switch (event) {
    case 'VERIFIED_KNOWLEDGE':
      return 6;
    case 'CORRECT_PREDICTION':
      return 10;
    case 'SKILL_PASSED':
      return 12;
    case 'EVALUATION_PASSED':
      return 8;
    case 'CONTRADICTION_DETECTED':
      return 4;
    case 'INCORRECT_PREDICTION':
      return -5;
    case 'UNSUPPORTED_CLAIM_BLOCKED':
      return -3;
    case 'SKILL_FAILED':
      return -6;
    case 'SOURCE_BLOCKED':
      return -1;
  }
}

export interface GeneratedCuriosity {
  question: string;
  topic: string;
  whyItMatters: string;
  existingKnowledge: string;
  missingKnowledge: string;
  priority: number;
}

/**
 * Generates meaningful, non-trivial follow-up questions anchored to newly acquired knowledge and gaps.
 * Rejects stopwords, generic single words, singular/plural duplicates of known concepts, and fabricated suffixes.
 */
export function generateCuriosityQuestions(
  concept: string,
  summary: string,
  knownConcepts: Set<string>,
  candidateRelatedTopics: string[] = []
): GeneratedCuriosity[] {
  const normalizedKnown = new Set<string>();
  for (const c of knownConcepts) {
    const key = normalizeConceptKey(c);
    if (key) normalizedKnown.add(key);
  }
  const conceptKey = normalizeConceptKey(concept);
  if (conceptKey) normalizedKnown.add(conceptKey);

  const seenGapKeys = new Set<string>();
  const validGaps: string[] = [];

  const consider = (raw: string) => {
    const trimmed = raw.trim();
    if (!isValidResearchTopic(trimmed)) return;
    const key = normalizeConceptKey(trimmed);
    if (!key || normalizedKnown.has(key) || seenGapKeys.has(key)) return;
    seenGapKeys.add(key);
    validGaps.push(trimmed.charAt(0).toUpperCase() + trimmed.slice(1));
  };

  // Prefer structured related topics / linked entities first
  for (const rel of candidateRelatedTopics) {
    consider(rel);
  }
  // Then high-signal domain keywords extracted from the summary
  for (const kw of extractKeywords(summary, 12)) {
    consider(kw);
  }

  const candidates: GeneratedCuriosity[] = [];
  const primaryGap = validGaps[0];
  const secondaryGap = validGaps[1];

  if (primaryGap) {
    candidates.push({
      question: `How does ${primaryGap} mechanistically relate to ${concept}?`,
      topic: primaryGap,
      whyItMatters: `Bridges an unmapped dependency discovered while studying ${concept}.`,
      existingKnowledge: `${concept}: ${summary.slice(0, 140)}`,
      missingKnowledge: `Formal definition, mechanism, and verified sources for ${primaryGap}.`,
      priority: 82,
    });
  }

  if (secondaryGap) {
    candidates.push({
      question: `What distinguishes ${concept} from ${secondaryGap}, and where do they intersect?`,
      topic: secondaryGap,
      whyItMatters: `Strengthens Knowledge Graph differentiation and prevents concept conflation.`,
      existingKnowledge: `${concept} co-occurs with "${secondaryGap}" in retrieved text.`,
      missingKnowledge: `Comparative attributes and formal boundaries of ${secondaryGap}.`,
      priority: 68,
    });
  }

  return candidates;
}

export function getNextStageId(current: DevelopmentalStageId): DevelopmentalStageId | null {
  if (current >= 5) return null;
  return (current + 1) as DevelopmentalStageId;
}
